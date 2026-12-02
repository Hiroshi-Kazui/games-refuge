import { describe, expect, it } from 'vitest';
import { computeRunSummary, resolveScriptureCast } from '../src/core/combat';
import type { DemonAttribute, DemonEntity, PlayStats } from '../src/core/types';
import { ATTRIBUTE_META, DEMON_ATTRIBUTES } from '../src/data/attributes';
import {
  SCRIPTURES,
  SCRIPTURE_BY_ID,
  getRefugeScriptures,
  getScripturesByAttribute,
} from '../src/data/scriptures';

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

function makeStats(overrides: Partial<PlayStats> = {}): PlayStats {
  return {
    mode: 'normal',
    elapsedSec: 120,
    demonsPurified: 20,
    perfectDodges: 4,
    correctScriptures: 18,
    wrongScriptures: 2,
    maxCombo: 9,
    currentCombo: 3,
    minSanctuaryPct: 50,
    scriptureUseCounts: { isa41_10: 5, ps27_1: 2 },
    refugeBurstsUsed: 1,
    damageTaken: 1,
    distanceCoveredM: 500,
    ...overrides,
  };
}

describe('scripture and attribute catalog integrity', () => {
  it('contains all 5 attributes and all 20 scriptures with clean Japanese terminology', () => {
    expect(DEMON_ATTRIBUTES).toEqual(['fear', 'temptation', 'deception', 'despair', 'wrath']);
    for (const attr of DEMON_ATTRIBUTES) {
      expect(ATTRIBUTE_META[attr].id).toBe(attr);
      expect(getScripturesByAttribute(attr).length).toBeGreaterThanOrEqual(3);
    }

    expect(SCRIPTURES).toHaveLength(20);
    expect(getRefugeScriptures()).toHaveLength(3);
    expect(Object.keys(SCRIPTURE_BY_ID)).toHaveLength(20);

    const forbiddenTerms = ['\u5fa1\u8a00\u8449', '\u307f\u8a00\u8449'];
    for (const scripture of SCRIPTURES) {
      expect(SCRIPTURE_BY_ID[scripture.id]).toBe(scripture);
      const joined = `${scripture.reference}${scripture.shortTitle}${scripture.text}${scripture.cardExcerpt}${scripture.keyword}${scripture.reflection}`;
      for (const term of forbiddenTerms) {
        expect(joined).not.toContain(term);
      }
    }
    for (const attr of DEMON_ATTRIBUTES) {
      const meta = ATTRIBUTE_META[attr];
      const joined = `${meta.nameJa}${meta.demonTitle}${meta.description}`;
      for (const term of forbiddenTerms) {
        expect(joined).not.toContain(term);
      }
    }
  });
});

describe('resolveScriptureCast', () => {
  it('purifies all living non-boss demons and deals 2 or 3 boss damage on refuge scripture', () => {
    const refuge = SCRIPTURE_BY_ID['ps46_1']!;
    const demons: DemonEntity[] = [
      makeDemon({ id: 1, attribute: 'fear' }),
      makeDemon({ id: 2, attribute: 'wrath' }),
      makeDemon({ id: 3, attribute: 'despair', state: 'purifying' }),
      makeDemon({ id: 4, attribute: 'deception', hp: 0 }),
      makeDemon({ id: 10, attribute: 'temptation', isBoss: true, hp: 5, maxHp: 5 }),
    ];

    const normalRes = resolveScriptureCast(refuge, demons, false, 4, 'normal');
    expect(normalRes).toEqual({
      matched: true,
      purifiedDemonIds: [1, 2],
      bossDamagedIds: [10],
      bossDamage: 2,
      splitSourceIds: [],
      distanceAdvanceM: 34,
      sanctuaryRestorePct: 28,
      sanctuaryPenaltyPct: 0,
      faithGain: 0,
      scoreGain: 900,
      isCritical: false,
    });

    const criticalRes = resolveScriptureCast(refuge, demons, true, 4, 'hard');
    expect(criticalRes.bossDamage).toBe(3);
    expect(criticalRes.isCritical).toBe(true);
    expect(criticalRes.bossDamagedIds).toEqual([10]);

    const noBossRes = resolveScriptureCast(refuge, [demons[0]!], false, 0, 'normal');
    expect(noBossRes.bossDamagedIds).toEqual([]);
    expect(noBossRes.bossDamage).toBe(0);
  });

  it('purifies only matching attribute demons and applies combo and grace multipliers accurately', () => {
    const fearScripture = SCRIPTURE_BY_ID['isa41_10']!;
    const demons: DemonEntity[] = [
      makeDemon({ id: 1, attribute: 'fear' }),
      makeDemon({ id: 2, attribute: 'fear' }),
      makeDemon({ id: 3, attribute: 'temptation' }),
      makeDemon({ id: 4, attribute: 'fear', state: 'purifying' }),
      makeDemon({ id: 9, attribute: 'fear', isBoss: true, hp: 4, maxHp: 4 }),
      makeDemon({ id: 10, attribute: 'wrath', isBoss: true, hp: 4, maxHp: 4 }),
    ];

    const normalRes = resolveScriptureCast(fearScripture, demons, false, 5, 'normal');
    expect(normalRes.matched).toBe(true);
    expect(normalRes.purifiedDemonIds).toEqual([1, 2]);
    expect(normalRes.bossDamagedIds).toEqual([9]);
    expect(normalRes.bossDamage).toBe(1);
    expect(normalRes.distanceAdvanceM).toBe(23);
    expect(normalRes.sanctuaryRestorePct).toBe(14);
    expect(normalRes.faithGain).toBe(22);
    expect(normalRes.scoreGain).toBe(Math.round((180 + 2 * 110 + 1 * 260) * (1 + 5 * 0.12)));
    expect(normalRes.isCritical).toBe(false);

    const graceCapComboRes = resolveScriptureCast(fearScripture, demons, true, 20, 'normal');
    expect(graceCapComboRes.distanceAdvanceM).toBe(Math.round(23 * 1.35));
    expect(graceCapComboRes.sanctuaryRestorePct).toBe(Math.round(14 * 1.3));
    expect(graceCapComboRes.faithGain).toBe(34);
    expect(graceCapComboRes.scoreGain).toBe(
      Math.round((180 + 2 * 110 + 1 * 260) * (1 + 12 * 0.12) * 1.5)
    );
    expect(graceCapComboRes.isCritical).toBe(true);
  });

  it('returns mismatch penalty and up to 2 living splitSourceIds when no demon matches', () => {
    const wrathScripture = SCRIPTURE_BY_ID['pr15_1']!;
    const demons: DemonEntity[] = [
      makeDemon({ id: 1, attribute: 'fear', state: 'purifying' }),
      makeDemon({ id: 2, attribute: 'fear' }),
      makeDemon({ id: 3, attribute: 'temptation' }),
      makeDemon({ id: 4, attribute: 'despair' }),
      makeDemon({ id: 5, attribute: 'deception', isBoss: true, hp: 3, maxHp: 3 }),
    ];

    const normalMismatch = resolveScriptureCast(wrathScripture, demons, true, 6, 'normal');
    expect(normalMismatch).toEqual({
      matched: false,
      purifiedDemonIds: [],
      bossDamagedIds: [],
      bossDamage: 0,
      splitSourceIds: [2, 3],
      distanceAdvanceM: 0,
      sanctuaryRestorePct: 0,
      sanctuaryPenaltyPct: 6,
      faithGain: 0,
      scoreGain: 0,
      isCritical: false,
    });

    const hardMismatch = resolveScriptureCast(wrathScripture, demons, false, 0, 'hard');
    expect(hardMismatch.sanctuaryPenaltyPct).toBe(8);

    const endlessMismatch = resolveScriptureCast(wrathScripture, [demons[4]!], false, 0, 'endless');
    expect(endlessMismatch.sanctuaryPenaltyPct).toBe(6);
    expect(endlessMismatch.splitSourceIds).toEqual([5]);
  });
});

describe('computeRunSummary', () => {
  it('awards S, A, B, and C ranks based on score, accuracy, perfect dodges, and clear status', () => {
    const sSummary = computeRunSummary(
      makeStats({
        demonsPurified: 32,
        correctScriptures: 24,
        wrongScriptures: 1,
        perfectDodges: 6,
        maxCombo: 14,
        refugeBurstsUsed: 2,
        minSanctuaryPct: 65,
        damageTaken: 0,
      }),
      true
    );
    expect(sSummary.rank).toBe('S');
    expect(sSummary.accuracyPct).toBe(96);
    expect(sSummary.reason).toBe('reached_refuge');

    const aSummary = computeRunSummary(
      makeStats({
        demonsPurified: 18,
        correctScriptures: 15,
        wrongScriptures: 3,
        perfectDodges: 2,
        maxCombo: 6,
        refugeBurstsUsed: 0,
        minSanctuaryPct: 30,
        damageTaken: 2,
      }),
      true
    );
    expect(aSummary.rank).toBe('A');

    const bSummary = computeRunSummary(
      makeStats({
        demonsPurified: 10,
        correctScriptures: 8,
        wrongScriptures: 6,
        perfectDodges: 0,
        maxCombo: 3,
        refugeBurstsUsed: 0,
        minSanctuaryPct: 10,
        damageTaken: 4,
      }),
      true
    );
    expect(bSummary.rank).toBe('B');

    const cSummary = computeRunSummary(
      makeStats({
        demonsPurified: 2,
        correctScriptures: 2,
        wrongScriptures: 5,
        perfectDodges: 0,
        maxCombo: 1,
        refugeBurstsUsed: 0,
        minSanctuaryPct: 0,
        damageTaken: 5,
        distanceCoveredM: 80,
      }),
      false,
      'hp_depleted'
    );
    expect(cSummary.rank).toBe('C');
    expect(cSummary.reason).toBe('hp_depleted');
  });

  it('picks the most-used valid scripture and falls back to ps46_1 when empty or invalid', () => {
    const withCounts = computeRunSummary(
      makeStats({
        scriptureUseCounts: { unknown_id: 99, joh8_32: 4, ps27_1: 7 },
      }),
      true
    );
    expect(withCounts.bestScripture.id).toBe('ps27_1');

    const fallback = computeRunSummary(
      makeStats({
        correctScriptures: 0,
        wrongScriptures: 0,
        scriptureUseCounts: {},
      }),
      false,
      'sanctuary_lost'
    );
    expect(fallback.bestScripture.id).toBe('ps46_1');
    expect(fallback.accuracyPct).toBe(0);
    expect(fallback.reason).toBe('sanctuary_lost');
  });
});
