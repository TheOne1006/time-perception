import { useCallback, useEffect, useRef, useState } from 'react'
import {
  navigateToMiniProgram,
  useCardSafeArea,
  type CardSafeArea,
} from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'
import { Canvas, Text, View } from '@tarojs/components'
import { useCardTaro, useDidHide, useDidShow, useReady } from '@tarojs/taro'
import { createPanelRenderer, type PanelCanvas, type PanelRenderer } from '../../../../shared/time-perception'
import {
  LedScreenOverlay,
  SwitchModeModal,
  type LedScreenHandle,
} from '../../../../shared/time-perception/LedScreenOverlay'
import { useGameController } from '../../../../shared/time-perception/use-game-controller'
import { cardRightInset } from './safe-area'
import './index.css'

interface MeasuredPanel {
  readonly canvas: PanelCanvas
  readonly renderer: PanelRenderer
  readonly area: CardSafeArea | null
  readonly entryWidth: string
}

export default function IndexPage() {
  const panelRef = useRef<MeasuredPanel | undefined>(undefined)
  const ledRef = useRef<LedScreenHandle>(null)
  const { state, handleAction, resetToInitial } = useGameController('card', {
    onLiveReadout: (displayMs, alpha) => {
      ledRef.current?.updateLiveReadout(displayMs, alpha)
    },
  })

  const [taro, setTaro] = useState<openCardTaro>()
  const [ready, setReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const [area, setArea] = useState<CardSafeArea | null>(null)
  const [panel, setPanel] = useState<MeasuredPanel>()
  const renderer = panel?.renderer
  const [failed, setFailed] = useState(false)
  const interactive = visible && !failed && area !== null && panel?.area === area

  useCardSafeArea(setArea)
  useCardTaro(api => {
    setTaro(api)
  })
  useReady(() => setReady(true))
  useDidShow(() => {
    resetToInitial()
    setVisible(true)
  })
  useDidHide(() => {
    setVisible(false)
    panelRef.current = undefined
    setPanel(undefined)
    resetToInitial()
  })

  useEffect(() => {
    if (!taro || !ready || !visible) return
    let stopped = false
    let pending = false
    let timer: ReturnType<typeof setTimeout>
    let observer: ReturnType<openCardTaro['createIntersectionObserver']> | undefined
    setFailed(false)

    // 预加载时卡槽可能为 0×0，等进入视口再按真实尺寸初始化画布。
    function measure(attempt = 0) {
      if (!taro || stopped) return
      pending = false
      clearTimeout(timer)
      const timeout = setTimeout(() => {
        if (attempt < 5) measure(attempt + 1)
        else setFailed(true)
      }, 250)
      timer = timeout
      const query = taro.createSelectorQuery()
      query.select('#mecha').fields({ node: true, size: true, rect: true })
      query.select('#landing-entry').fields({ size: true, rect: true })
      query.exec(result => {
        const info = result?.[0] as (PanelCanvas & { left?: number; top?: number }) | undefined
        if (stopped || timer !== timeout || !info?.node) return
        clearTimeout(timer)
        if (!info.width || !info.height) {
          pending = true
          timer = setTimeout(measure, 1000)
          if (!observer) {
            try {
              observer = taro.createIntersectionObserver?.({ thresholds: [0, 0.01] })
              observer?.relativeToViewport()
              observer?.observe('#mecha', ({ intersectionRatio = 0 }) => {
                if (pending && intersectionRatio > 0) measure()
              })
            } catch {
              /* 旧宿主使用上面的延迟复查 */
            }
          }
          return
        }
        observer?.disconnect()
        try {
          const entry = result?.[1] as { left?: number; top?: number; width: number; height: number } | undefined
          const rightInset = cardRightInset(area, info)
          const canvas = { node: info.node, width: info.width, height: info.height, rightInset }
          const last = panelRef.current
          const reuse = last && last.canvas.node === canvas.node && last.canvas.width === canvas.width &&
            last.canvas.height === canvas.height && last.canvas.rightInset === rightInset
          const entryInset = entry?.width && entry.height ? cardRightInset(area, entry) : rightInset
          const next = {
            canvas,
            renderer: reuse ? last.renderer : createPanelRenderer(canvas),
            area,
            entryWidth: `${100 * Math.max(0, 1 - entryInset / (entry?.width || info.width))}%`,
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
      observer?.disconnect()
    }
  }, [taro, ready, visible, area])

  useEffect(() => {
    renderer?.render(state)
  }, [renderer, state])

  // 普通个人页作品卡唯一卡内落地页入口，保持两端独立开局不同步局内状态。
  const handleOpenLanding = useCallback(() => {
    if (!taro) return
    void navigateToMiniProgram(taro, {
      path: 'pages/index/index',
    }).catch(error => {
      console.warn('打开时间感知落地页失败', error)
    })
  }, [taro])

  const hitZones = interactive ? renderer?.getHitZones(state) ?? [] : []

  return (
    <View className="widget-root">
      <View className="widget-body widget-adaptive" __lynx_timing_flag="__lynx_timing_actual_fmp">
        <Canvas className="mecha-canvas" type="2d" id="mecha" />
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
        {failed ? <Text className="mecha-error">画面加载失败，请重新打开</Text> : null}
        {hitZones.map(({ id, label, style, action }) => (
          <View key={id} className="mecha-key" ariaLabel={label} style={style} onClick={() => handleAction(action)} />
        ))}
      </View>
      <View id="landing-entry" className="entry-row">
        <View
          className="landing-entry"
          style={{ width: panel?.entryWidth ?? '75%' }}
          ariaLabel="进入完整表盘"
          onClick={interactive ? handleOpenLanding : undefined}
        >
          <Text className="landing-entry-text">进入完整表盘（最高 120 秒）›</Text>
        </View>
      </View>
    </View>
  )
}
