// Pure-Node offline static validator for Feed card & routing config in CI.
// Mirrors @open-dy/vibecoding-cli feed-card static checks without spawning python3
// or performing cross-border CDN downloads (online verification runs in Douyin sandbox).
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RENDER_MODE_SCHEMAS = {
  0: 'custom-card-schema.json',
  1: 'immersive-card-schema.json',
}

function failFast(message) {
  throw new Error(`\n[Validation Failed] ${message}`)
}

function reportAndExit(errors) {
  failFast(
    `Found ${errors.length} issue(s). Please fix ALL of them in a single revision before re-running validation.\n\n` +
      errors.map((error, index) => `(${index + 1}) ${error}\n`).join('\n'),
  )
}

function validateHttpsUrl(value, fieldName, errors) {
  if (typeof value !== 'string' || value.length === 0) {
    errors.push(`/${fieldName} must be a non-empty HTTPS URL; actual=${JSON.stringify(value)}.`)
    return
  }
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:' || !parsed.hostname) {
      errors.push(`/${fieldName} must be an HTTPS URL; actual=${JSON.stringify(value)}.`)
    }
  } catch {
    errors.push(`/${fieldName} must be a valid HTTPS URL; actual=${JSON.stringify(value)}.`)
  }
}

function validateButton(button, errors, rule = {}, required = true) {
  const value = JSON.stringify(button)
  if (button === undefined || button === null) {
    if (!required) return
    errors.push(`/Button must be a non-empty string; actual=${value}.`)
    return
  }
  if (typeof button !== 'string' || button.length === 0) {
    errors.push(`/Button must be a non-empty string; actual=${value}.`)
    return
  }
  const characters = Array.from(button)
  if (rule.maxLength && characters.length > rule.maxLength) {
    errors.push(
      `/Button length exceeds ${rule.maxLength} characters; actual=${value}, length=${characters.length} (Unicode code points).`,
    )
  }
  if (rule.pattern) {
    const allowed = new RegExp(rule.pattern, 'u')
    const invalid = characters.flatMap((character, index) =>
      allowed.test(character)
        ? []
        : [
            `${JSON.stringify(character)} (U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}, position=${index + 1})`,
          ],
    )
    if (invalid.length > 0) {
      errors.push(
        `/Button contains unsupported characters; actual=${value}, length=${characters.length} (Unicode code points), invalid=${invalid.join(', ')}.`,
      )
    }
  }
}

function validatePageIndexes(contentInfoList, errors) {
  if (!Array.isArray(contentInfoList)) return
  for (const [index, item] of contentInfoList.entries()) {
    const pageIndex = item?.PageIndex
    if (typeof pageIndex === 'string' && pageIndex.startsWith('/')) {
      errors.push(`/ContentInfoList/${index}/PageIndex must not start with "/"; actual=${JSON.stringify(pageIndex)}.`)
    }
  }
}

export function validateFeedCardStatic(projectRoot, options = {}) {
  const cliHostRoot = options.cliRoot ?? projectRoot
  const hostRequire = createRequire(path.join(cliHostRoot, 'package.json'))
  const cliPkgPath = hostRequire.resolve('@open-dy/vibecoding-cli/package.json')
  const cliDir = path.dirname(cliPkgPath)
  const cliRequire = createRequire(cliPkgPath)
  const { resolveFeedCardSchema } = hostRequire('@open-dy/vibecoding-cli/validators/feed-card')
  const Ajv = cliRequire('ajv')

  const jsonPath = path.join(projectRoot, 'feed/feed-card.json')
  const opencardDir = path.join(projectRoot, 'opencard')
  const hasOpencard = fs.existsSync(opencardDir)
  const hasFeedCard = fs.existsSync(jsonPath)

  if (hasOpencard && !hasFeedCard) {
    failFast(`Missing ${jsonPath} while opencard/ exists.`)
  }
  if (!hasFeedCard) {
    return { skipped: true }
  }

  let data
  try {
    data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
  } catch (error) {
    failFast(`Invalid JSON syntax in ${jsonPath}: ${error.message}`)
  }

  const templateType = data?.TemplateType
  const templateStyleType = data?.TemplateStyleType
  const { CardRenderMode: cardRenderMode = 0 } = data ?? {}
  if (templateType !== 5 || templateStyleType !== 6 || (cardRenderMode !== 0 && cardRenderMode !== 1)) {
    failFast(
      `Only custom feed card is supported: expected TemplateType=5, TemplateStyleType=6, and CardRenderMode in {0,1}, got TemplateType=${JSON.stringify(templateType)}, TemplateStyleType=${JSON.stringify(templateStyleType)}, CardRenderMode=${JSON.stringify(data?.CardRenderMode)}.`,
    )
  }

  if (!hasOpencard) {
    failFast('feed-card.json declares a custom Feed card (TemplateStyleType=6) but opencard/ is missing.')
  }

  const schemaPath = resolveFeedCardSchema(projectRoot, cardRenderMode)
  const bundledSchema = JSON.parse(
    fs.readFileSync(path.join(cliDir, 'assets/schemas', RENDER_MODE_SCHEMAS[cardRenderMode]), 'utf8'),
  )
  const bundledButtonRule = bundledSchema.properties?.Button ?? {}

  const errors = []
  validateButton(data.Button, errors, bundledButtonRule, true)
  validatePageIndexes(data.ContentInfoList, errors)

  const appId = process.env.APP_ID || ''
  const cardAppId = process.env.OPEN_CARD_ID || ''
  if (appId && data.AppID !== appId) {
    errors.push(`AppID mismatch: expected "${appId}", got "${data.AppID}".`)
  }
  if (cardAppId && data.CardAppID !== cardAppId) {
    errors.push(`CardAppID mismatch: expected "${cardAppId}", got "${data.CardAppID}".`)
  }

  try {
    const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'))
    if (data.CardRenderMode === 0 && schema.properties && !Object.hasOwn(schema.properties, 'CardRenderMode')) {
      schema.properties.CardRenderMode = { const: 0 }
    }
    const ajv = new Ajv({ allErrors: true, unicodeRegExp: true })
    const validate = ajv.compile(schema)
    if (!validate(data)) {
      errors.push(
        `JSON Schema validation failed (schema: ${path.basename(schemaPath)}). Raw ajv errors:\n${JSON.stringify(validate.errors, null, 2)}`,
      )
    }
  } catch (error) {
    errors.push(`JSON Schema validation failed (schema: ${path.basename(schemaPath)}). ${error.message}`)
  }

  const sarMusicDisabled =
    data.BgMusicUrl === '' &&
    (process.env.VIBECODING_SAR_GAME === 'true' ||
      fs.statSync(path.resolve(projectRoot, '../sar_game'), { throwIfNoEntry: false })?.isDirectory())

  if (!sarMusicDisabled && data.BgMusicUrl !== undefined) {
    validateHttpsUrl(data.BgMusicUrl, 'BgMusicUrl', errors)
  }

  if (cardRenderMode !== 1) {
    validateHttpsUrl(data.CardBackgroundUrl, 'CardBackgroundUrl', errors)
    if (typeof data.PrimaryColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(data.PrimaryColor)) {
      errors.push('PrimaryColor must be a #RRGGBB value for background validation.')
    }
  }

  if (errors.length > 0) {
    reportAndExit(errors)
  }

  return { skipped: false }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd()
  validateFeedCardStatic(root)
  console.log('Feed card static validations passed (pure Node, offline)!')
}
