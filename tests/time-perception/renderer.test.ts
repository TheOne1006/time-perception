import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  adjustTargetSeconds,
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
    fillRect() {
      fillRectCalls += 1
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {
      fillCalls += 1
    },
    strokeText() {},
    fillText() {
      fillTextCalls += 1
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
    stats: () => ({ fillRectCalls, fillCalls, fillTextCalls }),
  }
}

describe('Canvas 2D 渲染接缝与性能重绘契约', () => {
  it('小卡（343×300）和大卡（370×442）热区均在 0%–100% 范围内，且开局后仅保留主键热区', () => {
    for (const [w, h] of [
      [343, 300],
      [370, 442],
    ]) {
      const { canvas } = createMockCanvas(w, h)
      const renderer = createPanelRenderer(canvas)
      const idle = createInitialState('card')
      const idleZones = renderer.getHitZones(idle)
      assert.equal(idleZones.length, 10) // 2 个模式、加减、5 档预设、主键
      for (const zone of idleZones) {
        const left = parseFloat(zone.style.left)
        const width = parseFloat(zone.style.width)
        const top = parseFloat(zone.style.top)
        const height = parseFloat(zone.style.height)
        assert.ok(left >= 0 && left + width <= 100.1, `水平越界: ${zone.id}`)
        assert.ok(top >= 0 && top + height <= 100.1, `纵向越界: ${zone.id}`)
      }

      const running = pressPrimary(idle, 0)
      const runZones = renderer.getHitZones(running)
      assert.equal(runZones.length, 1)
      assert.equal(runZones[0].id, 'primary')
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

    // 重复选择同一模式 / 同一预设 -> 同一状态引用 -> 0 重绘
    const beforeSame = stats()
    assert.equal(renderer.render(selectMode(idle, 'challenge')), 'none')
    assert.equal(renderer.render(setTargetSeconds(idle, 10)), 'none')
    assert.deepEqual(stats(), beforeSame)

    // 开始 10 秒计时挑战 -> 仅局部重绘动态脏区（不重绘静态外壳）
    const beforeStart = stats()
    const run = pressPrimary(idle, 1000)
    assert.equal(renderer.render(run), 'partial')
    assert.equal(stats().fillRectCalls, beforeStart.fillRectCalls)

    // 00.01 -> 00.02 单数位变化：仅清空并重绘末位 1 个槽位，不重绘「秒」字
    const t1 = tick(run, 1010) // 00.01
    assert.equal(renderer.render(t1), 'display')
    const beforeSingleDigit = stats()
    const t2 = tick(t1, 1020) // 00.02
    assert.equal(renderer.render(t2), 'display')
    const afterSingleDigit = stats()
    // 仅 1 次槽位 fillRect 清空，0 次 fillText（未重绘「秒」），且多边形填充数等于数字 2 的 5 段
    assert.equal(afterSingleDigit.fillRectCalls - beforeSingleDigit.fillRectCalls, 1)
    assert.equal(afterSingleDigit.fillTextCalls - beforeSingleDigit.fillTextCalls, 0)
    assert.equal(afterSingleDigit.fillCalls - beforeSingleDigit.fillCalls, 5)

    // 通过 updateLiveReadout 直接旁路更新 00.02 -> 00.03（同样只重绘末位 1 槽，数字 3 为 5 段）
    const beforeBypass = stats()
    assert.equal(renderer.updateLiveReadout(30), 'display')
    const afterBypass = stats()
    assert.equal(afterBypass.fillRectCalls - beforeBypass.fillRectCalls, 1)
    assert.equal(afterBypass.fillTextCalls - beforeBypass.fillTextCalls, 0)
    assert.equal(afterBypass.fillCalls - beforeBypass.fillCalls, 5)

    // 到达 3 秒隐藏读数 -> 局部清空一次数字窗
    const tHide = tick(t2, 4000)
    assert.equal(renderer.render(tHide), 'display')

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
    const rects: Array<{ fillStyle: string; x: number; y: number; w: number; h: number }> = []
    const base = createMockCanvas(370, 442)
    const origCtx = base.canvas.node.getContext('2d')!
    const spyCtx: Canvas2DLike = {
      ...origCtx,
      fillRect(x, y, w, h) {
        rects.push({ fillStyle: this.fillStyle, x, y, w, h })
      },
    }
    const canvas: PanelCanvas = {
      width: 370,
      height: 442,
      node: {
        width: 0,
        height: 0,
        getContext(type: '2d') {
          return type === '2d' ? spyCtx : null
        },
      },
    }
    const renderer = createPanelRenderer(canvas)

    const majorXs = (seconds: number) => {
      rects.length = 0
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
    const fills: string[] = []
    const translates: Array<[number, number]> = []
    const texts: string[] = []
    const base = createMockCanvas(370, 442)
    const origCtx = base.canvas.node.getContext('2d')!
    const spyCtx: Canvas2DLike = {
      ...origCtx,
      translate(x, y) {
        translates.push([x, y])
      },
      fill() {
        fills.push(this.fillStyle)
      },
      fillText(text) {
        texts.push(text)
      },
    }
    const canvas: PanelCanvas = {
      width: 370,
      height: 442,
      node: {
        width: 0,
        height: 0,
        getContext(type: '2d') {
          return type === '2d' ? spyCtx : null
        },
      },
    }
    const renderer = createPanelRenderer(canvas)

    const inspect = (seconds: number) => {
      fills.length = 0
      translates.length = 0
      texts.length = 0
      renderer.render(setTargetSeconds(createInitialState('landing'), seconds))
      return {
        // 中央刻度槽本身占 1 次 #000000 plate；整窗重绘数字窗会额外多出 1 次 #000000 plate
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
    // 100 -> 120 布局不变，走按位槽级 Diff（不整窗重画数字窗 #000000 plate）
    assert.equal(r120.clearedDisplayWindow, false)
    assert.equal(rBack99.clearedDisplayWindow, true)
    assert.equal(rBack99.hasNarrowOneShift, false)

    // 10 秒匹配 10秒预设（比非预设 37 秒多 1 个青色键帽）
    const r10 = inspect(10)
    const r37 = inspect(37)
    assert.equal(r10.cyanCaps - r37.cyanCaps, 1)
    assert.equal(r120.cyanCaps, r37.cyanCaps)
  })

  it('时间炸弹爆炸先闪红，闪红结束后恢复常规外壳配色但保留出局提示与重置键', () => {
    const fills: string[] = []
    const bgFills: string[] = []
    const texts: string[] = []
    const base = createMockCanvas(370, 442)
    const origCtx = base.canvas.node.getContext('2d')!
    const spyCtx: Canvas2DLike = {
      ...origCtx,
      fillRect() {
        bgFills.push(this.fillStyle)
      },
      fill() {
        fills.push(this.fillStyle)
      },
      fillText(text) {
        texts.push(text)
      },
    }
    const canvas: PanelCanvas = {
      width: 370,
      height: 442,
      node: {
        width: 0,
        height: 0,
        getContext(type: '2d') {
          return type === '2d' ? spyCtx : null
        },
      },
    }
    const renderer = createPanelRenderer(canvas)

    const running = pressPrimary(selectMode(createInitialState('card'), 'bomb'), 1000)
    const explodedFlash = tick(running, 11000)
    renderer.render(explodedFlash)
    assert.ok(bgFills.includes('#26030a'))
    assert.ok(fills.includes('#2c0205'))
    assert.ok(texts.includes('💥 BOOM!'))
    assert.ok(texts.includes('当前玩家出局'))
    assert.ok(texts.includes('重置'))

    fills.length = 0
    bgFills.length = 0
    texts.length = 0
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
})
