import { useEffect, useState } from 'react'
import { Canvas, Text, View } from '@tarojs/components'
import { useCardTaro, useDidHide, useDidShow, useReady } from '@tarojs/taro'
import { createPanelRenderer, type PanelCanvas, type PanelRenderer } from '../../../../shared/time-perception'
import { useGameController } from '../../../../shared/time-perception/use-game-controller'
import './index.css'

export default function IndexPage() {
  const {
    state,
    handleAction,
    handleDialTouchStart,
    handleDialTouchMove,
    handleDialTouchEnd,
    resetToInitial,
  } = useGameController('card')

  const [taro, setTaro] = useState<openCardTaro>()
  const [ready, setReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const [renderer, setRenderer] = useState<PanelRenderer>()
  const [failed, setFailed] = useState(false)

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
    setRenderer(undefined)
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
      query.select('#mecha').fields({ node: true, size: true })
      query.exec(result => {
        const info = result?.[0] as PanelCanvas | undefined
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
          setRenderer(createPanelRenderer(info))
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
  }, [taro, ready, visible])

  useEffect(() => {
    renderer?.render(state)
  }, [renderer, state])

  const hitZones = renderer?.getHitZones(state) ?? []

  return (
    <View className="widget-root">
      <View className="widget-body widget-adaptive" __lynx_timing_flag="__lynx_timing_actual_fmp">
        <Canvas className="mecha-canvas" type="2d" id="mecha" />
        {failed && <Text className="mecha-error">画面加载失败，请重新打开</Text>}
        {hitZones.map(({ id, label, style, action }) =>
          action.type === 'dial' ? (
            <View
              key={id}
              className="mecha-key"
              ariaLabel={label}
              style={style}
              onTouchStart={event => handleDialTouchStart(event.touches?.[0])}
              onTouchMove={event => handleDialTouchMove(event.touches?.[0])}
              onTouchEnd={handleDialTouchEnd}
              onTouchCancel={handleDialTouchEnd}
            />
          ) : (
            <View
              key={id}
              className="mecha-key"
              ariaLabel={label}
              style={style}
              onClick={() => handleAction(action)}
            />
          ),
        )}
      </View>
    </View>
  )
}
