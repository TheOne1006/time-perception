import assert from 'node:assert/strict'
import { it, type TestContext } from 'node:test'
import { act, createElement } from 'react'
import { type Surface } from '../shared'
import { useGameController } from '../shared/use-game-controller'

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

function mountController(
  t: TestContext,
  surface: Surface = 'landing',
  options?: Parameters<typeof useGameController>[1],
) {
  const container = document.createElement('view')
  let game: ReturnType<typeof useGameController>
  let renderCount = 0
  function Panel() {
    renderCount += 1
    game = useGameController(surface, options)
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
  return Object.assign(() => game, {
    getRenderCount: () => renderCount,
  })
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

it('计时挑战前 3 秒旁路推送实时读数与两次柔闪，满 3000ms 精准提交一次隐藏态', t => {
  t.mock.timers.enable()
  const liveSamples: Array<{ ms: number; alpha: number }> = []
  const game = mountController(t, 'landing', {
    onLiveReadout(displayMs, alpha) {
      liveSamples.push({ ms: displayMs, alpha })
    },
  })
  act(() => game().handleAction({ type: 'primary' }))
  const rendersAfterStart = game.getRenderCount()

  // 逐帧推进至 2970ms（90 * 33ms），覆盖两次回亮与横线过渡
  for (let i = 0; i < 90; i++) {
    act(() => t.mock.timers.tick(33))
  }
  act(() => t.mock.timers.tick(2999 - 90 * 33))

  for (const center of [1510, 2475]) {
    assert.ok(liveSamples.some(s => Math.abs(s.ms - center) < 40 && s.alpha < 0.65))
    assert.ok(liveSamples.some(s => s.ms > center + 145 && s.ms < center + 220 && s.alpha === 1))
  }
  assert.ok(liveSamples.some(s => s.ms > 2800 && s.alpha < 0.5))
  assert.equal(game.getRenderCount(), rendersAfterStart, '前 3 秒实时读数与柔闪不应触发 React 重渲染')
  assert.equal(game().state.isReadoutHidden, false)

  act(() => t.mock.timers.tick(1))
  assert.equal(game().state.isReadoutHidden, true)
  assert.equal(game().state.phase, 'running')
  assert.equal(game.getRenderCount(), rendersAfterStart + 1, '仅在 3000ms 隐藏瞬间提交一次 React 状态')
  const afterHide = liveSamples.length
  act(() => t.mock.timers.tick(30000))
  assert.equal(liveSamples.length, afterHide)
})

it('时间炸弹运行中打开切模式确认框不暂停后台计时，到期自动关窗爆炸', t => {
  t.mock.timers.enable()
  const game = mountController(t, 'card')
  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  act(() => game().handleAction({ type: 'primary' }))
  act(() => t.mock.timers.tick(4000))

  // 打开确认弹窗，后台定时器不中断
  act(() => game().handleAction({ type: 'mode', mode: 'challenge' }))
  assert.equal(game().state.pendingSwitchMode, 'challenge')
  assert.equal(game().state.phase, 'running')

  // 继续推进剩余 6000ms，炸弹爆炸并自动关闭弹窗
  act(() => t.mock.timers.tick(6000))
  assert.equal(game().state.phase, 'exploded')
  assert.equal(game().state.pendingSwitchMode, null)
})

it('计时挑战运行中切模式确认与取消动作均正确流转', t => {
  t.mock.timers.enable()
  const game = mountController(t, 'card')
  act(() => game().handleAction({ type: 'preset', seconds: 20 }))
  act(() => game().handleAction({ type: 'primary' }))
  act(() => t.mock.timers.tick(500))

  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  assert.equal(game().state.pendingSwitchMode, 'bomb')

  act(() => game().handleAction({ type: 'cancel-mode-switch' }))
  assert.equal(game().state.pendingSwitchMode, null)
  assert.equal(game().state.phase, 'running')

  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  act(() => game().handleAction({ type: 'confirm-mode-switch' }))
  assert.equal(game().state.mode, 'bomb')
  assert.equal(game().state.phase, 'idle')
  assert.equal(game().state.targetSeconds, 10)
  assert.equal(game().state.pendingSwitchMode, null)
})

it('落地页斜滑起手后再横移也不调秒，松手后可重新横滑', t => {
  const game = mountController(t)
  const start = { clientX: 100, clientY: 100 }
  act(() => game().handleDialTouchStart(start))
  act(() => game().handleDialTouchMove({ clientX: 106, clientY: 106 }))
  act(() => game().handleDialTouchMove({ clientX: 136, clientY: 108 }))
  assert.equal(game().state.targetSeconds, 8)

  act(() => game().handleDialTouchEnd())
  act(() => game().handleDialTouchStart(start))
  act(() => game().handleDialTouchMove({ clientX: 124, clientY: 116 }))
  assert.equal(game().state.targetSeconds, 10)
})

it('横滑调秒后转为斜滑，保留最后调到的目标时长', t => {
  const game = mountController(t)
  act(() => game().handleDialTouchStart({ clientX: 100, clientY: 100 }))
  act(() => game().handleDialTouchMove({ clientX: 124, clientY: 100 }))
  assert.equal(game().state.targetSeconds, 10)
  act(() => game().handleDialTouchMove({ clientX: 124, clientY: 124 }))
  assert.equal(game().state.targetSeconds, 10)
})

for (const surface of ['card', 'landing'] as const) {
  for (const timerFirst of [true, false]) {
    it(`${surface} 时间炸弹归零与暂停同批触发（${timerFirst ? '到点先执行' : '暂停先执行'}）不会跳过出局态，点击再来一次可回到待机`, t => {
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

      act(() => game().handleAction({ type: 'primary' }))
      assert.equal(game().state.phase, 'idle')
    })
  }
}

for (const type of ['confirm-mode-switch', 'cancel-mode-switch'] as const) {
  it(`时间炸弹到期后先收到 ${type} 也会立即爆炸，不能抢在定时器前改变结果`, t => {
    t.mock.timers.enable()
    let now = 1000
    t.mock.method(Date, 'now', () => now)
    const game = mountController(t, 'card')
    act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
    act(() => game().handleAction({ type: 'primary' }))
    act(() => game().handleAction({ type: 'mode', mode: 'challenge' }))
    now = 11000
    act(() => game().handleAction({ type }))
    assert.equal(game().state.phase, 'exploded')
    assert.equal(game().state.mode, 'bomb')
    assert.equal(game().state.pendingSwitchMode, null)
  })
}

it('页面重新显示时清除另一模式修改过的时长，即使计时挑战仍为默认值', t => {
  const game = mountController(t)
  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  act(() => game().handleAction({ type: 'preset', seconds: 60 }))
  act(() => game().handleAction({ type: 'mode', mode: 'challenge' }))
  assert.equal(game().state.targetSeconds, 8)
  act(() => game().resetToInitial())
  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  assert.equal(game().state.targetSeconds, 10)
})

it('落地页按住暂停跨过爆炸，松手不触发再来一次', t => {
  t.mock.timers.enable()
  const game = mountController(t)
  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  act(() => game().handleAction({ type: 'primary' }))
  act(() => t.mock.timers.tick(9950))
  game().beginPrimaryTouch()
  act(() => t.mock.timers.tick(50))
  assert.equal(game().state.phase, 'exploded')
  act(() => game().handleAction({ type: 'primary', expectedPhase: 'exploded' }))
  assert.equal(game().state.phase, 'exploded')
  game().beginPrimaryTouch()
  act(() => game().handleAction({ type: 'primary' }))
  assert.equal(game().state.phase, 'idle')
})

for (const surface of ['card', 'landing'] as const) {
  it(`${surface} 主键回弹期间可在 30ms 停表，计时依据两次点击`, t => {
    t.mock.timers.enable()
    const game = mountController(t, surface)
    act(() => game().handleAction({ type: 'primary' }))
    const start = game().primaryClickAt.current!
    assert.equal(game().state.startedAtMs, start)
    act(() => t.mock.timers.tick(30))
    act(() => game().handleAction({ type: 'primary' }))
    assert.equal(game().state.result?.actualCents, 3)
    assert.equal(game().primaryClickAt.current, start + 30)
  })
}

it('规则弹层运行中不暂停后台计时，炸弹归零自动关窗并爆炸', t => {
  t.mock.timers.enable()
  const game = mountController(t, 'card')
  act(() => game().handleAction({ type: 'mode', mode: 'bomb' }))
  act(() => game().handleAction({ type: 'primary' }))
  act(() => t.mock.timers.tick(3000))
  act(() => game().handleAction({ type: 'open-rules' }))
  assert.equal(game().state.rulesModalMode, 'bomb')
  act(() => game().handleAction({ type: 'rules-mode', mode: 'challenge' }))
  assert.equal(game().state.rulesModalMode, 'challenge')
  assert.equal(game().state.mode, 'bomb')
  assert.equal(game().state.phase, 'running')
  act(() => t.mock.timers.tick(7000))
  assert.equal(game().state.phase, 'exploded')
  assert.equal(game().state.rulesModalMode, null)
})
