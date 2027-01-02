import { useLayoutEffect, useRef, useState } from 'react'
import { View } from '@tarojs/components'
import { BOMB_EXPLOSION as config } from './config'

interface AudioHost {
  createInnerAudioContext(): {
    src?: string
    volume?: number
    obeyMuteSwitch?: boolean
    play(): void
    destroy(): void
  }
}

// 开局加载，暂停和继续共用同一个实例。音频不可用时仍正常结算。
export function BombFeedback({ host, exploded }: { host?: AudioHost; exploded: boolean }) {
  const audio = useRef<ReturnType<AudioHost['createInnerAudioContext']> | null>(null)
  const [lit, setLit] = useState(false)

  useLayoutEffect(() => {
    if (!host || !config.soundEnabled) return
    let player: typeof audio.current = null
    try {
      player = host.createInnerAudioContext()
      player.src = config.soundUrl
      player.obeyMuteSwitch = true
      player.volume = config.volume
      audio.current = player
    } catch {
      audio.current = null
    }
    return () => {
      audio.current = null
      try {
        player?.destroy()
      } catch {
        // 宿主可能已随页面释放音频实例。
      }
    }
  }, [host])

  useLayoutEffect(() => {
    if (!exploded) return
    try {
      audio.current?.play()
    } catch {
      // 静音或音频播放失败不影响闪光。
    }
    if (config.flashCount <= 0) return
    let remaining: number = config.flashCount
    let timer: ReturnType<typeof setTimeout>
    function flash() {
      setLit(true)
      timer = setTimeout(() => {
        setLit(false)
        remaining -= 1
        if (remaining > 0) timer = setTimeout(flash, config.flashOffMs)
      }, config.flashOnMs)
    }
    flash()
    return () => clearTimeout(timer)
  }, [exploded])

  if (!exploded || config.flashCount <= 0) return null
  return (
    <View
      style={{
        position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
        zIndex: 5, pointerEvents: 'none', backgroundColor: config.color, opacity: lit ? config.opacity : 0,
      }}
    />
  )
}
