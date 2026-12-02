import type { Vec2 } from './types';

export const CITY_HALF_EXTENT = 128;

export type ClueKind =
  | 'signboard'
  | 'survivor_note'
  | 'scripture_lamp'
  | 'scripture_tower'
  | 'scripture_exit'
  | 'scripture_refuge';

export interface CityBlock {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  style: 'apartment' | 'shop' | 'office' | 'ruin';
}

export interface ClueSpot {
  id: string;
  kind: ClueKind;
  x: number;
  z: number;
  title: string;
  scriptureRef?: string;
  scriptureKeyword?: string;
  hintText: string;
  discovered: boolean;
  unlocksBeacon?: boolean;
  unlocksLightTrail?: boolean;
  revealsExactShelter?: boolean;
  healsPlayer?: boolean;
}

export interface RoadGateZone {
  x: number;
  z: number;
  triggerRadius: number;
  triggered: boolean;
}

export interface FaithShieldSpot {
  id: string;
  x: number;
  z: number;
  collected: boolean;
}

export interface RestOasisSpot {
  x: number;
  z: number;
  radius: number;
  used: boolean;
}

export interface SandShelterSpot {
  x: number;
  z: number;
  collapsed: boolean;
  collapseProgress: number;
}

export interface ExplorationState {
  shelterPos: Vec2;
  shelterQuadrantJa: string;
  clues: ClueSpot[];
  discoveredCount: number;
  sectorRevealed: boolean;
  beaconRevealed: boolean;
  lightTrailTimer: number;
  exactShelterRevealed: boolean;
  blocks: CityBlock[];
  wideRoadGate: RoadGateZone;
  narrowRoadGate: RoadGateZone;
  narrowRoadGraceTimer: number;
  sandShelter: SandShelterSpot;
  faithShields: FaithShieldSpot[];
  restOasis: RestOasisSpot;
  lotWarningCooldown: number;
  retreatTimer: number;
}

export interface BiblicalTriggerEvent {
  kind: 'wide_road_trap' | 'narrow_road_blessing' | 'sand_house_collapse' | 'faith_shield' | 'rest_oasis' | 'lot_wife_warning';
  title: string;
  scriptureRef: string;
  scriptureKeyword: string;
  message: string;
}

interface CandidateShelter {
  x: number;
  z: number;
  quadrantJa: string;
  landmarkHint: string;
}

const SHELTER_CANDIDATES: readonly CandidateShelter[] = [
  { x: 86, z: -92, quadrantJa: '北東', landmarkHint: '街の【北東】、商店街を抜けた岩盤の高台' },
  { x: -88, z: -90, quadrantJa: '北西', landmarkHint: '街の【北西】、霧の公園を越えた岩盤の高台' },
  { x: 92, z: 78, quadrantJa: '南東', landmarkHint: '街の【南東】、大通りを抜けた岩盤の高台' },
  { x: -90, z: 82, quadrantJa: '南西', landmarkHint: '街の【南西】、古い住宅街の奥の岩盤の高台' },
] as const;

export function buildCityBlocks(shelterPos: Vec2, keepClearPoints: readonly Vec2[] = []): CityBlock[] {
  const blocks: CityBlock[] = [];
  const centers = [-76, -34, 34, 76];
  const styles: CityBlock['style'][] = ['shop', 'apartment', 'office', 'ruin'];
  let idx = 0;

  for (const cx of centers) {
    for (const cz of centers) {
      if (Math.hypot(cx, cz) < 28) continue;
      if (Math.hypot(cx - shelterPos.x, cz - shelterPos.y) < 34) continue;
      if (keepClearPoints.some((pt) => Math.hypot(cx - pt.x, cz - pt.y) < 22)) continue;

      const halfW = 9.5 + ((idx * 3) % 4);
      const halfD = 9.5 + ((idx * 5) % 4);
      const height = 10 + ((idx * 7) % 16);
      blocks.push({
        id: `blk_${idx}`,
        minX: cx - halfW,
        maxX: cx + halfW,
        minZ: cz - halfD,
        maxZ: cz + halfD,
        height,
        style: styles[idx % styles.length] ?? 'apartment',
      });
      idx++;
    }
  }
  return blocks;
}

export function resolveBlockCollision(
  x: number,
  z: number,
  radius: number,
  blocks: readonly CityBlock[],
): Vec2 {
  let rx = Math.max(-CITY_HALF_EXTENT + 4, Math.min(CITY_HALF_EXTENT - 4, x));
  let rz = Math.max(-CITY_HALF_EXTENT + 4, Math.min(CITY_HALF_EXTENT - 4, z));

  for (const b of blocks) {
    const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        const leftPen = Math.abs(rx - b.minX);
        const rightPen = Math.abs(b.maxX - rx);
        const topPen = Math.abs(rz - b.minZ);
        const bottomPen = Math.abs(b.maxZ - rz);
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === leftPen) rx = b.minX - radius;
        else if (minPen === rightPen) rx = b.maxX + radius;
        else if (minPen === topPen) rz = b.minZ - radius;
        else rz = b.maxZ + radius;
      }
    }
  }

  return { x: rx, y: rz };
}

export function createExplorationState(rng: () => number = Math.random): ExplorationState {
  const chosen = SHELTER_CANDIDATES[Math.floor(rng() * SHELTER_CANDIDATES.length)] ?? SHELTER_CANDIDATES[0]!;
  const shelterPos: Vec2 = { x: chosen.x, y: chosen.z };
  const dirX = Math.sign(chosen.x) || 1;
  const dirZ = Math.sign(chosen.z) || -1;

  const widePos: Vec2 = { x: -dirX * 20, y: -24 };
  const narrowPos: Vec2 = { x: dirX * 18, y: -24 };
  const sandPos: Vec2 = { x: -dirX * 56, y: -56 };
  const oasisPos: Vec2 = { x: dirX * 42, y: dirZ * 32 };

  const blocks = buildCityBlocks(shelterPos, [widePos, narrowPos, sandPos, oasisPos]);

  const clues: ClueSpot[] = [
    {
      id: 'clue_sign_center',
      kind: 'signboard',
      x: dirX * 12,
      z: dirZ * 16,
      title: '非常避難案内板',
      hintText: `非常放送の記録：「本物の避難所は${chosen.landmarkHint}に開設された！」`,
      discovered: false,
    },
    {
      id: 'clue_lamp_scripture',
      kind: 'scripture_lamp',
      x: -dirX * 24,
      z: dirZ * 42,
      title: '光る聖句の道標',
      scriptureRef: '詩編 119:105',
      scriptureKeyword: '足元を照らすランプ',
      hintText: '「あなたの言葉は私の足元を照らすランプ，私の進む道を照らす光」— 足元に避難所への黄金の道筋が浮かび上がった！',
      discovered: false,
      unlocksLightTrail: true,
    },
    {
      id: 'clue_tower_scripture',
      kind: 'scripture_tower',
      x: dirX * 52,
      z: -dirZ * 16,
      title: '祈りの石碑',
      scriptureRef: '格言 18:10',
      scriptureKeyword: '強固な塔',
      hintText: '「エホバの名は強固な塔。正しい人はその中に走っていって保護を受ける」— 遠くの空に避難所の黄金の光の柱が立ち昇った！',
      discovered: false,
      unlocksBeacon: true,
    },
    {
      id: 'clue_survivor_note',
      kind: 'survivor_note',
      x: dirX * 54,
      z: dirZ * 56,
      title: '避難者の伝言メモ',
      hintText: `雨に濡れたメモ：「広い道は罠だった！${chosen.quadrantJa}の岩盤の上に本物の避難所があるよ！」`,
      discovered: false,
      revealsExactShelter: true,
    },
    {
      id: 'clue_exit_scripture',
      kind: 'scripture_exit',
      x: 0,
      z: dirZ * 58,
      title: '安息の聖句掲示',
      scriptureRef: 'コリント第一 10:13',
      scriptureKeyword: '出口を設けて',
      hintText: '「出口を設けて，誘惑に耐え切れるようにしてくださいます」— 心の灯火が回復し、避難所への道筋が照らされた！',
      discovered: false,
      unlocksLightTrail: true,
      healsPlayer: true,
    },
    {
      id: 'clue_refuge_scripture',
      kind: 'scripture_refuge',
      x: dirX * 22,
      z: dirZ * 74,
      title: '避難所の約束の碑',
      scriptureRef: '詩編 46:1',
      scriptureKeyword: '避難所，力',
      hintText: '「神は私たちの避難所，力。苦難の時，すぐに助けになってくださる」— 避難所の正確な場所が完全に判明した！',
      discovered: false,
      unlocksBeacon: true,
      revealsExactShelter: true,
    },
  ];

  for (const clue of clues) {
    const safe = resolveBlockCollision(clue.x, clue.z, 3.8, blocks);
    clue.x = safe.x;
    clue.z = safe.y;
  }

  const shield1Safe = resolveBlockCollision(narrowPos.x + dirX * 14, narrowPos.y + dirZ * 12, 3.5, blocks);
  const shield2Safe = resolveBlockCollision(dirX * 64, dirZ * 26, 3.5, blocks);
  const oasisSafe = resolveBlockCollision(oasisPos.x, oasisPos.y, 4.5, blocks);

  return {
    shelterPos,
    shelterQuadrantJa: chosen.quadrantJa,
    clues,
    discoveredCount: 0,
    sectorRevealed: false,
    beaconRevealed: false,
    lightTrailTimer: 0,
    exactShelterRevealed: false,
    blocks,
    wideRoadGate: { x: widePos.x, z: widePos.y, triggerRadius: 10.5, triggered: false },
    narrowRoadGate: { x: narrowPos.x, z: narrowPos.y, triggerRadius: 7.5, triggered: false },
    narrowRoadGraceTimer: 0,
    sandShelter: { x: sandPos.x, z: sandPos.y, collapsed: false, collapseProgress: 0 },
    faithShields: [
      { id: 'shield_narrow', x: shield1Safe.x, z: shield1Safe.y, collected: false },
      { id: 'shield_outer', x: shield2Safe.x, z: shield2Safe.y, collected: false },
    ],
    restOasis: { x: oasisSafe.x, z: oasisSafe.y, radius: 7.5, used: false },
    lotWarningCooldown: 0,
    retreatTimer: 0,
  };
}

export function checkClueDiscovery(
  state: ExplorationState,
  playerX: number,
  playerZ: number,
  pickupRadius = 6.2,
): ClueSpot | null {
  for (const clue of state.clues) {
    if (clue.discovered) continue;
    if (Math.hypot(playerX - clue.x, playerZ - clue.z) <= pickupRadius) {
      clue.discovered = true;
      state.discoveredCount++;
      state.sectorRevealed = true;
      if (clue.unlocksBeacon || state.discoveredCount >= 2) {
        state.beaconRevealed = true;
      }
      if (clue.unlocksLightTrail) {
        state.lightTrailTimer = Math.max(state.lightTrailTimer, 22);
      }
      if (clue.revealsExactShelter || state.discoveredCount >= 3) {
        state.exactShelterRevealed = true;
        state.beaconRevealed = true;
      }
      return clue;
    }
  }
  return null;
}

export function checkBiblicalLandmarks(
  state: ExplorationState,
  playerX: number,
  playerZ: number,
  playerVx: number,
  playerVz: number,
  dt: number,
): BiblicalTriggerEvent | null {
  if (state.narrowRoadGraceTimer > 0) {
    state.narrowRoadGraceTimer = Math.max(0, state.narrowRoadGraceTimer - dt);
  }
  if (state.lotWarningCooldown > 0) {
    state.lotWarningCooldown = Math.max(0, state.lotWarningCooldown - dt);
  }
  if (state.sandShelter.collapsed && state.sandShelter.collapseProgress < 1) {
    state.sandShelter.collapseProgress = Math.min(1, state.sandShelter.collapseProgress + dt * 1.4);
  }

  if (
    !state.wideRoadGate.triggered &&
    Math.hypot(playerX - state.wideRoadGate.x, playerZ - state.wideRoadGate.z) <= state.wideRoadGate.triggerRadius
  ) {
    state.wideRoadGate.triggered = true;
    return {
      kind: 'wide_road_trap',
      title: '広い道の罠！',
      scriptureRef: 'マタイ 7:13',
      scriptureKeyword: '滅びに至る道は広くて大きく',
      message: '「滅びに至る道は広くて大きく，それを通って入って行く人は多い」— 華やかな大通りの先で悪魔の大群が現れた！',
    };
  }

  if (
    !state.narrowRoadGate.triggered &&
    Math.hypot(playerX - state.narrowRoadGate.x, playerZ - state.narrowRoadGate.z) <= state.narrowRoadGate.triggerRadius
  ) {
    state.narrowRoadGate.triggered = true;
    state.narrowRoadGraceTimer = 24;
    state.sectorRevealed = true;
    state.lightTrailTimer = Math.max(state.lightTrailTimer, 24);
    return {
      kind: 'narrow_road_blessing',
      title: '狭い門をくぐった！',
      scriptureRef: 'マタイ 7:14',
      scriptureKeyword: '命に至る門は狭く，道も狭い',
      message: '「命に至る門は狭く，その道は狭められており，それを見いだす人は少ない」— ここは安全な近道！闇が退き、避難所への光の道筋が開かれた！',
    };
  }

  if (
    !state.sandShelter.collapsed &&
    Math.hypot(playerX - state.sandShelter.x, playerZ - state.sandShelter.z) <= 13
  ) {
    state.sandShelter.collapsed = true;
    state.sectorRevealed = true;
    return {
      kind: 'sand_house_collapse',
      title: '砂の上の仮設シェルターが崩落！',
      scriptureRef: 'マタイ 7:24–27',
      scriptureKeyword: '岩塊の上に建てた家',
      message: `砂の上の仮設小屋は嵐に耐えられなかった！本物の避難所は【${state.shelterQuadrantJa}】の揺るがない岩盤の上に建っている！`,
    };
  }

  for (const shield of state.faithShields) {
    if (shield.collected) continue;
    if (Math.hypot(playerX - shield.x, playerZ - shield.z) <= 5.2) {
      shield.collected = true;
      return {
        kind: 'faith_shield',
        title: '神からの完全な武具を獲得！',
        scriptureRef: 'エフェソス 6:16',
        scriptureKeyword: '信仰の大盾',
        message: '「何よりも，信仰の大盾を取りなさい。邪悪な者の火矢をみな消すことができます」— 次の攻撃を1回完全に無効化する黄金の盾を纏った！',
      };
    }
  }

  if (
    !state.restOasis.used &&
    Math.hypot(playerX - state.restOasis.x, playerZ - state.restOasis.z) <= state.restOasis.radius
  ) {
    state.restOasis.used = true;
    return {
      kind: 'rest_oasis',
      title: '安らぎの水辺',
      scriptureRef: '詩編 23:4',
      scriptureKeyword: '深い陰が覆う谷',
      message: '「深い陰が覆う谷を歩んでも，何も悪いものを恐れない。あなたが共にいてくださるから」— 心の灯火と逃げ場が大きく回復した！',
    };
  }

  if (state.exactShelterRevealed && state.lotWarningCooldown <= 0) {
    const speed = Math.hypot(playerVx, playerVz);
    if (speed > 4) {
      const toSx = state.shelterPos.x - playerX;
      const toSz = state.shelterPos.y - playerZ;
      const d = Math.hypot(toSx, toSz) || 1;
      const dot = (playerVx * toSx + playerVz * toSz) / (speed * d);
      if (dot < -0.55 && d > 28) {
        state.retreatTimer += dt;
        if (state.retreatTimer >= 3.2) {
          state.retreatTimer = 0;
          state.lotWarningCooldown = 18;
          return {
            kind: 'lot_wife_warning',
            title: '後ろを振り返ってはならない！',
            scriptureRef: 'ルカ 17:32',
            scriptureKeyword: 'ロトの妻のことを思い出しなさい',
            message: `「ロトの妻のことを思い出しなさい」— 後ろに引き返さず、【${state.shelterQuadrantJa}】のエホバの避難所へ真っ直ぐ駆け抜けよう！`,
          };
        }
      } else {
        state.retreatTimer = Math.max(0, state.retreatTimer - dt * 1.5);
      }
    }
  }

  return null;
}

export function applyScriptureGuidanceHint(
  state: ExplorationState,
  scriptureId: string,
): string | null {
  if (scriptureId === 'ps119_105' || scriptureId === 'joh8_32' || scriptureId === '1co10_13') {
    state.lightTrailTimer = Math.max(state.lightTrailTimer, 12);
    state.sectorRevealed = true;
    return `✦ 聖句の光が足元を照らし、避難所の方角（${state.shelterQuadrantJa}）を示した！`;
  }
  if (scriptureId === 'pr18_10' || scriptureId === 'ps46_1' || scriptureId === 'ps91_2') {
    state.beaconRevealed = true;
    state.lightTrailTimer = Math.max(state.lightTrailTimer, 14);
    return `✦ 聖句の導きで遠くの空に避難所の光の柱が見えた！`;
  }
  return null;
}

export function distanceToPoint(x: number, z: number, target: Vec2): number {
  return Math.max(0, Math.hypot(x - target.x, z - target.y));
}
