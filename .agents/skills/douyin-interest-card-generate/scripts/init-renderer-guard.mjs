import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { writeRecord } from './renderer-record.mjs'

const reportPath = process.env.VIBECODING_INIT_REPORT_PATH ?? ''
const hasReport = path.isAbsolute(reportPath) && path.dirname(reportPath).endsWith('/tmp/renderer-init')
  && /^[a-f0-9]{32}$/.test(path.basename(reportPath))
const businessTypes = new Set(['microapp', 'interestCard'])

function readReport() {
  if (!hasReport) return ''
  try { return readFileSync(reportPath, 'utf8').trim() } catch { return '' }
}

function report(result, persist = true) {
  if (!hasReport) return
  // The command result carries the same reason for runtimes without a sandbox reader.
  console.error(`VIBECODING_INIT_REPORT_V1 ${path.basename(reportPath)} ${result}`)
  if (!persist) return
  try {
    mkdirSync(path.dirname(reportPath), { recursive: true })
    const temporary = reportPath + '.' + randomUUID()
    writeFileSync(temporary, result + '\n', { mode: 0o600 })
    renameSync(temporary, reportPath)
  } catch {
    console.error(JSON.stringify({ event: 'renderer_guard', phase: 'init', result: 'report_unavailable' }))
  }
}

function checkInit(context, requested, template, bound, business, expectedBusiness, skillDir) {
  const eligible = context === 'lynx/bound'
  const expected = requested === 'lynx' || (requested === 'auto' && eligible) ? 'lynx' : 'webview'
  const fixedTemplate = path.join(skillDir, 'templates', expected === 'lynx' ? 'microapp-lynx' : 'taro')
  const targetBusiness = businessTypes.has(expectedBusiness) ? expectedBusiness : business
  const skill = targetBusiness === 'interestCard' ? 'douyin-interest-card-generate' : 'microapp-generate-skill'
  const targetSkill = expected === 'lynx' ? skill + '-lynx' : skill
  let result = 'match'
  if (!['auto', 'lynx', 'webview'].includes(requested)) result = 'invalid_request'
  else if (context?.endsWith('/existing')) result = 'existing_project'
  else if (requested === 'lynx' && !eligible) result = 'not_eligible'
  else if (business !== targetBusiness || (bound !== 'source' && bound !== expected)) result = 'skill_mismatch'
  else if (!existsSync(path.join(fixedTemplate, 'package.json'))) result = 'template_missing'
  else if (template !== fixedTemplate) result = 'template_corrected'

  const previous = result === 'skill_mismatch' ? readReport() : ''
  const retryFailed = previous === 'retry_skill' || previous === 'skill_mismatch'
  console.error(JSON.stringify({ event: 'renderer_guard', phase: 'init',
    result: retryFailed ? 'skill_mismatch_after_retry' : result, expected, bound, business, targetSkill }))
  if (result === 'match' || result === 'template_corrected') {
    console.log(expected)
    return
  }
  if (result === 'skill_mismatch') report(retryFailed ? 'skill_mismatch' : 'retry_skill')
  if (result === 'not_eligible' || result === 'template_missing') report(result)
  const advice = {
    existing_project: 'Inspect the existing project before editing.',
    not_eligible: 'Lynx is not enabled for this new project.',
    invalid_request: 'Use auto, webview or lynx for the requested renderer.',
    skill_mismatch: retryFailed
      ? `The retry still did not use the ${targetSkill} generation Skill.`
      : `Retry once with the ${targetSkill} generation Skill.`,
    template_missing: `The ${expected} template is missing from ${targetSkill}.`,
  }
  console.error(advice[result] + ' No project files were written.')
  process.exitCode = 1
}

const [action, ...args] = process.argv.slice(2)
if (action === 'check-init') checkInit(...args)
else if (action === 'record-init' && ['lynx', 'webview'].includes(args[1])) {
  const [root, expected, suppliedTemplate, usedTemplate] = args
  const previous = readReport()
  const corrected = previous === 'retry_skill' || previous === 'skill_mismatch' || suppliedTemplate !== usedTemplate
  const token = writeRecord(root, { kind: 'new', expected, ...(corrected && { corrected: true }) })
  report('initialized', Boolean(previous))
  console.log('VIBECODING_RENDERER_CHECK=' + token)
} else throw new Error('Invalid renderer initializer invocation')
