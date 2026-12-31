// 布局原型。沿用卡面的画法，不启动游戏。
import { useEffect, useState } from 'react'
import { Canvas, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useReady } from '@tarojs/taro'
import { CustomNavSpace } from '@/components/custom-nav-space'
import {
  initialPanel, preparePanel, selectKey, type PanelCanvas,
} from '../../../opencard/src/pages/index/prototype-mecha'

export default function Index() {
  const [panel, setPanel] = useState(initialPanel)
  const [display, setDisplay] = useState<ReturnType<typeof preparePanel>>()
  const [ready, setReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const [failed, setFailed] = useState(false)
  useReady(() => setReady(true))
  useDidShow(() => setVisible(true))
  useDidHide(() => { setVisible(false); setDisplay(undefined) })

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
          setDisplay(preparePanel(info))
        } catch {
          setFailed(true)
        }
      })
    }
    measure()
    return () => { stopped = true; clearTimeout(timer) }
  }, [ready, visible])

  useEffect(() => { display?.draw(panel) }, [display, panel])

  return (
    <View className="flex h-screen flex-col bg-[#030e25]">
      <CustomNavSpace />
      <View className="flex min-h-0 flex-1 items-center justify-center px-4 pb-8">
        <View className="relative h-[116vw] max-h-full w-full max-w-[26rem]">
          <Canvas className="h-full w-full" type="2d" id="mecha" />
          {failed && <Text className="absolute inset-x-0 top-1/2 text-center text-white">画面加载失败，请重新打开</Text>}
          {display?.keys.map(({ label, style, value }) => value !== null && (
            <View key={label} ariaLabel={label} style={style} className="absolute z-10"
              onClick={() => setPanel(current => selectKey(current, value, 120))} />
          ))}
        </View>
      </View>
    </View>
  )
}
