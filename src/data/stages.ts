import type { StageConfig } from '../core/types';

export const TOTAL_DISTANCE_M = 500;

const STAGE_1: StageConfig = {
  id: 1,
  name: '第1幕：豪雨の夜道',
  subtitle: '暗闇が街を覆い始める',
  startDistanceM: 500,
  endDistanceM: 320,
  backgroundKey: 'city',
  allowedAttributes: ['fear', 'temptation'],
  baseSpawnIntervalSec: 3.8,
  maxConcurrentDemons: 5,
  rainIntensity: 0.85,
  fogDensity: 0.18,
  lightningFrequency: 0.14,
  boss: {
    name: '影翼の追跡者',
    subtitle: '恐怖と誘惑の尖兵',
    maxHp: 3,
    phases: ['fear', 'temptation', 'fear'],
    spritePath: './assets/demons/fear.png',
    triggerDistanceM: 340,
  },
  transitionMessage: '街の灯りが霧に呑まれ、見知らぬ境界へと踏み込んだ……',
};

const STAGE_2: StageConfig = {
  id: 2,
  name: '第2幕：境界の霧道',
  subtitle: '偽りと絶望が道を塞ぐ',
  startDistanceM: 320,
  endDistanceM: 140,
  backgroundKey: 'twilight',
  allowedAttributes: ['fear', 'temptation', 'deception', 'despair'],
  baseSpawnIntervalSec: 3.1,
  maxConcurrentDemons: 7,
  rainIntensity: 0.72,
  fogDensity: 0.42,
  lightningFrequency: 0.2,
  boss: {
    name: '幻氷の番人',
    subtitle: '偽りと絶望の門番',
    maxHp: 4,
    phases: ['deception', 'despair', 'fear', 'temptation'],
    spritePath: './assets/demons/deception.png',
    triggerDistanceM: 160,
  },
  transitionMessage: '霧が晴れ、嵐の荒野の先に温かい避難所の灯りが見えた！',
};

const STAGE_3: StageConfig = {
  id: 3,
  name: '最終幕：嵐の荒野と避難所の門',
  subtitle: 'エホバの避難所まで、あとわずか',
  startDistanceM: 140,
  endDistanceM: 0,
  backgroundKey: 'wilderness',
  allowedAttributes: ['fear', 'temptation', 'deception', 'despair', 'wrath'],
  baseSpawnIntervalSec: 2.7,
  maxConcurrentDemons: 8,
  rainIntensity: 1.0,
  fogDensity: 0.24,
  lightningFrequency: 0.34,
  boss: {
    name: '深淵の魔王・レギオン',
    subtitle: 'すべての闇を束ねる者',
    maxHp: 5,
    phases: ['fear', 'temptation', 'deception', 'despair', 'wrath'],
    spritePath: './assets/demons/boss.png',
    triggerDistanceM: 40,
  },
  transitionMessage: '光が闇を切り裂き、避難所の扉が開かれる！',
};

export const STAGES: readonly StageConfig[] = [STAGE_1, STAGE_2, STAGE_3] as const;

export function getStageByDistance(remainingDistanceM: number): StageConfig {
  if (remainingDistanceM > STAGE_1.endDistanceM) {
    return STAGE_1;
  }
  if (remainingDistanceM > STAGE_2.endDistanceM) {
    return STAGE_2;
  }
  return STAGE_3;
}

export function getStageById(id: 1 | 2 | 3): StageConfig {
  switch (id) {
    case 1:
      return STAGE_1;
    case 2:
      return STAGE_2;
    case 3:
      return STAGE_3;
  }
}
