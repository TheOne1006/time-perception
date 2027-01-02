import assert from 'node:assert/strict'
import { it, type TestContext } from 'node:test'
import { act, createElement, type ReactNode } from 'react'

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

function replaceModule(t: TestContext, id: string, exports: unknown) {
  const path = require.resolve(id)
  const original = require.cache[path]
  require.cache[path] = { exports, loaded: true } as NodeModule
  t.after(() => {
    if (original) require.cache[path] = original
    else delete require.cache[path]
  })
}

function clearModule(t: TestContext, id: string) {
  const path = require.resolve(id)
  const original = require.cache[path]
  delete require.cache[path]
  t.after(() => {
    if (original) require.cache[path] = original
    else delete require.cache[path]
  })
}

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

it('useCustomNavLayout 在尺寸未变化时不触发无效重渲染，变化时才更新', t => {
  const container = document.createElement('view')
  let ready!: () => void
  let show!: () => void
  let statusBarHeight = 20

  const taroMock = {
    getSystemInfoSync: () => ({ statusBarHeight, windowWidth: 375 }),
    getMenuButtonBoundingClientRect: () => ({ width: 0, height: 0, top: 0, bottom: 0, left: 0 }),
    useReady: (cb: () => void) => { ready = cb },
    useDidShow: (cb: () => void) => { show = cb },
  }
  replaceModule(t, '@tarojs/taro', { ...taroMock, default: taroMock })
  clearModule(t, '../src/lib/custom-nav-layout')
  clearModule(t, '../src/hooks/use-custom-nav-layout')

  const { useCustomNavLayout } = require('../src/hooks/use-custom-nav-layout')
  let renders = 0
  let latestTop = -1

  function Probe() {
    renders++
    latestTop = useCustomNavLayout().paddingTop
    return createElement('view', null, String(latestTop))
  }

  act(() => { render(createElement(Probe), container) })
  t.after(() => { act(() => { unmountComponentAtNode(container) }) })
  assert.equal(renders, 1)
  assert.equal(latestTop, 64)

  act(() => { ready(); show() })
  assert.equal(renders, 1, '导航栏尺寸未变时不应触发重渲染')

  statusBarHeight = 44
  act(() => { show() })
  assert.equal(renders, 2)
  assert.equal(latestTop, 88)
})

it('落地页通过共用 GameStage 挂载触摸与点击热区，隐藏时单次清理渲染器并重置', t => {
  t.mock.timers.enable()
  const container = document.createElement('view')
  const readyCbs: Array<() => void> = []
  const showCbs: Array<() => void> = []
  const hideCbs: Array<() => void> = []
  const ready = () => { for (const cb of [...readyCbs]) cb() }
  const show = () => { for (const cb of [...showCbs]) cb() }
  const hide = () => { for (const cb of [...hideCbs]) cb() }

  const ctx = new Proxy({}, { get: () => () => {} })
  const node = { getContext: () => ctx }
  const taroMock = {
    getSystemInfoSync: () => ({ statusBarHeight: 0, windowWidth: 375 }),
    getMenuButtonBoundingClientRect: () => ({ width: 0, height: 0, top: 0, bottom: 0, left: 0 }),
    createSelectorQuery: () => ({
      select: () => ({ fields: () => {} }),
      exec: (cb: (info: unknown[]) => void) => cb([{ node, width: 320, height: 370 }]),
    }),
    useReady: (cb: () => void) => { readyCbs.push(cb) },
    useDidShow: (cb: () => void) => { showCbs.push(cb) },
    useDidHide: (cb: () => void) => { hideCbs.push(cb) },
  }

  const views = new Map<string, Record<string, unknown>>()
  function View(props: { ariaLabel?: string; className?: string; children?: ReactNode }) {
    if (props.ariaLabel) views.set(props.ariaLabel, props)
    return createElement('view', null, props.children)
  }
  function Text({ children }: { children?: ReactNode }) {
    return createElement('text', null, children)
  }

  replaceModule(t, '@tarojs/taro', { ...taroMock, default: taroMock })
  replaceModule(t, '@tarojs/components', { View, Text, Canvas: 'canvas' })
  clearModule(t, '../src/lib/custom-nav-layout')
  clearModule(t, '../src/hooks/use-custom-nav-layout')
  clearModule(t, '../src/components/custom-nav-space')
  clearModule(t, '../shared/GameStage')
  clearModule(t, '../src/pages/index/index')

  const Landing = withoutCSS(() => require('../src/pages/index/index').default)
  act(() => { render(createElement(Landing), container) })
  t.after(() => { act(() => { unmountComponentAtNode(container) }) })

  act(() => { ready(); show() })

  const primary = views.get('开始')
  const dial = views.get('滑动调秒')
  const rules = views.get('玩法规则')
  assert.ok(primary && typeof primary.onClick === 'function' && typeof primary.onTouchStart === 'function')
  assert.ok(dial && typeof dial.onTouchStart === 'function' && typeof dial.onTouchMove === 'function')
  assert.ok(rules && typeof rules.onClick === 'function' && rules.onTouchStart === undefined)

  act(() => { (primary.onClick as () => void)() })
  assert.ok(views.has('停止'))

  views.clear()
  act(() => { hide() })
  assert.equal(views.has('停止'), false)
  assert.equal(views.has('开始'), false)
})
