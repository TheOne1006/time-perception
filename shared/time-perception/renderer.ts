import { DASH_LED_ALPHA, PRESET_SECONDS, type GameMode } from './config'
import {
  formatCents,
  getDisplaySpec,
  getPrimaryLabel,
  type DisplaySpec,
  type GameState,
  type PrimaryButtonLabel,
} from './game'
import {
  computeLayout,
  getHitZones,
  getSwitchModalLayout,
  type HitZone,
  type LayoutBox,
  type RowBox,
} from './layout'

const INK = '#04091c'
const CYAN = '#00f2f5'
const KEY = '#19243e'
const WHITE = '#ffffff'
const LED = '#ff100d'
const LED_ALERT = '#ff2a2a'
const PRIMARY_RED = '#fc1c23'
export const PRIMARY_AMBER = '#ff8a00'
const MUTED_TEXT = '#9cb3d9'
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

// 标准 7-bit 七段数码管位掩码：bit0=a(顶), bit1=b(右上), bit2=c(右下), bit3=d(底), bit4=e(左下), bit5=f(左上), bit6=g(中横)
export const SEGMENT_BITMASK: Readonly<Record<string, number>> = {
  '0': 0x3f,
  '1': 0x06,
  '2': 0x5b,
  '3': 0x4f,
  '4': 0x66,
  '5': 0x6d,
  '6': 0x7d,
  '7': 0x07,
  '8': 0x7f,
  '9': 0x6f,
  '-': 0x40,
}

// 预定义 7 段笔画多边形顶点（a..g），避免每帧动态构造坐标数组
const SEGMENT_POLYS: readonly (readonly number[])[] = [
  [13, 12, 25, 0, 72, 0, 84, 12, 72, 24, 25, 24], // a
  [85, 15, 97, 27, 97, 66, 85, 78, 73, 66, 73, 27], // b
  [85, 84, 97, 96, 97, 135, 85, 147, 73, 135, 73, 96], // c
  [13, 150, 25, 138, 72, 138, 84, 150, 72, 162, 25, 162], // d
  [12, 84, 24, 96, 24, 135, 12, 147, 0, 135, 0, 96], // e
  [12, 15, 24, 27, 24, 66, 12, 78, 0, 66, 0, 27], // f
  [13, 81, 25, 69, 72, 69, 84, 81, 72, 93, 25, 93], // g
]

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

export type RenderKind = 'none' | 'display' | 'partial' | 'full'

interface DisplaySnapshot {
  readonly layoutKey: string
  readonly text: string
}

type StatusIconKind = 'stopwatch' | 'bomb' | 'pause'

function poly(ctx: Canvas2DLike, color: string, coords: readonly number[]) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(coords[0], coords[1])
  for (let i = 2; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i + 1])
  ctx.closePath()
  ctx.fill()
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

function drawLabel(ctx: Canvas2DLike, text: string, x: number, y: number, size: number, color: string, italic = true) {
  ctx.save()
  ctx.translate(x, y)
  if (italic) ctx.transform(1, 0, -0.15, 1, 0, 0)
  ctx.font = `bold ${Math.round(size)}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = size * 0.047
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

function drawSevenSegmentGlyph(ctx: Canvas2DLike, mask: number, color: string): void {
  for (let bit = 0; bit < 7; bit++) {
    if ((mask & (1 << bit)) !== 0) {
      poly(ctx, color, SEGMENT_POLYS[bit])
    }
  }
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

function drawStopwatchIcon(ctx: Canvas2DLike, cx: number, cy: number, size: number): void {
  const r = size * 0.44
  const innerR = r * 0.72
  const cut = r * 0.42
  const innerCut = innerR * 0.42
  // 顶部秒表按柄
  ctx.fillStyle = CYAN
  ctx.fillRect(cx - r * 0.24, cy - r - size * 0.14, r * 0.48, size * 0.12)
  // 机甲八边形表壳与表盘
  plate(ctx, CYAN, cx - r, cy - r + size * 0.04, r * 2, r * 2, cut)
  plate(ctx, '#0b1429', cx - innerR, cy - innerR + size * 0.04, innerR * 2, innerR * 2, innerCut)
  // 表针（竖直分针 + 斜向脉冲指针）
  const dialCy = cy + size * 0.04
  ctx.fillStyle = CYAN
  ctx.fillRect(cx - 2, dialCy - innerR * 0.65, 4, innerR * 0.72)
  poly(ctx, WHITE, [
    cx - 2,
    dialCy - 2,
    cx + innerR * 0.56,
    dialCy - innerR * 0.36,
    cx + innerR * 0.64,
    dialCy - innerR * 0.18,
    cx + 2,
    dialCy + 2,
  ])
}

function drawBombIcon(ctx: Canvas2DLike, cx: number, cy: number, size: number): void {
  const r = size * 0.4
  const bodyCy = cy + size * 0.08
  const cut = r * 0.46
  // 炸弹壳体
  plate(ctx, PRIMARY_AMBER, cx - r, bodyCy - r, r * 2, r * 2, cut)
  const innerR = r * 0.74
  plate(ctx, '#241406', cx - innerR, bodyCy - innerR, innerR * 2, innerR * 2, innerR * 0.46)
  // 壳体左上高光切角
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
  // 引线与火花菱形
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

  if (icon === 'stopwatch') {
    drawStopwatchIcon(ctx, iconCx, centerY, iconSize)
  } else if (icon === 'bomb') {
    drawBombIcon(ctx, iconCx, centerY, iconSize)
  } else {
    drawPauseBadgeIcon(ctx, iconCx, centerY, iconSize)
  }
  drawLabel(ctx, text, textCx, centerY + 1, fontSize, color, false)
}

function renderDisplaySpec(
  ctx: Canvas2DLike,
  box: LayoutBox,
  spec: DisplaySpec,
  flashing: boolean,
  prevSnapshot: DisplaySnapshot | null,
  alpha = 1,
): { snapshot: DisplaySnapshot; changed: boolean } {
  const { y: sy, height: sh } = box.screen
  const bgColor = flashing ? '#2c0205' : '#000000'
  const quantizedAlpha = Math.round(Math.max(0, Math.min(1, alpha)) * 100) / 100

  const isDash = spec.kind === 'dash'
  const digits = spec.text
  const effectiveAlpha = isDash ? DASH_LED_ALPHA : quantizedAlpha
  const baseDigitColor = spec.kind === 'exploded' ? LED_ALERT : LED
  const digitColor = blendColor(baseDigitColor, bgColor, effectiveAlpha)
  const unitColor = blendColor(WHITE, bgColor, effectiveAlpha)
  const isNarrowOne = spec.kind === 'digits' && spec.narrowHundreds
  const extraFullDigits = !isNarrowOne && digits.length > 5 ? digits.length - 5 : 0
  const leftGap = !isNarrowOne && extraFullDigits === 0 && digits[0] === '1' ? 73 : 0

  const layoutKey = `${spec.kind}|${digits.length}|${isNarrowOne ? 1 : 0}|${leftGap}|${bgColor}|${digitColor}`
  const snapshot: DisplaySnapshot = { layoutKey, text: digits }

  if (prevSnapshot && prevSnapshot.layoutKey === layoutKey && prevSnapshot.text === digits) {
    return { snapshot, changed: false }
  }

  const baseSize = Math.min(1.04, (sh - 46) / 166)
  const scaleDown = extraFullDigits > 0 ? Math.max(0.72, 1 - extraFullDigits * 0.16) : 1
  const size = baseSize * scaleDown
  const wide = Math.max(size, 0.94 * scaleDown)
  const groupWidth = 454 + (isNarrowOne ? 36 : 0) + extraFullDigits * 106 - leftGap
  const unitOffset = isDash ? 0 : 56

  const canSlotDiff =
    prevSnapshot !== null && prevSnapshot.layoutKey === layoutKey && prevSnapshot.text.length === digits.length

  ctx.save()
  if (!canSlotDiff) {
    // 布局变化、首次进入或闪红/透明度变化时整窗清屏，确保 99 ↔ 100 往返零残影
    plate(ctx, bgColor, 63, sy + 16, 624, sh - 32, 33)
  }

  ctx.save()
  ctx.translate(375 - ((groupWidth + unitOffset + 2 * leftGap) * wide) / 2, sy + sh / 2 - 77 * size)
  ctx.scale(wide, size)
  ctx.transform(1, 0, -0.1, 1, 16, 0)

  for (let i = 0; i < digits.length; i++) {
    const ch = digits[i]
    if (ch === '.') {
      if (!canSlotDiff) {
        plate(ctx, digitColor, 0, 136, 21, 23, 4)
      }
      ctx.translate(34, 0)
      continue
    }
    if (i === 0 && isNarrowOne) ctx.translate(-70, 0)

    if (!canSlotDiff) {
      drawSevenSegmentGlyph(ctx, SEGMENT_BITMASK[ch] ?? 0, digitColor)
    } else if (prevSnapshot.text[i] !== ch) {
      // 按位脏矩形 Diff：仅清空并重绘发生变化的单个数字槽
      ctx.fillStyle = bgColor
      ctx.fillRect(-3, -3, 103, 168)
      drawSevenSegmentGlyph(ctx, SEGMENT_BITMASK[ch] ?? 0, digitColor)
    }
    ctx.translate(106, 0)
  }
  ctx.restore()

  if (!canSlotDiff && !isDash) {
    drawLabel(
      ctx,
      '秒',
      375 + (groupWidth / 2 + 13) * wide,
      sy + sh / 2 + 55 * size,
      Math.max(30, 41 * size),
      unitColor,
    )
  }
  ctx.restore()
  return { snapshot, changed: true }
}

export function drawDisplayWindow(ctx: Canvas2DLike, box: LayoutBox, state: GameState, alpha = 1): void {
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing
  renderDisplaySpec(ctx, box, getDisplaySpec(state), flashing, null, alpha)
}

function drawStaticShell(ctx: Canvas2DLike, box: LayoutBox, flashing: boolean): void {
  const { h, mode, screen, start } = box
  ctx.save()
  ctx.fillStyle = flashing ? '#26030a' : '#030e25'
  ctx.fillRect(0, 0, 750, h)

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
      drawLabel(ctx, `${n}秒`, x + 66, preset.y + preset.height / 2 - 5, Math.min(40, preset.height * 0.4), selected ? INK : WHITE)
    })
  } else {
    plate(ctx, INK, 41, bayY, 668, bayH, 26)
    plate(ctx, flashing ? '#3d0810' : '#0b1429', 49, bayY + 8, 652, bayH - 16, 20)

    if (state.phase === 'result' && state.result) {
      const line1Y = bayY + bayH * 0.35
      const line2Y = bayY + bayH * 0.72
      drawLabel(ctx, state.result.deviationText, 375, line1Y, Math.min(42, bayH * 0.24), CYAN, false)
      drawLabel(ctx, state.result.rating.display, 375, line2Y, Math.min(46, bayH * 0.27), WHITE, false)
    } else if (exploded) {
      const line1Y = bayY + bayH * 0.36
      const line2Y = bayY + bayH * 0.72
      drawLabel(ctx, '💥 BOOM!', 375, line1Y, Math.min(50, bayH * 0.3), LED_ALERT, false)
      drawLabel(ctx, '当前玩家出局', 375, line2Y, Math.min(42, bayH * 0.24), WHITE, false)
    } else if (state.phase === 'paused') {
      drawCenterStatusRow(ctx, bayY, bayH, 'pause', '已暂停', CYAN)
    } else if (bomb) {
      drawCenterStatusRow(ctx, bayY, bayH, 'bomb', '计时中', PRIMARY_AMBER)
    } else {
      drawCenterStatusRow(ctx, bayY, bayH, 'stopwatch', `目标 ${state.targetSeconds} 秒`, CYAN)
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

function drawSwitchModalOverlay(ctx: Canvas2DLike, box: LayoutBox, targetMode: GameMode): void {
  const m = getSwitchModalLayout(box)
  const targetName = targetMode === 'challenge' ? '计时挑战' : '时间炸弹'

  ctx.save()
  ctx.fillStyle = 'rgba(4, 9, 28, 0.72)'
  ctx.fillRect(0, 0, 750, box.h)

  plate(ctx, CYAN, m.cardX - 3, m.cardY - 3, m.cardW + 6, m.cardH + 6, 30)
  plate(ctx, INK, m.cardX, m.cardY, m.cardW, m.cardH, 28)
  plate(ctx, '#0d1730', m.cardX + 8, m.cardY + 8, m.cardW - 16, m.cardH - 16, 22)

  drawLabel(ctx, `切换到${targetName}？`, 375, m.titleY, 44, WHITE, false)
  drawLabel(ctx, '当前对局进度将被重置', 375, m.bodyY, 30, MUTED_TEXT, false)

  plate(ctx, INK, m.cancelX, m.btnY, m.btnW, m.btnH, 20)
  plate(ctx, KEY, m.cancelX + 5, m.btnY + 5, m.btnW - 10, m.btnH - 14, 16)
  drawLabel(ctx, '继续当前', m.cancelX + m.btnW / 2, m.btnY + m.btnH / 2 - 2, 34, WHITE, false)

  plate(ctx, INK, m.confirmX, m.btnY, m.btnW, m.btnH, 20)
  plate(ctx, PRIMARY_RED, m.confirmX + 5, m.btnY + 5, m.btnW - 10, m.btnH - 14, 16)
  drawLabel(ctx, '确认切换', m.confirmX + m.btnW / 2, m.btnY + m.btnH / 2 - 2, 34, WHITE, false)
  ctx.restore()
}

export function drawMechaFull(ctx: Canvas2DLike, box: LayoutBox, state: GameState): void {
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing
  drawStaticShell(ctx, box, flashing)
  drawModeRegion(ctx, box, state)
  drawCenterRegion(ctx, box, state, false)
  drawPrimaryRegion(ctx, box, state, false, false)
  drawDisplayWindow(ctx, box, state)
  if (state.pendingSwitchMode !== null) {
    drawSwitchModalOverlay(ctx, box, state.pendingSwitchMode)
  }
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
  updateLiveReadout(displayMs: number, alpha?: number): RenderKind
  setPrimaryPressed(pressed: boolean): RenderKind
}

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
  let lastModalMode: GameMode | null = null
  let lastDisplay: DisplaySnapshot | null = null
  let lastLiveReadout: { readonly displayMs: number; readonly alpha: number } | null = null
  let primaryPressed = false

  const makeLiveSpec = (displayMs: number): DisplaySpec => {
    const text = formatCents(Math.floor(Math.max(0, displayMs) / 10))
    return {
      kind: 'digits',
      text,
      narrowHundreds: text.length === 6 && text[0] === '1',
    }
  }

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
    updateLiveReadout(displayMs: number, alpha = 1): RenderKind {
      lastLiveReadout = { displayMs, alpha }
      if (lastState && lastState.pendingSwitchMode !== null) {
        return 'none'
      }
      const { snapshot, changed } = renderDisplaySpec(ctx, box, makeLiveSpec(displayMs), false, lastDisplay, alpha)
      lastDisplay = snapshot
      return changed ? 'display' : 'none'
    },
    render(state: GameState): RenderKind {
      if (lastState === state) return 'none'

      const isChallengeLive = state.mode === 'challenge' && state.phase === 'running' && !state.isReadoutHidden
      if (!isChallengeLive) {
        lastLiveReadout = null
      }

      const flashing = state.phase === 'exploded' && state.isExplosionFlashing
      const modalChanged = lastState !== null && lastModalMode !== state.pendingSwitchMode

      // 确认弹窗保持打开且外壳未发生闪红切换时，跳过底层重绘，避免覆盖弹窗
      if (lastState !== null && state.pendingSwitchMode !== null && !modalChanged && lastShellFlashing === flashing) {
        lastState = state
        return 'none'
      }

      const needFullShell =
        lastState === null ||
        lastShellFlashing !== flashing ||
        (modalChanged && state.pendingSwitchMode === null)

      if (needFullShell) {
        primaryPressed = false
        drawStaticShell(ctx, box, flashing)
        drawModeRegion(ctx, box, state)
        drawCenterRegion(ctx, box, state, false)
        drawPrimaryRegion(ctx, box, state, false, false)
        const useCachedLive = isChallengeLive && lastLiveReadout !== null && lastLiveReadout.displayMs > state.displayMs
        const displaySpec = useCachedLive && lastLiveReadout ? makeLiveSpec(lastLiveReadout.displayMs) : getDisplaySpec(state)
        const displayAlpha = useCachedLive && lastLiveReadout ? lastLiveReadout.alpha : 1
        const { snapshot } = renderDisplaySpec(ctx, box, displaySpec, flashing, null, displayAlpha)
        if (state.pendingSwitchMode !== null) {
          drawSwitchModalOverlay(ctx, box, state.pendingSwitchMode)
        }
        lastState = state
        lastShellFlashing = flashing
        lastModeKey = modeRegionKey(state)
        lastCenterKey = centerRegionKey(state)
        lastPrimaryKey = primaryRegionKey(state)
        lastModalMode = state.pendingSwitchMode
        lastDisplay = snapshot
        return 'full'
      }

      if (modalChanged && state.pendingSwitchMode !== null) {
        primaryPressed = false
        drawSwitchModalOverlay(ctx, box, state.pendingSwitchMode)
        lastModalMode = state.pendingSwitchMode
        lastState = state
        return 'partial'
      }

      const nextModeKey = modeRegionKey(state)
      const nextCenterKey = centerRegionKey(state)
      const nextPrimaryKey = primaryRegionKey(state)
      let nonDisplayDirty = false

      if (nextModeKey !== lastModeKey) {
        drawModeRegion(ctx, box, state)
        lastModeKey = nextModeKey
        nonDisplayDirty = true
      }

      if (nextCenterKey !== lastCenterKey) {
        drawCenterRegion(ctx, box, state, true)
        lastCenterKey = nextCenterKey
        nonDisplayDirty = true
      }

      if (nextPrimaryKey !== lastPrimaryKey) {
        primaryPressed = false
        drawPrimaryRegion(ctx, box, state, false, true)
        lastPrimaryKey = nextPrimaryKey
        nonDisplayDirty = true
      }

      const { snapshot, changed: displayChanged } = renderDisplaySpec(
        ctx,
        box,
        getDisplaySpec(state),
        flashing,
        lastDisplay,
        1,
      )
      lastDisplay = snapshot
      lastState = state

      if (nonDisplayDirty) return 'partial'
      return displayChanged ? 'display' : 'none'
    },
  }
}
