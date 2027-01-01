import assert from 'node:assert/strict'
import { it, type TestContext } from 'node:test'
import { act, createElement } from 'react'
import { BOMB_EXPLOSION_FLASH_MS, type Surface } from '../../shared/time-perception'
import { useGameController } from '../../shared/time-perception/use-game-controller'

// Node 没有 Taro 编译器注入的 DOM 功能开关。用项目自带的渲染器挂载真实控制器。
Object.assign(globalThis, {
  ENABLE_INNER_HTML: false,
  ENABLE_CLONE_NODE: false,
  ENABLE_CONTAINS: false,
  ENABLE_SIZE_APIS: false,
  ENABLE_TEMPLATE_CONTENT: false,
  ENABLE_MUTATION_OBSERVER: false,
})
const { render, unmountComponentAtNode } = require('@tarojs/react')
const { document } = require('@tarojs/runtime')

function mountController(t: TestContext, surface: Surface = 'landing') {
  const container = document.createElement('view')
  let game: ReturnType<typeof useGameController>
  function Panel() {
    game = useGameController(surface)
    return null
  }
  act(() => {
    render(createElement(Panel), container)
  })
  t.after(() => {
    act(() => {
      unmountComponentAtNode(container)
    })
  })
  return () => game
}

it('时间炸弹提前 1 毫秒唤醒时，剩余时间归零后仍会自动爆炸', t => {
  t.mock.timers.enable()
  let nowMs = 1000
  t.mock.method(Date, 'now', () => nowMs)
  const game = mountController(t, 'card')
  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  act(() => game().handleAction({ type: 'primary' }))

  nowMs = 10999
  act(() => t.mock.timers.tick(10000))
  assert.equal(game().state.phase, 'running')
  nowMs = 11000
  act(() => t.mock.timers.tick(1))
  assert.equal(game().state.phase, 'exploded')
})

it('时间炸弹交接暂停时不会爆炸，继续后只等剩余时间', t => {
  t.mock.timers.enable()
  const game = mountController(t)
  const press = () => act(() => game().handleAction({ type: 'primary' }))
  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  press()
  act(() => t.mock.timers.tick(3500))
  press()
  act(() => t.mock.timers.tick(20000))
  assert.equal(game().state.phase, 'paused')
  press()
  act(() => t.mock.timers.tick(6499))
  assert.equal(game().state.phase, 'running')
  act(() => t.mock.timers.tick(1))
  assert.equal(game().state.phase, 'exploded')
})

it('计时挑战从点击开始算满 3000 毫秒就隐藏读数，无需等下一帧', t => {
  t.mock.timers.enable()
  const game = mountController(t)
  act(() => game().handleAction({ type: 'primary' }))

  act(() => t.mock.timers.tick(2999))
  assert.ok(game().state.displayMs > 0)
  assert.equal(game().state.isReadoutHidden, false)
  act(() => t.mock.timers.tick(1))
  assert.equal(game().state.isReadoutHidden, true)
  assert.equal(game().state.phase, 'running')
})

it('落地页斜滑起手后再横移也不调秒，松手后可重新横滑', t => {
  const game = mountController(t)
  const start = { clientX: 100, clientY: 100 }
  act(() => game().handleDialTouchStart(start))
  act(() => game().handleDialTouchMove({ clientX: 106, clientY: 106 }))
  act(() => game().handleDialTouchMove({ clientX: 136, clientY: 108 }))
  assert.equal(game().state.targetSeconds, 10)

  act(() => game().handleDialTouchEnd())
  act(() => game().handleDialTouchStart(start))
  act(() => game().handleDialTouchMove({ clientX: 124, clientY: 116 }))
  assert.equal(game().state.targetSeconds, 12)
})

it('横滑调秒后转为斜滑，保留最后调到的目标时长', t => {
  const game = mountController(t)
  act(() => game().handleDialTouchStart({ clientX: 100, clientY: 100 }))
  act(() => game().handleDialTouchMove({ clientX: 124, clientY: 100 }))
  assert.equal(game().state.targetSeconds, 12)
  act(() => game().handleDialTouchMove({ clientX: 124, clientY: 124 }))
  assert.equal(game().state.targetSeconds, 12)
})

for (const surface of ['card', 'landing'] as const) {
  for (const timerFirst of [true, false]) {
    it(`${surface} 时间炸弹归零与暂停同批触发（${timerFirst ? '到点先执行' : '暂停先执行'}）不会跳过出局态，闪红后可正常重置`, t => {
      t.mock.timers.enable()
      let nowMs = 1000
      t.mock.method(Date, 'now', () => nowMs)
      const game = mountController(t, surface)
      act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
      act(() => game().handleAction({ type: 'primary' }))
      assert.equal(game().state.phase, 'running')

      nowMs = 11000
      act(() => {
        if (timerFirst) t.mock.timers.tick(10000)
        game().handleAction({ type: 'primary' })
        if (!timerFirst) t.mock.timers.tick(10000)
      })
      assert.equal(game().state.phase, 'exploded')
      assert.equal(game().state.isExplosionFlashing, true)

      nowMs = 11000 + BOMB_EXPLOSION_FLASH_MS
      act(() => t.mock.timers.tick(BOMB_EXPLOSION_FLASH_MS))
      assert.equal(game().state.phase, 'exploded')
      assert.equal(game().state.isExplosionFlashing, false)

      act(() => game().handleAction({ type: 'primary' }))
      assert.equal(game().state.phase, 'idle')
    })
  }
}
