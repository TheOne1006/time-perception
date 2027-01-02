import {
  DEFAULT_SECONDS,
  CHALLENGE_FADE_DURATION_MS,
  CHALLENGE_FADE_START_MS,
  CHALLENGE_VISIBLE_THRESHOLD_SECONDS,
  CHALLENGE_VISIBLE_WINDOW_MS,
  HIDDEN_DASH_TEXT,
  RATING_RULES,
  READOUT_ALPHA_QUANTIZE_STEPS,
  SURFACE_CONFIG,
  type GameMode,
  type GamePhase,
  type RatingRule,
  type Surface,
} from './config'

export interface ChallengeResult {
  readonly actualCents: number
  readonly actualSecondsText: string
  readonly diffCents: number
  readonly absDiffCents: number
  readonly isPerfect: boolean
  readonly deviationText: string
  readonly rating: RatingRule
}

export interface GameState {
  readonly surface: Surface
  readonly minSeconds: number
  readonly maxSeconds: number
  readonly mode: GameMode
  readonly phase: GamePhase
  readonly pendingSwitchMode: GameMode | null
  readonly rulesModalMode: GameMode | null
  readonly targetSeconds: number
  readonly otherTargetSeconds: number
  readonly startedAtMs: number | null
  readonly accumulatedMs: number
  readonly displayMs: number
  readonly isReadoutHidden: boolean
  readonly result: ChallengeResult | null
}

export type DisplaySpec =
  | { readonly kind: 'digits'; readonly text: string; readonly narrowHundreds: boolean }
  | { readonly kind: 'dash'; readonly text: string }
  | { readonly kind: 'exploded'; readonly text: string }

export type PrimaryButtonLabel = '开始' | '停止' | '暂停' | '继续' | '再来一次'

function createExplodedState(state: GameState, totalTargetMs: number): GameState {
  return {
    ...state,
    phase: 'exploded',
    pendingSwitchMode: null,
    rulesModalMode: null,
    startedAtMs: null,
    accumulatedMs: totalTargetMs,
    displayMs: 0,
    isReadoutHidden: false,
    result: null,
  }
}

// 目标时长的上限不限制实际用时，窄百位只适用于 100.00 到 199.99。
export function makeDigitsDisplaySpec(cents: number): DisplaySpec {
  const text = formatCents(cents)
  return {
    kind: 'digits',
    text,
    narrowHundreds: text.length === 6 && text[0] === '1',
  }
}

export function createInitialState(surface: Surface): GameState {
  const cfg = SURFACE_CONFIG[surface]
  return {
    surface,
    minSeconds: cfg.minSeconds,
    maxSeconds: cfg.maxSeconds,
    mode: 'challenge',
    phase: 'idle',
    pendingSwitchMode: null,
    rulesModalMode: null,
    targetSeconds: DEFAULT_SECONDS.challenge,
    otherTargetSeconds: DEFAULT_SECONDS.bomb,
    startedAtMs: null,
    accumulatedMs: 0,
    displayMs: 0,
    isReadoutHidden: false,
    result: null,
  }
}

export function formatCents(cents: number): string {
  const safe = Math.max(0, Math.round(cents))
  const whole = Math.floor(safe / 100)
  const frac = safe % 100
  return `${String(whole).padStart(2, '0')}.${String(frac).padStart(2, '0')}`
}

const FIRST_FLASH = { center: 1510, radius: 175, depth: 0.48 }
const SECOND_FLASH = { center: 2475, radius: 140, depth: 0.64 }

export function computeChallengeReadoutAlpha(segMs: number): number {
  if (segMs < CHALLENGE_FADE_START_MS) {
    // 两次轻闪均避开整秒，亮度先下降再恢复，避免提供持续节拍。
    const flash = segMs < 2000 ? FIRST_FLASH : SECOND_FLASH
    return softFlash(segMs, flash.center, flash.radius, flash.depth)
  }
  if (segMs >= CHALLENGE_VISIBLE_WINDOW_MS) return 0
  const t = (segMs - CHALLENGE_FADE_START_MS) / CHALLENGE_FADE_DURATION_MS
  return 0.5 * (1 + Math.cos(Math.PI * t))
}

function softFlash(ms: number, center: number, radius: number, depth: number): number {
  const distance = Math.abs(ms - center)
  if (distance >= radius) return 1
  return 1 - depth * 0.5 * (1 + Math.cos(Math.PI * distance / radius))
}

export function quantizeReadoutAlpha(alpha: number, steps = READOUT_ALPHA_QUANTIZE_STEPS): number {
  const clamped = Math.max(0, Math.min(1, alpha))
  return Math.round(clamped * steps) / steps
}

export function shouldEmitLiveReadout(
  prevMs: number,
  prevAlpha: number,
  nextMs: number,
  nextAlpha: number,
): boolean {
  return prevMs !== nextMs || prevAlpha !== nextAlpha
}

export function evaluateChallenge(actualMs: number, targetSeconds: number): ChallengeResult {
  const actualCents = Math.max(0, Math.round(Math.max(0, actualMs) / 10))
  const targetCents = targetSeconds * 100
  const diffCents = actualCents - targetCents
  const absDiffCents = Math.abs(diffCents)
  const rating = RATING_RULES.find(rule => absDiffCents <= rule.maxDiffCents) ?? RATING_RULES[RATING_RULES.length - 1]
  const isPerfect = absDiffCents === 0

  let deviationText = '完美命中'
  if (diffCents < 0) {
    deviationText = `早了 ${(absDiffCents / 100).toFixed(2)} 秒`
  } else if (diffCents > 0) {
    deviationText = `晚了 ${(absDiffCents / 100).toFixed(2)} 秒`
  }

  return {
    actualCents,
    actualSecondsText: formatCents(actualCents),
    diffCents,
    absDiffCents,
    isPerfect,
    deviationText,
    rating,
  }
}

export function resetRound(state: GameState): GameState {
  if (state.phase === 'idle' && state.pendingSwitchMode === null && state.rulesModalMode === null) return state
  return {
    ...state,
    phase: 'idle',
    pendingSwitchMode: null,
    rulesModalMode: null,
    startedAtMs: null,
    accumulatedMs: 0,
    displayMs: 0,
    isReadoutHidden: false,
    result: null,
  }
}

function switchToOtherMode(state: GameState, mode: GameMode): GameState {
  return {
    ...resetRound(state),
    mode,
    targetSeconds: state.otherTargetSeconds,
    otherTargetSeconds: state.targetSeconds,
  }
}

export function selectMode(state: GameState, mode: GameMode): GameState {
  if (state.mode === mode) {
    return state.pendingSwitchMode !== null ? { ...state, pendingSwitchMode: null } : state
  }
  if (state.phase === 'idle' || state.phase === 'result' || state.phase === 'exploded') {
    return switchToOtherMode(state, mode)
  }
  if (state.pendingSwitchMode === mode) return state
  return {
    ...state,
    pendingSwitchMode: mode,
  }
}

export function confirmModeSwitch(state: GameState): GameState {
  if (state.pendingSwitchMode === null) return state
  return switchToOtherMode(state, state.pendingSwitchMode)
}

export function cancelModeSwitch(state: GameState): GameState {
  if (state.pendingSwitchMode === null) return state
  return {
    ...state,
    pendingSwitchMode: null,
  }
}

export function openRules(state: GameState): GameState {
  if (state.rulesModalMode === state.mode && state.pendingSwitchMode === null) return state
  return {
    ...state,
    pendingSwitchMode: null,
    rulesModalMode: state.mode,
  }
}

export function selectRulesMode(state: GameState, mode: GameMode): GameState {
  if (state.rulesModalMode === null || state.rulesModalMode === mode) return state
  return {
    ...state,
    rulesModalMode: mode,
  }
}

export function closeRules(state: GameState): GameState {
  if (state.rulesModalMode === null) return state
  return {
    ...state,
    rulesModalMode: null,
  }
}

export function setTargetSeconds(state: GameState, nextSeconds: number): GameState {
  if (state.phase !== 'idle' || !Number.isFinite(nextSeconds)) return state
  const clamped = Math.max(state.minSeconds, Math.min(state.maxSeconds, Math.round(nextSeconds)))
  if (clamped === state.targetSeconds) return state
  return { ...state, targetSeconds: clamped }
}

export function adjustTargetSeconds(state: GameState, deltaSeconds: number): GameState {
  return setTargetSeconds(state, state.targetSeconds + deltaSeconds)
}

export function pressPrimary(state: GameState, nowMs: number, expectedPhase?: GamePhase): GameState {
  if (state.pendingSwitchMode !== null || state.rulesModalMode !== null) return state
  if (expectedPhase !== undefined && state.phase !== expectedPhase) return state

  if (state.phase === 'idle') {
    if (state.mode === 'challenge') {
      const hidden = state.targetSeconds <= CHALLENGE_VISIBLE_THRESHOLD_SECONDS
      return {
        ...state,
        phase: 'running',
        startedAtMs: nowMs,
        accumulatedMs: 0,
        displayMs: 0,
        isReadoutHidden: hidden,
        result: null,
      }
    }
    return {
      ...state,
      phase: 'running',
      startedAtMs: nowMs,
      accumulatedMs: 0,
      displayMs: 0,
      isReadoutHidden: true,
      result: null,
    }
  }

  if (state.phase === 'running') {
    const segMs = state.startedAtMs === null ? 0 : Math.max(0, nowMs - state.startedAtMs)
    if (state.mode === 'challenge') {
      const result = evaluateChallenge(segMs, state.targetSeconds)
      return {
        ...state,
        phase: 'result',
        startedAtMs: null,
        accumulatedMs: segMs,
        displayMs: result.actualCents * 10,
        isReadoutHidden: false,
        result,
      }
    }

    const totalElapsedMs = state.accumulatedMs + segMs
    const totalTargetMs = state.targetSeconds * 1000
    if (totalElapsedMs >= totalTargetMs) {
      return createExplodedState(state, totalTargetMs)
    }

    return {
      ...state,
      phase: 'paused',
      startedAtMs: null,
      accumulatedMs: totalElapsedMs,
      displayMs: 0,
      isReadoutHidden: true,
      result: null,
    }
  }

  if (state.phase === 'paused') {
    return {
      ...state,
      phase: 'running',
      startedAtMs: nowMs,
      isReadoutHidden: true,
    }
  }

  return resetRound(state)
}

export function tick(state: GameState, nowMs: number): GameState {
  if (state.phase !== 'running' || state.startedAtMs === null) return state
  const segMs = Math.max(0, nowMs - state.startedAtMs)

  if (state.mode === 'challenge') {
    if (state.targetSeconds <= CHALLENGE_VISIBLE_THRESHOLD_SECONDS) {
      return state
    }
    if (segMs >= CHALLENGE_VISIBLE_WINDOW_MS) {
      if (state.isReadoutHidden) return state
      return {
        ...state,
        displayMs: CHALLENGE_VISIBLE_WINDOW_MS,
        isReadoutHidden: true,
      }
    }
    const quantizedMs = Math.floor(segMs / 10) * 10
    if (!state.isReadoutHidden && state.displayMs === quantizedMs) return state
    return {
      ...state,
      displayMs: quantizedMs,
      isReadoutHidden: false,
    }
  }

  const totalElapsedMs = state.accumulatedMs + segMs
  const totalTargetMs = state.targetSeconds * 1000
  if (totalElapsedMs >= totalTargetMs) {
    return createExplodedState(state, totalTargetMs)
  }

  return state
}

export function getRemainingBombMs(state: GameState, nowMs: number): number | null {
  if (state.mode !== 'bomb') return null
  const totalTargetMs = state.targetSeconds * 1000
  if (state.phase === 'paused') {
    return Math.max(0, totalTargetMs - state.accumulatedMs)
  }
  if (state.phase === 'running' && state.startedAtMs !== null) {
    const segMs = Math.max(0, nowMs - state.startedAtMs)
    return Math.max(0, totalTargetMs - state.accumulatedMs - segMs)
  }
  return null
}

// 只在需要隐藏读数或触发爆炸时安排定时器。
export function getTimerDeadlineMs(state: GameState): number | null {
  const { startedAtMs } = state
  if (state.phase !== 'running' || startedAtMs === null) return null
  if (state.mode === 'challenge') {
    return state.isReadoutHidden ? null : startedAtMs + CHALLENGE_VISIBLE_WINDOW_MS
  }
  const remainingMs = getRemainingBombMs(state, startedAtMs)
  return remainingMs === null ? null : startedAtMs + remainingMs
}

export function getPrimaryLabel(state: GameState): PrimaryButtonLabel {
  if (state.phase === 'idle') return '开始'
  if (state.phase === 'running') return state.mode === 'challenge' ? '停止' : '暂停'
  if (state.phase === 'paused') return '继续'
  return '再来一次'
}

export function getDisplaySpec(state: GameState): DisplaySpec {
  if (state.phase === 'exploded') return { kind: 'exploded', text: '00.00' }
  if (state.phase === 'running' || state.phase === 'paused') {
    if (state.isReadoutHidden) {
      return { kind: 'dash', text: HIDDEN_DASH_TEXT }
    }
    return makeDigitsDisplaySpec(Math.floor(state.displayMs / 10))
  }
  if (state.phase === 'result' && state.result) {
    return makeDigitsDisplaySpec(state.result.actualCents)
  }
  return makeDigitsDisplaySpec(state.targetSeconds * 100)
}
