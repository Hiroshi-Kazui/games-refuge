import { SCRIPTURE_BY_ID } from '../data/scriptures';
import type { DifficultyMode, GameRank, RunSummary, SavedProgress } from './types';

export const STORAGE_KEY = 'refuge_progress_v1';

const MODES: readonly DifficultyMode[] = ['normal', 'hard', 'endless'] as const;

const RANK_ORDER: Readonly<Record<GameRank, number>> = {
  C: 1,
  B: 2,
  A: 3,
  S: 4,
};

let memoryFallback: string | null = null;

function createDefaultProgress(): SavedProgress {
  return {
    unlockedScriptureIds: [],
    normalCleared: false,
    hardCleared: false,
    bestScores: {
      normal: 0,
      hard: 0,
      endless: 0,
    },
    bestRank: {
      normal: null,
      hard: null,
      endless: null,
    },
    totalPurified: 0,
  };
}

function isGameRank(value: unknown): value is GameRank {
  return value === 'S' || value === 'A' || value === 'B' || value === 'C';
}

function isBetterRank(next: GameRank, current: GameRank | null): boolean {
  if (current === null) {
    return true;
  }
  return RANK_ORDER[next] > RANK_ORDER[current];
}

function normalizeProgress(raw: unknown): SavedProgress {
  const defaults = createDefaultProgress();
  if (typeof raw !== 'object' || raw === null) {
    return defaults;
  }

  const record = raw as Record<string, unknown>;

  const unlockedSet = new Set<string>();
  if (Array.isArray(record['unlockedScriptureIds'])) {
    for (const item of record['unlockedScriptureIds']) {
      if (typeof item === 'string' && Object.hasOwn(SCRIPTURE_BY_ID, item)) {
        unlockedSet.add(item);
      }
    }
  }

  const bestScores: Record<DifficultyMode, number> = { ...defaults.bestScores };
  if (typeof record['bestScores'] === 'object' && record['bestScores'] !== null) {
    const scoreRecord = record['bestScores'] as Record<string, unknown>;
    for (const mode of MODES) {
      const value = scoreRecord[mode];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        bestScores[mode] = Math.round(value);
      }
    }
  }

  const bestRank: Record<DifficultyMode, GameRank | null> = { ...defaults.bestRank };
  if (typeof record['bestRank'] === 'object' && record['bestRank'] !== null) {
    const rankRecord = record['bestRank'] as Record<string, unknown>;
    for (const mode of MODES) {
      const value = rankRecord[mode];
      bestRank[mode] = isGameRank(value) ? value : null;
    }
  }

  const totalPurifiedRaw = record['totalPurified'];
  const totalPurified =
    typeof totalPurifiedRaw === 'number' &&
    Number.isFinite(totalPurifiedRaw) &&
    totalPurifiedRaw >= 0
      ? Math.floor(totalPurifiedRaw)
      : 0;

  return {
    unlockedScriptureIds: Array.from(unlockedSet),
    normalCleared: record['normalCleared'] === true,
    hardCleared: record['hardCleared'] === true,
    bestScores,
    bestRank,
    totalPurified,
  };
}

function readRawStorage(): string | null {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage.getItem(STORAGE_KEY);
    }
  } catch {
    return memoryFallback;
  }
  return memoryFallback;
}

function writeRawStorage(serialized: string): void {
  memoryFallback = serialized;
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    memoryFallback = serialized;
  }
}

export function loadProgress(): SavedProgress {
  const raw = readRawStorage();
  if (!raw) {
    return createDefaultProgress();
  }
  try {
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: SavedProgress): SavedProgress {
  const normalized = normalizeProgress(progress);
  writeRawStorage(JSON.stringify(normalized));
  return normalized;
}

export function recordUnlockedScriptures(ids: readonly string[]): SavedProgress {
  const current = loadProgress();
  const merged = new Set(current.unlockedScriptureIds);

  for (const id of ids) {
    if (Object.hasOwn(SCRIPTURE_BY_ID, id)) {
      merged.add(id);
    }
  }

  return saveProgress({
    ...current,
    unlockedScriptureIds: Array.from(merged),
  });
}

export function recordRunResult(summary: RunSummary): SavedProgress {
  const current = loadProgress();
  const mode = summary.mode;
  const unlocked = new Set(current.unlockedScriptureIds);

  if (Object.hasOwn(SCRIPTURE_BY_ID, summary.bestScripture.id)) {
    unlocked.add(summary.bestScripture.id);
  }

  const nextBestScores: Record<DifficultyMode, number> = {
    ...current.bestScores,
    [mode]: Math.max(current.bestScores[mode], Math.max(0, Math.round(summary.score))),
  };

  const nextBestRank: Record<DifficultyMode, GameRank | null> = {
    ...current.bestRank,
    [mode]: isBetterRank(summary.rank, current.bestRank[mode])
      ? summary.rank
      : current.bestRank[mode],
  };

  return saveProgress({
    unlockedScriptureIds: Array.from(unlocked),
    normalCleared: current.normalCleared || (summary.cleared && mode === 'normal'),
    hardCleared: current.hardCleared || (summary.cleared && mode === 'hard'),
    bestScores: nextBestScores,
    bestRank: nextBestRank,
    totalPurified: current.totalPurified + Math.max(0, Math.floor(summary.demonsPurified)),
  });
}
