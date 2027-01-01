export type Surface = 'card' | 'landing'

export type GameMode = 'challenge' | 'bomb'

export type GamePhase = 'idle' | 'running' | 'paused' | 'result' | 'exploded'

export interface SurfaceConfig {
  readonly minSeconds: number
  readonly maxSeconds: number
  readonly defaultSeconds: number
}

export const PRESET_SECONDS = [5, 10, 20, 60, 90] as const

export const CHALLENGE_VISIBLE_THRESHOLD_SECONDS = 6
export const CHALLENGE_VISIBLE_WINDOW_MS = 3000
export const CHALLENGE_FADE_DURATION_MS = 305
export const CHALLENGE_FADE_START_MS = CHALLENGE_VISIBLE_WINDOW_MS - CHALLENGE_FADE_DURATION_MS
export const MAX_READOUT_CENTS = 19999
export const READOUT_ALPHA_QUANTIZE_STEPS = 20
export const HIDDEN_DASH_TEXT = '--.--'
export const DASH_LED_ALPHA = 0.86
export const BOMB_EXPLOSION_FLASH_MS = 450

export const SURFACE_CONFIG: Record<Surface, SurfaceConfig> = {
  card: { minSeconds: 1, maxSeconds: 90, defaultSeconds: 10 },
  landing: { minSeconds: 1, maxSeconds: 120, defaultSeconds: 10 },
}

export interface RatingRule {
  readonly maxDiffCents: number
  readonly emoji: string
  readonly title: string
  readonly display: string
}

export const RATING_RULES: readonly RatingRule[] = [
  { maxDiffCents: 0, emoji: '👑', title: '时间之神', display: '👑 时间之神' },
  { maxDiffCents: 5, emoji: '🎯', title: '人形原子钟', display: '🎯 人形原子钟' },
  { maxDiffCents: 10, emoji: '🔥', title: '时间大师', display: '🔥 时间大师' },
  { maxDiffCents: 30, emoji: '😎', title: '相当精准', display: '😎 相当精准' },
  { maxDiffCents: 50, emoji: '🙂', title: '略有偏差', display: '🙂 略有偏差' },
  { maxDiffCents: 100, emoji: '😅', title: '差了点意思', display: '😅 差了点意思' },
  { maxDiffCents: Number.POSITIVE_INFINITY, emoji: '🤣', title: '时间都去哪了', display: '🤣 时间都去哪了' },
]
