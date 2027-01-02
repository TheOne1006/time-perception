import { PRESET_SECONDS, type GameMode, type GamePhase, type Surface } from './config'

export interface RowBox {
  readonly y: number
  readonly height: number
}

export interface LayoutBox {
  readonly h: number
  readonly mode: RowBox
  readonly screen: RowBox
  readonly dial: RowBox
  readonly preset: RowBox
  readonly start: RowBox
}

export interface SwitchModalLayout {
  readonly cardX: number
  readonly cardY: number
  readonly cardW: number
  readonly cardH: number
  readonly titleY: number
  readonly bodyY: number
  readonly cancelX: number
  readonly confirmX: number
  readonly btnY: number
  readonly btnW: number
  readonly btnH: number
}

export interface RulesModalLayout {
  readonly cardX: number
  readonly cardY: number
  readonly cardW: number
  readonly cardH: number
  readonly tabChallengeX: number
  readonly tabBombX: number
  readonly tabY: number
  readonly tabW: number
  readonly tabH: number
  readonly bodyY: number
  readonly bodyH: number
  readonly btnX: number
  readonly btnY: number
  readonly btnW: number
  readonly btnH: number
}

export type HitAction =
  | { readonly type: 'mode'; readonly mode: GameMode }
  | { readonly type: 'adjust'; readonly delta: -1 | 1 }
  | { readonly type: 'dial' }
  | { readonly type: 'preset'; readonly seconds: number }
  | { readonly type: 'primary'; readonly expectedPhase?: GamePhase }
  | { readonly type: 'cancel-mode-switch' }
  | { readonly type: 'confirm-mode-switch' }
  | { readonly type: 'open-rules' }
  | { readonly type: 'rules-mode'; readonly mode: GameMode }
  | { readonly type: 'close-rules' }

export interface HitZone {
  readonly id: string
  readonly label: string
  readonly action: HitAction
  readonly style: {
    readonly left: string
    readonly width: string
    readonly top: string
    readonly height: string
  }
}

// 以 750 为横向坐标基准，纵向空间按容器实际宽高比平滑插值适配小卡与大卡。
// 卡面已按整高卡槽扣除遮挡，画布与覆盖层按同一净宽等比绘制。
export function computeLayout(width: number, height: number): LayoutBox {
  const safeWidth = Math.max(1, width)
  const safeHeight = Math.max(1, height)
  const h = (750 * safeHeight) / safeWidth
  const fit = Math.max(0, Math.min(1, (h - 650) / 300))
  const row = (top: number, bottom: number, smallTop: number, smallBottom: number): RowBox => {
    const y = (h * (smallTop + (top - smallTop) * fit)) / 100
    return {
      y,
      height: (h * (smallBottom + (bottom - smallBottom) * fit)) / 100 - y,
    }
  }
  return {
    h,
    mode: row(5.3, 19.6, 4.4, 18.1),
    screen: row(21.8, 48.9, 20, 46.8),
    dial: row(50.9, 62.7, 48.5, 62.5),
    preset: row(64.2, 76.2, 64.1, 78.1),
    start: row(78.1, 96.1, 79.5, 95.6),
  }
}

export function getScreenPlate(box: LayoutBox) {
  return { x: 63, y: box.screen.y + 16, width: 624, height: Math.max(1, box.screen.height - 32) }
}

export function percentRect(box: LayoutBox, x: number, y: number, width: number, height: number) {
  return {
    left: `${(100 * x) / 750}%`,
    width: `${(100 * width) / 750}%`,
    top: `${(100 * y) / box.h}%`,
    height: `${(100 * height) / box.h}%`,
  }
}

export function getSwitchModalLayout(box: { readonly h: number }): SwitchModalLayout {
  const cardW = Math.min(620, Math.round(750 * 0.84))
  const cardH = Math.min(340, Math.max(260, Math.round(box.h * 0.44)))
  const cardX = Math.round((750 - cardW) / 2)
  const cardY = Math.round((box.h - cardH) / 2)
  const padX = 36
  const padBottom = 32
  const btnH = 84
  const btnGap = 24
  const btnW = Math.round((cardW - padX * 2 - btnGap) / 2)
  const cancelX = cardX + padX
  const confirmX = cancelX + btnW + btnGap
  const btnY = cardY + cardH - padBottom - btnH
  const titleY = cardY + Math.round((btnY - cardY) * 0.36)
  const bodyY = cardY + Math.round((btnY - cardY) * 0.68)
  return { cardX, cardY, cardW, cardH, titleY, bodyY, cancelX, confirmX, btnY, btnW, btnH }
}

export function getRulesModalLayout(box: { readonly h: number }): RulesModalLayout {
  const cardW = 656
  const cardH = Math.min(536, Math.max(460, Math.round(box.h * 0.72)))
  const cardX = 47
  const cardY = Math.round((box.h - cardH) / 2)
  const padX = 28
  const tabGap = 16
  const tabW = Math.round((cardW - padX * 2 - tabGap) / 2)
  const tabChallengeX = cardX + padX
  const tabBombX = tabChallengeX + tabW + tabGap
  const tabY = cardY + 24
  const tabH = 68
  const btnW = 320
  const btnX = Math.round((750 - btnW) / 2)
  const btnH = 74
  const btnY = cardY + cardH - 24 - btnH
  const bodyY = tabY + tabH + 14
  const bodyH = Math.max(120, btnY - 14 - bodyY)
  return {
    cardX,
    cardY,
    cardW,
    cardH,
    tabChallengeX,
    tabBombX,
    tabY,
    tabW,
    tabH,
    bodyY,
    bodyH,
    btnX,
    btnY,
    btnW,
    btnH,
  }
}

export function getHitZones(
  box: LayoutBox,
  phase: GamePhase,
  primaryLabel: string,
  surface: Surface,
  pendingSwitchMode: GameMode | null = null,
  rulesModalMode: GameMode | null = null,
): HitZone[] {
  const { mode, dial, preset, start } = box
  const makeZone = (id: string, label: string, x: number, w: number, row: RowBox, action: HitAction): HitZone => ({
    id,
    label,
    action,
    style: percentRect(box, x, row.y, w, row.height),
  })

  if (pendingSwitchMode !== null) {
    const modal = getSwitchModalLayout(box)
    const btnRow: RowBox = { y: modal.btnY, height: modal.btnH }
    return [
      makeZone('modal-cancel', '继续当前', modal.cancelX, modal.btnW, btnRow, { type: 'cancel-mode-switch' }),
      makeZone('modal-confirm', '确认切换', modal.confirmX, modal.btnW, btnRow, { type: 'confirm-mode-switch' }),
    ]
  }

  if (rulesModalMode !== null) {
    const modal = getRulesModalLayout(box)
    const tabRow: RowBox = { y: modal.tabY, height: modal.tabH }
    const btnRow: RowBox = { y: modal.btnY, height: modal.btnH }
    return [
      makeZone('rules-tab-challenge', '查看计时挑战规则', modal.tabChallengeX, modal.tabW, tabRow, { type: 'rules-mode', mode: 'challenge' }),
      makeZone('rules-tab-bomb', '查看时间炸弹规则', modal.tabBombX, modal.tabW, tabRow, { type: 'rules-mode', mode: 'bomb' }),
      makeZone('rules-close', '知道了', modal.btnX, modal.btnW, btnRow, { type: 'close-rules' }),
    ]
  }

  const modeChallengeZone = makeZone('mode-challenge', '计时挑战', 40, 272, mode, { type: 'mode', mode: 'challenge' })
  const modeBombZone = makeZone('mode-bomb', '时间炸弹', 312, 272, mode, { type: 'mode', mode: 'bomb' })
  const modeRulesZone = makeZone('mode-rules', '玩法规则', 590, 120, mode, { type: 'open-rules' })
  const primaryZone = makeZone('primary', primaryLabel, 56, 638, start, { type: 'primary', expectedPhase: phase })

  if (phase !== 'idle') {
    return [modeChallengeZone, modeBombZone, modeRulesZone, primaryZone]
  }

  return [
    modeChallengeZone,
    modeBombZone,
    modeRulesZone,
    makeZone('dial-minus', '减少一秒', 24, 123, dial, { type: 'adjust', delta: -1 }),
    // 个人页作品卡面只支持点按，滑动手势留给宿主。
    ...(surface === 'landing' ? [makeZone('dial-track', '滑动调秒', 150, 450, dial, { type: 'dial' })] : []),
    makeZone('dial-plus', '增加一秒', 603, 123, dial, { type: 'adjust', delta: 1 }),
    ...PRESET_SECONDS.map((seconds, index) =>
      makeZone(`preset-${seconds}`, `${seconds}秒`, 35 + index * 136, 136, preset, { type: 'preset', seconds }),
    ),
    primaryZone,
  ]
}

const DIAL_PX_PER_SECOND = 12

export function isHorizontalDialGesture(deltaX: number, deltaY: number): boolean {
  return Math.abs(deltaX) >= Math.abs(deltaY) * 1.5
}

export function computeDialStepDelta(deltaX: number, deltaY = 0): number {
  if (deltaY !== 0 && !isHorizontalDialGesture(deltaX, deltaY)) return 0
  return Math.trunc(deltaX / DIAL_PX_PER_SECOND)
}
