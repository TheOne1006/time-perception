// 一次性布局原型。第一版机甲在标准卡、小卡、落地页能否只靠几何绘制保持对齐？
export type Panel = { bomb: boolean; seconds: number }
export const initialPanel: Panel = { bomb: false, seconds: 10 }
const presets = [5, 10, 20, 60, 90]
const ink = '#04091c'
const cyan = '#00f2f5'
const key = '#19243e'
const white = '#ffffff'
const led = '#ff100d'

// 以 750 为横向坐标基准。纵向空间分给各行，字号、描边和斜角独立计算。
export function layout(width: number, height: number) {
  const h = 750 * height / width
  const fit = Math.max(0, Math.min(1, (h - 650) / 300))
  const row = (top: number, bottom: number, smallTop: number, smallBottom: number) => {
    const y = h * (smallTop + (top - smallTop) * fit) / 100
    return { y, height: h * (smallBottom + (bottom - smallBottom) * fit) / 100 - y }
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

type Layout = ReturnType<typeof layout>

export function panelKeys({ mode, dial, preset, start, h }: Layout) {
  function button(label: string, x: number, w: number, row: Layout['mode'], value: number | boolean | null) {
    return {
      label, value,
      style: {
        left: x / 7.5 + '%', width: w / 7.5 + '%',
        top: 100 * row.y / h + '%', height: 100 * row.height / h + '%',
      },
    }
  }
  return [
    button('计时挑战', 40, 335, mode, false),
    button('时间炸弹', 375, 335, mode, true),
    button('减少一秒', 24, 123, dial, -1),
    button('增加一秒', 603, 123, dial, 1),
    ...presets.map((n, i) => button(n + '秒', 35 + i * 136, 136, preset, n)),
    button('开始', 56, 638, start, null),
  ]
}

// 只切换可见样式和样例数字，没有游戏状态或计时器。
export function selectKey(panel: Panel, value: number | boolean, max: number): Panel {
  if (typeof value === 'boolean') return { ...panel, bomb: value }
  const seconds = Math.abs(value) === 1 ? panel.seconds + value : value
  return { ...panel, seconds: Math.max(1, Math.min(max, seconds)) }
}

export function drawMecha(ctx: CanvasRenderingContext2D, box: Layout, panel: Panel) {
  const { h, mode, screen, dial, preset, start } = box
  const { bomb, seconds } = panel
  ctx.save()
  ctx.fillStyle = '#030e25'
  ctx.fillRect(0, 0, 750, h)

  function poly(color: string, ...p: number[]) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1])
    ctx.closePath()
    ctx.fill()
  }

  function plate(color: string, x: number, y: number, w: number, height: number, cut: number) {
    const r = x + w, b = y + height
    poly(color, x + cut,y, r - cut,y, r,y + cut, r,b - cut,
      r - cut,b, x + cut,b, x,b - cut, x,y + cut)
  }

  function label(text: string, x: number, y: number, size: number, color: string) {
    ctx.save()
    ctx.translate(x, y)
    ctx.transform(1, 0, -0.15, 1, 0, 0)
    ctx.font = 'bold ' + Math.round(size) + 'px sans-serif'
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

  // 外壳的侧边缺口跟随显示窗和按键移动。
  const a = screen.y + 21, b = screen.y + screen.height, c = start.y + 14
  const shell = (color: string, depth: number) => {
    const r = 746 - depth, base = h - 3 - depth * 0.75, notch = Math.min(13, h * 0.012)
    poly(color, 60,3, 696,3, 746,53, 746,a - 32 - depth * 2,
      721 - depth,a - depth, 746,a + 31,
      746,b - 22 - depth, 727 - depth,b + 10 - depth * 0.4, 746,b + 38,
      746,b + 92, r,b + 92 + depth, r,c - 23, r - 17,c,
      r,base - 57, r - 47,base, 569,base, 553,base - notch,
      234,base - notch, 217,base, 51 - depth * 0.65,base, 3,base - 56 + depth * 0.75,
      13,c + 12, 3,c - 5, 3,b + 36, 22,b, 4,b - 23, 4,a + 32,
      29,a, 8,a - 30, 8,55)
  }
  shell('#8da9cf', 0)
  shell(white, 17)
  const stripe = mode.y - 10
  for (const x of [588, 627]) {
    poly('#ff1d21', x, stripe + 4, x + stripe * 0.72, 5, x + stripe * 0.72 + 24, 5, x + 24, stripe + 4)
  }
  poly('#ff1d21', 12,h - 55, 32,h - 85, 46,h - 85, 21,h - 44)
  poly('#ff1d21', 26,h - 39, 52,h - 79, 59,h - 69, 35,h - 28)

  // 双拨片
  const t = mode.y + 10, u = mode.y + mode.height - 11
  const slope = (u - t) * 0.38
  plate(ink, 41, mode.y, 668, mode.height, 36)
  poly(bomb ? key : cyan, 51,t + 32, 83,t, 369 + slope,t, 369 - slope,u, 78,u, 51,u - 27)
  poly(bomb ? cyan : key, 381 + slope,t, 667,t, 699,t + 32, 699,u - 27, 672,u, 381 - slope,u)
  const title = Math.min(55, mode.height * 0.51)
  label('计时挑战', 216, (t + u) / 2 + 2, title, bomb ? white : ink)
  label('时间炸弹', 550, (t + u) / 2 + 2, title, bomb ? ink : white)

  // 黑玻璃与两侧青灯
  const sy = screen.y, sh = screen.height
  plate(ink, 47, sy, 656, sh, 40)
  plate('#243e71', 52, sy + 5, 646, sh - 10, 37)
  plate('#000000', 63, sy + 16, 624, sh - 32, 33)
  for (const edge of [0, 750]) {
    ctx.save()
    ctx.translate(edge, sy + sh * 0.52)
    ctx.scale(edge ? -1 : 1, Math.min(1, sh / 230))
    poly(ink, 14,-77, 37,-53, 37,53, 14,77)
    poly(cyan, 19,-64, 32,-50, 32,50, 19,64)
    ctx.restore()
  }

  // 七段笔画只绘制亮段。窄百位只占两条竖线的位置。
  const segments = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
  const digits = String(seconds).padStart(2, '0') + '.00'
  const size = Math.min(1.04, (sh - 46) / 166)
  const wide = Math.max(size, 0.94)
  const narrow = seconds >= 100
  const leftGap = !narrow && digits[0] === '1' ? 73 : 0
  const groupWidth = 454 + (narrow ? 36 : 0) - leftGap
  ctx.save()
  ctx.translate(375 - (groupWidth + 56 + 2 * leftGap) * wide / 2, sy + sh / 2 - 77 * size)
  ctx.scale(wide, size)
  ctx.transform(1, 0, -0.1, 1, 16, 0)
  for (let i = 0; i < digits.length; i++) {
    if (digits[i] === '.') {
      plate(led, 0, 136, 21, 23, 4)
      ctx.translate(34, 0)
      continue
    }
    if (i === 0 && narrow) ctx.translate(-70, 0)
    const on = segments[Number(digits[i])]
    function bar(y: number) {
      poly(led, 13,y, 25,y - 12, 72,y - 12, 84,y, 72,y + 12, 25,y + 12)
    }
    function stem(x: number, y: number) {
      poly(led, x,y, x + 12,y + 12, x + 12,y + 51, x,y + 63, x - 12,y + 51, x - 12,y + 12)
    }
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
  label('秒', 375 + (groupWidth / 2 + 13) * wide, sy + sh / 2 + 55 * size, Math.max(33, 41 * size), white)

  function cap(x: number, row: Layout['mode'], w: number, selected: boolean) {
    plate(ink, x, row.y, w, row.height, 20)
    plate(selected ? cyan : key, x + 6, row.y + 6, w - 12, row.height - 23, 15)
  }
  const dy = dial.y, dh = dial.height, mid = dy + dh / 2
  for (const x of [26, 608]) {
    cap(x, dial, 116, false)
    ctx.fillStyle = white
    ctx.fillRect(x + 35, mid - 10, 46, 10)
    if (x === 608) ctx.fillRect(x + 53, mid - 28, 10, 46)
  }
  plate('#000000', 150, dy + 15, 450, dh - 30, 10)
  for (let i = -8; i <= 8; i++) {
    const length = dh * (i % 4 === 0 ? 0.34 : 0.17)
    ctx.fillStyle = cyan
    ctx.fillRect(372 + i * 25.5, mid + dh * 0.20 - length, 6, length)
  }
  poly(ink, 351,dy + 3, 399,dy + 3, 375,dy + 42)
  poly(cyan, 358,dy + 7, 392,dy + 7, 375,dy + 34)
  presets.forEach((n, i) => {
    const x = 36 + i * 136
    cap(x, preset, 133, n === seconds)
    label(n + '秒', x + 66, preset.y + preset.height / 2 - 5, Math.min(40, preset.height * 0.4), n === seconds ? ink : white)
  })

  const y = start.y, height = start.height
  plate(ink, 58, y, 634, height, 43)
  plate('#fc1c23', 68, y + 8, 614, height - 30, 36)
  poly(white, 92,y + 62, 120,y + 20, 171,y + 18)
  ctx.save()
  ctx.translate(375, y + height / 2 - 9)
  ctx.scale(1.22, 1)
  label('开始', 0, 0, Math.min(108, (height - 30) * 0.77), white)
  ctx.restore()
  ctx.restore()
}

export type PanelCanvas = {
  node: { width: number; height: number; getContext(type: '2d'): CanvasRenderingContext2D | null }
  width: number
  height: number
}

export function preparePanel({ node, width, height }: PanelCanvas) {
  const box = layout(width, height)
  node.width = Math.round(width * 3)
  node.height = Math.round(height * 3)
  const ctx = node.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  ctx.scale(node.width / 750, node.height / box.h)
  return { keys: panelKeys(box), draw: (panel: Panel) => drawMecha(ctx, box, panel) }
}
