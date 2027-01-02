import { Text, View } from '@tarojs/components'
import type { GameMode } from './config'
import { getSwitchModalLayout, percentRect, type LayoutBox } from './layout'
import './switch-mode-modal.css'

export interface SwitchModeModalProps {
  readonly box: LayoutBox
  readonly width: number
  readonly targetMode: GameMode
}

export function SwitchModeModal({ box, width, targetMode }: SwitchModeModalProps) {
  const modal = getSwitchModalLayout(box)
  const targetName = targetMode === 'challenge' ? '计时挑战' : '时间炸弹'
  const scale = width / 750
  const titleSize = Math.max(14, Math.round(44 * scale))
  const bodySize = Math.max(11, Math.round(30 * scale))
  const btnSize = Math.max(12, Math.round(34 * scale))

  const buttonText = { fontSize: `${btnSize}px`, lineHeight: `${Math.ceil(btnSize * 1.2)}px` }
  const buttonRect = (x: number) => percentRect(box, x, modal.btnY, modal.btnW, modal.btnH)
  const borderWidth = 2
  // 文字盒以设计中心为锚点，按钮与热区复用同一套坐标。
  const textBox = (centerY: number, lineHeight: number) => ({
    top: `${(centerY - modal.cardY) * scale - lineHeight / 2 - borderWidth}px`,
    height: `${lineHeight}px`,
  })
  const titleHeight = Math.ceil(titleSize * 1.25)
  const bodyHeight = Math.ceil(bodySize * 1.3)

  return (
    <View className="switch-modal-backdrop">
      <View className="switch-modal-card" style={percentRect(box, modal.cardX, modal.cardY, modal.cardW, modal.cardH)}>
        <View className="switch-modal-text-wrap" style={textBox(modal.titleY, titleHeight)}>
          <Text
            className="switch-modal-title"
            style={{ fontSize: `${titleSize}px`, lineHeight: `${titleHeight}px` }}
          >
            {`切换到${targetName}？`}
          </Text>
        </View>
        <View className="switch-modal-text-wrap" style={textBox(modal.bodyY, bodyHeight)}>
          <Text
            className="switch-modal-body"
            style={{ fontSize: `${bodySize}px`, lineHeight: `${bodyHeight}px` }}
          >
            当前对局进度将被重置
          </Text>
        </View>
      </View>

      <View className="switch-modal-btn switch-modal-btn-cancel" style={buttonRect(modal.cancelX)}>
        <Text className="switch-modal-btn-text" style={buttonText}>继续当前</Text>
      </View>
      <View className="switch-modal-btn switch-modal-btn-confirm" style={buttonRect(modal.confirmX)}>
        <Text className="switch-modal-btn-text" style={buttonText}>确认切换</Text>
      </View>
    </View>
  )
}
