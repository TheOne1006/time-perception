import type { CardSafeArea } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'

const ACTION_BAR_GAP = 8
// 兜底模式（如预览器未提供宿主实测坐标）下，卡槽右缘已距屏幕边有外边距，
// 仅按右侧互动栏实际可能压入卡槽的宽度预留 40px，避免把整块 68px 硬扣在卡片内部。
const FALLBACK_RIGHT_INSET = 40

interface SlotRect {
  readonly width: number
  readonly height: number
  readonly left?: number
  readonly top?: number
}

// 画布和独立的落地页入口分别与宿主遮挡区求交，单位均为逻辑像素。
export function cardRightInset(area: CardSafeArea | null, slot: SlotRect): number {
  const { left, top, width, height } = slot
  if (!area || area.source === 'fallback' || left == null || top == null) {
    return Math.min(width, FALLBACK_RIGHT_INSET)
  }
  const right = left + width
  let limit = area.safeArea.right
  let hasActionBar = false
  for (const rect of area.avoidAreas) {
    if (rect.type !== 'actionBar' && (rect.type !== undefined || rect.left < area.width / 2)) continue
    hasActionBar = true
    if (rect.bottom <= top || rect.top >= top + height || rect.right <= left) continue
    limit = Math.min(limit, rect.left - ACTION_BAR_GAP)
  }
  if (!hasActionBar) limit = Math.min(limit, right - FALLBACK_RIGHT_INSET)
  return Math.max(0, Math.min(width, Math.ceil(right - limit)))
}
