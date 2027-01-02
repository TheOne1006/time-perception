import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { DEFAULT_SECONDS, type Surface } from './config'
import {
  adjustTargetSeconds,
  cancelModeSwitch,
  closeRules,
  computeChallengeReadoutAlpha,
  confirmModeSwitch,
  createInitialState,
  getTimerDeadlineMs,
  openRules,
  pressPrimary,
  quantizeReadoutAlpha,
  selectMode,
  selectRulesMode,
  setTargetSeconds,
  shouldEmitLiveReadout,
  tick,
  type GameState,
} from './game'
import { computeDialStepDelta, isHorizontalDialGesture, type HitAction } from './layout'

export interface TouchPointLike {
  readonly clientX?: number
  readonly clientY?: number
  readonly pageX?: number
  readonly pageY?: number
}

export interface GameControllerOptions {
  readonly onLiveReadout?: (displayMs: number, alpha: number) => void
}

function readPoint(point?: TouchPointLike): { x: number; y: number } | null {
  if (!point) return null
  const x = point.clientX ?? point.pageX
  const y = point.clientY ?? point.pageY
  if (typeof x !== 'number' || typeof y !== 'number') return null
  return { x, y }
}

export function useGameController(surface: Surface, options?: GameControllerOptions) {
  const [state, setState] = useState<GameState>(() => createInitialState(surface))
  const primaryClickAt = useRef<number>()
  const touchPhase = useRef<GameState['phase']>()
  const dragOrigin = useRef<{ x: number; y: number; baseSeconds: number; lockedAxis: 'none' | 'x' | 'y' } | null>(null)
  const onLiveReadoutRef = useRef(options?.onLiveReadout)
  onLiveReadoutRef.current = options?.onLiveReadout

  const handleAction = useCallback(
    (action: HitAction) => {
      const now = Date.now()
      // 落地页按住「暂停」跨过归零时，松手仍属于按下时的操作。
      const expectedPhase = action.type === 'primary' ? touchPhase.current ?? action.expectedPhase ?? state.phase : undefined
      primaryClickAt.current = action.type === 'primary' ? now : undefined
      if (action.type === 'primary') touchPhase.current = undefined
      setState(current => {
        // 宿主可能先派发点击再唤醒到期定时器。到点后不能通过确认框跳过爆炸。
        if (current.mode === 'bomb' && current.phase === 'running') {
          const atClick = tick(current, now)
          if (atClick.phase === 'exploded') return atClick
        }
        switch (action.type) {
          case 'mode':
            return selectMode(current, action.mode)
          case 'cancel-mode-switch':
            return cancelModeSwitch(current)
          case 'confirm-mode-switch':
            return confirmModeSwitch(current)
          case 'open-rules':
            return openRules(current)
          case 'rules-mode':
            return selectRulesMode(current, action.mode)
          case 'close-rules':
            return closeRules(current)
          case 'adjust':
            return adjustTargetSeconds(current, action.delta)
          case 'preset':
            return setTargetSeconds(current, action.seconds)
          case 'primary':
            return pressPrimary(current, now, expectedPhase)
          case 'dial':
            return current
        }
      })
    },
    [state.phase],
  )

  const handleDialTouchStart = useCallback(
    (point?: TouchPointLike) => {
      if (state.phase !== 'idle') return
      const pos = readPoint(point)
      if (!pos) return
      dragOrigin.current = { x: pos.x, y: pos.y, baseSeconds: state.targetSeconds, lockedAxis: 'none' }
    },
    [state.phase, state.targetSeconds],
  )

  const handleDialTouchMove = useCallback((point?: TouchPointLike) => {
    const origin = dragOrigin.current
    if (!origin) return
    const pos = readPoint(point)
    if (!pos) return
    const dx = pos.x - origin.x
    const dy = pos.y - origin.y

    const horizontal = isHorizontalDialGesture(dx, dy)
    if (origin.lockedAxis === 'none') {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
      origin.lockedAxis = horizontal ? 'x' : 'y'
    }
    if (origin.lockedAxis !== 'x' || !horizontal) return

    const stepDelta = computeDialStepDelta(dx)
    const nextSeconds = origin.baseSeconds + stepDelta
    setState(current => setTargetSeconds(current, nextSeconds))
  }, [])

  const handleDialTouchEnd = useCallback(() => {
    dragOrigin.current = null
  }, [])

  const resetToInitial = useCallback(() => {
    dragOrigin.current = null
    primaryClickAt.current = undefined
    touchPhase.current = undefined
    setState(current => {
      if (
        current.phase === 'idle' &&
        current.mode === 'challenge' &&
        current.targetSeconds === DEFAULT_SECONDS.challenge &&
        current.otherTargetSeconds === DEFAULT_SECONDS.bomb &&
        current.pendingSwitchMode === null &&
        current.rulesModalMode === null
      ) {
        return current
      }
      return createInitialState(surface)
    })
  }, [surface])

  const deadlineMs = getTimerDeadlineMs(state)
  const refreshDigits = state.mode === 'challenge' && state.pendingSwitchMode === null && state.rulesModalMode === null
  const startedAtMs = state.startedAtMs
  // 在取消遮罩后的首帧前同步当前时间，避免先露出开窗前的旧读数。
  useLayoutEffect(() => {
    if (deadlineMs === null) return

    let timeout: ReturnType<typeof setTimeout>
    let lastLiveMs = -1
    let lastLiveAlpha = -1
    const update = () => {
      const nowMs = Date.now()
      const remainingMs = deadlineMs - nowMs
      if (remainingMs > 0) {
        // 计时挑战前 3 秒实时读数旁路 React 根组件，直接驱动数字窗局部刷新；弹窗和时间炸弹只等截止时间。
        timeout = setTimeout(update, refreshDigits ? Math.min(33, remainingMs) : remainingMs)
        if (!refreshDigits) return
        if (startedAtMs !== null) {
          const segMs = Math.max(0, nowMs - startedAtMs)
          const quantizedMs = Math.floor(segMs / 10) * 10
          const quantizedAlpha = quantizeReadoutAlpha(computeChallengeReadoutAlpha(segMs))
          if (shouldEmitLiveReadout(lastLiveMs, lastLiveAlpha, quantizedMs, quantizedAlpha)) {
            lastLiveMs = quantizedMs
            lastLiveAlpha = quantizedAlpha
            onLiveReadoutRef.current?.(quantizedMs, quantizedAlpha)
          }
        }
        return
      }
      setState(current => tick(current, nowMs))
    }
    update()
    return () => clearTimeout(timeout)
  }, [deadlineMs, refreshDigits, startedAtMs])

  return {
    state,
    primaryClickAt,
    beginPrimaryTouch: () => { touchPhase.current = state.phase },
    cancelPrimaryTouch: () => { touchPhase.current = undefined },
    handleAction,
    handleDialTouchStart,
    handleDialTouchMove,
    handleDialTouchEnd,
    resetToInitial,
  }
}
