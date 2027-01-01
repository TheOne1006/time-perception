import { useCallback, useEffect, useRef, useState } from 'react'
import { CHALLENGE_VISIBLE_THRESHOLD_SECONDS, SURFACE_CONFIG, type Surface } from './config'
import {
  adjustTargetSeconds,
  createInitialState,
  getRemainingBombMs,
  pressPrimary,
  selectMode,
  setTargetSeconds,
  tick,
  type GameState,
} from './game'
import { computeDialStepDelta, DIAL_PX_PER_SECOND, type HitAction } from './layout'

export interface TouchPointLike {
  readonly clientX?: number
  readonly clientY?: number
  readonly pageX?: number
  readonly pageY?: number
}

function readPoint(point?: TouchPointLike): { x: number; y: number } | null {
  if (!point) return null
  const x = point.clientX ?? point.pageX
  const y = point.clientY ?? point.pageY
  if (typeof x !== 'number' || typeof y !== 'number') return null
  return { x, y }
}

export function useGameController(surface: Surface) {
  const [state, setState] = useState<GameState>(() => createInitialState(surface))
  const dragOrigin = useRef<{ x: number; y: number; baseSeconds: number; lockedAxis: 'none' | 'x' | 'y' } | null>(null)

  const handleAction = useCallback((action: HitAction) => {
    const now = Date.now()
    setState(current => {
      switch (action.type) {
        case 'mode':
          return selectMode(current, action.mode)
        case 'adjust':
          return adjustTargetSeconds(current, action.delta)
        case 'preset':
          return setTargetSeconds(current, action.seconds)
        case 'primary':
          return pressPrimary(current, now)
        case 'dial':
          return current
      }
    })
  }, [])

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

    if (origin.lockedAxis === 'none') {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
      origin.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'
    }
    if (origin.lockedAxis !== 'x') return

    const stepDelta = computeDialStepDelta(dx, dy, DIAL_PX_PER_SECOND)
    const nextSeconds = origin.baseSeconds + stepDelta
    setState(current => setTargetSeconds(current, nextSeconds))
  }, [])

  const handleDialTouchEnd = useCallback(() => {
    dragOrigin.current = null
  }, [])

  const resetToInitial = useCallback(() => {
    dragOrigin.current = null
    const defaultSeconds = SURFACE_CONFIG[surface].defaultSeconds
    setState(current => {
      if (current.phase === 'idle' && current.mode === 'challenge' && current.targetSeconds === defaultSeconds) {
        return current
      }
      return createInitialState(surface)
    })
  }, [surface])

  // 计时调度：零持续帧循环
  // 1) 计时挑战且目标 > 6s 且未隐藏：仅在前 3 秒以 ~33ms 局部刷新数字窗，隐藏后立即清除定时器；
  // 2) 计时挑战且目标 <= 6s：零定时器；
  // 3) 时间炸弹运行中：仅挂单个精确 setTimeout 到归零时刻，零轮询。
  useEffect(() => {
    if (state.phase !== 'running') return

    if (state.mode === 'challenge') {
      if (state.targetSeconds <= CHALLENGE_VISIBLE_THRESHOLD_SECONDS || state.isReadoutHidden) {
        return
      }
      const interval = setInterval(() => {
        setState(current => tick(current, Date.now()))
      }, 33)
      return () => clearInterval(interval)
    }

    const remaining = getRemainingBombMs(state, Date.now())
    if (remaining === null) return
    const timeout = setTimeout(() => {
      setState(current => tick(current, Date.now()))
    }, remaining)
    return () => clearTimeout(timeout)
  }, [state.phase, state.mode, state.targetSeconds, state.isReadoutHidden, state.startedAtMs, state.accumulatedMs])

  return {
    state,
    handleAction,
    handleDialTouchStart,
    handleDialTouchMove,
    handleDialTouchEnd,
    resetToInitial,
  }
}
