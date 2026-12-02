export type DemonAttribute =
  | 'fear'
  | 'temptation'
  | 'deception'
  | 'despair'
  | 'wrath';

export type ScriptureAttribute = DemonAttribute | 'refuge';

export type DifficultyMode = 'normal' | 'hard' | 'endless';

export type GamePhase =
  | 'title'
  | 'prologue'
  | 'playing'
  | 'stage_transition'
  | 'boss_intro'
  | 'ending_video'
  | 'result'
  | 'gameover';

export type GameRank = 'S' | 'A' | 'B' | 'C';

export type AttackKind =
  | 'lunge'
  | 'flame_ring'
  | 'phantom_barrage'
  | 'frost_chain'
  | 'thunder_strike'
  | 'boss_nova';

export interface AttributeMeta {
  id: DemonAttribute;
  nameJa: string;
  demonTitle: string;
  shortLabel: string;
  color: string;
  glowColor: string;
  bgTint: string;
  symbol: string;
  spritePath: string;
  attackKind: AttackKind;
  splitIntervalSec: number;
  corruptionRate: number;
  description: string;
}

export interface Scripture {
  id: string;
  attribute: ScriptureAttribute;
  reference: string;
  shortTitle: string;
  text: string;
  cardExcerpt: string;
  keyword: string;
  reflection: string;
}

export interface StageBossConfig {
  name: string;
  subtitle: string;
  maxHp: number;
  phases: DemonAttribute[];
  spritePath: string;
  triggerDistanceM: number;
}

export interface StageConfig {
  id: 1 | 2 | 3;
  name: string;
  subtitle: string;
  startDistanceM: number;
  endDistanceM: number;
  backgroundKey: 'city' | 'twilight' | 'wilderness';
  allowedAttributes: DemonAttribute[];
  baseSpawnIntervalSec: number;
  maxConcurrentDemons: number;
  rainIntensity: number;
  fogDensity: number;
  lightningFrequency: number;
  boss?: StageBossConfig;
  transitionMessage: string;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  yaw: number;
  turnRate: number;
  jumpHeight: number;
  jumpVel: number;
  landingBounce: number;
  facingX: number;
  facingY: number;
  radius: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  graceTimer: number;
  slowedTimer: number;
  faithGauge: number;
  afterimages: Array<{ x: number; y: number; alpha: number; grace: boolean }>;
}

export interface DemonEntity {
  id: number;
  attribute: DemonAttribute;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  isMiniBoss: boolean;
  bossName?: string;
  bossPhaseIndex?: number;
  bossPhases?: DemonAttribute[];
  state: 'approach' | 'windup' | 'attack' | 'recover' | 'purifying';
  stateTimer: number;
  splitTimer: number;
  splitInterval: number;
  attackCooldown: number;
  targetX: number;
  targetY: number;
  animPhase: number;
  hitFlash: number;
  purifyProgress: number;
  scale: number;
  isPhantomDecoy?: boolean;
}

export interface TelegraphZone {
  id: number;
  sourceDemonId: number;
  attribute: DemonAttribute;
  kind: AttackKind;
  x: number;
  y: number;
  endX?: number;
  endY?: number;
  radius: number;
  width?: number;
  elapsed: number;
  duration: number;
  triggered: boolean;
  justDodged: boolean;
}

export interface CorruptionPool {
  id: number;
  attribute: DemonAttribute;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'ring' | 'beam' | 'shard' | 'splash';
}

export interface DeckState {
  hand: Scripture[];
  drawPile: Scripture[];
  discardPile: Scripture[];
  rerollCooldown: number;
  rerollMaxCooldown: number;
  blessingCard: Scripture | null;
  blessingDelivered: boolean;
}

export interface BlessingPayload {
  scriptureId: string;
  senderName: string;
}

export interface CutInEvent {
  kind: 'scripture_break' | 'refuge_burst' | 'demon_assault' | 'blessing_arrive';
  title: string;
  subtitle: string;
  quote?: string;
  color: string;
  spritePath?: string;
  duration: number;
  elapsed: number;
}

export interface PlayStats {
  mode: DifficultyMode;
  elapsedSec: number;
  demonsPurified: number;
  perfectDodges: number;
  correctScriptures: number;
  wrongScriptures: number;
  maxCombo: number;
  currentCombo: number;
  minSanctuaryPct: number;
  scriptureUseCounts: Record<string, number>;
  refugeBurstsUsed: number;
  damageTaken: number;
  distanceCoveredM: number;
}

export interface RunSummary {
  cleared: boolean;
  mode: DifficultyMode;
  rank: GameRank;
  score: number;
  elapsedSec: number;
  demonsPurified: number;
  perfectDodges: number;
  maxCombo: number;
  accuracyPct: number;
  bestScripture: Scripture;
  reason?: 'sanctuary_lost' | 'hp_depleted' | 'reached_refuge';
}

export interface SavedProgress {
  unlockedScriptureIds: string[];
  normalCleared: boolean;
  hardCleared: boolean;
  bestScores: Record<DifficultyMode, number>;
  bestRank: Record<DifficultyMode, GameRank | null>;
  totalPurified: number;
}

export interface CombatResolution {
  matched: boolean;
  purifiedDemonIds: number[];
  bossDamagedIds: number[];
  bossDamage: number;
  splitSourceIds: number[];
  distanceAdvanceM: number;
  sanctuaryRestorePct: number;
  sanctuaryPenaltyPct: number;
  faithGain: number;
  scoreGain: number;
  isCritical: boolean;
}
