import type { ReactNode, RefObject } from 'react'
import { Canvas, Text, View } from '@tarojs/components'
import { BOMB_EXPLOSION } from './config'
import type { GameState } from './game'
import type { HitAction, HitZone } from './layout'
import { LedScreenOverlay, type LedScreenHandle } from './LedScreenOverlay'
import type { PanelCanvas, PanelRenderer } from './renderer'
import { RulesModal } from './RulesModal'
import { SwitchModeModal } from './SwitchModeModal'

export interface MeasuredGamePanel {
  readonly canvas: PanelCanvas
  readonly renderer: PanelRenderer
}

export interface GameStageProps {
  readonly canvasClassName: string
  readonly errorClassName: string
  readonly hitZoneClassName: string
  readonly ledRef: RefObject<LedScreenHandle>
  readonly panel: MeasuredGamePanel | undefined
  readonly state: GameState
  readonly failed: boolean
  readonly feedback: ReactNode
  readonly hitZones: readonly HitZone[]
  readonly onAction: (action: HitAction) => void
  readonly renderHitZone?: (zone: HitZone, defaultNode: ReactNode) => ReactNode
}

// 仅包含纯点击热区，确保卡面复用时严格满足 postCard/click-only；触摸手势由落地页通过 renderHitZone 注入。
export function GameStage({
  canvasClassName,
  errorClassName,
  hitZoneClassName,
  ledRef,
  panel,
  state,
  failed,
  feedback,
  hitZones,
  onAction,
  renderHitZone,
}: GameStageProps) {
  return (
    <>
      <Canvas className={canvasClassName} type="2d" id="mecha" />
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
      {failed ? <Text className={errorClassName}>画面加载失败，请重新打开</Text> : null}
      {hitZones.map(zone => {
        const defaultNode = (
          <View
            key={zone.id}
            className={hitZoneClassName}
            ariaLabel={zone.label}
            style={zone.style}
            onClick={() => onAction(zone.action)}
          />
        )
        return renderHitZone ? renderHitZone(zone, defaultNode) : defaultNode
      })}
    </>
  )
}
