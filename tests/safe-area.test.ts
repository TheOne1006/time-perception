import assert from 'node:assert/strict'
import { it } from 'node:test'
import { cardContentLayout, cardRightInset } from '../opencard/src/pages/index/safe-area'
import { computeLayout, getHitZones } from '../shared'

function host(width: number, barTop: number) {
  return {
    width, height: 812, source: 'host' as const,
    safeArea: { left: 20, top: 116, right: width - 20, bottom: 728, width: width - 40, height: 612 },
    avoidAreas: [{
      type: 'actionBar', left: width - 60, top: barTop, right: width, bottom: 812, width: 60, height: 812 - barTop,
    }],
    hasAvoidAreas: true,
  }
}

it('实测无遮挡时使用全部安全宽度，已有边距和外壳边框不重复扣除', () => {
  const slot = { left: 16, top: 26, width: 343, height: 300 }
  const area = { ...host(375, 300), avoidAreas: [], hasAvoidAreas: false }
  assert.equal(cardRightInset(area, slot), 4)
  assert.deepEqual(cardContentLayout(area, slot), { marginLeft: 3, width: 335 })
  assert.equal(cardRightInset(area, { ...slot, width: 330 }), 0)
  assert.deepEqual(cardContentLayout(area, { ...slot, width: 330 }), { marginLeft: 3, width: 325 })
  assert.deepEqual(cardContentLayout(area, { ...slot, left: 24, width: 330 }), { marginLeft: 0, width: 328 })
  assert.equal(cardRightInset(host(375, 326), slot), 4, '互动栏刚好在卡槽下方')
  assert.equal(cardRightInset(host(375, 300), { ...slot, width: 290 }), 0)
})

it('缺少卡槽坐标时才使用临时留白，收到安全区后按整高恢复', () => {
  const slot = { width: 343, height: 300 }
  assert.equal(cardRightInset(null, slot), 40)
  assert.equal(cardRightInset(host(375, 300), slot), 40)
  assert.equal(cardRightInset(host(375, 300), { ...slot, left: 16, top: 26 }), 52)
})

for (const [width, height] of [[343, 300], [370, 442]]) {
  it(`${width}×${height} 整高卡槽只遮入口也统一避让，实测和估算均覆盖全部热区`, () => {
    const slot = { left: 16, top: 140, width, height }
    for (const source of ['host', 'fallback'] as const) {
      for (const barTop of [slot.top + 10, slot.top + height - 12]) {
        const area = { ...host(width + 32, barTop), source }
        const limit = area.avoidAreas[0].left - 8
        const { width: contentWidth, marginLeft } = cardContentLayout(area, slot)
        const origin = slot.left + 1 + marginLeft
        assert.equal(origin, area.safeArea.left, '入口左边界必须位于安全区内')
        assert.equal(origin + contentWidth, limit, '入口与面板使用同一净宽')
        const panelHeight = height - 32 - 2
        const box = computeLayout(contentWidth, panelHeight)
        assert.ok(Math.abs(contentWidth / 750 - panelHeight / box.h) < 1e-9)
        for (const phase of ['idle', 'running', 'paused', 'result', 'exploded'] as const) {
          for (const modal of [null, 'bomb'] as const) {
            for (const rulesModal of [null, 'challenge'] as const) {
              const zones = getHitZones(box, phase, '停止', 'card', modal, rulesModal)
              assert.ok(zones.length > 0)
              for (const { id, style } of zones) {
                const end = origin + contentWidth * (parseFloat(style.left) + parseFloat(style.width)) / 100
                assert.ok(end <= limit + 0.01, id)
                assert.ok(contentWidth * parseFloat(style.width) / 100 >= 44, id)
              }
            }
          }
        }
      }
    }
  })
}
