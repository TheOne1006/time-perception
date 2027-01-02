import { useCallback, useEffect, useRef, useState } from 'react'
import {
  navigateToMiniProgram,
  useCardSafeArea,
  type CardSafeArea,
} from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'
import { Canvas, Text, View } from '@tarojs/components'
import { useCardTaro, useDidHide, useDidShow, useReady } from '@tarojs/taro'
import { BombFeedback } from '../../../../shared/BombFeedback'
import { BOMB_EXPLOSION, createPanelRenderer, type PanelCanvas, type PanelRenderer } from '../../../../shared'
import {
  LedScreenOverlay,
  type LedScreenHandle,
} from '../../../../shared/LedScreenOverlay'
import { RulesModal } from '../../../../shared/RulesModal'
import { SwitchModeModal } from '../../../../shared/SwitchModeModal'
import { useGameController } from '../../../../shared/use-game-controller'
import { cardContentLayout } from './safe-area'
import './index.css'

interface MeasuredPanel {
  readonly canvas: PanelCanvas
  readonly renderer: PanelRenderer
  readonly area: CardSafeArea | null
}

export default function IndexPage() {
  const panelRef = useRef<MeasuredPanel | undefined>(undefined)
  const ledRef = useRef<LedScreenHandle>(null)
  const { state, handleAction, primaryClickAt, resetToInitial } = useGameController('card', {
    onLiveReadout: (displayMs, alpha) => {
      ledRef.current?.updateLiveReadout(displayMs, alpha)
    },
  })

  const [taro, setTaro] = useState<openCardTaro>()
  const [ready, setReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const [area, setArea] = useState<CardSafeArea | null>(null)
  const [content, setContent] = useState<ReturnType<typeof cardContentLayout> | null>(null)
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
    panelRef.current?.renderer.dispose()
    panelRef.current = undefined
    setPanel(undefined)
    setContent(null)
    resetToInitial()
  })

  useEffect(() => {
    if (!taro || !ready || !visible) return
    let stopped = false
    let pending = false
    let timer: ReturnType<typeof setTimeout>
    let observer: ReturnType<openCardTaro['createIntersectionObserver']> | undefined
    setFailed(false)

    // 预加载时卡槽可能为 0×0，先测外层卡槽计算可用宽度，稳定后再按画布真实尺寸初始化。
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
      query.select('#card-slot').fields({ size: true, rect: true })
      query.select('#mecha').fields({ node: true, size: true })
      query.select('#card-body').fields({ size: true })
      query.exec(result => {
        const slot = result?.[0] as { left?: number; top?: number; width: number; height: number } | undefined
        const info = result?.[1] as PanelCanvas | undefined
        const body = result?.[2] as { height: number } | undefined
        if (stopped || timer !== timeout || !info?.node) return
        if (!slot?.width || !slot?.height || !info.width || !info.height) {
          clearTimeout(timer)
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
        const layout = cardContentLayout(area, slot)
        if (layout.width <= 0) {
          clearTimeout(timer)
          setFailed(true)
          return
        }
        if (layout.width !== content?.width || layout.marginLeft !== content.marginLeft) {
          clearTimeout(timer)
          setContent(layout)
          return
        }
        // 40px 仅用于临时排版。已有宿主快照时，必须等卡槽位置可用才恢复点击。
        if (area && (slot.left == null || slot.top == null)) return
        // 样式可能先于原生画布生效。允许 1px 取整误差，旧尺寸沿用本次查询的限次重试。
        if (!body?.height || Math.abs(info.width - layout.width) > 1 || Math.abs(info.height - body.height) > 1) return
        clearTimeout(timer)
        try {
          const canvas = { node: info.node, width: info.width, height: info.height }
          const last = panelRef.current
          const reuse = last && last.canvas.node === canvas.node && last.canvas.width === canvas.width &&
            last.canvas.height === canvas.height
          if (!reuse) last?.renderer.dispose()
          const next = {
            canvas,
            renderer: reuse ? last.renderer : createPanelRenderer(canvas),
            area,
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
  }, [taro, ready, visible, area, content])

  useEffect(() => {
    renderer?.render(state, primaryClickAt.current)
  }, [renderer, state, primaryClickAt])

  useEffect(() => () => renderer?.dispose(), [renderer])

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

  const contentStyle = content ? { width: `${content.width}px`, marginLeft: `${content.marginLeft}px` } : undefined

  const feedback = visible && state.mode === 'bomb' && state.phase !== 'idle' ? (
    <BombFeedback host={taro} exploded={state.phase === 'exploded'} />
  ) : null

  return (
    <View id="card-slot" className="widget-root">
      <View id="card-body" className="widget-body widget-adaptive" style={contentStyle} __lynx_timing_flag="__lynx_timing_actual_fmp">
        <Canvas className="mecha-canvas" type="2d" id="mecha" />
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
        {failed ? <Text className="mecha-error">画面加载失败，请重新打开</Text> : null}
        {hitZones.map(({ id, label, style, action }) => (
          <View key={id} className="mecha-key" ariaLabel={label} style={style} onClick={() => handleAction(action)} />
        ))}
      </View>
      <View className="entry-row" style={contentStyle}>
        <View
          className="landing-entry"
          ariaLabel="进入完整表盘"
          onClick={interactive && state.pendingSwitchMode === null && state.rulesModalMode === null ? handleOpenLanding : undefined}
        >
          <Text className="landing-entry-text">进入完整表盘（最高 120 秒）›</Text>
        </View>
      </View>
      {BOMB_EXPLOSION.fullScreen ? feedback : null}
    </View>
  )
}
