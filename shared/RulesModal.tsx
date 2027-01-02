import { Text, View } from '@tarojs/components'
import { MODE_RULES, type GameMode } from './config'
import { getRulesModalLayout, percentRect, type LayoutBox } from './layout'
import './rules-modal.css'

export interface RulesModalProps {
  readonly box: LayoutBox
  readonly width: number
  readonly activeMode: GameMode
}

export function RulesModal({ box, width, activeMode }: RulesModalProps) {
  const modal = getRulesModalLayout(box)
  const scale = width / 750
  const tabSize = Math.max(11, Math.round(30 * scale))
  const ruleSize = Math.max(11, Math.round(28 * scale))
  const ruleLineHeight = Math.ceil(ruleSize * 1.38)
  const indexSize = Math.max(10, Math.round(24 * scale))
  const indexBox = Math.max(16, Math.round(36 * scale))
  const btnSize = Math.max(12, Math.round(34 * scale))
  const borderWidth = 2
  const bodyTop = (modal.bodyY - modal.cardY) * scale - borderWidth
  const bodyHeight = modal.bodyH * scale
  const cardPadX = Math.max(10, Math.round(28 * scale))

  const rules = MODE_RULES[activeMode]
  const tabTextStyle = { fontSize: `${tabSize}px`, lineHeight: `${Math.ceil(tabSize * 1.2)}px` }
  const btnTextStyle = { fontSize: `${btnSize}px`, lineHeight: `${Math.ceil(btnSize * 1.2)}px` }

  return (
    <View className="rules-modal-backdrop">
      <View
        className="rules-modal-card"
        style={percentRect(box, modal.cardX, modal.cardY, modal.cardW, modal.cardH)}
      >
        <View
          className="rules-modal-body"
          style={{
            top: `${bodyTop}px`,
            height: `${bodyHeight}px`,
            paddingLeft: `${cardPadX}px`,
            paddingRight: `${cardPadX}px`,
          }}
        >
          {rules.map((line, index) => (
            <View key={`${activeMode}-${index}`} className="rules-modal-item">
              <View
                className="rules-modal-index"
                style={{ width: `${indexBox}px`, height: `${indexBox}px` }}
              >
                <Text
                  className="rules-modal-index-text"
                  style={{ fontSize: `${indexSize}px`, lineHeight: `${indexBox}px` }}
                >
                  {String(index + 1)}
                </Text>
              </View>
              <Text
                className="rules-modal-text"
                style={{ fontSize: `${ruleSize}px`, lineHeight: `${ruleLineHeight}px` }}
              >
                {line}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View
        className={`rules-modal-tab ${activeMode === 'challenge' ? 'rules-modal-tab-active' : 'rules-modal-tab-idle'}`}
        style={percentRect(box, modal.tabChallengeX, modal.tabY, modal.tabW, modal.tabH)}
      >
        <Text
          className={activeMode === 'challenge' ? 'rules-modal-tab-text-active' : 'rules-modal-tab-text-idle'}
          style={tabTextStyle}
        >
          计时挑战
        </Text>
      </View>

      <View
        className={`rules-modal-tab ${activeMode === 'bomb' ? 'rules-modal-tab-active' : 'rules-modal-tab-idle'}`}
        style={percentRect(box, modal.tabBombX, modal.tabY, modal.tabW, modal.tabH)}
      >
        <Text
          className={activeMode === 'bomb' ? 'rules-modal-tab-text-active' : 'rules-modal-tab-text-idle'}
          style={tabTextStyle}
        >
          时间炸弹
        </Text>
      </View>

      <View
        className="rules-modal-close"
        style={percentRect(box, modal.btnX, modal.btnY, modal.btnW, modal.btnH)}
      >
        <Text className="rules-modal-close-text" style={btnTextStyle}>知道了</Text>
      </View>
    </View>
  )
}
