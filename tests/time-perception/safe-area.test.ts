import assert from 'node:assert/strict'
import { it } from 'node:test'
import { cardRightInset } from '../../opencard/src/pages/index/safe-area'
import { computeLayout, getHitZones } from '../../shared/time-perception'

const area = {
  width: 375, height: 812, source: 'host' as const,
  safeArea: { left: 20, top: 116, right: 355, bottom: 728, width: 335, height: 612 },
  avoidAreas: [{ type: 'actionBar', left: 315, top: 300, right: 375, bottom: 812, width: 60, height: 512 }],
  hasAvoidAreas: true,
}

it('按卡槽实际位置避让互动栏，外边距和已有留白不会叠加', () => {
  const panel = { left: 17, top: 26, width: 341, height: 274 }
  const entry = { ...panel, top: 300, height: 24 }
  assert.equal(cardRightInset(area, panel), 3, '互动栏只与入口相交')
  assert.equal(cardRightInset(area, entry), 51, '入口右缘 358，需避让到 315 - 8')
  assert.equal(cardRightInset(area, { ...entry, width: 290 }), 0)
  assert.equal(cardRightInset(area, { ...panel, top: 60 }), 51)
  assert.equal(cardRightInset(area, { ...entry, top: 812 }), 3)
  assert.equal(cardRightInset({ ...area, avoidAreas: [], hasAvoidAreas: false }, panel), 40)
})

it('缺少实测位置时按收敛兜底值预留，避免把整屏偏移硬扣进卡片内部', () => {
  const slot = { width: 341, height: 274 }
  assert.equal(cardRightInset(null, slot), 40)
  assert.equal(cardRightInset(area, slot), 40)
  assert.equal(cardRightInset({ ...area, source: 'fallback' }, { ...slot, left: 0, top: 0 }), 40)
})

it('外层容器扣除右侧避让后，内部面板按净宽自然等比排布且热区全部落在有效区域内', () => {
  for (const [width, height] of [[341, 274], [368, 416]]) {
    const inset = cardRightInset(null, { width, height })
    const contentWidth = width - inset
    const card = computeLayout(contentWidth, height)
    const scaleX = contentWidth / 750
    const scaleY = height / card.h
    assert.ok(Math.abs(scaleX - scaleY) < 1e-9, 'X/Y 缩放比必须严格相等，禁止单轴拉伸')

    for (const phase of ['idle', 'running', 'paused', 'result', 'exploded'] as const) {
      for (const modal of [null, 'bomb'] as const) {
        const zones = getHitZones(card, phase, '停止', 'card', modal)
        for (const { id, style } of zones) {
          const end = contentWidth * (parseFloat(style.left) + parseFloat(style.width)) / 100
          assert.ok(end <= contentWidth + 0.01, id)
          assert.ok(contentWidth * parseFloat(style.width) / 100 >= 44, id)
        }
      }
    }
  }
})
