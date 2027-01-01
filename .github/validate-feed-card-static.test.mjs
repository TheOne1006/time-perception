import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { validateFeedCardStatic } from './validate-feed-card-static.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function makeFixtureProject(t, mutate = () => {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'feed-static-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.mkdirSync(path.join(root, 'config'), { recursive: true })
  fs.mkdirSync(path.join(root, 'feed'), { recursive: true })
  fs.mkdirSync(path.join(root, 'opencard'), { recursive: true })

  const routing = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'config/card-routing.json'), 'utf8'))
  const feedCard = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'feed/feed-card.json'), 'utf8'))
  const schema = fs.readFileSync(path.join(REPO_ROOT, 'feed/custom-card-schema.json'), 'utf8')

  mutate({ routing, feedCard, root })

  fs.writeFileSync(path.join(root, 'config/card-routing.json'), JSON.stringify(routing, null, 2))
  fs.writeFileSync(path.join(root, 'feed/feed-card.json'), JSON.stringify(feedCard, null, 2))
  fs.writeFileSync(path.join(root, 'feed/custom-card-schema.json'), schema)
  return root
}

describe('Feed card pure-Node offline static validation', () => {
  it('在无 python3 且不发起外网请求的情况下通过本仓库配置校验', () => {
    const result = validateFeedCardStatic(REPO_ROOT, { cliRoot: REPO_ROOT })
    assert.equal(result.skipped, false)

    // Verify CLI entrypoint works even when PATH has no python3 binary at all
    const emptyBin = fs.mkdtempSync(path.join(os.tmpdir(), 'no-python-bin-'))
    try {
      const cliRun = spawnSync(
        process.execPath,
        [path.join(REPO_ROOT, '.github/validate-feed-card-static.mjs')],
        {
          cwd: REPO_ROOT,
          env: { ...process.env, PATH: emptyBin },
          encoding: 'utf8',
        },
      )
      assert.equal(cliRun.status, 0, cliRun.stderr || cliRun.stdout)
    } finally {
      fs.rmSync(emptyBin, { recursive: true, force: true })
    }
  })

  it('拦截非法 Button 文案与以斜杠开头的 PageIndex', t => {
    const badButtonRoot = makeFixtureProject(t, ({ feedCard }) => {
      feedCard.Button = '立即挑战 ♪'
    })
    assert.throws(
      () => validateFeedCardStatic(badButtonRoot, { cliRoot: REPO_ROOT }),
      /Button contains unsupported characters/,
    )

    const badPageRoot = makeFixtureProject(t, ({ feedCard }) => {
      feedCard.ContentInfoList[0].PageIndex = '/pages/index/index'
    })
    assert.throws(
      () => validateFeedCardStatic(badPageRoot, { cliRoot: REPO_ROOT }),
      /PageIndex must not start with "\/"/,
    )
  })

  it('静态拦截非 HTTPS 媒体地址与非法 PrimaryColor 十六进制色值', t => {
    const badBgmRoot = makeFixtureProject(t, ({ feedCard }) => {
      feedCard.BgMusicUrl = 'http://lf-aihub.douyinvod.com/a.mp3'
    })
    assert.throws(
      () => validateFeedCardStatic(badBgmRoot, { cliRoot: REPO_ROOT }),
      /BgMusicUrl/,
    )

    const badColorRoot = makeFixtureProject(t, ({ feedCard }) => {
      feedCard.PrimaryColor = '093534'
    })
    assert.throws(
      () => validateFeedCardStatic(badColorRoot, { cliRoot: REPO_ROOT }),
      /PrimaryColor must be a #RRGGBB value/,
    )
  })
})
