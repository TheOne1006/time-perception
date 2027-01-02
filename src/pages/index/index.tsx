import { useEffect, useRef, useState } from 'react'
import { Canvas, Text, View, type ITouchEvent } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useReady } from '@tarojs/taro'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { BombFeedback } from '../../../shared/BombFeedback'
import { BOMB_EXPLOSION, createPanelRenderer, type PanelCanvas, type PanelRenderer } from '../../../shared'
import {
  LedScreenOverlay,
  type LedScreenHandle,
} from '../../../shared/LedScreenOverlay'
import { RulesModal } from '../../../shared/RulesModal'
import { SwitchModeModal } from '../../../shared/SwitchModeModal'
import { useGameController } from '../../../shared/use-game-controller'

interface MeasuredLandingPanel {
  readonly canvas: PanelCanvas
  readonly renderer: PanelRenderer
}

export default function Index() {
  const rendererRef = useRef<PanelRenderer | undefined>(undefined)
  const ledRef = useRef<LedScreenHandle>(null)
  const {
    state,
    handleAction,
    primaryClickAt,
    beginPrimaryTouch,
    cancelPrimaryTouch,
    handleDialTouchStart,
    handleDialTouchMove,
    handleDialTouchEnd,
    resetToInitial,
  } = useGameController('landing', {
    onLiveReadout: (displayMs, alpha) => {
      ledRef.current?.updateLiveReadout(displayMs, alpha)
    },
  })

  const [panel, setPanel] = useState<MeasuredLandingPanel>()
  const renderer = panel?.renderer
  rendererRef.current = renderer
  const [ready, setReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const [failed, setFailed] = useState(false)

  useReady(() => setReady(true))
  useDidShow(() => {
    resetToInitial()
    setVisible(true)
  })
  useDidHide(() => {
    rendererRef.current?.dispose()
    setVisible(false)
    setPanel(undefined)
    resetToInitial()
  })

  useEffect(() => {
    if (!ready || !visible) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    setFailed(false)

    function measure(attempt = 0) {
      const query = Taro.createSelectorQuery()
      query.select('#mecha').fields({ node: true, size: true })
      query.exec(result => {
        if (stopped) return
        const info = result?.[0] as PanelCanvas | undefined
        if (!info?.node || !info.width || !info.height) {
          if (attempt < 6) timer = setTimeout(() => measure(attempt + 1), 150)
          else setFailed(true)
          return
        }
        try {
          setPanel({
            canvas: info,
            renderer: createPanelRenderer(info),
          })
          setFailed(false)
        } catch {
          setFailed(true)
        }
      })
    }

    measure()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [ready, visible])

  useEffect(() => {
    renderer?.render(state, primaryClickAt.current)
  }, [renderer, state, primaryClickAt])

  useEffect(() => () => renderer?.dispose(), [renderer])

  const hitZones = renderer?.getHitZones(state) ?? []

  const feedback = visible && state.mode === 'bomb' && state.phase !== 'idle' ? (
    <BombFeedback host={Taro} exploded={state.phase === 'exploded'} />
  ) : null

  return (
    <View className="relative flex h-screen flex-col bg-[#030e25]">
      <CustomNavSpace />
      <View className="flex min-h-0 flex-1 items-center justify-center px-4 pb-8">
        <View className="relative h-[116vw] max-h-full w-full max-w-[26rem]">
          <Canvas className="h-full w-full" type="2d" id="mecha" />
          {BOMB_EXPLOSION.fullScreen ? null : feedback}
          {panel ? (
            <LedScreenOverlay
              ref={ledRef}
              box={panel.renderer.box}
              width={panel.canvas.width}
              height={panel.canvas.height}
              state={state}
            />
          ) : null}
          {panel && state.pendingSwitchMode !== null ? (
            <SwitchModeModal
              box={panel.renderer.box}
              width={panel.canvas.width}
              targetMode={state.pendingSwitchMode}
            />
          ) : null}
          {panel && state.rulesModalMode !== null ? (
            <RulesModal
              box={panel.renderer.box}
              width={panel.canvas.width}
              activeMode={state.rulesModalMode}
            />
          ) : null}
          {failed ? <Text className="absolute inset-x-0 top-1/2 text-center text-white">画面加载失败，请重新打开</Text> : null}
          {hitZones.map(({ id, label, style, action }) =>
            action.type === 'dial' ? (
              <View
                key={id}
                ariaLabel={label}
                style={style}
                className="absolute z-30"
                onTouchStart={(event: ITouchEvent) => handleDialTouchStart(event.touches?.[0])}
                onTouchMove={(event: ITouchEvent) => handleDialTouchMove(event.touches?.[0])}
                onTouchEnd={handleDialTouchEnd}
                onTouchCancel={handleDialTouchEnd}
              />
            ) : action.type === 'primary' ? (
              <View
                key={id}
                ariaLabel={label}
                style={style}
                className="absolute z-30"
                onTouchStart={() => {
                  beginPrimaryTouch()
                  rendererRef.current?.setPrimaryPressed(true)
                }}
                onTouchEnd={() => rendererRef.current?.releasePrimary()}
                onTouchCancel={() => {
                  cancelPrimaryTouch()
                  rendererRef.current?.setPrimaryPressed(false)
                }}
                onClick={() => handleAction(action)}
              />
            ) : (
              <View
                key={id}
                ariaLabel={label}
                style={style}
                className="absolute z-30"
                onClick={() => handleAction(action)}
              />
            ),
          )}
        </View>
      </View>
      {BOMB_EXPLOSION.fullScreen ? feedback : null}
    </View>
  )
}
