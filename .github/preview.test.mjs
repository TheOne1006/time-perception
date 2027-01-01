import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { MARKER, managed, preview, snapshot, stage } from './preview.mjs'

function makeSandbox(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.mkdirSync(path.join(root, 'src'), { recursive: true })
  fs.writeFileSync(path.join(root, 'src/file'), Buffer.from('base'))
  return { root, base: { 'src/file': Buffer.from('base') } }
}

describe('Douyin sandbox preview sync protection', () => {
  it('只同步运行时业务文件，包含 shared 目录并排除文档、测试与配置目录', () => {
    const files = snapshot('HEAD')
    assert.ok(files.has('opencard/src/pages/index/index.tsx'))
    assert.ok(files.has('src/pages/index/index.tsx'))
    assert.ok(files.has('shared/time-perception/use-game-controller.ts'))
    for (const name of ['.agents', '.github', '.dycard', 'README.md', 'docs', '.scratch', 'tests']) {
      assert.equal(managed(name), false)
    }
    assert.throws(() => managed('src/../../secret'), /Unsafe path/)
  })

  it('无变更时跳过写入，检测到人工改动时拒绝覆盖', t => {
    const { root, base } = makeSandbox(t)
    assert.equal(stage(root, base, base, 'a'), false)
    assert.equal(fs.existsSync(path.join(root, MARKER)), false)

    fs.writeFileSync(path.join(root, 'src/file'), 'manual')
    assert.throws(
      () => stage(root, base, { 'src/file': Buffer.from('new') }, 'b'),
      /Sandbox changed outside CI/,
    )
    assert.equal(fs.readFileSync(path.join(root, 'src/file'), 'utf8'), 'manual')
  })

  it('切换 PR 正常更新文件并识别依赖变更，后续人工修改仍受保护', t => {
    const { root, base } = makeSandbox(t)
    assert.equal(stage(root, base, { 'package.json': Buffer.from('{}') }, 'a'), true)
    assert.equal(fs.existsSync(path.join(root, 'src/file')), false)

    assert.equal(stage(root, base, { 'src/new': Buffer.from('pr2') }, 'b'), true)
    assert.equal(fs.existsSync(path.join(root, 'package.json')), false)

    fs.writeFileSync(path.join(root, 'src/new'), 'edited')
    assert.throws(() => stage(root, base, base, 'c'), /Sandbox changed outside CI/)
  })

  it('兼容旧版 Python preview.py 生成的 github-preview.json 摘要并平滑升级为 Node 摘要', t => {
    const { root, base } = makeSandbox(t)
    const prevPrContent = Buffer.from('from-python-pr')
    fs.writeFileSync(path.join(root, 'src/file'), prevPrContent)
    // Python json.dumps({'src/file': sha256('from-python-pr')}, sort_keys=True) has spaces after ':' and ','
    const crypto = process.getBuiltinModule('node:crypto')
    const fileHash = crypto.createHash('sha256').update(prevPrContent).digest('hex')
    const pythonJson = `{"src/file": "${fileHash}"}`
    const pythonDigest = crypto.createHash('sha256').update(pythonJson).digest('hex')
    fs.writeFileSync(path.join(root, MARKER), JSON.stringify({ revision: 'oldpy', digest: pythonDigest }) + '\n')

    assert.equal(stage(root, base, { 'src/file': Buffer.from('next-node-pr') }, 'newnode'), false)
    assert.equal(fs.readFileSync(path.join(root, 'src/file'), 'utf8'), 'next-node-pr')
  })

  it('检测到符号链接时直接拒绝同步', t => {
    const { root, base } = makeSandbox(t)
    fs.symlinkSync('/tmp', path.join(root, 'src/link'))
    assert.throws(() => stage(root, base, base, 'b'), /Unexpected symbolic link/)
  })

  it('推送不完整时中止后续预览出码', t => {
    const { root, base } = makeSandbox(t)
    const status = { conflicts: [], pendingCommit: false, unsynced: { changed: ['src/file'] } }
    const calls = []
    const responses = [{ projectId: 'id' }, status, {}, status]
    const fakeCli = (_cwd, ...args) => {
      calls.push(args[0])
      return responses.shift()
    }
    assert.throws(
      () =>
        preview('id', 'base', 'head', path.join(root, 'qr.png'), {
          snapshot: () => base,
          stage: () => false,
          cli: fakeCli,
        }),
      /Incomplete/,
    )
    assert.deepEqual(calls, ['pull', 'status', 'push', 'status'])
  })
})
