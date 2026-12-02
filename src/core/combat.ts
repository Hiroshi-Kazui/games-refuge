import { SCRIPTURES, SCRIPTURE_BY_ID } from '../data/scriptures';
import type {
  CombatResolution,
  DemonEntity,
  DifficultyMode,
  GameRank,
  PlayStats,
  RunSummary,
  Scripture,
} from './types';

function isLivingDemon(demon: DemonEntity): boolean {
  return demon.state !== 'purifying' && demon.hp > 0;
}

export function resolveScriptureCast(
  scripture: Scripture,
  demons: readonly DemonEntity[],
  isGraceActive: boolean,
  currentCombo: number,
  mode: DifficultyMode
): CombatResolution {
  const living = demons.filter(isLivingDemon);

  if (scripture.attribute === 'refuge') {
    const purifiedDemonIds = living.filter((d) => !d.isBoss).map((d) => d.id);
    const bossDamagedIds = living.filter((d) => d.isBoss).map((d) => d.id);
    const isCritical = isGraceActive;

    return {
      matched: true,
      purifiedDemonIds,
      bossDamagedIds,
      bossDamage: bossDamagedIds.length > 0 ? (isCritical ? 3 : 2) : 0,
      splitSourceIds: [],
      distanceAdvanceM: 34,
      sanctuaryRestorePct: 28,
      sanctuaryPenaltyPct: 0,
      faithGain: 0,
      scoreGain: 900,
      isCritical,
    };
  }

  const matchingNonBoss = living.filter(
    (d) => !d.isBoss && d.attribute === scripture.attribute
  );
  const matchingBoss = living.filter(
    (d) => d.isBoss && d.attribute === scripture.attribute
  );

  if (matchingNonBoss.length > 0 || matchingBoss.length > 0) {
    const purifiedCount = matchingNonBoss.length;
    const bossHits = matchingBoss.length;
    const extraPurified = Math.max(0, purifiedCount - 1);
    const clampedCombo = Math.min(Math.max(0, currentCombo), 12);

    const distanceAdvanceM = Math.round(
      (18 + extraPurified * 5) * (isGraceActive ? 1.35 : 1)
    );
    const sanctuaryRestorePct = Math.round(
      (11 + extraPurified * 3) * (isGraceActive ? 1.3 : 1)
    );
    const faithGain = isGraceActive ? 34 : 22;
    const scoreGain = Math.round(
      (180 + purifiedCount * 110 + bossHits * 260) *
        (1 + clampedCombo * 0.12) *
        (isGraceActive ? 1.5 : 1)
    );

    return {
      matched: true,
      purifiedDemonIds: matchingNonBoss.map((d) => d.id),
      bossDamagedIds: matchingBoss.map((d) => d.id),
      bossDamage: bossHits > 0 ? 1 : 0,
      splitSourceIds: [],
      distanceAdvanceM,
      sanctuaryRestorePct,
      sanctuaryPenaltyPct: 0,
      faithGain,
      scoreGain,
      isCritical: isGraceActive,
    };
  }

  const nonBossLiving = living.filter((d) => !d.isBoss);
  const bossLiving = living.filter((d) => d.isBoss);
  const splitSourceIds = [...nonBossLiving, ...bossLiving]
    .slice(0, 2)
    .map((d) => d.id);

  return {
    matched: false,
    purifiedDemonIds: [],
    bossDamagedIds: [],
    bossDamage: 0,
    splitSourceIds,
    distanceAdvanceM: 0,
    sanctuaryRestorePct: 0,
    sanctuaryPenaltyPct: mode === 'hard' ? 8 : 6,
    faithGain: 0,
    scoreGain: 0,
    isCritical: false,
  };
}

function pickBestScripture(counts: Record<string, number>): Scripture {
  let best: Scripture | undefined;
  let bestCount = 0;

  for (const [id, count] of Object.entries(counts)) {
    if (count > bestCount && Object.hasOwn(SCRIPTURE_BY_ID, id)) {
      const candidate = SCRIPTURE_BY_ID[id];
      if (candidate) {
        best = candidate;
        bestCount = count;
      }
    }
  }

  return best ?? SCRIPTURE_BY_ID['ps46_1'] ?? (SCRIPTURES[0] as Scripture);
}

function computeRunScore(stats: PlayStats, cleared: boolean): number {
  const modeMultiplier =
    stats.mode === 'hard' ? 1.25 : stats.mode === 'endless' ? 1.15 : 1.0;

  const raw =
    stats.demonsPurified * 180 +
    stats.correctScriptures * 160 +
    stats.perfectDodges * 220 +
    stats.maxCombo * 140 +
    stats.refugeBurstsUsed * 500 +
    Math.round(Math.max(0, stats.distanceCoveredM) * 4) +
    (cleared ? 1500 : 0) +
    (cleared ? Math.round(Math.max(0, stats.minSanctuaryPct) * 15) : 0) +
    (cleared && stats.damageTaken === 0 ? 800 : 0) -
    stats.wrongScriptures * 80 -
    stats.damageTaken * 120;

  return Math.max(0, Math.round(raw * modeMultiplier));
}

function computeRank(
  score: number,
  accuracyPct: number,
  perfectDodges: number,
  cleared: boolean,
  mode: DifficultyMode
): GameRank {
  if (
    (cleared && score >= 13000 && accuracyPct >= 85 && perfectDodges >= 3) ||
    (mode === 'endless' && score >= 16000 && accuracyPct >= 85 && perfectDodges >= 5)
  ) {
    return 'S';
  }
  if (
    (cleared && (score >= 9500 || (accuracyPct >= 75 && perfectDodges >= 2))) ||
    (mode === 'endless' && score >= 10000 && accuracyPct >= 75)
  ) {
    return 'A';
  }
  if (cleared || (score >= 5500 && accuracyPct >= 60)) {
    return 'B';
  }
  return 'C';
}

export function computeRunSummary(
  stats: PlayStats,
  cleared: boolean,
  reason?: RunSummary['reason']
): RunSummary {
  const totalAttempts = stats.correctScriptures + stats.wrongScriptures;
  const accuracyPct =
    totalAttempts > 0
      ? Math.round((stats.correctScriptures / totalAttempts) * 100)
      : 0;
  const score = computeRunScore(stats, cleared);
  const rank = computeRank(score, accuracyPct, stats.perfectDodges, cleared, stats.mode);
  const bestScripture = pickBestScripture(stats.scriptureUseCounts);
  const resolvedReason = reason ?? (cleared ? 'reached_refuge' : undefined);

  return {
    cleared,
    mode: stats.mode,
    rank,
    score,
    elapsedSec: stats.elapsedSec,
    demonsPurified: stats.demonsPurified,
    perfectDodges: stats.perfectDodges,
    maxCombo: stats.maxCombo,
    accuracyPct,
    bestScripture,
    ...(resolvedReason !== undefined ? { reason: resolvedReason } : {}),
  };
}
