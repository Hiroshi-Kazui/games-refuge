import { ATTRIBUTE_META } from '../data/attributes';
import type { DemonEntity, DifficultyMode } from './types';

const MODE_CORRUPTION_MULTIPLIER: Readonly<Record<DifficultyMode, number>> = {
  normal: 1.0,
  hard: 1.32,
  endless: 1.15,
};

const PASSIVE_RECOVERY_PER_SEC = 1.5;
const DEMON_BASE_CORRUPTION_SCALE = 1.1;
const POOL_CORRUPTION_PER_SEC = 0.85;

export function clampSanctuary(pct: number): number {
  if (!Number.isFinite(pct)) {
    return 0;
  }
  return Math.min(100, Math.max(0, pct));
}

export function isSanctuaryCollapsed(sanctuaryPct: number): boolean {
  return sanctuaryPct <= 0;
}

export function computeSafeRadiusRatio(sanctuaryPct: number): number {
  const clamped = clampSanctuary(sanctuaryPct);
  if (clamped <= 0) {
    return 0;
  }
  return Math.pow(clamped / 100, 0.7);
}

export function computeSanctuaryDelta(
  demons: readonly DemonEntity[],
  poolsCount: number,
  mode: DifficultyMode,
  dt: number
): number {
  if (!Number.isFinite(dt) || dt <= 0) {
    return 0;
  }

  const safePools = Math.max(0, Number.isFinite(poolsCount) ? poolsCount : 0);
  let demonPressure = 0;

  for (const demon of demons) {
    if (demon.state === 'purifying' || demon.hp <= 0) {
      continue;
    }
    const baseRate = ATTRIBUTE_META[demon.attribute].corruptionRate;
    const roleMultiplier = demon.isBoss
      ? 1.6
      : demon.isMiniBoss
        ? 1.25
        : demon.isPhantomDecoy
          ? 0.4
          : 1.0;
    demonPressure += baseRate * roleMultiplier;
  }

  if (demonPressure === 0 && safePools === 0) {
    return PASSIVE_RECOVERY_PER_SEC * dt;
  }

  const corruptionPerSec =
    (demonPressure * DEMON_BASE_CORRUPTION_SCALE + safePools * POOL_CORRUPTION_PER_SEC) *
    MODE_CORRUPTION_MULTIPLIER[mode];

  return -corruptionPerSec * dt;
}

export function advanceDistance(
  remainingDistanceM: number,
  deltaM: number,
  bossLockDistance?: number | null
): number {
  const current = Math.max(0, remainingDistanceM);
  if (!Number.isFinite(deltaM) || deltaM <= 0) {
    return current;
  }

  const candidate = Math.max(0, current - deltaM);

  if (bossLockDistance !== undefined && bossLockDistance !== null && Number.isFinite(bossLockDistance)) {
    const lockFloor = Math.max(0, bossLockDistance);
    if (current >= lockFloor && candidate < lockFloor) {
      return lockFloor;
    }
  }

  return candidate;
}
