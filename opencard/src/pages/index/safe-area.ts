import type { CardSafeArea } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'

const ACTION_BAR_GAP = 8
// 普通作品卡的卡槽可能小于 SDK 估算的整屏视口。没有可靠位置时，按卡槽右缘保留一列。
const FALLBACK_BAR_WIDTH = 60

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
    const estimatedWidth = area?.avoidAreas.find(rect => rect.type === 'actionBar')?.width
    return Math.min(width, (estimatedWidth ?? FALLBACK_BAR_WIDTH) + ACTION_BAR_GAP)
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
  if (!hasActionBar) limit = Math.min(limit, right - FALLBACK_BAR_WIDTH - ACTION_BAR_GAP)
  return Math.max(0, Math.min(width, Math.ceil(right - limit)))
}
