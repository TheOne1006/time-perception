import { forwardRef, memo, useImperativeHandle, useMemo, useState } from 'react'
import { Text, View } from '@tarojs/components'
import { CHALLENGE_FADE_START_MS } from './config'
import { getDisplaySpec, makeDigitsDisplaySpec, type GameState } from './game'
import type { LayoutBox } from './layout'
import {
  DIGIT_ADVANCE_EM,
  LED_HUNDREDS_CHAR,
  LED_OFF_COLOR,
  LED_UNIT_TEXT,
  computeLedDisplayState,
  getScreenWindowLayout,
  type LedDisplayState,
  type ScreenWindowLayout,
} from './led-display'
import './dseg7-font.css'
import './led-screen-overlay.css'

export interface LedScreenHandle {
  updateLiveReadout(displayMs: number, alpha?: number): void
}

export interface LedScreenOverlayProps {
  readonly box: LayoutBox
  readonly width: number
  readonly height: number
  readonly state: GameState
}

interface LiveReadoutSample {
  readonly displayMs: number
  readonly alpha: number
  readonly startedAtMs: number
}

function glyph(size: number, height: number, color: string) {
  return { fontSize: `${size}px`, lineHeight: `${height}px`, color }
}

// DSEG7 的 ! 是一个空白数位。给零宽小数点保留左右字宽，避免独立 Text 被裁掉。
const Glyph = memo(function Glyph({ text, offset, color, win }: {
  text: string
  offset: number | 'hundreds'
  color: string
  win: ScreenWindowLayout
}) {
  const advance = DIGIT_ADVANCE_EM * win.fontSize
  const left = offset === 'hundreds' ? win.hundredsWidth - advance : offset * advance
  return (
    <Text className="led-glyph led-slot" style={{ ...glyph(win.fontSize, win.lineHeight, color), left: `${left}px` }}>
      {text}
    </Text>
  )
})

const Unit = memo(function Unit({ win }: { win: ScreenWindowLayout }) {
  return (
    <View className="led-unit-wrap" style={{
      marginLeft: `${win.unitMarginLeft}px`, paddingBottom: `${win.unitOffsetBottom}px`,
    }}>
      <Text className="led-unit-text" style={{
        fontSize: `${win.unitFontSize}px`, lineHeight: `${Math.ceil(win.unitFontSize * 1.15)}px`,
      }}>
        {LED_UNIT_TEXT}
      </Text>
    </View>
  )
})

// 仅超时结算换整数区。以常规读数的小数点为右锚，保留原来的小数和单位位置。
function LongResult({ integer, led, win }: {
  integer: string
  led: LedDisplayState
  win: ScreenWindowLayout
}) {
  const advance = DIGIT_ADVANCE_EM * win.fontSize
  const decimalX = win.hundredsWidth + 2 * advance
  const size = Math.max(1, Math.floor(decimalX / (integer.length * DIGIT_ADVANCE_EM)))
  const integerStyle = {
    left: `${decimalX - integer.length * size * DIGIT_ADVANCE_EM}px`,
    top: `${(win.lineHeight + win.fontSize) / 2 - size}px`,
  }
  return (
    <View className="led-digits-stack" style={{
      width: `${win.hundredsWidth + win.digitsWidth}px`, height: `${win.lineHeight}px`,
    }}>
      <Text className="led-glyph led-slot" style={{ ...integerStyle, ...glyph(size, size, LED_OFF_COLOR) }}>
        {'8'.repeat(integer.length)}
      </Text>
      <Text className="led-glyph led-slot" style={{ ...integerStyle, ...glyph(size, size, led.digitsColor) }}>
        {integer}
      </Text>
      <View className="led-layer" style={{ left: `${decimalX - advance}px`, width: `${3 * advance}px` }}>
        <Text className="led-glyph" style={glyph(win.fontSize, win.lineHeight, LED_OFF_COLOR)}>!.88</Text>
        <Glyph text={`!.${led.digitsText.slice(-2)}`} offset={0} color={led.digitsColor} win={win} />
      </View>
    </View>
  )
}

export const LedScreenOverlay = forwardRef<LedScreenHandle, LedScreenOverlayProps>(
  function LedScreenOverlay({ box, width, height, state }, ref) {
    const [live, setLive] = useState<LiveReadoutSample | null>(null)
    const startedAtMs = state.mode === 'challenge' && state.phase === 'running' && !state.isReadoutHidden
      ? state.startedAtMs : null
    const covered = state.pendingSwitchMode !== null || state.rulesModalMode !== null
    useImperativeHandle(ref, () => ({
      updateLiveReadout(displayMs: number, alpha = 1) {
        if (startedAtMs === null || covered) return
        setLive(prev => prev && prev.startedAtMs === startedAtMs && prev.displayMs === displayMs && prev.alpha === alpha
          ? prev : { displayMs, alpha, startedAtMs })
      },
    }), [startedAtMs, covered])

    const sample = live && live.startedAtMs === startedAtMs ? live : null
    const spec = sample ? makeDigitsDisplaySpec(Math.floor(sample.displayMs / 10)) : getDisplaySpec(state)
    const led = computeLedDisplayState(spec, sample?.alpha, !!sample && sample.displayMs >= CHALLENGE_FADE_START_MS)
    const win = useMemo(() => getScreenWindowLayout(box, width, height), [box, width, height])
    const color = led.digitsColor
    const digits = led.digitsText

    return (
      <View className="led-window" style={win.style}>
        <View className="led-row">
          {led.fullInteger ? <LongResult integer={led.fullInteger} led={led} win={win} /> : (
            <>
              <View className="led-hundreds-slot" style={{
                width: `${win.hundredsWidth}px`, height: `${win.lineHeight}px`,
              }}>
                <Glyph text={LED_HUNDREDS_CHAR} offset="hundreds" color={led.hundredsColor} win={win} />
              </View>
              <View className="led-digits-stack" style={{
                width: `${win.digitsWidth}px`, height: `${win.lineHeight}px`,
              }}>
                <Glyph text={led.ghostText} offset={0} color={LED_OFF_COLOR} win={win} />
                {led.dashOpacity > 0 ? (
                  <View className="led-layer" style={{ opacity: led.dashOpacity }}>
                    <Glyph text={led.dashText} offset={0} color={led.dashColor} win={win} />
                  </View>
                ) : null}
                {led.digitsOpacity > 0 && digits ? (
                  <View className="led-layer" style={{ opacity: led.digitsOpacity }}>
                    <Glyph text={digits[0]} offset={0} color={color} win={win} />
                    <Glyph text={digits[1]} offset={1} color={color} win={win} />
                    <Glyph text="!.!" offset={1} color={color} win={win} />
                    <Glyph text={digits[3]} offset={2} color={color} win={win} />
                    <Glyph text={digits[4]} offset={3} color={color} win={win} />
                  </View>
                ) : null}
              </View>
            </>
          )}
          <Unit win={win} />
        </View>
      </View>
    )
  },
)
