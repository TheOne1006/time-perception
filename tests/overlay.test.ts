import assert from 'node:assert/strict'
import { it, type TestContext } from 'node:test'
import { createRequire } from 'node:module'
import { act, createElement, useRef, type ReactNode } from 'react'
import { computeLayout, createInitialState, pressPrimary, setTargetSeconds, type Surface } from '../shared'
import type { LedScreenHandle } from '../shared/LedScreenOverlay'
import { useGameController } from '../shared/use-game-controller'

// 与控制器用例一样挂载到 Taro。Node 没有浏览器组件和 CSS 加载器，记录实际提交给 Text 的字形。
Object.assign(globalThis, {
  ENABLE_INNER_HTML: false, ENABLE_CLONE_NODE: false, ENABLE_CONTAINS: false,
  ENABLE_SIZE_APIS: false, ENABLE_TEMPLATE_CONTENT: false, ENABLE_MUTATION_OBSERVER: false,
})
const { render, unmountComponentAtNode } = require('@tarojs/react')
const { document } = require('@tarojs/runtime')
const painted: string[] = []
function Text({ children, ...props }: { children: ReactNode }) {
  painted.push(String(children))
  return createElement('text', props, children)
}
const components = require.resolve('@tarojs/components')
const savedComponents = require.cache[components]
function withoutCSS<T>(load: () => T): T {
  const previous = require.extensions['.css']
  require.extensions['.css'] = () => {}
  try {
    return load()
  } finally {
    if (previous) require.extensions['.css'] = previous
    else delete require.extensions['.css']
  }
}

const { LedScreenOverlay, RulesModal, SwitchModeModal, BombFeedback } = withoutCSS(() => {
  require.cache[components] = { exports: { View: 'view', Text }, loaded: true } as NodeModule
  try {
    return {
      BombFeedback: require('../shared/BombFeedback').BombFeedback,
      LedScreenOverlay: require('../shared/LedScreenOverlay').LedScreenOverlay,
      RulesModal: require('../shared/RulesModal').RulesModal,
      SwitchModeModal: require('../shared/SwitchModeModal').SwitchModeModal,
    }
  } finally {
    if (savedComponents) require.cache[components] = savedComponents
    else delete require.cache[components]
  }
})

const layout = { width: 290, height: 266, box: computeLayout(290, 266) }

function mount(t: TestContext, surface: Surface) {
  t.mock.timers.enable()
  const container = document.createElement('view')
  let game: ReturnType<typeof useGameController>
  let led: LedScreenHandle | null = null
  let samples = 0
  function Panel() {
    const ref = useRef<LedScreenHandle>(null)
    game = useGameController(surface, {
      onLiveReadout(ms, alpha) {
        samples++
        led = ref.current
        led?.updateLiveReadout(ms, alpha)
      },
    })
    return createElement('view', null,
      createElement(LedScreenOverlay, { ...layout, state: game.state, ref }),
      game.state.pendingSwitchMode && createElement(SwitchModeModal, {
        box: layout.box, width: layout.width, targetMode: game.state.pendingSwitchMode,
      }),
      game.state.rulesModalMode && createElement(RulesModal, {
        box: layout.box, width: layout.width, activeMode: game.state.rulesModalMode,
      }))
  }
  act(() => { render(createElement(Panel), container) })
  let mounted = true
  function unmount() {
    if (mounted) act(() => { unmountComponentAtNode(container) })
    mounted = false
  }
  t.after(unmount)
  const action = (event: Parameters<typeof game.handleAction>[0]) => act(() => game.handleAction(event))
  action({ type: 'primary' })
  painted.length = 0
  return {
    action, unmount,
    reset: () => act(() => game.resetToInitial()),
    update: (ms: number) => act(() => led!.updateLiveReadout(ms)),
    advance: (ms: number) => act(() => t.mock.timers.tick(ms)),
    text: () => container.textContent as string,
    samples: () => samples,
  }
}

it('真实数字窗 00.01 → 00.02 只更新末位，进位只更新变化的两位', t => {
  const panel = mount(t, 'card')
  panel.update(10)
  assert.deepEqual(painted.splice(0), ['1'])
  panel.update(20)
  assert.deepEqual(painted.splice(0), ['2'])
  panel.update(100)
  assert.deepEqual(painted.splice(0), ['1', '0'])
})

for (const surface of ['card', 'landing'] as const) {
  it(`${surface} 遮罩暂停样本，取消后立即恢复真实时间，跨越隐藏时刻不回闪`, t => {
    const panel = mount(t, surface)
    panel.advance(330)
    panel.action({ type: 'mode', mode: 'bomb' })
    assert.match(panel.text(), /切换到时间炸弹/)
    const before = panel.samples()
    panel.advance(1000)
    assert.equal(panel.samples(), before)
    panel.action({ type: 'cancel-mode-switch' })
    assert.equal(panel.samples(), before + 1)
    assert.match(panel.text(), /01.*33秒/)
    panel.action({ type: 'mode', mode: 'bomb' })
    panel.advance(1800)
    panel.action({ type: 'cancel-mode-switch' })
    assert.match(panel.text(), /--\.--/)
    assert.doesNotMatch(panel.text(), /确认切换/)
    assert.equal(panel.samples(), before + 1)
  })

  it(`${surface} 规则弹层展示两模式三行规则、暂停实时采样且关闭后按真实时间恢复`, t => {
    const panel = mount(t, surface)
    panel.advance(420)
    panel.action({ type: 'open-rules' })
    assert.match(panel.text(), /设好目标秒数点「开始」，读数随后隐藏/)
    assert.match(panel.text(), /在心里默数，觉得时间到了就点「停止」/)
    assert.match(panel.text(), /停得越接近目标秒数，评价越高/)
    const before = panel.samples()
    panel.advance(600)
    assert.equal(panel.samples(), before)
    panel.action({ type: 'rules-mode', mode: 'bomb' })
    assert.match(panel.text(), /多人轮流玩，设好总时长点「开始」/)
    assert.match(panel.text(), /默数一会儿点「暂停」，传给下一位点「继续」/)
    assert.match(panel.text(), /剩余时间全程隐藏，在谁手里爆炸谁就输/)
    assert.equal(panel.samples(), before)
    panel.action({ type: 'close-rules' })
    assert.doesNotMatch(panel.text(), /知道了/)
    assert.equal(panel.samples(), before + 1)
    assert.match(panel.text(), /01.*02秒/)
  })
}

for (const event of ['stop', 'reset', 'confirm', 'unmount']) {
  it(`柔闪中 ${event} 后不残留刷新或延迟闪烁`, t => {
    const panel = mount(t, 'landing')
    panel.advance(1510)
    if (event === 'stop') panel.action({ type: 'primary' })
    if (event === 'reset') panel.reset()
    if (event === 'confirm') {
      panel.action({ type: 'mode', mode: 'bomb' })
      panel.action({ type: 'confirm-mode-switch' })
    }
    if (event === 'unmount') panel.unmount()
    const before = panel.samples()
    painted.length = 0
    panel.advance(5000)
    assert.equal(panel.samples(), before)
    assert.deepEqual(painted, [])
  })
}

it('同尺寸下卡面 05.00 与落地页 105.00 只有窄百位亮灭，数字及单位不移位', t => {
  const container = document.createElement('view')
  t.after(() => { act(() => { unmountComponentAtNode(container) }) })
  function show(surface: Surface, seconds: number) {
    const state = setTargetSeconds(createInitialState(surface), seconds)
    act(() => { render(createElement(LedScreenOverlay, { ...layout, state }), container) })
    const geometry: string[] = []
    function collect(node: Element) {
      if (node.nodeType !== 1) return
      const style = (node as HTMLElement).style
      geometry.push([style.left, style.width, style.fontSize, style.marginLeft].join('/'))
      node.childNodes.forEach(child => collect(child as Element))
    }
    collect(container)
    return geometry
  }
  const initial = show('card', 5)
  assert.ok(initial.some(row => row.includes('px')))
  painted.length = 0
  assert.deepEqual(show('landing', 105), initial)
  assert.deepEqual(painted.splice(0), ['1'])
  assert.deepEqual(show('card', 5), initial)
  assert.deepEqual(painted, ['1'])
})

it('超时结算显示完整整数及小数，重置后不残留额外高位', t => {
  const container = document.createElement('view')
  const running = pressPrimary(createInitialState('landing'), 0)
  t.after(() => { act(() => { unmountComponentAtNode(container) }) })
  for (const [elapsed, expected] of [[199995, '200.00'], [205340, '205.34'], [1000000, '1000.00']] as const) {
    const state = pressPrimary(running, elapsed)
    act(() => { render(createElement(LedScreenOverlay, { ...layout, state }), container) })
    assert.ok(container.textContent.includes(expected.split('.')[0]))
    assert.ok(container.textContent.endsWith(expected.slice(-3) + '秒'))
  }
  act(() => { render(createElement(LedScreenOverlay, { ...layout, state: createInitialState('landing') }), container) })
  assert.doesNotMatch(container.textContent, /1000/)
})

it('卡面在安全区暂不可用时关闭热区，恢复后面板与入口等宽，确认框拦截跳转', t => {
  t.mock.timers.enable()
  const container = document.createElement('view')
  const entry = require.resolve('../opencard/src/pages/index/index')
  const cardRequire = createRequire(entry)
  // 作品卡与落地页各有一份 React，挂载测试共用同一份渲染器。
  function replace(id: string, exports: unknown) {
    const path = cardRequire.resolve(id)
    const original = require.cache[path]
    require.cache[path] = { exports, loaded: true } as NodeModule
    t.after(() => {
      if (original) require.cache[path] = original
      else delete require.cache[path]
    })
  }
  replace('react', require('react'))
  Object.assign(globalThis, { React: require('react') })
  t.after(() => { Reflect.deleteProperty(globalThis, 'React') })
  let show: () => void, ready: () => void, hide: () => void
  let updateArea: (area: unknown) => void
  let setTaro: (taro: unknown) => void
  let jumps = 0
  replace('@tarojs/taro', {
    useCardTaro: (cb: typeof setTaro) => { setTaro = cb },
    useReady: (cb: typeof ready) => { ready = cb },
    useDidShow: (cb: typeof show) => { show = cb },
    useDidHide: (cb: typeof hide) => { hide = cb },
  })
  replace('@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard', {
    useCardSafeArea: (cb: typeof updateArea) => { updateArea = cb },
    navigateToMiniProgram: async () => { jumps++ },
  })
  const views = new Map<string, { onClick?: () => void; style?: { width?: string } }>()
  function View(props: { className: string; ariaLabel?: string; children: ReactNode }) {
    views.set(props.ariaLabel ?? props.className, props)
    return createElement('view', null, props.children)
  }
  replace('@tarojs/components', { View, Text, Canvas: 'canvas' })
  const Card = withoutCSS(() => require(entry).default)
  const panelWidth = () => views.get('widget-body widget-adaptive')?.style?.width
  let measuredWidth: number | undefined
  let located = true
  let bodyHeight = 266
  let canvasHeight = 266
  const node = { getContext: () => new Proxy({}, { get: () => () => {} }) }
  const taro = {
    createSelectorQuery: () => ({
      select: () => ({ fields: () => {} }),
      exec: (cb: (info: unknown[]) => void) => cb([
        { left: located ? 16 : undefined, top: located ? 140 : undefined, width: 343, height: bodyHeight + 34 },
        { node, width: measuredWidth ?? parseFloat(panelWidth() ?? '341'), height: canvasHeight },
        { height: bodyHeight },
      ]),
    }),
  }
  act(() => { render(createElement(Card), container) })
  t.after(() => { act(() => { unmountComponentAtNode(container) }) })
  act(() => { setTaro(taro); ready(); show() })
  const open = () => views.get('进入完整表盘')?.onClick
  assert.equal(open(), undefined)
  assert.ok(!views.has('开始'))
  const area = {
    width: 375, source: 'fallback', safeArea: { left: 20, right: 355 },
    avoidAreas: [{ type: 'actionBar', left: 315, top: 422, right: 375, bottom: 812 }],
  }
  located = false
  act(() => updateArea(area))
  assert.equal(panelWidth(), '302px')
  assert.equal(open(), undefined, '缺坐标时只能临时排版')
  assert.ok(!views.has('开始'))
  located = true
  act(() => t.mock.timers.tick(300))
  assert.equal(panelWidth(), '287px')
  assert.equal(views.get('entry-row')?.style?.width, panelWidth())
  assert.ok(views.get('开始')?.onClick)
  views.clear()
  act(() => updateArea(null))
  assert.equal(open(), undefined)
  assert.ok(!views.has('开始'))
  // 宿主已报告无遮挡，画布还在上一帧的临时宽度。
  measuredWidth = 302
  act(() => updateArea({ ...area, source: 'host', avoidAreas: [] }))
  assert.equal(panelWidth(), '335px')
  assert.equal(views.get('entry-row')?.style?.width, panelWidth())
  assert.equal(open(), undefined, '画布尺寸未稳定时不能跳转')
  assert.ok(!views.has('开始'), '旧画布不能恢复游戏热区')
  measuredWidth = undefined
  act(() => t.mock.timers.tick(300))
  assert.ok(open())
  assert.ok(views.get('开始')?.onClick)
  views.clear()
  bodyHeight = 408
  act(() => updateArea({ ...area, height: 940, source: 'host', avoidAreas: [] }))
  assert.equal(open(), undefined, '宽度正确但画布高度仍旧时不能跳转')
  assert.ok(!views.has('开始'))
  canvasHeight = bodyHeight
  act(() => t.mock.timers.tick(300))
  assert.ok(open())
  act(() => views.get('开始')!.onClick!())
  act(() => views.get('玩法规则')!.onClick!())
  assert.equal(open(), undefined, '规则弹层开启时拦截底部跳转入口')
  act(() => views.get('知道了')!.onClick!())
  assert.ok(open())
  act(() => views.get('时间炸弹')!.onClick!())
  assert.equal(open(), undefined)
  act(() => views.get('继续当前')!.onClick!())
  act(() => open()!())
  assert.equal(jumps, 1)
  act(() => hide())
  painted.length = 0
  act(() => t.mock.timers.tick(5000))
  assert.deepEqual(painted, [])
  assert.equal(open(), undefined)
})

it('爆炸仅闪五次、只响一次，闪烁不触发父组件刷新且中断会释放音频', t => {
  t.mock.timers.enable()
  const container = document.createElement('view')
  const player = { src: '', volume: 0, obeyMuteSwitch: false, play: t.mock.fn(), destroy: t.mock.fn() }
  const host = { createInnerAudioContext: t.mock.fn(() => player) }
  let renders = 0
  function Panel({ exploded }: { exploded: boolean }) {
    renders++
    return createElement(BombFeedback, { host, exploded })
  }
  const mount = (exploded: boolean) => act(() => {
    render(createElement(Panel, { exploded }), container)
  })
  const remove = () => act(() => { unmountComponentAtNode(container) })
  mount(false)
  assert.equal(player.play.mock.callCount(), 0)
  mount(true)
  assert.equal(player.play.mock.callCount(), 1)
  assert.equal(player.obeyMuteSwitch, true)
  assert.equal(host.createInnerAudioContext.mock.callCount(), 1)
  for (let i = 0; i < 5; i++) {
    assert.equal(Number(container.firstChild.style.opacity), 0.35)
    act(() => t.mock.timers.tick(250))
    assert.equal(Number(container.firstChild.style.opacity), 0)
    act(() => t.mock.timers.tick(250))
  }
  assert.equal(Number(container.firstChild.style.opacity), 0)
  assert.equal(renders, 2)
  assert.equal(player.play.mock.callCount(), 1)
  remove()
  mount(true)
  remove()
  act(() => t.mock.timers.tick(3000))
  assert.equal(container.firstChild, null)
  assert.equal(player.destroy.mock.callCount(), 2)
  assert.equal(player.play.mock.callCount(), 2)
})

it('音效不可用时仍闪红，结束后不再安排闪烁', t => {
  t.mock.timers.enable()
  const container = document.createElement('view')
  const host = { createInnerAudioContext() { throw new Error('unavailable') } }
  act(() => { render(createElement(BombFeedback, { host, exploded: true }), container) })
  assert.equal(Number(container.firstChild.style.opacity), 0.35)
  for (let i = 0; i < 11; i++) act(() => t.mock.timers.tick(250))
  assert.equal(Number(container.firstChild.style.opacity), 0)
  act(() => { unmountComponentAtNode(container) })
})
