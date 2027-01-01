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
  assert.equal(cardRightInset({ ...area, avoidAreas: [], hasAvoidAreas: false }, panel), 68)
})

it('缺少实测位置时按卡槽右边预留，避免把整屏偏移套进普通卡', () => {
  const slot = { width: 341, height: 274 }
  assert.equal(cardRightInset(null, slot), 68)
  assert.equal(cardRightInset(area, slot), 68)
  assert.equal(cardRightInset({ ...area, source: 'fallback' }, { ...slot, left: 0, top: 0 }), 68)
})

it('两档卡槽扣除边框和入口后，所有按钮与弹窗热区均在安全区域内，行高不缩小', () => {
  for (const [width, height] of [[341, 274], [368, 416]]) {
    const inset = cardRightInset(null, { width, height })
    const card = computeLayout(width, height, inset)
    const original = computeLayout(width, height)
    for (const phase of ['idle', 'running', 'paused', 'result', 'exploded'] as const) {
      for (const modal of [null, 'bomb'] as const) {
        const zones = getHitZones(card, phase, '停止', 'card', modal)
        const full = getHitZones(original, phase, '停止', 'card', modal)
        for (const [i, { id, style }] of zones.entries()) {
          const end = width * (parseFloat(style.left) + parseFloat(style.width)) / 100
          assert.ok(end <= width - inset, id)
          assert.equal(style.height, full[i].style.height)
          assert.equal(style.top, full[i].style.top)
          assert.ok(width * parseFloat(style.width) / 100 >= 44, id)
        }
      }
    }
  }
})
