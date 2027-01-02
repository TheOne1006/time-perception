export type Surface = 'card' | 'landing'

export type GameMode = 'challenge' | 'bomb'

export type GamePhase = 'idle' | 'running' | 'paused' | 'result' | 'exploded'

export interface SurfaceConfig {
  readonly minSeconds: number
  readonly maxSeconds: number
}

export const PRESET_SECONDS = [5, 10, 20, 60, 90] as const

export const CHALLENGE_VISIBLE_THRESHOLD_SECONDS = 6
export const CHALLENGE_VISIBLE_WINDOW_MS = 3000
export const CHALLENGE_FADE_DURATION_MS = 305
export const CHALLENGE_FADE_START_MS = CHALLENGE_VISIBLE_WINDOW_MS - CHALLENGE_FADE_DURATION_MS
export const READOUT_ALPHA_QUANTIZE_STEPS = 20
export const HIDDEN_DASH_TEXT = '--.--'
export const DASH_LED_ALPHA = 0.86
export const DEFAULT_SECONDS: Readonly<Record<GameMode, number>> = { challenge: 8, bomb: 10 }

export const MODE_RULES: Readonly<Record<GameMode, readonly [string, string, string]>> = {
  challenge: [
    '设好目标秒数点「开始」，读数随后隐藏',
    '在心里默数，觉得时间到了就点「停止」',
    '停得越接近目标秒数，评价越高',
  ],
  bomb: [
    '多人轮流玩，设好总时长点「开始」',
    '默数一会儿点「暂停」，传给下一位点「继续」',
    '剩余时间全程隐藏，在谁手里爆炸谁就输',
  ],
}

export const BOMB_EXPLOSION = {
  flashCount: 5,
  flashOnMs: 250,
  flashOffMs: 250,
  color: '#FF0000',
  opacity: 0.35,
  fullScreen: true,
  soundEnabled: true,
  volume: 0.6,
  soundUrl: 'https://lf-aihub.douyinvod.com/obj/developer/card_7725371622659459875_ext/691cb39ba274.mp3',
} as const

export const SURFACE_CONFIG: Record<Surface, SurfaceConfig> = {
  card: { minSeconds: 1, maxSeconds: 90 },
  landing: { minSeconds: 1, maxSeconds: 120 },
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
