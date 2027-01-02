import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DASH_LED_ALPHA,
  HIDDEN_DASH_TEXT,
  LED_ACTIVE_COLOR,
  LED_ALERT_COLOR,
  LED_GHOST_TEXT,
  LED_OFF_COLOR,
  PRIMARY_AMBER,
  PRIMARY_BUTTON_COLORS,
  PRIMARY_PRESS_OFFSET,
  adjustTargetSeconds,
  cancelModeSwitch,
  closeRules,
  computeLayout,
  computeLedDisplayState,
  createInitialState,
  createPanelRenderer,
  getDisplaySpec,
  getScreenWindowLayout,
  openRules,
  pressPrimary,
  selectMode,
  selectRulesMode,
  setTargetSeconds,
  tick,
  type Canvas2DLike,
  type PanelCanvas,
} from '../shared'

function createMockCanvas(width: number, height: number) {
  let fillRectCalls = 0
  let fillCalls = 0
  let fillTextCalls = 0
  const fills: string[] = []
  const bgFills: string[] = []
  const texts: string[] = []
  const rects: Array<{ fillStyle: string; x: number; y: number; w: number; h: number }> = []

  const ctx: Canvas2DLike = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    scale() {},
    translate() {},
    transform() {},
    clearRect() {},
    fillRect(x, y, w, h) {
      fillRectCalls += 1
      bgFills.push(this.fillStyle)
      rects.push({ fillStyle: this.fillStyle, x, y, w, h })
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {
      fillCalls += 1
      fills.push(this.fillStyle)
    },
    strokeText() {},
    fillText(text) {
      fillTextCalls += 1
      texts.push(text)
    },
  }
  const canvas: PanelCanvas = {
    width,
    height,
    node: {
      width: 0,
      height: 0,
      getContext(type: '2d') {
        return type === '2d' ? ctx : null
      },
    },
  }
  return {
    canvas,
    ctx,
    fills,
    bgFills,
    texts,
    rects,
    clearLogs() {
      fills.length = 0
      bgFills.length = 0
      texts.length = 0
      rects.length = 0
    },
    stats: () => ({ fillRectCalls, fillCalls, fillTextCalls }),
  }
}

describe('Canvas 2D 外壳脏区重绘与 DSEG7 数字窗契约', () => {
  it('小卡（343×300）和大卡（370×442）热区与数字窗均在 0%–100% 范围内', () => {
    for (const [w, h] of [
      [343, 300],
      [370, 442],
    ]) {
      const { canvas } = createMockCanvas(w, h)
      const renderer = createPanelRenderer(canvas)
      const idle = createInitialState('card')
      const idleZones = renderer.getHitZones(idle)
      assert.equal(idleZones.length, 11)
      for (const zone of idleZones) {
        const left = parseFloat(zone.style.left)
        const widthPct = parseFloat(zone.style.width)
        const top = parseFloat(zone.style.top)
        const heightPct = parseFloat(zone.style.height)
        assert.ok(left >= 0 && left + widthPct <= 100.1, `水平越界: ${zone.id}`)
        assert.ok(top >= 0 && top + heightPct <= 100.1, `纵向越界: ${zone.id}`)
      }

      const win = getScreenWindowLayout(renderer.box, w, h)
      const winLeft = parseFloat(win.style.left)
      const winWidth = parseFloat(win.style.width)
      const winTop = parseFloat(win.style.top)
      const winHeight = parseFloat(win.style.height)
      assert.ok(winLeft > 0 && winLeft + winWidth < 100)
      assert.ok(winTop > 0 && winTop + winHeight < 100)
      assert.ok(win.fontSize >= 14)
      assert.ok(win.hundredsWidth > 0 && win.digitsWidth > win.hundredsWidth)

      const running = pressPrimary(idle, 0)
      assert.deepEqual(
        renderer.getHitZones(running).map(z => z.id),
        ['mode-challenge', 'mode-bomb', 'mode-rules', 'primary'],
      )

      const prompting = selectMode(running, 'bomb')
      assert.deepEqual(
        renderer.getHitZones(prompting).map(z => z.id),
        ['modal-cancel', 'modal-confirm'],
      )

      const rulesOpen = openRules(running)
      assert.deepEqual(
        renderer.getHitZones(rulesOpen).map(z => z.id),
        ['rules-tab-challenge', 'rules-tab-bomb', 'rules-close'],
      )
    }
  })

  it('个人页作品卡面只提供点按热区，落地页额外支持横滑调秒', () => {
    const { canvas } = createMockCanvas(343, 436)
    const renderer = createPanelRenderer(canvas)
    const card = renderer.getHitZones(createInitialState('card'))
    const landing = renderer.getHitZones(createInitialState('landing'))
    assert.ok(card.every(zone => zone.action.type !== 'dial'))
    assert.equal(landing.filter(zone => zone.action.type === 'dial').length, 1)
    assert.deepEqual(landing.filter(zone => zone.action.type !== 'dial'), card)
  })

  it('读数变化、3 秒隐藏切换与切模式弹窗开关均实现 0 Canvas 重绘', () => {
    const { canvas, stats } = createMockCanvas(343, 436)
    const renderer = createPanelRenderer(canvas)

    const idle = createInitialState('card')
    assert.equal(renderer.render(idle), 'full')

    const beforeSame = stats()
    assert.equal(renderer.render(selectMode(idle, 'challenge')), 'none')
    assert.equal(renderer.render(setTargetSeconds(idle, idle.targetSeconds)), 'none')
    assert.deepEqual(stats(), beforeSame)

    const run = pressPrimary(idle, 1000)
    assert.equal(renderer.render(run), 'partial')

    // 实时读数推进（00.01 -> 00.02 -> 3000ms 隐藏）Canvas 零重绘
    const beforeTicks = stats()
    const t1 = tick(run, 1010)
    const t2 = tick(t1, 1020)
    const tHide = tick(t2, 4000)
    assert.equal(renderer.render(t1), 'none')
    assert.equal(renderer.render(t2), 'none')
    assert.equal(renderer.render(tHide), 'none')
    assert.equal(renderer.render(tick(tHide, 7000)), 'none')
    assert.deepEqual(stats(), beforeTicks)

    // 切模式弹窗由 DOM 覆盖层渲染，打开和取消均不触发 Canvas 重绘
    const prompting = selectMode(tHide, 'bomb')
    assert.equal(renderer.render(prompting), 'none')
    assert.equal(renderer.setPrimaryPressed(true), 'none')
    const canceled = cancelModeSwitch(prompting)
    assert.equal(renderer.render(canceled), 'none')
    assert.deepEqual(stats(), beforeTicks)

    // 规则弹层同样由 DOM 覆盖层渲染，打开、切签和关闭均实现 0 Canvas 重绘
    const rulesOpen = openRules(canceled)
    assert.equal(renderer.render(rulesOpen), 'none')
    assert.equal(renderer.setPrimaryPressed(true), 'none')
    const rulesTab = selectRulesMode(rulesOpen, 'bomb')
    assert.equal(renderer.render(rulesTab), 'none')
    const rulesClosed = closeRules(rulesTab)
    assert.equal(renderer.render(rulesClosed), 'none')
    assert.deepEqual(stats(), beforeTicks)

    // 目标不同时同步更新刻度与预设。相同时仅重绘模式拨片。
    assert.equal(renderer.render(idle), 'partial')
    const bombIdle = selectMode(adjustTargetSeconds(idle, 0), 'bomb')
    const beforeBombMode = stats()
    assert.equal(renderer.render(bombIdle), 'partial')
    assert.ok(stats().fillRectCalls > beforeBombMode.fillRectCalls)
    const sameTarget = setTargetSeconds(idle, bombIdle.targetSeconds)
    const beforeSameTarget = stats()
    assert.equal(renderer.render(sameTarget), 'partial')
    assert.equal(stats().fillRectCalls, beforeSameTarget.fillRectCalls)
    renderer.render(bombIdle)
    const bombRun = pressPrimary(bombIdle, 1000)
    assert.equal(renderer.render(bombRun), 'partial')
    const beforeBombTick = stats()
    assert.equal(renderer.render(tick(bombRun, 5000)), 'none')
    assert.deepEqual(stats(), beforeBombTick)
  })

  it('DSEG7 数字窗状态映射：底影、窄百位 1、横线交叉淡入淡出、灭屏与爆炸均无 Hack', () => {
    const idle = createInitialState('landing')

    // 99 秒 -> 百位暗，4 位 99.00，底影 88.88
    const led99 = computeLedDisplayState(getDisplaySpec(setTargetSeconds(idle, 99)))
    assert.equal(led99.hundredsOn, false)
    assert.equal(led99.hundredsColor, LED_OFF_COLOR)
    assert.equal(led99.ghostText, LED_GHOST_TEXT)
    assert.equal(led99.digitsText, '99.00')
    assert.equal(led99.digitsOpacity, 1)
    assert.equal(led99.dashOpacity, 0)

    // 100 秒 / 120 秒 -> 独立窄百位点亮，4 位保持固定宽度 00.00 / 20.00
    const led120 = computeLedDisplayState(getDisplaySpec(setTargetSeconds(idle, 120)))
    assert.equal(led120.hundredsOn, true)
    assert.equal(led120.hundredsColor, LED_ACTIVE_COLOR)
    assert.equal(led120.digitsText, '20.00')

    // 最后 305ms 过渡（fading=true, alpha=0.4）：数字渐隐、横线层渐显
    const fading = computeLedDisplayState(getDisplaySpec(pressPrimary(idle, 0)), 0.4, true)
    assert.equal(fading.digitsOpacity, 0.4)
    assert.ok(Math.abs(fading.dashOpacity - 0.6 * DASH_LED_ALPHA) < 1e-9)

    // 灭屏（alpha=0, fading=false）：前景透明度 0，自然露出暗蓝 88.88 底影
    const blackout = computeLedDisplayState(getDisplaySpec(idle), 0, false)
    assert.equal(blackout.digitsOpacity, 0)
    assert.equal(blackout.dashOpacity, 0)
    assert.equal(blackout.ghostText, '88.88')

    // 隐藏态：仅展示静态 '--.--' 横线层
    const hidden = computeLedDisplayState({ kind: 'dash', text: HIDDEN_DASH_TEXT })
    assert.equal(hidden.digitsText, '')
    assert.equal(hidden.digitsOpacity, 0)
    assert.equal(hidden.dashText, '--.--')
    assert.equal(hidden.dashOpacity, DASH_LED_ALPHA)

    // 爆炸态：警戒红 00.00
    const exploded = computeLedDisplayState({ kind: 'exploded', text: '00.00' })
    assert.equal(exploded.digitsColor, LED_ALERT_COLOR)
    assert.equal(exploded.digitsText, '00.00')
    assert.equal(exploded.hundredsOn, false)
  })

  it('调秒刻度每格 1 秒连续向左平移，10 → 11 → 12 秒无反向跳动', () => {
    const { canvas, rects, clearLogs } = createMockCanvas(370, 442)
    const renderer = createPanelRenderer(canvas)

    const majorXs = (seconds: number) => {
      clearLogs()
      renderer.render(setTargetSeconds(createInitialState('landing'), seconds))
      const dialTicks = rects.filter(r => r.fillStyle === '#00f2f5' && r.w === 6)
      const maxH = Math.max(...dialTicks.map(r => r.h))
      return dialTicks.filter(r => Math.abs(r.h - maxH) < 0.01).map(r => r.x)
    }

    const xs10 = majorXs(10)
    const xs11 = majorXs(11)
    const xs12 = majorXs(12)
    assert.ok(xs10.includes(372), '10 秒时长刻度应位于中心 372')
    assert.ok(xs11.includes(346.5), '11 秒时原 10 秒长刻度应左移 1 格至 346.5')
    assert.ok(xs12.includes(321), '12 秒时原 10 秒长刻度应再左移 1 格至 321')
  })

  it('归零局部绘制时间到和再来一次，闪烁期间不重画外壳', () => {
    const { canvas, fills, texts, clearLogs } = createMockCanvas(370, 442)
    const renderer = createPanelRenderer(canvas)
    const running = pressPrimary(selectMode(createInitialState('card'), 'bomb'), 1000)
    renderer.render(running)
    clearLogs()
    const exploded = tick(running, 11000)
    assert.equal(renderer.render(exploded), 'partial')
    assert.ok(!fills.includes('#8da9cf'))
    assert.ok(texts.includes('💥 BOOM!'))
    assert.ok(texts.includes('时间到'))
    assert.ok(texts.includes('再来一次'))
    clearLogs()
    for (let ms = 0; ms <= 2500; ms += 250) {
      assert.equal(renderer.render(tick(exploded, 11000 + ms)), 'none')
    }
    assert.equal(fills.length, 0)
  })

  it('运行与暂停态中央区仅渲染极简单行状态文案与矢量图标，不含教学副标题', () => {
    const { canvas, texts, clearLogs } = createMockCanvas(370, 442)
    const renderer = createPanelRenderer(canvas)
    const bannedSubtitles = [
      '凭感觉点击「停止」',
      '随时点「暂停」交接给下一位',
      '请交给下一位点击「继续」',
      '时间炸弹运行中',
      '已暂停交接',
    ]

    const challengeRun = pressPrimary(setTargetSeconds(createInitialState('card'), 15), 1000)
    renderer.render(challengeRun)
    assert.ok(texts.includes('目标 15 秒'))
    assert.ok(texts.includes('计时中'))
    for (const s of bannedSubtitles) assert.ok(!texts.includes(s), `不应出现旧文案: ${s}`)

    clearLogs()
    const bombIdle = selectMode(createInitialState('card'), 'bomb')
    const bombRun = pressPrimary(bombIdle, 1000)
    renderer.render(bombRun)
    assert.ok(texts.includes('计时中'))
    for (const s of bannedSubtitles) assert.ok(!texts.includes(s), `不应出现旧文案: ${s}`)

    clearLogs()
    const bombPaused = pressPrimary(bombRun, 4000)
    renderer.render(bombPaused)
    assert.ok(texts.includes('已暂停'))
    for (const s of bannedSubtitles) assert.ok(!texts.includes(s), `不应出现旧文案: ${s}`)
  })

  it('主操作键按语义变色，且 setPrimaryPressed 仅重绘主按钮脏区', () => {
    const { canvas, fills, texts, stats, clearLogs } = createMockCanvas(370, 442)
    const renderer = createPanelRenderer(canvas)

    const idle = createInitialState('card')
    renderer.render(idle)
    assert.ok(fills.includes(PRIMARY_BUTTON_COLORS['开始'].background))
    assert.equal(PRIMARY_PRESS_OFFSET, 5)

    clearLogs()
    const beforePress = stats()
    assert.equal(renderer.setPrimaryPressed(true), 'partial')
    assert.equal(renderer.setPrimaryPressed(true), 'none')
    assert.equal(stats().fillRectCalls, beforePress.fillRectCalls)
    assert.deepEqual(texts, ['开始'])

    assert.equal(renderer.setPrimaryPressed(false), 'partial')
    assert.equal(renderer.setPrimaryPressed(false), 'none')

    clearLogs()
    const bombRun = pressPrimary(selectMode(idle, 'bomb'), 1000)
    renderer.render(bombRun)
    assert.ok(fills.includes(PRIMARY_AMBER))

    clearLogs()
    const bombPaused = pressPrimary(bombRun, 3000)
    renderer.render(bombPaused)
    assert.ok(fills.includes(PRIMARY_BUTTON_COLORS['继续'].background))

    clearLogs()
    const exploded = tick(pressPrimary(bombPaused, 5000), 15000)
    renderer.render(exploded)
    assert.ok(fills.includes(PRIMARY_BUTTON_COLORS['再来一次'].background))
  })
})

it('弹窗切入时只复位落地页已按下的主键，取消后可再次按下', () => {
  const { canvas } = createMockCanvas(340, 430)
  const renderer = createPanelRenderer(canvas)
  const running = pressPrimary(createInitialState('landing'), 0)
  renderer.render(running)
  assert.equal(renderer.setPrimaryPressed(true), 'partial')
  const prompt = selectMode(running, 'bomb')
  assert.equal(renderer.render(prompt), 'partial')
  assert.equal(renderer.render(cancelModeSwitch(prompt)), 'none')
  assert.equal(renderer.setPrimaryPressed(true), 'partial')
})

it('窄卡上按取整后的真实尺寸为单位留足空间', () => {
  for (const width of [90, 130, 210, 290, 317]) {
    const win = getScreenWindowLayout(computeLayout(width, 266), width, 266)
    const occupied = win.hundredsWidth + win.digitsWidth + win.unitMarginLeft + win.unitFontSize
    assert.ok(occupied <= width * parseFloat(win.style.width) / 100 * 0.9)
  }
})

it('卡面点击立即换热区，50ms 换字换色，130ms 回弹，160ms 归位，仅画主键', t => {
  t.mock.timers.enable()
  const { canvas, ctx, texts, fills, clearLogs } = createMockCanvas(343, 300)
  const renderer = createPanelRenderer(canvas)
  const idle = selectMode(createInitialState('card'), 'bomb')
  renderer.render(idle)
  const run = pressPrimary(idle, Date.now())
  renderer.render(run, Date.now())
  assert.equal(renderer.getHitZones(run).find(z => z.id === 'primary')?.label, '暂停')
  assert.equal(texts.includes('暂停'), false)
  clearLogs()
  const ys: number[] = []
  ctx.translate = (x, y) => { if (x === 375 && y !== 0) ys.push(y) }
  t.mock.timers.tick(49)
  assert.equal(texts.at(-1), '开始')
  t.mock.timers.tick(1)
  assert.equal(texts.at(-1), '暂停')
  const bottom = ys.at(-1)!
  t.mock.timers.tick(80)
  const peak = ys.at(-1)!
  t.mock.timers.tick(30)
  const rest = ys.at(-1)!
  assert.ok(peak < rest && rest < bottom)
  assert.ok(fills.includes(PRIMARY_AMBER))
  assert.ok(!fills.includes('#8da9cf'))
  assert.ok(texts.every(label => label === '开始' || label === '暂停'))
  assert.ok(texts.length <= 7)
  clearLogs()
  t.mock.timers.tick(5000)
  assert.deepEqual(texts, [])
})

it('连点中断前次回弹，弹窗、爆炸和销毁均阻止旧画面回写', t => {
  t.mock.timers.enable()
  const { canvas, texts, clearLogs } = createMockCanvas(370, 442)
  const renderer = createPanelRenderer(canvas)
  const idle = selectMode(createInitialState('card'), 'bomb')
  renderer.render(idle)
  const click = (state: typeof idle) => {
    const next = pressPrimary(state, Date.now())
    renderer.render(next, Date.now())
    return next
  }
  const running = click(idle)
  t.mock.timers.tick(30)
  const paused = click(running)
  clearLogs()
  t.mock.timers.tick(50)
  assert.equal(texts.at(-1), '继续')
  assert.ok(!texts.includes('暂停'))
  const prompt = selectMode(paused, 'challenge')
  renderer.render(prompt)
  clearLogs()
  t.mock.timers.tick(200)
  assert.deepEqual(texts, [])
  renderer.render(cancelModeSwitch(prompt))
  const resumed = click(paused)
  renderer.render(tick(resumed, Date.now() + 10000))
  assert.equal(texts.at(-1), '再来一次')
  clearLogs()
  t.mock.timers.tick(200)
  assert.deepEqual(texts, [])
  click(tick(resumed, Date.now() + 10000))
  renderer.dispose()
  clearLogs()
  t.mock.timers.tick(200)
  assert.deepEqual(texts, [])
})

it('落地页按住时不循环，松开换字后直接回弹，取消或滑出不执行操作', t => {
  t.mock.timers.enable()
  const { canvas, texts, clearLogs } = createMockCanvas(370, 442)
  const renderer = createPanelRenderer(canvas)
  const idle = createInitialState('landing')
  renderer.render(idle)
  renderer.setPrimaryPressed(true)
  t.mock.timers.tick(50)
  clearLogs()
  t.mock.timers.tick(800)
  assert.deepEqual(texts, [])
  renderer.releasePrimary()
  const run = pressPrimary(idle, Date.now())
  renderer.render(run, Date.now())
  assert.deepEqual(texts, ['计时中', '目标 8 秒', '停止'])
  t.mock.timers.tick(110)
  clearLogs()
  t.mock.timers.tick(50)
  assert.deepEqual(texts, [])
  renderer.setPrimaryPressed(true)
  renderer.releasePrimary()
  t.mock.timers.tick(200)
  assert.equal(texts.at(-1), '停止')
  renderer.setPrimaryPressed(true)
  renderer.setPrimaryPressed(false)
  clearLogs()
  t.mock.timers.tick(200)
  assert.deepEqual(texts, [])
})
