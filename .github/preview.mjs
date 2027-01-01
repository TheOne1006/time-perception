// Sync a tested Git tree to one Douyin sandbox without executing PR code.
import crypto from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOTS = new Set([
  'src',
  'opencard',
  'shared',
  'config',
  'feed',
  'types',
  'patches',
  'scripts',
  'server',
  'closed-domain-server',
  'babel.config.js',
  'eslint.config.mjs',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'postcss.config.mjs',
  'project.config.json',
  'project.tt.json',
  'tsconfig.json',
  'turbo.json',
])

export const MARKER = 'github-preview.json'

const REQUIRED_FILES = ['package.json', 'opencard/package.json', 'feed/feed-card.json']
const DEP_FILES = new Set(['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'])
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export function managed(name) {
  if (!name || path.posix.isAbsolute(name) || path.win32.isAbsolute(name)) {
    throw new Error('Unsafe path')
  }
  const parts = name.split('/')
  if (parts.some(p => p === '' || p === '.' || p === '..')) {
    throw new Error('Unsafe path')
  }
  return ROOTS.has(parts[0])
}

export function snapshot(revision) {
  // Read blobs directly. No PR checkout, Git filters, install hooks or build scripts.
  const out = execFileSync('git', ['ls-tree', '-rz', revision, '--', ...[...ROOTS].sort()], {
    maxBuffer: 64 * 1024 * 1024,
  })
  const files = new Map()
  let start = 0
  while (start < out.length) {
    const end = out.indexOf(0, start)
    if (end === -1) break
    const entry = out.subarray(start, end)
    start = end + 1
    const tab = entry.indexOf(9)
    if (tab === -1) continue
    const [mode, kind, oid] = entry.subarray(0, tab).toString('utf8').split(' ')
    const name = entry.subarray(tab + 1).toString('utf8')
    if (!managed(name) || kind !== 'blob' || (mode !== '100644' && mode !== '100755')) {
      throw new Error('Only regular project files can be synchronized')
    }
    const parts = name.split('/')
    if (parts.some(p => p === '.git' || p === '.dycard' || p === 'node_modules' || p.startsWith('.env'))) {
      throw new Error('Private or generated files are not allowed')
    }
    files.set(name, execFileSync('git', ['cat-file', 'blob', oid], { maxBuffer: 64 * 1024 * 1024 }))
  }
  for (const req of REQUIRED_FILES) {
    if (!files.has(req)) throw new Error('Incomplete project')
  }
  return files
}

function sortedHashes(files) {
  const entries = files instanceof Map ? [...files.entries()] : Object.entries(files)
  const sorted = {}
  for (const key of entries.map(([k]) => k).sort()) {
    const value = files instanceof Map ? files.get(key) : files[key]
    sorted[key] = crypto.createHash('sha256').update(value).digest('hex')
  }
  return sorted
}

export function fingerprint(files) {
  return crypto.createHash('sha256').update(JSON.stringify(sortedHashes(files))).digest('hex')
}

function legacyPythonFingerprint(files) {
  const sorted = sortedHashes(files)
  const escapeAscii = str =>
    JSON.stringify(str).replace(/[\u0080-\uffff]/g, ch => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`)
  const pairs = Object.keys(sorted).map(k => `${escapeAscii(k)}: ${escapeAscii(sorted[k])}`)
  return crypto.createHash('sha256').update(`{${pairs.join(', ')}}`).digest('hex')
}

function mapsEqual(a, b) {
  if (a.size !== b.size) return false
  for (const [k, v] of a) {
    const other = b.get(k)
    if (!other || !Buffer.from(v).equals(Buffer.from(other))) return false
  }
  return true
}

function toBufferMap(obj) {
  if (obj instanceof Map) {
    return new Map([...obj.entries()].map(([k, v]) => [k, Buffer.from(v)]))
  }
  return new Map(Object.entries(obj).map(([k, v]) => [k, Buffer.from(v)]))
}

function walkAndCheckSymlinks(dir, rootDir, collected) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    const stat = fs.lstatSync(full)
    if (stat.isSymbolicLink()) {
      throw new Error('Unexpected symbolic link')
    }
    if (stat.isDirectory()) {
      walkAndCheckSymlinks(full, rootDir, collected)
    } else if (stat.isFile()) {
      const rel = path.relative(rootDir, full).split(path.sep).join('/')
      if (managed(rel)) {
        collected.set(rel, fs.readFileSync(full))
      }
    }
  }
}

export function stage(root, baseInput, targetInput, revision) {
  // Only operate inside the fresh CLI pull. Protect manual edits between runs.
  const base = toBufferMap(baseInput)
  const target = toBufferMap(targetInput)
  const current = new Map()
  walkAndCheckSymlinks(root, root, current)
  if (mapsEqual(current, target)) {
    return false
  }
  const markerPath = path.join(root, MARKER)
  if (!mapsEqual(current, base)) {
    if (!fs.existsSync(markerPath)) {
      throw new Error('Sandbox changed outside CI. Reconcile the changes before retrying.')
    }
    const markerData = JSON.parse(fs.readFileSync(markerPath, 'utf8'))
    if (markerData.digest !== fingerprint(current) && markerData.digest !== legacyPythonFingerprint(current)) {
      throw new Error('Sandbox changed outside CI. Reconcile the changes before retrying.')
    }
  }
  const allKeys = new Set([...current.keys(), ...target.keys()])
  const changed = new Set()
  for (const name of allKeys) {
    const a = current.get(name)
    const b = target.get(name)
    if (!a || !b || !a.equals(b)) changed.add(name)
  }
  for (const name of current.keys()) {
    if (!target.has(name)) {
      fs.unlinkSync(path.join(root, name))
    }
  }
  for (const name of changed) {
    if (target.has(name)) {
      const dest = path.join(root, name)
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.writeFileSync(dest, target.get(name))
    }
  }
  fs.writeFileSync(markerPath, JSON.stringify({ revision, digest: fingerprint(target) }) + '\n')
  for (const name of changed) {
    if (DEP_FILES.has(path.posix.basename(name)) || name.startsWith('patches/')) {
      return true
    }
  }
  return false
}

export function cli(root, ...args) {
  // CLI JSON can include login links, ids, and QR content. Never print raw output.
  const result = spawnSync('interest-card-cli', [...args, '--json'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 480_000,
    maxBuffer: 32 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (!result.stdout) {
    throw new Error(`${args[0]} returned no JSON`)
  }
  const reply = JSON.parse(result.stdout)
  if (!reply.ok || result.status !== 0) {
    let code = reply.error?.code ?? ''
    if (!/^[A-Z_0-9]+$/.test(code)) code = 'UNKNOWN'
    console.log(`${args[0]} failed (${code})`)
    if (args[0] === 'verify' && code === 'CARD_VERIFY_FAILED') {
      // Only include diagnostics inside the password-protected archive.
      const details = reply.error?.details ?? {}
      const log = `${details.stderr ?? ''}\n${details.stdout ?? ''}`
      fs.mkdirSync(path.join(root, '.dycard'), { recursive: true })
      fs.writeFileSync(path.join(root, '.dycard', 'verify.txt'), log)
      return null
    }
    throw new Error(`${args[0]} failed`)
  }
  return reply.data
}

export function preview(project, base, revision, qrPath, deps = {}) {
  const runSnapshot = deps.snapshot ?? snapshot
  const runStage = deps.stage ?? stage
  const runCli = deps.cli ?? cli

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dy-preview-'))
  try {
    const root = path.join(tmp, 'card')
    const info = runCli(tmp, 'pull', project, root, '--no-skills', '--caller-agent=github-actions')
    if (info.projectId !== project) {
      throw new Error('Wrong project')
    }
    const depsChanged = runStage(root, runSnapshot(base), runSnapshot(revision), revision)
    const status = runCli(root, 'status', '--offline')
    if (status.conflicts?.length) {
      throw new Error('Unresolved conflicts')
    }
    const hasUnsynced = Object.values(status.unsynced ?? {}).some(v => (Array.isArray(v) ? v.length > 0 : Boolean(v)))
    if (hasUnsynced || status.pendingCommit) {
      const pushed = runCli(root, 'push', '--message', `测试 ${revision.slice(0, 8)}`, '--caller-agent=github-actions')
      const after = runCli(root, 'status', '--offline')
      const afterUnsynced = Object.values(after.unsynced ?? {}).some(v =>
        Array.isArray(v) ? v.length > 0 : Boolean(v),
      )
      if (
        pushed?.commitError ||
        pushed?.tooLarge ||
        pushed?.pulled ||
        after.pendingCommit ||
        after.conflicts?.length ||
        afterUnsynced
      ) {
        throw new Error('Incomplete sandbox sync')
      }
    }
    if (depsChanged) {
      runCli(root, 'deps', 'install', '--no-sync')
    }
    const verified = runCli(root, 'verify', '--full') !== null
    if (!verified) {
      const verifyLog = path.join(root, '.dycard', 'verify.txt')
      const txtOut = qrPath.replace(/\.[^.]+$/, '.txt')
      fs.copyFileSync(verifyLog, txtOut)
    }
    runCli(root, 'preview', '--output', qrPath)
    if (!fs.existsSync(qrPath)) {
      throw new Error('Missing preview PNG')
    }
    const header = fs.readFileSync(qrPath).subarray(0, PNG_MAGIC.length)
    if (!header.equals(PNG_MAGIC)) {
      throw new Error('Missing preview PNG')
    }
    return verified
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const [project, base, revision, output] = process.argv.slice(2)
  if (!project || !base || !revision || !output || !/^card_[0-9]+_ext$/.test(project) || !/^[a-f0-9]{40}$/.test(revision)) {
    console.error('Invalid project or commit')
    process.exit(1)
  }
  const passed = preview(project, base, revision, path.resolve(output))
  console.log(`已生成测试预览码。完整校验${passed ? '通过' : '未通过'}`)
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `verified=${String(passed)}\n`)
  } else if (!passed) {
    process.exit(1)
  }
}
