import { PRESET_SECONDS } from './config'
import {
  getPrimaryLabel,
  type GameState,
  type PrimaryButtonLabel,
} from './game'
import {
  computeLayout,
  getHitZones,
  getScreenPlate,
  type HitZone,
  type LayoutBox,
  type RowBox,
} from './layout'

const INK = '#04091c'
const CYAN = '#00f2f5'
const KEY = '#19243e'
const WHITE = '#ffffff'
const LED_ALERT = '#ff2a2a'
const PRIMARY_RED = '#fc1c23'
export const PRIMARY_AMBER = '#ff8a00'
export const PRIMARY_PRESS_OFFSET = 5

export interface PrimaryButtonTheme {
  readonly background: string
  readonly textColor: string
  readonly pressedOverlayAlpha: number
}

export const PRIMARY_BUTTON_COLORS: Readonly<Record<PrimaryButtonLabel, PrimaryButtonTheme>> = {
  开始: { background: PRIMARY_RED, textColor: WHITE, pressedOverlayAlpha: 0.16 },
  停止: { background: PRIMARY_RED, textColor: WHITE, pressedOverlayAlpha: 0.16 },
  暂停: { background: PRIMARY_AMBER, textColor: INK, pressedOverlayAlpha: 0.2 },
  继续: { background: CYAN, textColor: INK, pressedOverlayAlpha: 0.22 },
  重置: { background: KEY, textColor: WHITE, pressedOverlayAlpha: 0.16 },
}

export interface Canvas2DLike {
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  lineJoin: string
  font: string
  textAlign: string
  textBaseline: string
  save(): void
  restore(): void
  scale(x: number, y: number): void
  translate(x: number, y: number): void
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void
  clearRect(x: number, y: number, w: number, h: number): void
  fillRect(x: number, y: number, w: number, h: number): void
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  closePath(): void
  fill(): void
  strokeText(text: string, x: number, y: number): void
  fillText(text: string, x: number, y: number): void
}

export interface PanelCanvas {
  readonly node: {
    width: number
    height: number
    getContext(type: '2d'): Canvas2DLike | null
  }
  readonly width: number
  readonly height: number
}

export type RenderKind = 'none' | 'partial' | 'full'

type StatusIconKind = 'bomb' | 'pause'

function poly(ctx: Canvas2DLike, color: string, coords: readonly number[]) {
  ctx.fillStyle = color
  ctx.beginPath()
  appendPolygon(ctx, coords)
  ctx.fill()
}

function appendPolygon(ctx: Canvas2DLike, coords: readonly number[]) {
  ctx.moveTo(coords[0], coords[1])
  for (let i = 2; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i + 1])
  ctx.closePath()
}

function plate(ctx: Canvas2DLike, color: string, x: number, y: number, w: number, height: number, cut: number) {
  const r = x + w
  const b = y + height
  poly(ctx, color, [
    x + cut,
    y,
    r - cut,
    y,
    r,
    y + cut,
    r,
    b - cut,
    r - cut,
    b,
    x + cut,
    b,
    x,
    b - cut,
    x,
    y + cut,
  ])
}

function drawLabel(ctx: Canvas2DLike, text: string, x: number, y: number, size: number, color: string, style: 'italic' | 'regular' | 'preset' = 'italic') {
  ctx.save()
  ctx.translate(x, y)
  if (style !== 'regular') ctx.transform(1, 0, style === 'preset' ? -0.06 : -0.15, 1, 0, 0)
  ctx.font = `bold ${Math.round(size)}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = size * (style === 'preset' ? 0.018 : 0.047)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.strokeText(text, 0, 0)
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

function drawCap(ctx: Canvas2DLike, x: number, row: RowBox, w: number, selected: boolean) {
  plate(ctx, INK, x, row.y, w, row.height, 20)
  plate(ctx, selected ? CYAN : KEY, x + 6, row.y + 6, w - 12, row.height - 23, 15)
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

function blendColor(fgHex: string, bgHex: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha))
  if (clamped >= 0.999) return fgHex
  if (clamped <= 0.001) return bgHex
  const [fr, fg, fb] = parseHexRgb(fgHex)
  const [br, bg, bb] = parseHexRgb(bgHex)
  const r = Math.round(br + (fr - br) * clamped)
  const g = Math.round(bg + (fg - bg) * clamped)
  const b = Math.round(bb + (fb - bb) * clamped)
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

function estimateTextWidth(text: string, fontSize: number): number {
  let units = 0
  for (const ch of text) {
    units += ch.charCodeAt(0) <= 0x7f ? 0.58 : 1
  }
  return units * fontSize
}

function drawChallengeStatus(ctx: Canvas2DLike, cy: number, height: number, seconds: number): void {
  const size = Math.min(46, height * 0.28)
  const target = `目标 ${seconds} 秒`
  const targetWidth = estimateTextWidth(target, size * 0.88)
  const divider = 375 + (size * 3.8 - targetWidth) / 2
  const lampSize = size * 0.47
  plate(ctx, CYAN, divider - size * 4.4, cy - lampSize / 2, lampSize, lampSize, lampSize * 0.3)
  drawLabel(ctx, '计时中', divider - size * 2.1, cy, size, CYAN, 'regular')
  ctx.fillStyle = '#405878'
  ctx.fillRect(divider, cy - size * 0.48, 3, size * 0.96)
  drawLabel(ctx, target, divider + size * 0.6 + targetWidth / 2, cy, size * 0.88, WHITE, 'regular')
}

function drawBombIcon(ctx: Canvas2DLike, cx: number, cy: number, size: number): void {
  const r = size * 0.4
  const bodyCy = cy + size * 0.08
  const cut = r * 0.46
  plate(ctx, PRIMARY_AMBER, cx - r, bodyCy - r, r * 2, r * 2, cut)
  const innerR = r * 0.74
  plate(ctx, '#241406', cx - innerR, bodyCy - innerR, innerR * 2, innerR * 2, innerR * 0.46)
  poly(ctx, WHITE, [
    cx - innerR * 0.55,
    bodyCy - innerR * 0.15,
    cx - innerR * 0.15,
    bodyCy - innerR * 0.55,
    cx + innerR * 0.05,
    bodyCy - innerR * 0.38,
    cx - innerR * 0.38,
    bodyCy + innerR * 0.05,
  ])
  const fuseX = cx + r * 0.32
  const fuseY = bodyCy - r - size * 0.1
  poly(ctx, PRIMARY_AMBER, [
    cx + r * 0.05,
    bodyCy - r,
    cx + r * 0.35,
    bodyCy - r,
    fuseX + 4,
    fuseY + 2,
    fuseX - 6,
    fuseY + 2,
  ])
  const sparkR = size * 0.16
  poly(ctx, PRIMARY_RED, [
    fuseX + sparkR * 0.4,
    fuseY - sparkR,
    fuseX + sparkR * 1.4,
    fuseY,
    fuseX + sparkR * 0.4,
    fuseY + sparkR,
    fuseX - sparkR * 0.6,
    fuseY,
  ])
}

function drawPauseBadgeIcon(ctx: Canvas2DLike, cx: number, cy: number, size: number): void {
  const half = size * 0.46
  const inner = half * 0.78
  plate(ctx, CYAN, cx - half, cy - half, half * 2, half * 2, half * 0.38)
  plate(ctx, '#0d223b', cx - inner, cy - inner, inner * 2, inner * 2, inner * 0.35)
  const barW = Math.max(5, size * 0.14)
  const barH = size * 0.44
  const gap = Math.max(5, size * 0.14)
  ctx.fillStyle = CYAN
  ctx.fillRect(cx - gap / 2 - barW, cy - barH / 2, barW, barH)
  ctx.fillRect(cx + gap / 2, cy - barH / 2, barW, barH)
}

function drawCenterStatusRow(
  ctx: Canvas2DLike,
  bayY: number,
  bayH: number,
  icon: StatusIconKind,
  text: string,
  color: string,
): void {
  const fontSize = Math.min(48, bayH * 0.28)
  const iconSize = Math.min(54, Math.max(38, fontSize * 1.12))
  const gap = Math.round(iconSize * 0.38)
  const textWidth = estimateTextWidth(text, fontSize)
  const totalWidth = iconSize + gap + textWidth
  const startX = 375 - totalWidth / 2
  const centerY = bayY + bayH * 0.5
  const iconCx = startX + iconSize / 2
  const textCx = startX + iconSize + gap + textWidth / 2

  if (icon === 'bomb') {
    drawBombIcon(ctx, iconCx, centerY, iconSize)
  } else {
    drawPauseBadgeIcon(ctx, iconCx, centerY, iconSize)
  }
  drawLabel(ctx, text, textCx, centerY + 1, fontSize, color, 'regular')
}

function drawStaticShell(ctx: Canvas2DLike, box: LayoutBox, flashing: boolean): void {
  const { h, mode, screen, start } = box
  ctx.save()
  // 仅清理画布，卡面与入口已按卡槽避让后的净宽排布。
  ctx.clearRect(0, 0, 750, h)

  const a = screen.y + 21
  const b = screen.y + screen.height
  const c = start.y + 14
  const shell = (color: string, depth: number) => {
    const r = 746 - depth
    const base = h - 3 - depth * 0.75
    const notch = Math.min(13, h * 0.012)
    poly(ctx, color, [
      60, 3, 696, 3, 746, 53, 746, a - 32 - depth * 2, 721 - depth, a - depth, 746, a + 31,
      746, b - 22 - depth, 727 - depth, b + 10 - depth * 0.4, 746, b + 38, 746, b + 92,
      r, b + 92 + depth, r, c - 23, r - 17, c, r, base - 57, r - 47, base, 569, base,
      553, base - notch, 234, base - notch, 217, base, 51 - depth * 0.65, base,
      3, base - 56 + depth * 0.75, 13, c + 12, 3, c - 5, 3, b + 36, 22, b, 4, b - 23,
      4, a + 32, 29, a, 8, a - 30, 8, 55,
    ])
  }
  shell(flashing ? '#b8323e' : '#8da9cf', 0)
  shell(flashing ? '#fff0f2' : WHITE, 17)

  const stripe = mode.y - 10
  for (const x of [588, 627]) {
    poly(ctx, '#ff1d21', [x, stripe + 4, x + stripe * 0.72, 5, x + stripe * 0.72 + 24, 5, x + 24, stripe + 4])
  }
  poly(ctx, '#ff1d21', [12, h - 55, 32, h - 85, 46, h - 85, 21, h - 44])
  poly(ctx, '#ff1d21', [26, h - 39, 52, h - 79, 59, h - 69, 35, h - 28])

  const sy = screen.y
  const sh = screen.height
  plate(ctx, INK, 47, sy, 656, sh, 40)
  plate(ctx, flashing ? '#7a111a' : '#243e71', 52, sy + 5, 646, sh - 10, 37)
  // LED 数字窗黑底（实际数字由叠加的 DSEG7 <Text> 叶子层渲染）
  const screenPlate = getScreenPlate(box)
  plate(ctx, flashing ? '#2c0205' : '#000000', screenPlate.x, screenPlate.y, screenPlate.width, screenPlate.height, 33)
  for (const edge of [0, 750]) {
    ctx.save()
    ctx.translate(edge, sy + sh * 0.52)
    ctx.scale(edge ? -1 : 1, Math.min(1, sh / 230))
    poly(ctx, INK, [14, -77, 37, -53, 37, 53, 14, 77])
    poly(ctx, flashing ? PRIMARY_RED : CYAN, [19, -64, 32, -50, 32, 50, 19, 64])
    ctx.restore()
  }
  ctx.restore()
}

function drawModeRegion(ctx: Canvas2DLike, box: LayoutBox, state: GameState): void {
  const { mode } = box
  const bomb = state.mode === 'bomb'
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing

  ctx.save()
  const t = mode.y + 10
  const u = mode.y + mode.height - 11
  const slope = (u - t) * 0.38
  plate(ctx, INK, 41, mode.y, 668, mode.height, 36)
  const selectedBg = flashing ? PRIMARY_RED : CYAN
  poly(ctx, bomb ? KEY : selectedBg, [51, t + 32, 83, t, 369 + slope, t, 369 - slope, u, 78, u, 51, u - 27])
  poly(ctx, bomb ? selectedBg : KEY, [381 + slope, t, 667, t, 699, t + 32, 699, u - 27, 672, u, 381 - slope, u])
  const titleSize = Math.min(55, mode.height * 0.51)
  drawLabel(ctx, '计时挑战', 216, (t + u) / 2 + 2, titleSize, bomb ? WHITE : INK)
  drawLabel(ctx, '时间炸弹', 550, (t + u) / 2 + 2, titleSize, bomb ? (flashing ? WHITE : INK) : WHITE)
  ctx.restore()
}

function drawCenterRegion(ctx: Canvas2DLike, box: LayoutBox, state: GameState, clearBackground: boolean): void {
  const { dial, preset } = box
  const bomb = state.mode === 'bomb'
  const exploded = state.phase === 'exploded'
  const flashing = exploded && state.isExplosionFlashing
  const bayY = dial.y
  const bayH = preset.y + preset.height - dial.y

  ctx.save()
  if (clearBackground) {
    plate(ctx, flashing ? '#fff0f2' : WHITE, 24, bayY - 2, 702, bayH + 4, 8)
  }

  if (state.phase === 'idle') {
    const dy = dial.y
    const dh = dial.height
    const mid = dy + dh / 2
    for (const x of [26, 608]) {
      drawCap(ctx, x, dial, 116, false)
      ctx.fillStyle = WHITE
      ctx.fillRect(x + 35, mid - 10, 46, 10)
      if (x === 608) ctx.fillRect(x + 53, mid - 28, 10, 46)
    }
    plate(ctx, '#000000', 150, dy + 15, 450, dh - 30, 10)
    // 每格 1 秒，以当前目标秒数为中心连续平移，5 秒整点为长刻度
    for (let i = -8; i <= 8; i++) {
      const tickSecond = state.targetSeconds + i
      const isMajor = ((tickSecond % 5) + 5) % 5 === 0
      const length = dh * (isMajor ? 0.34 : 0.17)
      ctx.fillStyle = CYAN
      ctx.fillRect(372 + i * 25.5, mid + dh * 0.2 - length, 6, length)
    }
    poly(ctx, INK, [351, dy + 3, 399, dy + 3, 375, dy + 42])
    poly(ctx, CYAN, [358, dy + 7, 392, dy + 7, 375, dy + 34])

    PRESET_SECONDS.forEach((n, i) => {
      const x = 36 + i * 136
      const selected = n === state.targetSeconds
      drawCap(ctx, x, preset, 133, selected)
      drawLabel(ctx, `${n}秒`, x + 66, preset.y + preset.height / 2 - 5, Math.min(40, preset.height * 0.4), selected ? INK : WHITE, 'preset')
    })
  } else {
    plate(ctx, INK, 41, bayY, 668, bayH, 26)
    plate(ctx, flashing ? '#3d0810' : '#0b1429', 49, bayY + 8, 652, bayH - 16, 20)

    if (state.phase === 'result' && state.result) {
      const line1Y = bayY + bayH * 0.35
      const line2Y = bayY + bayH * 0.72
      drawLabel(ctx, state.result.deviationText, 375, line1Y, Math.min(42, bayH * 0.24), CYAN, 'regular')
      drawLabel(ctx, state.result.rating.display, 375, line2Y, Math.min(46, bayH * 0.27), WHITE, 'regular')
    } else if (exploded) {
      const line1Y = bayY + bayH * 0.36
      const line2Y = bayY + bayH * 0.72
      drawLabel(ctx, '💥 BOOM!', 375, line1Y, Math.min(50, bayH * 0.3), LED_ALERT, 'regular')
      drawLabel(ctx, '当前玩家出局', 375, line2Y, Math.min(42, bayH * 0.24), WHITE, 'regular')
    } else if (state.phase === 'paused') {
      drawCenterStatusRow(ctx, bayY, bayH, 'pause', '已暂停', CYAN)
    } else if (bomb) {
      drawCenterStatusRow(ctx, bayY, bayH, 'bomb', '计时中', PRIMARY_AMBER)
    } else {
      drawChallengeStatus(ctx, bayY + bayH / 2, bayH, state.targetSeconds)
    }
  }
  ctx.restore()
}

function drawPrimaryRegion(
  ctx: Canvas2DLike,
  box: LayoutBox,
  state: GameState,
  pressed = false,
  clearBackground = false,
): void {
  const { start } = box
  const py = start.y
  const ph = start.height
  const label = getPrimaryLabel(state)
  const theme = PRIMARY_BUTTON_COLORS[label]
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing
  const offset = pressed ? PRIMARY_PRESS_OFFSET : 0
  const capColor = pressed ? blendColor(WHITE, theme.background, theme.pressedOverlayAlpha) : theme.background

  ctx.save()
  if (clearBackground) {
    plate(ctx, flashing ? '#fff0f2' : WHITE, 54, py - 2, 642, ph + 4, 8)
  }
  plate(ctx, INK, 58, py + offset, 634, ph - offset, 43)
  plate(ctx, capColor, 68, py + 8 + offset, 614, ph - 30, 36)
  poly(ctx, WHITE, [92, py + 62 + offset, 120, py + 20 + offset, 171, py + 18 + offset])
  ctx.save()
  ctx.translate(375, py + ph / 2 - 9 + offset)
  ctx.scale(1.18, 1)
  drawLabel(ctx, label, 0, 0, Math.min(104, (ph - 30) * 0.74), theme.textColor)
  ctx.restore()
  ctx.restore()
}

export function drawMechaFull(ctx: Canvas2DLike, box: LayoutBox, state: GameState): void {
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing
  drawStaticShell(ctx, box, flashing)
  drawModeRegion(ctx, box, state)
  drawCenterRegion(ctx, box, state, false)
  drawPrimaryRegion(ctx, box, state, false, false)
}

function modeRegionKey(state: GameState): string {
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing ? 1 : 0
  return `${state.mode}|${flashing}`
}

function centerRegionKey(state: GameState): string {
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing ? 1 : 0
  if (state.phase === 'idle') {
    return `idle|${state.targetSeconds}|${flashing}`
  }
  const resultKey = state.result ? `${state.result.deviationText}|${state.result.rating.display}` : ''
  return `${state.phase}|${state.mode}|${state.targetSeconds}|${flashing}|${resultKey}`
}

function primaryRegionKey(state: GameState): string {
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing ? 1 : 0
  return `${getPrimaryLabel(state)}|${flashing}`
}

export interface PanelRenderer {
  readonly box: LayoutBox
  getHitZones(state: GameState): HitZone[]
  render(state: GameState): RenderKind
  setPrimaryPressed(pressed: boolean): RenderKind
}

/**
 * 面板 Canvas 2D 渲染器：只负责静态外壳、黑屏底板、模式拨片、中央区及主键的脏区重绘。
 * 实时 LED 数字读数与切模式确认弹窗分别由独立叶子组件（DSEG7 字体层 / DOM 遮罩层）承载，
 * 读数刷新无需重画 Canvas，弹窗切入仅在主键按下时局部复位。
 */
export function createPanelRenderer({ node, width, height }: PanelCanvas): PanelRenderer {
  const box = computeLayout(width, height)
  node.width = Math.round(width * 3)
  node.height = Math.round(height * 3)
  const ctx = node.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  ctx.scale(node.width / 750, node.height / box.h)

  let lastState: GameState | null = null
  let lastShellFlashing: boolean | null = null
  let lastModeKey: string | null = null
  let lastCenterKey: string | null = null
  let lastPrimaryKey: string | null = null
  let primaryPressed = false

  return {
    box,
    getHitZones(state: GameState) {
      return getHitZones(box, state.phase, getPrimaryLabel(state), state.surface, state.pendingSwitchMode)
    },
    setPrimaryPressed(pressed: boolean): RenderKind {
      if (!lastState || primaryPressed === pressed || lastState.pendingSwitchMode !== null) {
        return 'none'
      }
      primaryPressed = pressed
      drawPrimaryRegion(ctx, box, lastState, primaryPressed, true)
      return 'partial'
    },
    render(state: GameState): RenderKind {
      if (lastState === state) return 'none'

      const flashing = state.phase === 'exploded' && state.isExplosionFlashing
      const needFullShell = lastState === null || lastShellFlashing !== flashing

      if (needFullShell) {
        primaryPressed = false
        drawStaticShell(ctx, box, flashing)
        drawModeRegion(ctx, box, state)
        drawCenterRegion(ctx, box, state, false)
        drawPrimaryRegion(ctx, box, state, false, false)
        lastState = state
        lastShellFlashing = flashing
        lastModeKey = modeRegionKey(state)
        lastCenterKey = centerRegionKey(state)
        lastPrimaryKey = primaryRegionKey(state)
        return 'full'
      }

      const nextModeKey = modeRegionKey(state)
      const nextCenterKey = centerRegionKey(state)
      const nextPrimaryKey = primaryRegionKey(state)
      let dirty = false

      if (nextModeKey !== lastModeKey) {
        drawModeRegion(ctx, box, state)
        lastModeKey = nextModeKey
        dirty = true
      }

      if (nextCenterKey !== lastCenterKey) {
        drawCenterRegion(ctx, box, state, true)
        lastCenterKey = nextCenterKey
        dirty = true
      }

      if (nextPrimaryKey !== lastPrimaryKey || (primaryPressed && state.pendingSwitchMode !== null)) {
        primaryPressed = false
        drawPrimaryRegion(ctx, box, state, false, true)
        lastPrimaryKey = nextPrimaryKey
        dirty = true
      }

      lastState = state
      return dirty ? 'partial' : 'none'
    },
  }
}
