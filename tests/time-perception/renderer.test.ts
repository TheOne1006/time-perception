import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  PRIMARY_AMBER,
  PRIMARY_BUTTON_COLORS,
  PRIMARY_PRESS_OFFSET,
  adjustTargetSeconds,
  cancelModeSwitch,
  createInitialState,
  createPanelRenderer,
  pressPrimary,
  selectMode,
  setTargetSeconds,
  tick,
  type Canvas2DLike,
  type PanelCanvas,
} from '../../shared/time-perception'

function createMockCanvas(width: number, height: number) {
  let fillRectCalls = 0
  let fillCalls = 0
  let fillTextCalls = 0
  const fills: string[] = []
  const bgFills: string[] = []
  const texts: string[] = []
  const translates: Array<[number, number]> = []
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
    translate(x, y) {
      translates.push([x, y])
    },
    transform() {},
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
    fills,
    bgFills,
    texts,
    translates,
    rects,
    clearLogs() {
      fills.length = 0
      bgFills.length = 0
      texts.length = 0
      translates.length = 0
      rects.length = 0
    },
    stats: () => ({ fillRectCalls, fillCalls, fillTextCalls }),
  }
}

describe('Canvas 2D 渲染接缝与性能重绘契约', () => {
  it('小卡（343×300）和大卡（370×442）热区均在 0%–100% 范围内，非待机态保留模式拨片与主键，弹窗态仅保留取消/确认', () => {
    for (const [w, h] of [
      [343, 300],
      [370, 442],
    ]) {
      const { canvas } = createMockCanvas(w, h)
      const renderer = createPanelRenderer(canvas)
      const idle = createInitialState('card')
      const idleZones = renderer.getHitZones(idle)
      assert.equal(idleZones.length, 10)
      for (const zone of idleZones) {
        const left = parseFloat(zone.style.left)
        const widthPct = parseFloat(zone.style.width)
        const top = parseFloat(zone.style.top)
        const heightPct = parseFloat(zone.style.height)
        assert.ok(left >= 0 && left + widthPct <= 100.1, `水平越界: ${zone.id}`)
        assert.ok(top >= 0 && top + heightPct <= 100.1, `纵向越界: ${zone.id}`)
      }

      const running = pressPrimary(idle, 0)
      const runZones = renderer.getHitZones(running)
      assert.deepEqual(
        runZones.map(z => z.id),
        ['mode-challenge', 'mode-bomb', 'primary'],
      )

      const prompting = selectMode(running, 'bomb')
      const modalZones = renderer.getHitZones(prompting)
      assert.deepEqual(
        modalZones.map(z => z.id),
        ['modal-cancel', 'modal-confirm'],
      )
      for (const zone of modalZones) {
        const left = parseFloat(zone.style.left)
        const widthPct = parseFloat(zone.style.width)
        const top = parseFloat(zone.style.top)
        const heightPct = parseFloat(zone.style.height)
        assert.ok(left >= 0 && left + widthPct <= 100.1, `弹窗水平越界: ${zone.id}`)
        assert.ok(top >= 0 && top + heightPct <= 100.1, `弹窗纵向越界: ${zone.id}`)
      }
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

  it('同值重复操作返回 none（0 重绘），单数位变化仅按位 Diff 重绘 1 个槽位且不重绘外壳与「秒」字', () => {
    const { canvas, stats } = createMockCanvas(343, 436)
    const renderer = createPanelRenderer(canvas)

    const idle = createInitialState('card')
    assert.equal(renderer.render(idle), 'full')

    const beforeSame = stats()
    assert.equal(renderer.render(selectMode(idle, 'challenge')), 'none')
    assert.equal(renderer.render(setTargetSeconds(idle, 10)), 'none')
    assert.deepEqual(stats(), beforeSame)

    const run = pressPrimary(idle, 1000)
    assert.equal(renderer.render(run), 'partial')

    const t1 = tick(run, 1010) // 00.01
    assert.equal(renderer.render(t1), 'display')
    const beforeSingleDigit = stats()
    const t2 = tick(t1, 1020) // 00.02
    assert.equal(renderer.render(t2), 'display')
    const afterSingleDigit = stats()
    assert.equal(afterSingleDigit.fillRectCalls - beforeSingleDigit.fillRectCalls, 1)
    assert.equal(afterSingleDigit.fillTextCalls - beforeSingleDigit.fillTextCalls, 0)
    assert.equal(afterSingleDigit.fillCalls - beforeSingleDigit.fillCalls, 5)

    const beforeBypass = stats()
    assert.equal(renderer.updateLiveReadout(30), 'display')
    const afterBypass = stats()
    assert.equal(afterBypass.fillRectCalls - beforeBypass.fillRectCalls, 1)
    assert.equal(afterBypass.fillTextCalls - beforeBypass.fillTextCalls, 0)
    assert.equal(afterBypass.fillCalls - beforeBypass.fillCalls, 5)

    // 到达 3 秒隐藏读数 -> 渲染静态 --.--（4 条中横 + 1 个小数点 + 1 次数字窗黑底 = 6 次 fill，0 次「秒」文本）
    const beforeDash = stats()
    const tHide = tick(t2, 4000)
    assert.equal(renderer.render(tHide), 'display')
    const afterDash = stats()
    assert.equal(afterDash.fillTextCalls - beforeDash.fillTextCalls, 0)
    assert.equal(afterDash.fillCalls - beforeDash.fillCalls, 6)

    // 隐藏后继续 tick -> 0 重绘
    const beforeHiddenTick = stats()
    assert.equal(renderer.render(tick(tHide, 7000)), 'none')
    assert.deepEqual(stats(), beforeHiddenTick)

    // 待机态切到时间炸弹仅重绘模式拨片（不重绘外壳与中央区刻度）且运行全程 0 实时读数重绘
    assert.equal(renderer.render(idle), 'partial')
    const bombIdle = selectMode(adjustTargetSeconds(idle, 0), 'bomb')
    const beforeBombMode = stats()
    assert.equal(renderer.render(bombIdle), 'partial')
    assert.equal(stats().fillRectCalls, beforeBombMode.fillRectCalls)
    const bombRun = pressPrimary(bombIdle, 1000)
    assert.equal(renderer.render(bombRun), 'partial')
    const beforeBombTick = stats()
    assert.equal(renderer.render(tick(bombRun, 5000)), 'none')
    assert.deepEqual(stats(), beforeBombTick)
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

  it('99 → 100 → 120 → 99 往返每次清空数字窗且窄百位仅在 100–120 启用，预设仅精确匹配时点亮', () => {
    const { canvas, fills, translates, clearLogs } = createMockCanvas(370, 442)
    const renderer = createPanelRenderer(canvas)

    const inspect = (seconds: number) => {
      clearLogs()
      renderer.render(setTargetSeconds(createInitialState('landing'), seconds))
      return {
        clearedDisplayWindow: fills.filter(c => c === '#000000').length >= 2,
        hasNarrowOneShift: translates.some(([x]) => x === -70),
        cyanCaps: fills.filter(c => c === '#00f2f5').length,
      }
    }

    const r99 = inspect(99)
    const r100 = inspect(100)
    const r120 = inspect(120)
    const rBack99 = inspect(99)
    assert.equal(r99.clearedDisplayWindow, true)
    assert.equal(r99.hasNarrowOneShift, false)
    assert.equal(r100.clearedDisplayWindow, true)
    assert.equal(r100.hasNarrowOneShift, true)
    assert.equal(r120.clearedDisplayWindow, false)
    assert.equal(rBack99.clearedDisplayWindow, true)
    assert.equal(rBack99.hasNarrowOneShift, false)

    const r10 = inspect(10)
    const r37 = inspect(37)
    assert.equal(r10.cyanCaps - r37.cyanCaps, 1)
    assert.equal(r120.cyanCaps, r37.cyanCaps)
  })

  it('时间炸弹爆炸先闪红，闪红结束后恢复常规外壳配色但保留出局提示与重置键', () => {
    const { canvas, fills, bgFills, texts, clearLogs } = createMockCanvas(370, 442)
    const renderer = createPanelRenderer(canvas)

    const running = pressPrimary(selectMode(createInitialState('card'), 'bomb'), 1000)
    const explodedFlash = tick(running, 11000)
    renderer.render(explodedFlash)
    assert.ok(bgFills.includes('#26030a'))
    assert.ok(fills.includes('#2c0205'))
    assert.ok(texts.includes('💥 BOOM!'))
    assert.ok(texts.includes('当前玩家出局'))
    assert.ok(texts.includes('重置'))

    clearLogs()
    const explodedSettled = tick(explodedFlash, 11500)
    assert.equal(explodedSettled.isExplosionFlashing, false)
    renderer.render(explodedSettled)
    assert.ok(bgFills.includes('#030e25'))
    assert.ok(!bgFills.includes('#26030a'))
    assert.ok(fills.includes('#000000'))
    assert.ok(!fills.includes('#2c0205'))
    assert.ok(texts.includes('💥 BOOM!'))
    assert.ok(texts.includes('当前玩家出局'))
    assert.ok(texts.includes('重置'))
  })

  it('Ticket 03: 确认弹窗叠加绘制标准文案，打开期间屏蔽实时读数与按键按压，关闭后整帧重绘无残影', () => {
    const { canvas, texts, clearLogs } = createMockCanvas(370, 442)
    const renderer = createPanelRenderer(canvas)

    const running = pressPrimary(createInitialState('card'), 1000)
    renderer.render(running)

    clearLogs()
    const prompting = selectMode(running, 'bomb')
    assert.equal(renderer.render(prompting), 'partial')
    assert.ok(texts.includes('切换到时间炸弹？'))
    assert.ok(texts.includes('当前对局进度将被重置'))
    assert.ok(texts.includes('继续当前'))
    assert.ok(texts.includes('确认切换'))

    // 弹窗打开期间不覆盖实时读数也不响应主按钮按压，但会缓存最新实时读数
    assert.equal(renderer.updateLiveReadout(1230, 1), 'none')
    assert.equal(renderer.setPrimaryPressed(true), 'none')

    // 取消关闭后整帧重绘清除弹窗遮罩，且立即恢复缓存的 01.23（同一读数再推送返回 none）
    const canceled = cancelModeSwitch(prompting)
    assert.equal(renderer.render(canceled), 'full')
    assert.equal(renderer.updateLiveReadout(1230, 1), 'none')
    assert.equal(PRIMARY_PRESS_OFFSET, 5)
  })

  it('Ticket 04: 运行与暂停态中央区仅渲染极简单行状态文案与矢量图标，不含教学副标题', () => {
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

  it('Ticket 05: 主操作键按语义变色，且 setPrimaryPressed 仅重绘主按钮脏区', () => {
    const { canvas, fills, texts, stats, clearLogs } = createMockCanvas(370, 442)
    const renderer = createPanelRenderer(canvas)

    // 待机态「开始」-> 机甲红
    const idle = createInitialState('card')
    renderer.render(idle)
    assert.ok(fills.includes(PRIMARY_BUTTON_COLORS['开始'].background))

    // 按下与抬起：仅重绘主按钮脏区，幂等重复调用返回 none
    clearLogs()
    const beforePress = stats()
    assert.equal(renderer.setPrimaryPressed(true), 'partial')
    assert.equal(renderer.setPrimaryPressed(true), 'none')
    assert.equal(stats().fillRectCalls, beforePress.fillRectCalls) // 未重绘整帧背景或刻度
    assert.deepEqual(texts, ['开始'])

    assert.equal(renderer.setPrimaryPressed(false), 'partial')
    assert.equal(renderer.setPrimaryPressed(false), 'none')

    // 时间炸弹运行态「暂停」-> 琥珀橙
    clearLogs()
    const bombRun = pressPrimary(selectMode(idle, 'bomb'), 1000)
    renderer.render(bombRun)
    assert.ok(fills.includes(PRIMARY_AMBER))

    // 暂停态「继续」-> 机甲青
    clearLogs()
    const bombPaused = pressPrimary(bombRun, 3000)
    renderer.render(bombPaused)
    assert.ok(fills.includes(PRIMARY_BUTTON_COLORS['继续'].background))

    // 爆炸态「重置」-> 暗蓝灰
    clearLogs()
    const exploded = tick(pressPrimary(bombPaused, 5000), 15000)
    renderer.render(exploded)
    assert.ok(fills.includes(PRIMARY_BUTTON_COLORS['重置'].background))
  })
})
