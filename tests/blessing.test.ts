import { describe, expect, it } from 'vitest';
import {
  buildBlessingUrl,
  parseBlessingFromSearch,
  shouldDeliverBlessing,
} from '../src/core/blessing';
import { computeRunSummary } from '../src/core/combat';
import { createDeckState, deliverBlessingCard } from '../src/core/deck';
import {
  loadProgress,
  recordRunResult,
  recordUnlockedScriptures,
  saveProgress,
} from '../src/core/storage';
import { SCRIPTURE_BY_ID } from '../src/data/scriptures';

describe('blessing URL parsing and building', () => {
  it('round-trips valid blessing URLs with sanitized sender name', () => {
    const url = buildBlessingUrl('https://example.com/refuge/', 'ps46_1', 'ハナ');
    const parsed = parseBlessingFromSearch(new URL(url).search);

    expect(parsed).toEqual({
      scriptureId: 'ps46_1',
      senderName: 'ハナ',
    });
  });

  it('supports relative base URLs and default sender name when omitted or blank', () => {
    const relUrl = buildBlessingUrl('./index.html#play', 'isa41_10');
    const query = relUrl.slice(relUrl.indexOf('?'), relUrl.indexOf('#'));
    expect(parseBlessingFromSearch(query)).toEqual({
      scriptureId: 'isa41_10',
      senderName: '友だち',
    });

    expect(parseBlessingFromSearch('blessing=ps91_2&from=%20%20%20')).toEqual({
      scriptureId: 'ps91_2',
      senderName: '友だち',
    });
  });

  it('strips HTML tags, control characters, and truncates sender name to 16 characters', () => {
    const dirty = '  <b>ミカ</b>\u0000\u0007あいうえおかきくけこさしすせそたちつ  ';
    const url = buildBlessingUrl('https://example.com/', 'joh8_32', dirty);
    const parsed = parseBlessingFromSearch(new URL(url).search);

    expect(parsed).not.toBeNull();
    expect(parsed?.scriptureId).toBe('joh8_32');
    expect(parsed?.senderName).toBe('ミカあいうえおかきくけこさしすせ');
    expect(Array.from(parsed?.senderName ?? '')).toHaveLength(16);

    const onlyTags = parseBlessingFromSearch('?blessing=ps46_1&from=%3Cscript%3E%3C%2Fscript%3E');
    expect(onlyTags?.senderName).toBe('友だち');
  });

  it('rejects unknown, missing, or prototype-key scripture IDs', () => {
    expect(parseBlessingFromSearch('')).toBeNull();
    expect(parseBlessingFromSearch('?from=ハナ')).toBeNull();
    expect(parseBlessingFromSearch('?blessing=nonexistent&from=ハナ')).toBeNull();
    expect(parseBlessingFromSearch('?blessing=toString&from=ハナ')).toBeNull();
    expect(parseBlessingFromSearch('?blessing=constructor&from=ハナ')).toBeNull();

    expect(() => buildBlessingUrl('https://example.com/', 'invalid_id', 'ハナ')).toThrow();
  });
});

describe('shouldDeliverBlessing', () => {
  it('triggers when blessing is pending and either sanctuary or hp is in danger', () => {
    const blessing = SCRIPTURE_BY_ID['ps46_1']!;
    const deck = createDeckState(['fear', 'temptation'], 'normal', blessing);

    expect(shouldDeliverBlessing(deck, 80, 5)).toBe(false);
    expect(shouldDeliverBlessing(deck, 46, 3)).toBe(false);
    expect(shouldDeliverBlessing(deck, 45, 5)).toBe(true);
    expect(shouldDeliverBlessing(deck, 90, 2)).toBe(true);
    expect(shouldDeliverBlessing(deck, 0, 3)).toBe(false);
    expect(shouldDeliverBlessing(deck, 30, 0)).toBe(false);

    const afterDeliver = deliverBlessingCard(deck).deck;
    expect(shouldDeliverBlessing(afterDeliver, 20, 1)).toBe(false);

    const noBlessingDeck = createDeckState(['fear', 'temptation'], 'normal', null);
    expect(shouldDeliverBlessing(noBlessingDeck, 10, 1)).toBe(false);
  });
});

describe('storage progress persistence', () => {
  it('saves, loads, unlocks unique valid scriptures, and keeps best rank/score', () => {
    saveProgress({
      unlockedScriptureIds: [],
      normalCleared: false,
      hardCleared: false,
      bestScores: { normal: 0, hard: 0, endless: 0 },
      bestRank: { normal: null, hard: null, endless: null },
      totalPurified: 0,
    });

    const unlocked = recordUnlockedScriptures(['isa41_10', 'isa41_10', 'invalid_id', 'ps46_1']);
    expect(unlocked.unlockedScriptureIds).toEqual(['isa41_10', 'ps46_1']);

    const highSummary = computeRunSummary(
      {
        mode: 'normal',
        elapsedSec: 110,
        demonsPurified: 30,
        perfectDodges: 5,
        correctScriptures: 22,
        wrongScriptures: 1,
        maxCombo: 12,
        currentCombo: 5,
        minSanctuaryPct: 60,
        scriptureUseCounts: { ps27_1: 6 },
        refugeBurstsUsed: 2,
        damageTaken: 0,
        distanceCoveredM: 500,
      },
      true
    );

    const afterHigh = recordRunResult(highSummary);
    expect(afterHigh.normalCleared).toBe(true);
    expect(afterHigh.hardCleared).toBe(false);
    expect(afterHigh.bestRank.normal).toBe('S');
    expect(afterHigh.bestScores.normal).toBe(highSummary.score);
    expect(afterHigh.totalPurified).toBe(30);
    expect(afterHigh.unlockedScriptureIds).toContain('ps27_1');

    const lowSummary = computeRunSummary(
      {
        mode: 'normal',
        elapsedSec: 40,
        demonsPurified: 4,
        perfectDodges: 0,
        correctScriptures: 3,
        wrongScriptures: 5,
        maxCombo: 2,
        currentCombo: 0,
        minSanctuaryPct: 0,
        scriptureUseCounts: { jas4_7: 2 },
        refugeBurstsUsed: 0,
        damageTaken: 5,
        distanceCoveredM: 120,
      },
      false,
      'hp_depleted'
    );

    const afterLow = recordRunResult(lowSummary);
    expect(afterLow.bestRank.normal).toBe('S');
    expect(afterLow.bestScores.normal).toBe(highSummary.score);
    expect(afterLow.totalPurified).toBe(34);
    expect(loadProgress().totalPurified).toBe(34);
  });
});
