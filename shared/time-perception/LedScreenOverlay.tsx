import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import { Text, View } from '@tarojs/components'
import { CHALLENGE_FADE_START_MS, type GameMode } from './config'
import { getDisplaySpec, makeDigitsDisplaySpec, type GameState } from './game'
import { getSwitchModalLayout, type LayoutBox } from './layout'
import {
  LED_HUNDREDS_CHAR,
  LED_OFF_COLOR,
  LED_UNIT_TEXT,
  computeLedDisplayState,
  getScreenWindowLayout,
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
}

export const LedScreenOverlay = forwardRef<LedScreenHandle, LedScreenOverlayProps>(
  function LedScreenOverlay({ box, width, height, state }, ref) {
    const [live, setLive] = useState<LiveReadoutSample | null>(null)

    const isChallengeLive =
      state.mode === 'challenge' && state.phase === 'running' && !state.isReadoutHidden

    useEffect(() => {
      if (!isChallengeLive) {
        setLive(null)
      }
    }, [isChallengeLive])

    useImperativeHandle(
      ref,
      () => ({
        updateLiveReadout(displayMs: number, alpha = 1) {
          setLive(prev =>
            prev && prev.displayMs === displayMs && prev.alpha === alpha
              ? prev
              : { displayMs, alpha },
          )
        },
      }),
      [],
    )

    const useLive = isChallengeLive && live !== null
    const spec = useLive ? makeDigitsDisplaySpec(Math.floor(live.displayMs / 10)) : getDisplaySpec(state)
    const alpha = useLive ? live.alpha : 1
    const fading = useLive && live.displayMs >= CHALLENGE_FADE_START_MS
    const led = computeLedDisplayState(spec, alpha, fading)
    const win = getScreenWindowLayout(box, width, height)

    const glyphStyle = {
      fontSize: `${win.fontSize}px`,
      lineHeight: `${win.lineHeight}px`,
    }

    return (
      <View className="led-window" style={win.style}>
        <View className="led-row">
          <View
            className="led-hundreds-slot"
            style={{ width: `${win.hundredsWidth}px`, height: `${win.lineHeight}px` }}
          >
            <Text className="led-glyph" style={{ ...glyphStyle, color: led.hundredsColor }}>
              {LED_HUNDREDS_CHAR}
            </Text>
          </View>

          <View
            className="led-digits-stack"
            style={{ width: `${win.digitsWidth}px`, height: `${win.lineHeight}px` }}
          >
            <Text className="led-glyph" style={{ ...glyphStyle, color: LED_OFF_COLOR }}>
              {led.ghostText}
            </Text>
            {led.dashOpacity > 0 ? (
              <View className="led-layer" style={{ opacity: led.dashOpacity }}>
                <Text className="led-glyph" style={{ ...glyphStyle, color: led.dashColor }}>
                  {led.dashText}
                </Text>
              </View>
            ) : null}
            {led.digitsOpacity > 0 && led.digitsText ? (
              <View className="led-layer" style={{ opacity: led.digitsOpacity }}>
                <Text className="led-glyph" style={{ ...glyphStyle, color: led.digitsColor }}>
                  {led.digitsText}
                </Text>
              </View>
            ) : null}
          </View>

          <View
            className="led-unit-wrap"
            style={{
              marginLeft: `${win.unitMarginLeft}px`,
              paddingBottom: `${win.unitOffsetBottom}px`,
            }}
          >
            <Text
              className="led-unit-text"
              style={{
                fontSize: `${win.unitFontSize}px`,
                lineHeight: `${Math.ceil(win.unitFontSize * 1.15)}px`,
              }}
            >
              {LED_UNIT_TEXT}
            </Text>
          </View>
        </View>
      </View>
    )
  },
)

export interface SwitchModeModalProps {
  readonly box: LayoutBox
  readonly width: number
  readonly targetMode: GameMode
}

export function SwitchModeModal({ box, width, targetMode }: SwitchModeModalProps) {
  const m = getSwitchModalLayout(box)
  const targetName = targetMode === 'challenge' ? '计时挑战' : '时间炸弹'
  const scaleX = (width * box.panelScaleX) / 750
  const titleSize = Math.max(14, Math.round(44 * scaleX))
  const bodySize = Math.max(11, Math.round(30 * scaleX))
  const btnSize = Math.max(12, Math.round(34 * scaleX))

  const pctRect = (x: number, y: number, w: number, h: number) => ({
    left: `${(x * box.panelScaleX) / 7.5}%`,
    width: `${(w * box.panelScaleX) / 7.5}%`,
    top: `${(100 * y) / box.h}%`,
    height: `${(100 * h) / box.h}%`,
  })

  return (
    <View
      className="switch-modal-backdrop"
      style={{ width: `${100 * box.panelScaleX}%`, borderRadius: '16px' }}
    >
      <View className="switch-modal-card" style={pctRect(m.cardX, m.cardY, m.cardW, m.cardH)}>
        <View
          className="switch-modal-title-wrap"
          style={{ top: `${(100 * (m.titleY - m.cardY)) / m.cardH - 12}%` }}
        >
          <Text
            className="switch-modal-title"
            style={{ fontSize: `${titleSize}px`, lineHeight: `${Math.ceil(titleSize * 1.25)}px` }}
          >
            {`切换到${targetName}？`}
          </Text>
        </View>
        <View
          className="switch-modal-body-wrap"
          style={{ top: `${(100 * (m.bodyY - m.cardY)) / m.cardH - 10}%` }}
        >
          <Text
            className="switch-modal-body"
            style={{ fontSize: `${bodySize}px`, lineHeight: `${Math.ceil(bodySize * 1.3)}px` }}
          >
            当前对局进度将被重置
          </Text>
        </View>
      </View>

      <View
        className="switch-modal-btn switch-modal-btn-cancel"
        style={pctRect(m.cancelX, m.btnY, m.btnW, m.btnH)}
      >
        <Text
          className="switch-modal-btn-text"
          style={{ fontSize: `${btnSize}px`, lineHeight: `${Math.ceil(btnSize * 1.2)}px` }}
        >
          继续当前
        </Text>
      </View>

      <View
        className="switch-modal-btn switch-modal-btn-confirm"
        style={pctRect(m.confirmX, m.btnY, m.btnW, m.btnH)}
      >
        <Text
          className="switch-modal-btn-text"
          style={{ fontSize: `${btnSize}px`, lineHeight: `${Math.ceil(btnSize * 1.2)}px` }}
        >
          确认切换
        </Text>
      </View>
    </View>
  )
}
