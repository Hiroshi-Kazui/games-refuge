import { DEMON_ATTRIBUTES } from '../data/attributes';
import { getScripturesByAttribute } from '../data/scriptures';
import type { DeckState, DemonAttribute, DifficultyMode, Scripture } from './types';

export const HAND_SIZE = 3;

export const REROLL_COOLDOWN_BY_MODE: Readonly<Record<DifficultyMode, number>> = {
  normal: 3.0,
  hard: 3.8,
  endless: 3.2,
};

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a !== undefined && b !== undefined) {
      copy[i] = b;
      copy[j] = a;
    }
  }
  return copy;
}

function getAllowedPool(allowedAttributes: readonly DemonAttribute[]): Scripture[] {
  const uniqueAttrs = Array.from(
    new Set(allowedAttributes.length > 0 ? allowedAttributes : DEMON_ATTRIBUTES)
  );
  const pool: Scripture[] = [];
  for (const attr of uniqueAttrs) {
    pool.push(...getScripturesByAttribute(attr));
  }
  return pool;
}

function isDemonAttributeMatch(
  card: Scripture,
  activeSet: ReadonlySet<DemonAttribute>
): boolean {
  return card.attribute !== 'refuge' && activeSet.has(card.attribute);
}

function takeFirstMatching(
  pile: Scripture[],
  predicate: (card: Scripture) => boolean
): Scripture | undefined {
  const idx = pile.findIndex(predicate);
  if (idx === -1) {
    return undefined;
  }
  const [picked] = pile.splice(idx, 1);
  return picked;
}

function syncStageCardsIntoDrawPile(
  drawPile: Scripture[],
  discardPile: Scripture[],
  hand: readonly Scripture[],
  allowedAttributes: readonly DemonAttribute[],
  rng: () => number
): void {
  const existingIds = new Set<string>();
  for (const c of hand) existingIds.add(c.id);
  for (const c of drawPile) existingIds.add(c.id);
  for (const c of discardPile) existingIds.add(c.id);

  const missing = getAllowedPool(allowedAttributes).filter((s) => !existingIds.has(s.id));
  if (missing.length > 0) {
    const merged = shuffle([...drawPile, ...missing], rng);
    drawPile.splice(0, drawPile.length, ...merged);
  }
}

function replenishDrawPile(
  drawPile: Scripture[],
  discardPile: Scripture[],
  allowedAttributes: readonly DemonAttribute[],
  rng: () => number
): void {
  const allowedSet = new Set<DemonAttribute>(
    allowedAttributes.length > 0 ? allowedAttributes : DEMON_ATTRIBUTES
  );
  const recyclable: Scripture[] = [];
  const keptDiscard: Scripture[] = [];

  for (const card of discardPile) {
    if (card.attribute !== 'refuge' && allowedSet.has(card.attribute)) {
      recyclable.push(card);
    } else {
      keptDiscard.push(card);
    }
  }

  discardPile.splice(0, discardPile.length, ...keptDiscard);

  if (recyclable.length > 0) {
    drawPile.push(...shuffle(recyclable, rng));
    return;
  }

  drawPile.push(...shuffle(getAllowedPool(allowedAttributes), rng));
}

function drawRequiredActiveCard(
  drawPile: Scripture[],
  discardPile: Scripture[],
  currentHand: readonly Scripture[],
  activeDemonAttributes: readonly DemonAttribute[],
  rng: () => number
): Scripture | undefined {
  const activeSet = new Set<DemonAttribute>(activeDemonAttributes);
  const handIds = new Set(currentHand.map((c) => c.id));
  const handAttrs = new Set(currentHand.map((c) => c.attribute));

  const tryTake = (pile: Scripture[]): Scripture | undefined =>
    takeFirstMatching(
      pile,
      (c) =>
        isDemonAttributeMatch(c, activeSet) &&
        !handIds.has(c.id) &&
        !handAttrs.has(c.attribute)
    ) ??
    takeFirstMatching(pile, (c) => isDemonAttributeMatch(c, activeSet) && !handIds.has(c.id)) ??
    takeFirstMatching(pile, (c) => isDemonAttributeMatch(c, activeSet));

  const fromDraw = tryTake(drawPile);
  if (fromDraw) {
    return fromDraw;
  }

  const fromDiscard = tryTake(discardPile);
  if (fromDiscard) {
    return fromDiscard;
  }

  const activePool: Scripture[] = [];
  for (const attr of activeSet) {
    activePool.push(...getScripturesByAttribute(attr));
  }
  const shuffledPool = shuffle(activePool, rng);
  return (
    shuffledPool.find((c) => !handIds.has(c.id) && !handAttrs.has(c.attribute)) ??
    shuffledPool.find((c) => !handIds.has(c.id)) ??
    shuffledPool[0]
  );
}

function drawNormalCard(
  drawPile: Scripture[],
  discardPile: Scripture[],
  currentHand: readonly Scripture[],
  allowedAttributes: readonly DemonAttribute[],
  rng: () => number
): Scripture | undefined {
  const handIds = new Set(currentHand.map((c) => c.id));
  const handAttrs = new Set(currentHand.map((c) => c.attribute));

  const tryTakeFromDraw = (): Scripture | undefined =>
    takeFirstMatching(drawPile, (c) => !handIds.has(c.id) && !handAttrs.has(c.attribute)) ??
    takeFirstMatching(drawPile, (c) => !handIds.has(c.id));

  if (drawPile.length === 0) {
    replenishDrawPile(drawPile, discardPile, allowedAttributes, rng);
  }

  let picked = tryTakeFromDraw();
  if (picked) {
    return picked;
  }

  if (discardPile.length > 0) {
    replenishDrawPile(drawPile, discardPile, allowedAttributes, rng);
    picked = tryTakeFromDraw();
    if (picked) {
      return picked;
    }
  }

  const shifted = drawPile.shift();
  if (shifted) {
    return shifted;
  }

  const fallbackPool = shuffle(getAllowedPool(allowedAttributes), rng);
  return fallbackPool.find((c) => !handIds.has(c.id)) ?? fallbackPool[0];
}

function hasActiveAttributeInHand(
  hand: readonly Scripture[],
  activeDemonAttributes: readonly DemonAttribute[]
): boolean {
  if (activeDemonAttributes.length === 0) {
    return true;
  }
  const activeSet = new Set<DemonAttribute>(activeDemonAttributes);
  return hand.some((card) => isDemonAttributeMatch(card, activeSet));
}

function fillHandSlots(
  hand: Scripture[],
  drawPile: Scripture[],
  discardPile: Scripture[],
  allowedAttributes: readonly DemonAttribute[],
  activeDemonAttributes: readonly DemonAttribute[],
  rng: () => number
): void {
  syncStageCardsIntoDrawPile(drawPile, discardPile, hand, allowedAttributes, rng);

  while (hand.length < HAND_SIZE) {
    const needsActiveMatch = !hasActiveAttributeInHand(hand, activeDemonAttributes);
    const drawn = needsActiveMatch
      ? drawRequiredActiveCard(drawPile, discardPile, hand, activeDemonAttributes, rng)
      : drawNormalCard(drawPile, discardPile, hand, allowedAttributes, rng);

    if (!drawn) {
      break;
    }
    hand.push(drawn);
  }
}

export function createDeckState(
  allowedAttributes: readonly DemonAttribute[],
  mode: DifficultyMode = 'normal',
  blessingCard: Scripture | null = null,
  activeDemonAttributes: readonly DemonAttribute[] = [],
  rng: () => number = Math.random
): DeckState {
  const drawPile = shuffle(getAllowedPool(allowedAttributes), rng);
  const discardPile: Scripture[] = [];
  const hand: Scripture[] = [];

  fillHandSlots(hand, drawPile, discardPile, allowedAttributes, activeDemonAttributes, rng);

  return {
    hand: shuffle(hand, rng),
    drawPile,
    discardPile,
    rerollCooldown: 0,
    rerollMaxCooldown: REROLL_COOLDOWN_BY_MODE[mode],
    blessingCard,
    blessingDelivered: false,
  };
}

export function playCardFromHand(
  deck: DeckState,
  handIndex: number,
  allowedAttributes: readonly DemonAttribute[],
  activeDemonAttributes: readonly DemonAttribute[] = [],
  rng: () => number = Math.random
): { deck: DeckState; played: Scripture | null } {
  const played = deck.hand[handIndex];
  if (!played) {
    return { deck, played: null };
  }

  const drawPile = [...deck.drawPile];
  const discardPile = [...deck.discardPile];
  const remainingHand = deck.hand.filter((_, idx) => idx !== handIndex);

  if (played.attribute !== 'refuge') {
    discardPile.push(played);
  }

  syncStageCardsIntoDrawPile(drawPile, discardPile, remainingHand, allowedAttributes, rng);

  const nextHand = [...remainingHand];
  if (nextHand.length < HAND_SIZE) {
    const needsActiveMatch = !hasActiveAttributeInHand(nextHand, activeDemonAttributes);
    const replacement = needsActiveMatch
      ? drawRequiredActiveCard(drawPile, discardPile, nextHand, activeDemonAttributes, rng)
      : drawNormalCard(drawPile, discardPile, nextHand, allowedAttributes, rng);

    if (replacement) {
      nextHand.splice(Math.min(handIndex, nextHand.length), 0, replacement);
    }
  }

  fillHandSlots(nextHand, drawPile, discardPile, allowedAttributes, activeDemonAttributes, rng);

  return {
    played,
    deck: {
      ...deck,
      hand: nextHand,
      drawPile,
      discardPile,
    },
  };
}

export function rerollHand(
  deck: DeckState,
  allowedAttributes: readonly DemonAttribute[],
  activeDemonAttributes: readonly DemonAttribute[] = [],
  rng: () => number = Math.random
): { deck: DeckState; rerolled: boolean } {
  if (deck.rerollCooldown > 0) {
    return { deck, rerolled: false };
  }

  const drawPile = [...deck.drawPile];
  const discardPile = [...deck.discardPile];
  const keptRefugeCards: Scripture[] = [];

  for (const card of deck.hand) {
    if (card.attribute === 'refuge') {
      keptRefugeCards.push(card);
    } else {
      discardPile.push(card);
    }
  }

  const nextHand: Scripture[] = [...keptRefugeCards];
  fillHandSlots(nextHand, drawPile, discardPile, allowedAttributes, activeDemonAttributes, rng);

  return {
    rerolled: true,
    deck: {
      ...deck,
      hand: shuffle(nextHand, rng),
      drawPile,
      discardPile,
      rerollCooldown: deck.rerollMaxCooldown,
    },
  };
}

export function tickDeckCooldown(deck: DeckState, dt: number): DeckState {
  if (dt <= 0 || deck.rerollCooldown <= 0) {
    return deck;
  }
  return {
    ...deck,
    rerollCooldown: Math.max(0, deck.rerollCooldown - dt),
  };
}

export function resetRerollCooldown(deck: DeckState): DeckState {
  if (deck.rerollCooldown === 0) {
    return deck;
  }
  return {
    ...deck,
    rerollCooldown: 0,
  };
}

export function deliverBlessingCard(deck: DeckState): {
  deck: DeckState;
  delivered: Scripture | null;
} {
  if (!deck.blessingCard || deck.blessingDelivered) {
    return { deck, delivered: null };
  }

  const blessing = deck.blessingCard;
  const hand = [...deck.hand];
  const discardPile = [...deck.discardPile];

  const alreadyInHand = hand.some((card) => card.id === blessing.id);
  if (!alreadyInHand) {
    if (hand.length < HAND_SIZE) {
      hand.push(blessing);
    } else {
      const replaceIdx = hand.length - 1;
      const replaced = hand[replaceIdx];
      if (replaced && replaced.attribute !== 'refuge') {
        discardPile.push(replaced);
      }
      hand[replaceIdx] = blessing;
    }
  }

  return {
    delivered: blessing,
    deck: {
      ...deck,
      hand,
      discardPile,
      blessingDelivered: true,
    },
  };
}

export function ensureHandMatchesActive(
  deck: DeckState,
  allowedAttributes: readonly DemonAttribute[],
  activeDemonAttributes: readonly DemonAttribute[],
  rng: () => number = Math.random
): DeckState {
  if (activeDemonAttributes.length === 0 || hasActiveAttributeInHand(deck.hand, activeDemonAttributes)) {
    return deck;
  }

  const drawPile = [...deck.drawPile];
  const discardPile = [...deck.discardPile];
  const hand = [...deck.hand];

  syncStageCardsIntoDrawPile(drawPile, discardPile, hand, allowedAttributes, rng);

  const neededCard = drawRequiredActiveCard(
    drawPile,
    discardPile,
    hand,
    activeDemonAttributes,
    rng
  );
  if (!neededCard) {
    return deck;
  }

  if (hand.length < HAND_SIZE) {
    hand.push(neededCard);
  } else {
    let replaceIndex = hand.length - 1;
    for (let i = hand.length - 1; i >= 0; i -= 1) {
      const candidate = hand[i];
      if (candidate && candidate.attribute !== 'refuge') {
        replaceIndex = i;
        break;
      }
    }
    const displaced = hand[replaceIndex];
    if (displaced && displaced.attribute !== 'refuge') {
      drawPile.push(displaced);
    }
    hand[replaceIndex] = neededCard;
  }

  return {
    ...deck,
    hand,
    drawPile,
    discardPile,
  };
}
