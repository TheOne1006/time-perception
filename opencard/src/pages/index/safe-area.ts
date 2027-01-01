import type { CardSafeArea } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'

const ACTION_BAR_GAP = 8
const UNLOCATED_INSET = 40
const SHELL_BORDER = 1

interface SlotRect {
  readonly width: number
  readonly height: number
  readonly left?: number
  readonly top?: number
}

// 以整高卡槽求交，包含仅覆盖底部入口的互动栏。SDK 估算矩形也按卡槽偏移换算。
export function cardRightInset(area: CardSafeArea | null, slot: SlotRect): number {
  const { left, top, width, height } = slot
  if (!area || left == null || top == null) return Math.min(width, UNLOCATED_INSET)

  const right = left + width
  let limit = area.safeArea.right
  for (const rect of area.avoidAreas) {
    const untypedRightOverlay = rect.type === undefined && rect.left >= area.width / 2
    if (rect.type !== 'actionBar' && !untypedRightOverlay) continue
    if (rect.bottom <= top || rect.top >= top + height || rect.right <= left) continue
    limit = Math.min(limit, rect.left - ACTION_BAR_GAP)
  }
  return Math.max(0, Math.min(width, Math.ceil(right - limit)))
}

// 边框已占据的部分不重复扣除。面板与入口共用相同的起点和净宽。
export function cardContentLayout(area: CardSafeArea | null, slot: SlotRect) {
  const left = area && slot.left != null ? Math.ceil(area.safeArea.left - slot.left) : 0
  const marginLeft = Math.max(0, left - SHELL_BORDER)
  const right = Math.max(SHELL_BORDER, cardRightInset(area, slot))
  return { marginLeft, width: Math.max(0, slot.width - SHELL_BORDER - marginLeft - right) }
}
