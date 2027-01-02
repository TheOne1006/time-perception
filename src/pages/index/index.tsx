import { useCallback, useEffect, useRef, useState } from 'react'
import { View, type ITouchEvent } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useReady } from '@tarojs/taro'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { BombFeedback } from '../../../shared/BombFeedback'
import { BOMB_EXPLOSION, createPanelRenderer, type PanelCanvas } from '../../../shared'
import { GameStage, type MeasuredGamePanel } from '../../../shared/GameStage'
import type { LedScreenHandle } from '../../../shared/LedScreenOverlay'
import { useGameController } from '../../../shared/use-game-controller'

export default function Index() {
  const panelRef = useRef<MeasuredGamePanel | undefined>(undefined)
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

  const [panel, setPanel] = useState<MeasuredGamePanel>()
  const renderer = panel?.renderer
  const [ready, setReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const [failed, setFailed] = useState(false)

  const disposePanel = useCallback(() => {
    panelRef.current?.renderer.dispose()
    panelRef.current = undefined
    setPanel(undefined)
  }, [])

  useReady(() => setReady(true))
  useDidShow(() => {
    resetToInitial()
    setVisible(true)
  })
  useDidHide(() => {
    setVisible(false)
    disposePanel()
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
          const canvas = { node: info.node, width: info.width, height: info.height }
          const last = panelRef.current
          const reuse =
            last &&
            last.canvas.node === canvas.node &&
            last.canvas.width === canvas.width &&
            last.canvas.height === canvas.height
          if (!reuse) last?.renderer.dispose()
          const next: MeasuredGamePanel = {
            canvas,
            renderer: reuse ? last.renderer : createPanelRenderer(canvas),
          }
          panelRef.current = next
          setPanel(next)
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

  useEffect(() => () => {
    panelRef.current?.renderer.dispose()
    panelRef.current = undefined
  }, [])

  const hitZones = renderer?.getHitZones(state) ?? []

  const feedback = visible && state.mode === 'bomb' && state.phase !== 'idle' ? (
    <BombFeedback host={Taro} exploded={state.phase === 'exploded'} />
  ) : null

  return (
    <View className="relative flex h-screen flex-col bg-[#030e25]">
      <CustomNavSpace />
      <View className="flex min-h-0 flex-1 items-center justify-center px-4 pb-8">
        <View className="relative h-[116vw] max-h-full w-full max-w-[26rem]">
          <GameStage
            canvasClassName="h-full w-full"
            errorClassName="absolute inset-x-0 top-1/2 text-center text-white"
            hitZoneClassName="absolute z-30"
            ledRef={ledRef}
            panel={panel}
            state={state}
            failed={failed}
            feedback={feedback}
            hitZones={hitZones}
            onAction={handleAction}
            renderHitZone={(zone, defaultNode) =>
              zone.action.type === 'dial' ? (
                <View
                  key={zone.id}
                  ariaLabel={zone.label}
                  style={zone.style}
                  className="absolute z-30"
                  onTouchStart={(event: ITouchEvent) => handleDialTouchStart(event.touches?.[0])}
                  onTouchMove={(event: ITouchEvent) => handleDialTouchMove(event.touches?.[0])}
                  onTouchEnd={handleDialTouchEnd}
                  onTouchCancel={handleDialTouchEnd}
                />
              ) : zone.action.type === 'primary' ? (
                <View
                  key={zone.id}
                  ariaLabel={zone.label}
                  style={zone.style}
                  className="absolute z-30"
                  onTouchStart={() => {
                    beginPrimaryTouch()
                    panelRef.current?.renderer.setPrimaryPressed(true)
                  }}
                  onTouchEnd={() => panelRef.current?.renderer.releasePrimary()}
                  onTouchCancel={() => {
                    cancelPrimaryTouch()
                    panelRef.current?.renderer.setPrimaryPressed(false)
                  }}
                  onClick={() => handleAction(zone.action)}
                />
              ) : (
                defaultNode
              )
            }
          />
        </View>
      </View>
      {BOMB_EXPLOSION.fullScreen ? feedback : null}
    </View>
  )
}
