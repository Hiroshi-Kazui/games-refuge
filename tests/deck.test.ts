import { describe, expect, it } from 'vitest';
import {
  HAND_SIZE,
  REROLL_COOLDOWN_BY_MODE,
  createDeckState,
  deliverBlessingCard,
  ensureHandMatchesActive,
  playCardFromHand,
  rerollHand,
  resetRerollCooldown,
  tickDeckCooldown,
} from '../src/core/deck';
import type { DemonAttribute } from '../src/core/types';
import { DEMON_ATTRIBUTES } from '../src/data/attributes';
import { SCRIPTURE_BY_ID } from '../src/data/scriptures';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('deck management', () => {
  it('initializes hand size to 3 and sets mode-specific reroll cooldowns', () => {
    const normalDeck = createDeckState(['fear', 'temptation'], 'normal', null, [], createSeededRng(1));
    const hardDeck = createDeckState(['fear', 'temptation'], 'hard', null, [], createSeededRng(2));
    const endlessDeck = createDeckState(['fear', 'temptation'], 'endless', null, [], createSeededRng(3));

    expect(normalDeck.hand).toHaveLength(HAND_SIZE);
    expect(normalDeck.rerollCooldown).toBe(0);
    expect(normalDeck.rerollMaxCooldown).toBe(3.0);
    expect(hardDeck.rerollMaxCooldown).toBe(3.8);
    expect(endlessDeck.rerollMaxCooldown).toBe(3.2);
    expect(REROLL_COOLDOWN_BY_MODE).toEqual({ normal: 3.0, hard: 3.8, endless: 3.2 });
    expect(normalDeck.blessingCard).toBeNull();
    expect(normalDeck.blessingDelivered).toBe(false);
  });

  it('guarantees at least one card matches activeDemonAttributes on initial draw, play refill, and reroll', () => {
    const allowed: DemonAttribute[] = ['fear', 'temptation', 'deception', 'despair', 'wrath'];

    for (let seed = 1; seed <= 60; seed += 1) {
      const rng = createSeededRng(seed);
      const activeAttr = DEMON_ATTRIBUTES[seed % DEMON_ATTRIBUTES.length]!;
      const active: DemonAttribute[] = [activeAttr];

      let deck = createDeckState(allowed, 'normal', null, active, rng);
      expect(deck.hand).toHaveLength(HAND_SIZE);
      expect(new Set(deck.hand.map((c) => c.id)).size).toBe(HAND_SIZE);
      expect(deck.hand.some((c) => c.attribute === activeAttr)).toBe(true);

      const matchingIndex = deck.hand.findIndex((c) => c.attribute === activeAttr);
      const playRes = playCardFromHand(deck, matchingIndex, allowed, active, rng);
      expect(playRes.played?.attribute).toBe(activeAttr);
      deck = playRes.deck;

      expect(deck.hand).toHaveLength(HAND_SIZE);
      expect(deck.hand.some((c) => c.attribute === activeAttr)).toBe(true);

      const nextActive: DemonAttribute[] = [DEMON_ATTRIBUTES[(seed + 2) % DEMON_ATTRIBUTES.length]!];
      const rerollRes = rerollHand(deck, allowed, nextActive, rng);
      expect(rerollRes.rerolled).toBe(true);
      expect(rerollRes.deck.hand).toHaveLength(HAND_SIZE);
      expect(rerollRes.deck.hand.some((c) => c.attribute === nextActive[0])).toBe(true);
      expect(new Set(rerollRes.deck.hand.map((c) => c.id)).size).toBe(HAND_SIZE);
    }
  });

  it('prefers diverse attributes when multiple attributes are allowed', () => {
    const allowed: DemonAttribute[] = ['fear', 'temptation', 'deception', 'despair', 'wrath'];
    const deck = createDeckState(allowed, 'normal', null, ['wrath'], createSeededRng(42));
    const uniqueAttrs = new Set(deck.hand.map((c) => c.attribute));
    expect(uniqueAttrs.size).toBe(HAND_SIZE);
  });

  it('handles out-of-bounds play index safely without mutating deck', () => {
    const deck = createDeckState(['fear', 'temptation'], 'normal', null, [], createSeededRng(7));
    const negative = playCardFromHand(deck, -1, ['fear', 'temptation']);
    const tooLarge = playCardFromHand(deck, 3, ['fear', 'temptation']);

    expect(negative.played).toBeNull();
    expect(negative.deck).toBe(deck);
    expect(tooLarge.played).toBeNull();
    expect(tooLarge.deck).toBe(deck);
  });

  it('introduces newly unlocked stage attributes when refilling hand', () => {
    const rng = createSeededRng(101);
    let deck = createDeckState(['fear', 'temptation'], 'normal', null, ['fear'], rng);
    const stage3Allowed: DemonAttribute[] = ['fear', 'temptation', 'deception', 'despair', 'wrath'];

    const res = playCardFromHand(deck, 0, stage3Allowed, ['wrath'], rng);
    deck = res.deck;

    expect(deck.hand.some((c) => c.attribute === 'wrath')).toBe(true);
  });

  it('blocks reroll during cooldown and allows reroll after tick or reset', () => {
    const rng = createSeededRng(15);
    const allowed: DemonAttribute[] = ['fear', 'temptation', 'deception'];
    const initial = createDeckState(allowed, 'hard', null, ['fear'], rng);

    const first = rerollHand(initial, allowed, ['deception'], rng);
    expect(first.rerolled).toBe(true);
    expect(first.deck.rerollCooldown).toBe(3.8);

    const blocked = rerollHand(first.deck, allowed, ['temptation'], rng);
    expect(blocked.rerolled).toBe(false);
    expect(blocked.deck).toBe(first.deck);

    const halfTicked = tickDeckCooldown(first.deck, 2.0);
    expect(halfTicked.rerollCooldown).toBeCloseTo(1.8);
    expect(rerollHand(halfTicked, allowed, ['temptation'], rng).rerolled).toBe(false);

    const ignoredNegative = tickDeckCooldown(halfTicked, -1.0);
    expect(ignoredNegative).toBe(halfTicked);

    const finishedTick = tickDeckCooldown(halfTicked, 5.0);
    expect(finishedTick.rerollCooldown).toBe(0);
    expect(rerollHand(finishedTick, allowed, ['temptation'], rng).rerolled).toBe(true);

    const reset = resetRerollCooldown(first.deck);
    expect(reset.rerollCooldown).toBe(0);
    expect(rerollHand(reset, allowed, ['temptation'], rng).rerolled).toBe(true);
  });

  it('delivers blessing card once, preserves refuge card across reroll, and does not recycle refuge into discard', () => {
    const rng = createSeededRng(23);
    const blessing = SCRIPTURE_BY_ID['ps46_1']!;
    const allowed: DemonAttribute[] = ['fear', 'temptation'];
    const deck = createDeckState(allowed, 'normal', blessing, ['fear'], rng);

    const delivered = deliverBlessingCard(deck);
    expect(delivered.delivered?.id).toBe('ps46_1');
    expect(delivered.deck.blessingDelivered).toBe(true);
    expect(delivered.deck.hand).toHaveLength(HAND_SIZE);
    expect(delivered.deck.hand.some((c) => c.id === 'ps46_1')).toBe(true);

    const secondDelivery = deliverBlessingCard(delivered.deck);
    expect(secondDelivery.delivered).toBeNull();
    expect(secondDelivery.deck).toBe(delivered.deck);

    const rerolled = rerollHand(delivered.deck, allowed, ['temptation'], rng);
    expect(rerolled.rerolled).toBe(true);
    expect(rerolled.deck.hand.some((c) => c.id === 'ps46_1')).toBe(true);
    expect(rerolled.deck.hand.some((c) => c.attribute === 'temptation')).toBe(true);

    const refugeIdx = rerolled.deck.hand.findIndex((c) => c.id === 'ps46_1');
    const playedRefuge = playCardFromHand(rerolled.deck, refugeIdx, allowed, ['fear'], rng);
    expect(playedRefuge.played?.id).toBe('ps46_1');
    expect(playedRefuge.deck.discardPile.some((c) => c.id === 'ps46_1')).toBe(false);
    expect(playedRefuge.deck.hand).toHaveLength(HAND_SIZE);
  });

  it('returns null when delivering without a configured blessingCard', () => {
    const deck = createDeckState(['fear'], 'normal', null, ['fear'], createSeededRng(9));
    const res = deliverBlessingCard(deck);
    expect(res.delivered).toBeNull();
    expect(res.deck).toBe(deck);
  });

  it('ensures hand matches active demons without displacing refuge card or mutating when already matched', () => {
    const rng = createSeededRng(55);
    const blessing = SCRIPTURE_BY_ID['ps91_2']!;
    const allowed: DemonAttribute[] = ['fear', 'temptation', 'deception'];
    const base = createDeckState(['fear', 'temptation'], 'normal', blessing, ['fear'], rng);
    const withBlessing = deliverBlessingCard(base).deck;

    const presentAttr = withBlessing.hand.find((c) => c.attribute !== 'refuge')!
      .attribute as DemonAttribute;
    const alreadyMatched = ensureHandMatchesActive(withBlessing, allowed, [presentAttr], rng);
    expect(alreadyMatched).toBe(withBlessing);

    const patched = ensureHandMatchesActive(withBlessing, allowed, ['wrath'], rng);
    expect(patched.hand).toHaveLength(HAND_SIZE);
    expect(patched.hand.some((c) => c.attribute === 'wrath')).toBe(true);
    expect(patched.hand.some((c) => c.id === 'ps91_2')).toBe(true);
  });
});
