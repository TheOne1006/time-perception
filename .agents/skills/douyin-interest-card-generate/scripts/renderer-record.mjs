import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

// Also shipped as a standalone script in each generation Skill before npm install.
const directory = root => path.join(root, '.vibecoding/renderer-checks')
export function writeRecord(root, data) {
  const token = randomUUID()
  mkdirSync(directory(root), { recursive: true })
  writeFileSync(path.join(directory(root), token + '.json'), JSON.stringify(data), { flag: 'wx', mode: 0o600 })
  noteRendererCheck(root, token)
  return token
}

function replaceJson(root, name, data) {
  const temporary = path.join(directory(root), randomUUID() + '.tmp')
  writeFileSync(temporary, JSON.stringify(data), { mode: 0o600 })
  renameSync(temporary, path.join(directory(root), name))
}
export function skillVerdict(root, token) {
  if (!isToken(token)) return null
  try { return JSON.parse(readFileSync(path.join(directory(root), token + '.skill.json'), 'utf8')) }
  catch (error) { if (error.code === 'ENOENT') return null; throw error }
}

// The staged launcher supplies its own bound renderer. The caller supplies only the record.
export function checkBoundSkill(root, token, renderer) {
  const { expected } = readRecord(root, token)
  const previous = skillVerdict(root, token)
  const match = expected === renderer
  const result = match ? 'match' : 'mismatch'
  replaceJson(root, token + '.skill.json', { at: Date.now(), result, recovered: match && (previous?.result === 'mismatch' || previous?.recovered === true) })
  console.error(JSON.stringify({ event: 'renderer_guard', phase: 'before_edit', result: 'renderer_skill_' + result, expected, actual: renderer }))
  if (!match) throw new Error(`Switch to the ${expected} generation Skill and retry with the same token before editing.`)
}

// Best-effort evidence that this turn requested a check, including pre-edit failures.
export function noteRendererCheck(root, token = null) {
  try {
    mkdirSync(directory(root), { recursive: true })
    replaceJson(root, 'latest.json', { at: Date.now(), token })
  } catch {}
}
export function turnRendererCheck(root, since, until) {
  if (!(since > 0)) return null
  try {
    const marker = JSON.parse(readFileSync(path.join(directory(root), 'latest.json'), 'utf8'))
    if (!Number.isFinite(marker.at) || marker.at < since || marker.at > until) return null
    if (marker.token === null) return marker
    if (!isToken(marker.token)) return null
    const skill = skillVerdict(root, marker.token)
    if (skill?.at >= marker.at && skill.at <= until && skill.result === 'mismatch') marker.skill = 'renderer_skill_mismatch'
    return marker
  } catch {}
  return null
}

const isToken = token => typeof token === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(token)
export function readRecord(root, token) {
  if (!isToken(token)) throw new Error('Invalid renderer record token')
  return JSON.parse(readFileSync(path.join(directory(root), token + '.json'), 'utf8'))
}
