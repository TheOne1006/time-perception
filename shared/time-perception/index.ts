export {
  BOMB_EXPLOSION_FLASH_MS,
  CHALLENGE_VISIBLE_THRESHOLD_SECONDS,
  CHALLENGE_VISIBLE_WINDOW_MS,
  PRESET_SECONDS,
  RATING_RULES,
  SURFACE_CONFIG,
  type GameMode,
  type GamePhase,
  type RatingRule,
  type Surface,
  type SurfaceConfig,
} from './config'

export {
  adjustTargetSeconds,
  createInitialState,
  evaluateChallenge,
  formatCents,
  getDisplaySpec,
  getPrimaryLabel,
  getRemainingBombMs,
  pressPrimary,
  resetRound,
  selectMode,
  setTargetSeconds,
  tick,
  type ChallengeResult,
  type DisplaySpec,
  type GameState,
  type PrimaryButtonLabel,
} from './game'

export {
  computeDialStepDelta,
  computeLayout,
  getHitZones,
  type HitAction,
  type HitZone,
  type LayoutBox,
  type RowBox,
} from './layout'

export {
  createPanelRenderer,
  drawDisplayWindow,
  drawMechaFull,
  type Canvas2DLike,
  type PanelCanvas,
  type PanelRenderer,
  type RenderKind,
} from './renderer'
