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

  it('同值重复操作返回 none（0 重绘），计时挑战前 3 秒仅触发 display 局部重绘，隐藏后与时间炸弹 0 实时重绘', () => {
    const { canvas, stats } = createMockCanvas(343, 436)
    const renderer = createPanelRenderer(canvas)

    const idle = createInitialState('card')
    assert.equal(renderer.render(idle), 'full')

    // 重复选择同一模式 / 同一预设 -> 同一状态引用 -> 0 重绘
    const beforeSame = stats()
    assert.equal(renderer.render(selectMode(idle, 'challenge')), 'none')
    assert.equal(renderer.render(setTargetSeconds(idle, 10)), 'none')
    assert.deepEqual(stats(), beforeSame)

    // 开始 10 秒计时挑战 -> 整板重绘一次（收起调秒与预设）
    const run = pressPrimary(idle, 1000)
    assert.equal(renderer.render(run), 'full')

    // 前 3 秒实时读数 -> 仅触发 display 局部重绘（不重绘外壳背景 fillRect）
    const beforeLocal = stats()
    const t1 = tick(run, 1500)
    assert.equal(renderer.render(t1), 'display')
    assert.equal(stats().fillRectCalls, beforeLocal.fillRectCalls)

    // 到达 3 秒隐藏读数 -> 局部清空一次数字窗
    const tHide = tick(t1, 4000)
    assert.equal(renderer.render(tHide), 'display')

    // 隐藏后继续 tick -> 0 重绘
    const beforeHiddenTick = stats()
    assert.equal(renderer.render(tick(tHide, 7000)), 'none')
    assert.deepEqual(stats(), beforeHiddenTick)

    // 时间炸弹全程 0 实时读数重绘
    const bombIdle = selectMode(adjustTargetSeconds(idle, 0), 'bomb')
    assert.equal(renderer.render(bombIdle), 'full')
    const bombRun = pressPrimary(bombIdle, 1000)
    assert.equal(renderer.render(bombRun), 'full')
    const beforeBombTick = stats()
    assert.equal(renderer.render(tick(bombRun, 5000)), 'none')
    assert.deepEqual(stats(), beforeBombTick)
  })
})
