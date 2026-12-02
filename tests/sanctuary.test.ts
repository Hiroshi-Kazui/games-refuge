import { describe, expect, it } from 'vitest';
import {
  advanceDistance,
  clampSanctuary,
  computeSafeRadiusRatio,
  computeSanctuaryDelta,
  isSanctuaryCollapsed,
} from '../src/core/sanctuary';
import type { DemonAttribute, DemonEntity } from '../src/core/types';
import { STAGES, TOTAL_DISTANCE_M, getStageByDistance, getStageById } from '../src/data/stages';

function makeDemon(overrides: Partial<DemonEntity> & { id: number; attribute: DemonAttribute }): DemonEntity {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 24,
    hp: 1,
    maxHp: 1,
    isBoss: false,
    isMiniBoss: false,
    state: 'approach',
    stateTimer: 0,
    splitTimer: 0,
    splitInterval: 13,
    attackCooldown: 2,
    targetX: 0,
    targetY: 0,
    animPhase: 0,
    hitFlash: 0,
    purifyProgress: 0,
    scale: 1,
    ...overrides,
  };
}

describe('sanctuary calculations', () => {
  it('clamps sanctuary percentage between 0 and 100 and handles non-finite inputs', () => {
    expect(clampSanctuary(-20)).toBe(0);
    expect(clampSanctuary(0)).toBe(0);
    expect(clampSanctuary(42.5)).toBe(42.5);
    expect(clampSanctuary(150)).toBe(100);
    expect(clampSanctuary(Number.NaN)).toBe(0);
    expect(clampSanctuary(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('detects sanctuary collapse accurately', () => {
    expect(isSanctuaryCollapsed(0)).toBe(true);
    expect(isSanctuaryCollapsed(-1)).toBe(true);
    expect(isSanctuaryCollapsed(0.01)).toBe(false);
    expect(isSanctuaryCollapsed(100)).toBe(false);
  });

  it('computes a monotonic safe radius ratio from 0 to 1', () => {
    expect(computeSafeRadiusRatio(0)).toBe(0);
    expect(computeSafeRadiusRatio(-5)).toBe(0);
    expect(computeSafeRadiusRatio(100)).toBe(1);
    expect(computeSafeRadiusRatio(120)).toBe(1);

    const r25 = computeSafeRadiusRatio(25);
    const r50 = computeSafeRadiusRatio(50);
    const r75 = computeSafeRadiusRatio(75);
    expect(r25).toBeGreaterThan(0);
    expect(r50).toBeGreaterThan(r25);
    expect(r75).toBeGreaterThan(r50);
    expect(r75).toBeLessThan(1);
  });

  it('recovers gently when no living threats or pools exist, and drains faster with harder threats', () => {
    expect(computeSanctuaryDelta([], 0, 'normal', 1)).toBeGreaterThan(0);
    expect(computeSanctuaryDelta([], 0, 'normal', 0)).toBe(0);
    expect(computeSanctuaryDelta([], 0, 'normal', -1)).toBe(0);

    const purifyingDemon = makeDemon({ id: 1, attribute: 'wrath', state: 'purifying' });
    expect(computeSanctuaryDelta([purifyingDemon], 0, 'normal', 1)).toBeGreaterThan(0);

    const fearDemon = makeDemon({ id: 2, attribute: 'fear' });
    const wrathDemon = makeDemon({ id: 3, attribute: 'wrath' });
    const bossDemon = makeDemon({ id: 4, attribute: 'wrath', isBoss: true, hp: 5, maxHp: 5 });

    const fearDrain = computeSanctuaryDelta([fearDemon], 0, 'normal', 1);
    const wrathDrain = computeSanctuaryDelta([wrathDemon], 0, 'normal', 1);
    const bossDrain = computeSanctuaryDelta([bossDemon], 0, 'normal', 1);
    const poolDrain = computeSanctuaryDelta([fearDemon], 2, 'normal', 1);
    const hardDrain = computeSanctuaryDelta([fearDemon], 0, 'hard', 1);
    const endlessDrain = computeSanctuaryDelta([fearDemon], 0, 'endless', 1);

    expect(fearDrain).toBeLessThan(0);
    expect(wrathDrain).toBeLessThan(fearDrain);
    expect(bossDrain).toBeLessThan(wrathDrain);
    expect(poolDrain).toBeLessThan(fearDrain);
    expect(hardDrain).toBeLessThan(endlessDrain);
    expect(endlessDrain).toBeLessThan(fearDrain);
  });

  it('advances remaining distance, clamps at 0, and respects bossLockDistance', () => {
    expect(advanceDistance(500, 25)).toBe(475);
    expect(advanceDistance(10, 34)).toBe(0);
    expect(advanceDistance(200, -10)).toBe(200);
    expect(advanceDistance(200, 0)).toBe(200);

    expect(advanceDistance(360, 30, 340)).toBe(340);
    expect(advanceDistance(340, 20, 340)).toBe(340);
    expect(advanceDistance(340, 20, null)).toBe(320);
    expect(advanceDistance(50, 30, 40)).toBe(40);
    expect(advanceDistance(40, 40, null)).toBe(0);
  });
});

describe('stage progression lookup', () => {
  it('maps remaining distance to the correct stage across all boundaries', () => {
    expect(TOTAL_DISTANCE_M).toBe(500);
    expect(STAGES).toHaveLength(3);

    expect(getStageByDistance(500).id).toBe(1);
    expect(getStageByDistance(321).id).toBe(1);
    expect(getStageByDistance(320).id).toBe(2);
    expect(getStageByDistance(141).id).toBe(2);
    expect(getStageByDistance(140).id).toBe(3);
    expect(getStageByDistance(0).id).toBe(3);

    expect(getStageById(1).backgroundKey).toBe('city');
    expect(getStageById(2).backgroundKey).toBe('twilight');
    expect(getStageById(3).backgroundKey).toBe('wilderness');
  });
});
