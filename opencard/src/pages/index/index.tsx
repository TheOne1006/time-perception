// 布局原型。「开始」只打开落地页，方便对比两个尺寸。
import { useEffect, useRef, useState } from 'react'
import { navigateToMiniProgram } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'
import { Canvas, Text, View } from '@tarojs/components'
import { useCardTaro, useDidHide, useDidShow, useReady } from '@tarojs/taro'
import { initialPanel, preparePanel, selectKey, type PanelCanvas } from './prototype-mecha'
import './index.css'

export default function IndexPage() {
  const [panel, setPanel] = useState(initialPanel)
  const changedAt = useRef(0)
  const [taro, setTaro] = useState<openCardTaro>()
  const [ready, setReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const [display, setDisplay] = useState<ReturnType<typeof preparePanel>>()
  const [failed, setFailed] = useState(false)

  useCardTaro(api => { setTaro(api) })
  useReady(() => setReady(true))
  useDidShow(() => setVisible(true))
  useDidHide(() => { setVisible(false); setDisplay(undefined) })

  useEffect(() => {
    if (!taro || !ready || !visible) return
    let stopped = false
    let pending = false
    let timer: ReturnType<typeof setTimeout>
    let observer: ReturnType<openCardTaro['createIntersectionObserver']> | undefined
    setFailed(false)
    // 预加载时卡槽可以是 0×0，等进入视口再按真实尺寸画。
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
            } catch { /* 旧宿主使用上面的延迟复查 */ }
          }
          return
        }
        observer?.disconnect()
        try {
          setDisplay(preparePanel(info))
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

  useEffect(() => { display?.draw(panel) }, [display, panel])

  async function openPanel() {
    if (!taro) return
    const query = changedAt.current
      ? `?bomb=${Number(panel.bomb)}&seconds=${panel.seconds}&t=${changedAt.current}`
      : ''
    try {
      await navigateToMiniProgram(taro, { path: 'pages/index/index' + query })
    } catch (error) {
      console.error('打开表盘失败', error)
    }
  }

  return (
    <View className="widget-root">
      <View className="widget-body widget-adaptive" __lynx_timing_flag="__lynx_timing_actual_fmp">
        <Canvas className="mecha-canvas" type="2d" id="mecha" />
        {failed && <Text className="mecha-error">画面加载失败，请重新打开</Text>}
        {display?.keys.map(({ label, style, value }) => (
          <View key={label} className="mecha-key" ariaLabel={label} style={style}
            onClick={() => {
              if (value === null) {
                void openPanel()
                return
              }
              changedAt.current = Date.now()
              setPanel(current => selectKey(current, value, 90))
            }} />
        ))}
      </View>
    </View>
  )
}
