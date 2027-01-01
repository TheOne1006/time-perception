import { DASH_LED_ALPHA, HIDDEN_DASH_TEXT } from './config'
import type { DisplaySpec } from './game'
import type { LayoutBox } from './layout'

export const LED_ACTIVE_COLOR = '#ff100d'
export const LED_ALERT_COLOR = '#ff2a2a'
export const LED_OFF_COLOR = '#102443'
export const LED_UNIT_COLOR = '#ffffff'

export const LED_GHOST_TEXT = '88.88'
export const LED_HUNDREDS_CHAR = '1'
export const LED_UNIT_TEXT = '秒'

// DSEG7Classic-Bold 度量常量（UPM=1000, ascent=1000, descent=0, 数字 advance=816, 小数点 advance=0）
const DSEG7_FOUR_DIGITS_EM = 4 * 0.816 // 3.264em
const DSEG7_HUNDREDS_SLOT_EM = 0.28 // 窄百位 '1' 仅占右缘竖段，避免撑宽整行
const DSEG7_UNIT_AREA_EM = 0.62 // 含与末位间距及「秒」字宽度
const DSEG7_TOTAL_CONTENT_EM = DSEG7_HUNDREDS_SLOT_EM + DSEG7_FOUR_DIGITS_EM + DSEG7_UNIT_AREA_EM

export interface LedDisplayState {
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
    hundredsOn,
    hundredsColor: hundredsOn ? activeColor : LED_OFF_COLOR,
    ghostText: LED_GHOST_TEXT,
    digitsText: hidden ? '' : spec.text.slice(-5),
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
  const plateLeft = 63
  const plateWidth = 624
  const plateTop = box.screen.y + 16
  const plateHeight = Math.max(1, box.screen.height - 32)

  const scaleX = (containerWidth * box.panelScaleX) / 750
  const scaleY = containerHeight / box.h

  const innerPxWidth = plateWidth * 0.9 * scaleX
  const innerPxHeight = plateHeight * 0.74 * scaleY

  const fontSize = Math.max(
    14,
    Math.floor(Math.min(innerPxWidth / DSEG7_TOTAL_CONTENT_EM, innerPxHeight)),
  )
  const lineHeight = Math.ceil(fontSize * 1.06)
  const hundredsWidth = Math.max(6, Math.round(fontSize * DSEG7_HUNDREDS_SLOT_EM))
  const digitsWidth = Math.ceil(fontSize * DSEG7_FOUR_DIGITS_EM)
  const unitFontSize = Math.max(12, Math.round(fontSize * 0.3))
  const unitMarginLeft = Math.max(3, Math.round(fontSize * 0.14))
  const unitOffsetBottom = Math.max(1, Math.round(fontSize * 0.04))

  return {
    style: {
      left: `${(plateLeft * box.panelScaleX) / 7.5}%`,
      width: `${(plateWidth * box.panelScaleX) / 7.5}%`,
      top: `${(100 * plateTop) / box.h}%`,
      height: `${(100 * plateHeight) / box.h}%`,
    },
    fontSize,
    lineHeight,
    hundredsWidth,
    digitsWidth,
    unitFontSize,
    unitMarginLeft,
    unitOffsetBottom,
  }
}
