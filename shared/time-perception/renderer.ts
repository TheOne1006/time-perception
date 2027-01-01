import { PRESET_SECONDS } from './config'
import { getDisplaySpec, getPrimaryLabel, type GameState } from './game'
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

const SEGMENTS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']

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

export type RenderKind = 'none' | 'display' | 'full'

function poly(ctx: Canvas2DLike, color: string, ...p: number[]) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(p[0], p[1])
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1])
  ctx.closePath()
  ctx.fill()
}

function plate(ctx: Canvas2DLike, color: string, x: number, y: number, w: number, height: number, cut: number) {
  const r = x + w
  const b = y + height
  poly(
    ctx,
    color,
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
  )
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

export function drawDisplayWindow(ctx: Canvas2DLike, box: LayoutBox, state: GameState): void {
  const { y: sy, height: sh } = box.screen
  ctx.save()
  // 仅清空并重绘黑色数字窗内部，确保 99 ↔ 100 往返零残影。
  const flashing = state.phase === 'exploded' && state.isExplosionFlashing
  plate(ctx, flashing ? '#2c0205' : '#000000', 63, sy + 16, 624, sh - 32, 33)

  const spec = getDisplaySpec(state)
  if (spec.kind === 'hidden') {
    ctx.restore()
    return
  }

  const digits = spec.text
  const digitColor = spec.kind === 'exploded' ? LED_ALERT : LED
  const isNarrowOne = spec.kind === 'digits' && spec.narrowHundreds
  const extraFullDigits = !isNarrowOne && digits.length > 5 ? digits.length - 5 : 0

  const baseSize = Math.min(1.04, (sh - 46) / 166)
  const scaleDown = extraFullDigits > 0 ? Math.max(0.72, 1 - extraFullDigits * 0.16) : 1
  const size = baseSize * scaleDown
  const wide = Math.max(size, 0.94 * scaleDown)

  const leftGap = !isNarrowOne && extraFullDigits === 0 && digits[0] === '1' ? 73 : 0
  const groupWidth = 454 + (isNarrowOne ? 36 : 0) + extraFullDigits * 106 - leftGap

  ctx.save()
  ctx.translate(375 - ((groupWidth + 56 + 2 * leftGap) * wide) / 2, sy + sh / 2 - 77 * size)
  ctx.scale(wide, size)
  ctx.transform(1, 0, -0.1, 1, 16, 0)

  for (let i = 0; i < digits.length; i++) {
    const ch = digits[i]
    if (ch === '.') {
      plate(ctx, digitColor, 0, 136, 21, 23, 4)
      ctx.translate(34, 0)
      continue
    }
    if (i === 0 && isNarrowOne) ctx.translate(-70, 0)
    const on = SEGMENTS[Number(ch)] ?? ''
    const bar = (y: number) =>
      poly(ctx, digitColor, 13, y, 25, y - 12, 72, y - 12, 84, y, 72, y + 12, 25, y + 12)
    const stem = (x: number, y: number) =>
      poly(ctx, digitColor, x, y, x + 12, y + 12, x + 12, y + 51, x, y + 63, x - 12, y + 51, x - 12, y + 12)
    if (on.includes('a')) bar(12)
    if (on.includes('b')) stem(85, 15)
    if (on.includes('c')) stem(85, 84)
    if (on.includes('d')) bar(150)
    if (on.includes('e')) stem(12, 84)
    if (on.includes('f')) stem(12, 15)
    if (on.includes('g')) bar(81)
    ctx.translate(106, 0)
  }
  ctx.restore()

  drawLabel(
    ctx,
    '秒',
    375 + (groupWidth / 2 + 13) * wide,
    sy + sh / 2 + 55 * size,
    Math.max(30, 41 * size),
    WHITE,
  )
  ctx.restore()
}

export function drawMechaFull(ctx: Canvas2DLike, box: LayoutBox, state: GameState): void {
  const { h, mode, screen, dial, preset, start } = box
  const bomb = state.mode === 'bomb'
  const locked = state.phase !== 'idle'
  const exploded = state.phase === 'exploded'
  const flashing = exploded && state.isExplosionFlashing

  ctx.save()
  ctx.fillStyle = flashing ? '#26030a' : '#030e25'
  ctx.fillRect(0, 0, 750, h)

  // 外壳的侧边缺口跟随显示窗和按键移动
  const a = screen.y + 21
  const b = screen.y + screen.height
  const c = start.y + 14
  const shell = (color: string, depth: number) => {
    const r = 746 - depth
    const base = h - 3 - depth * 0.75
    const notch = Math.min(13, h * 0.012)
    poly(
      ctx,
      color,
      60,
      3,
      696,
      3,
      746,
      53,
      746,
      a - 32 - depth * 2,
      721 - depth,
      a - depth,
      746,
      a + 31,
      746,
      b - 22 - depth,
      727 - depth,
      b + 10 - depth * 0.4,
      746,
      b + 38,
      746,
      b + 92,
      r,
      b + 92 + depth,
      r,
      c - 23,
      r - 17,
      c,
      r,
      base - 57,
      r - 47,
      base,
      569,
      base,
      553,
      base - notch,
      234,
      base - notch,
      217,
      base,
      51 - depth * 0.65,
      base,
      3,
      base - 56 + depth * 0.75,
      13,
      c + 12,
      3,
      c - 5,
      3,
      b + 36,
      22,
      b,
      4,
      b - 23,
      4,
      a + 32,
      29,
      a,
      8,
      a - 30,
      8,
      55,
    )
  }
  shell(flashing ? '#b8323e' : '#8da9cf', 0)
  shell(flashing ? '#fff0f2' : WHITE, 17)

  const stripe = mode.y - 10
  for (const x of [588, 627]) {
    poly(ctx, '#ff1d21', x, stripe + 4, x + stripe * 0.72, 5, x + stripe * 0.72 + 24, 5, x + 24, stripe + 4)
  }
  poly(ctx, '#ff1d21', 12, h - 55, 32, h - 85, 46, h - 85, 21, h - 44)
  poly(ctx, '#ff1d21', 26, h - 39, 52, h - 79, 59, h - 69, 35, h - 28)

  // 模式双拨片
  const t = mode.y + 10
  const u = mode.y + mode.height - 11
  const slope = (u - t) * 0.38
  plate(ctx, INK, 41, mode.y, 668, mode.height, 36)
  const unselectedBg = locked ? KEY_LOCKED : KEY
  const selectedBg = flashing ? PRIMARY_RED : CYAN
  poly(ctx, bomb ? unselectedBg : selectedBg, 51, t + 32, 83, t, 369 + slope, t, 369 - slope, u, 78, u, 51, u - 27)
  poly(ctx, bomb ? selectedBg : unselectedBg, 381 + slope, t, 667, t, 699, t + 32, 699, u - 27, 672, u, 381 - slope, u)
  const titleSize = Math.min(55, mode.height * 0.51)
  drawLabel(ctx, '计时挑战', 216, (t + u) / 2 + 2, titleSize, bomb ? (locked ? MUTED_TEXT : WHITE) : INK)
  drawLabel(ctx, '时间炸弹', 550, (t + u) / 2 + 2, titleSize, bomb ? (flashing ? WHITE : INK) : locked ? MUTED_TEXT : WHITE)

  // 黑玻璃边框与两侧青灯（短促爆炸闪红期间变红）
  const sy = screen.y
  const sh = screen.height
  plate(ctx, INK, 47, sy, 656, sh, 40)
  plate(ctx, flashing ? '#7a111a' : '#243e71', 52, sy + 5, 646, sh - 10, 37)
  for (const edge of [0, 750]) {
    ctx.save()
    ctx.translate(edge, sy + sh * 0.52)
    ctx.scale(edge ? -1 : 1, Math.min(1, sh / 230))
    poly(ctx, INK, 14, -77, 37, -53, 37, 53, 14, 77)
    poly(ctx, flashing ? PRIMARY_RED : CYAN, 19, -64, 32, -50, 32, 50, 19, 64)
    ctx.restore()
  }

  // 中央区域：待开局态显示刻度+五档预设；开局后收起，显示状态或结算信息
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
    poly(ctx, INK, 351, dy + 3, 399, dy + 3, 375, dy + 42)
    poly(ctx, CYAN, 358, dy + 7, 392, dy + 7, 375, dy + 34)

    PRESET_SECONDS.forEach((n, i) => {
      const x = 36 + i * 136
      const selected = n === state.targetSeconds
      drawCap(ctx, x, preset, 133, selected)
      drawLabel(ctx, `${n}秒`, x + 66, preset.y + preset.height / 2 - 5, Math.min(40, preset.height * 0.4), selected ? INK : WHITE)
    })
  } else {
    const bayY = dial.y
    const bayH = preset.y + preset.height - dial.y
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

  // 底部主键
  const py = start.y
  const ph = start.height
  plate(ctx, INK, 58, py, 634, ph, 43)
  plate(ctx, PRIMARY_RED, 68, py + 8, 614, ph - 30, 36)
  poly(ctx, WHITE, 92, py + 62, 120, py + 20, 171, py + 18)
  ctx.save()
  ctx.translate(375, py + ph / 2 - 9)
  ctx.scale(1.18, 1)
  drawLabel(ctx, getPrimaryLabel(state), 0, 0, Math.min(104, (ph - 30) * 0.74), WHITE)
  ctx.restore()

  ctx.restore()

  // 绘制数字窗
  drawDisplayWindow(ctx, box, state)
}

function canUseLocalDisplayRedraw(prev: GameState, next: GameState): boolean {
  return (
    prev.phase === 'running' &&
    next.phase === 'running' &&
    prev.mode === 'challenge' &&
    next.mode === 'challenge' &&
    prev.targetSeconds === next.targetSeconds &&
    prev.surface === next.surface &&
    (prev.displayMs !== next.displayMs || prev.isReadoutHidden !== next.isReadoutHidden)
  )
}

export interface PanelRenderer {
  readonly box: LayoutBox
  getHitZones(state: GameState): HitZone[]
  render(state: GameState): RenderKind
}

export function createPanelRenderer({ node, width, height }: PanelCanvas): PanelRenderer {
  const box = computeLayout(width, height)
  node.width = Math.round(width * 3)
  node.height = Math.round(height * 3)
  const ctx = node.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  ctx.scale(node.width / 750, node.height / box.h)

  let lastState: GameState | null = null

  return {
    box,
    getHitZones(state: GameState) {
      return getHitZones(box, state.phase, getPrimaryLabel(state), state.surface)
    },
    render(state: GameState): RenderKind {
      if (lastState === state) return 'none'
      if (lastState && canUseLocalDisplayRedraw(lastState, state)) {
        drawDisplayWindow(ctx, box, state)
        lastState = state
        return 'display'
      }
      drawMechaFull(ctx, box, state)
      lastState = state
      return 'full'
    },
  }
}
