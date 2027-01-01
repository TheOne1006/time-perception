import { DASH_LED_ALPHA, HIDDEN_DASH_TEXT } from './config'
import type { DisplaySpec } from './game'
import { getScreenPlate, percentRect, type LayoutBox } from './layout'

export const LED_ACTIVE_COLOR = '#ff100d'
export const LED_ALERT_COLOR = '#ff2a2a'
export const LED_OFF_COLOR = '#102443'

export const LED_GHOST_TEXT = '88.88'
export const LED_HUNDREDS_CHAR = '1'
export const LED_UNIT_TEXT = '秒'

// DSEG7Classic-Bold 度量常量（UPM=1000, ascent=1000, descent=0, 数字 advance=816, 小数点 advance=0）
export const DIGIT_ADVANCE_EM = 0.816
const DSEG7_FOUR_DIGITS_EM = 4 * DIGIT_ADVANCE_EM // 3.264em
const DSEG7_HUNDREDS_SLOT_EM = 0.28 // 窄百位 '1' 仅占右缘竖段，避免撑宽整行
const DSEG7_UNIT_AREA_EM = 0.62 // 含与末位间距及「秒」字宽度
const DSEG7_TOTAL_CONTENT_EM = DSEG7_HUNDREDS_SLOT_EM + DSEG7_FOUR_DIGITS_EM + DSEG7_UNIT_AREA_EM

export interface LedDisplayState {
  readonly fullInteger: string | null
  readonly hundredsOn: boolean
  readonly hundredsColor: string
  readonly ghostText: string
  readonly digitsText: string
  readonly digitsColor: string
  readonly digitsOpacity: number
  readonly dashText: string
  readonly dashColor: string
  readonly dashOpacity: number
}

export interface ScreenWindowLayout {
  readonly style: {
    readonly left: string
    readonly top: string
    readonly width: string
    readonly height: string
  }
  readonly fontSize: number
  readonly lineHeight: number
  readonly hundredsWidth: number
  readonly digitsWidth: number
  readonly unitFontSize: number
  readonly unitMarginLeft: number
  readonly unitOffsetBottom: number
}

function clampAlpha(value: number): number {
  return Math.max(0, Math.min(1, value))
}

/**
 * 将领域层的 DisplaySpec + 柔闪/渐隐参数映射为 DSEG7 多层渲染状态：
 * - 底影层始终显示暗蓝 88.88（灭屏或显示 0 时自然露出熄灭段，无 Hack）
 * - 百位 '1' 独立窄槽位，通过颜色切换亮/暗，99 <-> 100 零位移
 * - 隐藏态或最后 305ms 过渡态通过独立 '--.--' 层交叉淡入淡出
 */
export function computeLedDisplayState(
  spec: DisplaySpec,
  alpha = 1,
  fading = false,
): LedDisplayState {
  const hidden = spec.kind === 'dash'
  const clampedAlpha = clampAlpha(alpha)
  const hundredsOn = spec.kind === 'digits' && spec.narrowHundreds
  const activeColor = spec.kind === 'exploded' ? LED_ALERT_COLOR : LED_ACTIVE_COLOR

  const digitsOpacity = hidden ? 0 : clampedAlpha
  const dashOpacity = hidden
    ? DASH_LED_ALPHA
    : fading
      ? (1 - clampedAlpha) * DASH_LED_ALPHA
      : 0

  return {
    fullInteger: !hidden && !hundredsOn && spec.text.length > 5 ? spec.text.split('.')[0] : null,
    hundredsOn,
    hundredsColor: hundredsOn ? activeColor : LED_OFF_COLOR,
    ghostText: LED_GHOST_TEXT,
    digitsText: hidden ? '' : hundredsOn ? spec.text.slice(1) : spec.text,
    digitsColor: activeColor,
    digitsOpacity,
    dashText: HIDDEN_DASH_TEXT,
    dashColor: activeColor,
    dashOpacity,
  }
}

/**
 * 计算叠加在 Canvas 黑屏底板（x: 63..687, y: screen.y+16..screen.y+height-16）上的
 * DSEG7 数字窗精确百分比定位与像素字号，确保小卡（343×300）、大卡（370×442）及落地页均不溢出。
 */
export function getScreenWindowLayout(
  box: LayoutBox,
  containerWidth: number,
  containerHeight: number,
): ScreenWindowLayout {
  const plate = getScreenPlate(box)
  const innerPxWidth = plate.width * 0.9 * containerWidth / 750
  const innerPxHeight = plate.height * 0.74 * containerHeight / box.h
  // 最小字号和槽宽取整后再验一次总宽，防止极窄卡槽把单位挤出屏幕。
  let fontSize = Math.max(1, Math.floor(Math.min(innerPxWidth / DSEG7_TOTAL_CONTENT_EM, innerPxHeight)))
  const measure = (size: number) => ({
    hundredsWidth: Math.max(6, Math.round(size * DSEG7_HUNDREDS_SLOT_EM)),
    digitsWidth: Math.ceil(size * DSEG7_FOUR_DIGITS_EM),
    unitFontSize: Math.max(12, Math.round(size * 0.3)),
    unitMarginLeft: Math.max(3, Math.round(size * 0.14)),
  })
  let metrics = measure(fontSize)
  while (fontSize > 1 && metrics.hundredsWidth + metrics.digitsWidth +
    metrics.unitFontSize + metrics.unitMarginLeft > innerPxWidth) {
    metrics = measure(--fontSize)
  }

  return {
    style: percentRect(box, plate.x, plate.y, plate.width, plate.height),
    fontSize,
    lineHeight: Math.ceil(fontSize * 1.06),
    ...metrics,
    unitOffsetBottom: Math.max(1, Math.round(fontSize * 0.04)),
  }
}
