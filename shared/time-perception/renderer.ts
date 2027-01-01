import { PRESET_SECONDS } from './config'
import { formatCents, getDisplaySpec, getPrimaryLabel, type DisplaySpec, type GameState } from './game'
import { computeLayout, getHitZones, type HitZone, type LayoutBox, type RowBox } from './layout'

const INK = '#04091c'
const CYAN = '#00f2f5'
const KEY = '#19243e'
const KEY_LOCKED = '#10182b'
const WHITE = '#ffffff'
const LED = '#ff100d'
const LED_ALERT = '#ff2a2a'
const PRIMARY_RED = '#fc1c23'
const MUTED_TEXT = '#9cb3d9'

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

  if (spec.kind === 'hidden') {
    const snapshot: DisplaySnapshot = {
      layoutKey: `hidden|${bgColor}`,
      text: '',
    }
    if (prevSnapshot && prevSnapshot.layoutKey === snapshot.layoutKey) {
      return { snapshot, changed: false }
    }
    ctx.save()
    plate(ctx, bgColor, 63, sy + 16, 624, sh - 32, 33)
    ctx.restore()
    return { snapshot, changed: true }
  }

  const digits = spec.text
  const baseDigitColor = spec.kind === 'exploded' ? LED_ALERT : LED
  const digitColor = blendColor(baseDigitColor, bgColor, quantizedAlpha)
  const unitColor = blendColor(WHITE, bgColor, quantizedAlpha)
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

  const canSlotDiff = prevSnapshot !== null && prevSnapshot.layoutKey === layoutKey && prevSnapshot.text.length === digits.length

  ctx.save()
  if (!canSlotDiff) {
    // 布局变化、首次进入或闪红/透明度变化时整窗清屏，确保 99 ↔ 100 往返零残影
    plate(ctx, bgColor, 63, sy + 16, 624, sh - 32, 33)
  }

  ctx.save()
  ctx.translate(375 - ((groupWidth + 56 + 2 * leftGap) * wide) / 2, sy + sh / 2 - 77 * size)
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

  if (!canSlotDiff) {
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
  const locked = state.phase !== 'idle'
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing

  ctx.save()
  const t = mode.y + 10
  const u = mode.y + mode.height - 11
  const slope = (u - t) * 0.38
  plate(ctx, INK, 41, mode.y, 668, mode.height, 36)
  const unselectedBg = locked ? KEY_LOCKED : KEY
  const selectedBg = flashing ? PRIMARY_RED : CYAN
  poly(ctx, bomb ? unselectedBg : selectedBg, [51, t + 32, 83, t, 369 + slope, t, 369 - slope, u, 78, u, 51, u - 27])
  poly(ctx, bomb ? selectedBg : unselectedBg, [381 + slope, t, 667, t, 699, t + 32, 699, u - 27, 672, u, 381 - slope, u])
  const titleSize = Math.min(55, mode.height * 0.51)
  drawLabel(ctx, '计时挑战', 216, (t + u) / 2 + 2, titleSize, bomb ? (locked ? MUTED_TEXT : WHITE) : INK)
  drawLabel(ctx, '时间炸弹', 550, (t + u) / 2 + 2, titleSize, bomb ? (flashing ? WHITE : INK) : locked ? MUTED_TEXT : WHITE)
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
      const line1Y = bayY + bayH * 0.36
      const line2Y = bayY + bayH * 0.72
      drawLabel(ctx, '已暂停交接', 375, line1Y, Math.min(44, bayH * 0.26), CYAN, false)
      drawLabel(ctx, '请交给下一位点击「继续」', 375, line2Y, Math.min(34, bayH * 0.2), MUTED_TEXT, false)
    } else {
      const line1Y = bayY + bayH * 0.36
      const line2Y = bayY + bayH * 0.72
      const headline = bomb ? '时间炸弹运行中' : `目标 ${state.targetSeconds} 秒`
      const hint = bomb ? '随时点「暂停」交接给下一位' : '凭感觉点击「停止」'
      drawLabel(ctx, headline, 375, line1Y, Math.min(42, bayH * 0.25), CYAN, false)
      drawLabel(ctx, hint, 375, line2Y, Math.min(34, bayH * 0.2), MUTED_TEXT, false)
    }
  }
  ctx.restore()
}

function drawPrimaryRegion(ctx: Canvas2DLike, box: LayoutBox, state: GameState): void {
  const { start } = box
  const py = start.y
  const ph = start.height
  ctx.save()
  plate(ctx, INK, 58, py, 634, ph, 43)
  plate(ctx, PRIMARY_RED, 68, py + 8, 614, ph - 30, 36)
  poly(ctx, WHITE, [92, py + 62, 120, py + 20, 171, py + 18])
  ctx.save()
  ctx.translate(375, py + ph / 2 - 9)
  ctx.scale(1.18, 1)
  drawLabel(ctx, getPrimaryLabel(state), 0, 0, Math.min(104, (ph - 30) * 0.74), WHITE)
  ctx.restore()
  ctx.restore()
}

export function drawMechaFull(ctx: Canvas2DLike, box: LayoutBox, state: GameState): void {
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing
  drawStaticShell(ctx, box, flashing)
  drawModeRegion(ctx, box, state)
  drawCenterRegion(ctx, box, state, false)
  drawPrimaryRegion(ctx, box, state)
  drawDisplayWindow(ctx, box, state)
}

function modeRegionKey(state: GameState): string {
  const locked = state.phase !== 'idle' ? 1 : 0
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing ? 1 : 0
  return `${state.mode}|${locked}|${flashing}`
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
  return getPrimaryLabel(state)
}

export interface PanelRenderer {
  readonly box: LayoutBox
  getHitZones(state: GameState): HitZone[]
  render(state: GameState): RenderKind
  updateLiveReadout(displayMs: number, alpha?: number): RenderKind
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
  let lastDisplay: DisplaySnapshot | null = null

  return {
    box,
    getHitZones(state: GameState) {
      return getHitZones(box, state.phase, getPrimaryLabel(state), state.surface)
    },
    updateLiveReadout(displayMs: number, alpha = 1): RenderKind {
      const text = formatCents(Math.floor(Math.max(0, displayMs) / 10))
      const spec: DisplaySpec = {
        kind: 'digits',
        text,
        narrowHundreds: text.length === 6 && text[0] === '1',
      }
      const { snapshot, changed } = renderDisplaySpec(ctx, box, spec, false, lastDisplay, alpha)
      lastDisplay = snapshot
      return changed ? 'display' : 'none'
    },
    render(state: GameState): RenderKind {
      if (lastState === state) return 'none'

      const flashing = state.phase === 'exploded' && state.isExplosionFlashing
      const needFullShell = lastState === null || lastShellFlashing !== flashing

      if (needFullShell) {
        drawStaticShell(ctx, box, flashing)
        drawModeRegion(ctx, box, state)
        drawCenterRegion(ctx, box, state, false)
        drawPrimaryRegion(ctx, box, state)
        const { snapshot } = renderDisplaySpec(ctx, box, getDisplaySpec(state), flashing, null, 1)
        lastState = state
        lastShellFlashing = flashing
        lastModeKey = modeRegionKey(state)
        lastCenterKey = centerRegionKey(state)
        lastPrimaryKey = primaryRegionKey(state)
        lastDisplay = snapshot
        return 'full'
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
        drawPrimaryRegion(ctx, box, state)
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
