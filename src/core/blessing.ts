import { SCRIPTURE_BY_ID } from '../data/scriptures';
import type { BlessingPayload, DeckState } from './types';

const DEFAULT_SENDER_NAME = '友だち';
const MAX_SENDER_LENGTH = 16;
const SANCTUARY_TRIGGER_THRESHOLD = 45;
const HP_TRIGGER_THRESHOLD = 2;

function sanitizeSenderName(raw: string | null | undefined): string {
  if (!raw) {
    return DEFAULT_SENDER_NAME;
  }

  const cleaned = raw
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length === 0) {
    return DEFAULT_SENDER_NAME;
  }

  const truncated = Array.from(cleaned).slice(0, MAX_SENDER_LENGTH).join('').trim();
  return truncated.length > 0 ? truncated : DEFAULT_SENDER_NAME;
}

function isValidScriptureId(scriptureId: string): boolean {
  return Object.hasOwn(SCRIPTURE_BY_ID, scriptureId);
}

export function parseBlessingFromSearch(search: string): BlessingPayload | null {
  if (!search) {
    return null;
  }

  const normalized = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalized);
  const scriptureId = params.get('blessing')?.trim();

  if (!scriptureId || !isValidScriptureId(scriptureId)) {
    return null;
  }

  const senderName = sanitizeSenderName(params.get('from'));
  return {
    scriptureId,
    senderName,
  };
}

export function buildBlessingUrl(
  baseUrl: string,
  scriptureId: string,
  senderName?: string
): string {
  if (!isValidScriptureId(scriptureId)) {
    throw new Error(`Invalid scripture id: ${scriptureId}`);
  }

  const sanitizedSender = sanitizeSenderName(senderName);

  try {
    const url = new URL(baseUrl);
    url.searchParams.set('blessing', scriptureId);
    url.searchParams.set('from', sanitizedSender);
    return url.toString();
  } catch {
    const [pathAndQuery, hash] = baseUrl.split('#');
    const [pathname = '', existingQuery = ''] = (pathAndQuery ?? '').split('?');
    const params = new URLSearchParams(existingQuery);
    params.set('blessing', scriptureId);
    params.set('from', sanitizedSender);
    const queryStr = params.toString();
    const hashStr = hash !== undefined ? `#${hash}` : '';
    return `${pathname}?${queryStr}${hashStr}`;
  }
}

export function shouldDeliverBlessing(
  deck: DeckState,
  sanctuaryPct: number,
  hp: number
): boolean {
  if (!deck.blessingCard || deck.blessingDelivered) {
    return false;
  }
  if (sanctuaryPct <= 0 || hp <= 0) {
    return false;
  }
  return sanctuaryPct <= SANCTUARY_TRIGGER_THRESHOLD || hp <= HP_TRIGGER_THRESHOLD;
}
