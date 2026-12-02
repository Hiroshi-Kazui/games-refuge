import type {
  AttackKind,
  CorruptionPool,
  DemonAttribute,
  DemonEntity,
  DifficultyMode,
  PlayerState,
  StageBossConfig,
  TelegraphZone,
  Vec2,
} from '../core/types';
import { ATTRIBUTE_META } from '../data/attributes';
import { CITY_HALF_EXTENT } from '../core/exploration';

export interface EnemyStepCallbacks {
  onTelegraphStart: (zone: TelegraphZone) => void;
  onDemonSplit: (parent: DemonEntity, child: DemonEntity) => void;
  onPoolSpawn: (pool: CorruptionPool) => void;
  onAttackTrigger: (zone: TelegraphZone, demon: DemonEntity) => void;
}

interface AttributeBehavior {
  attackKind: AttackKind;
  moveSpeed: number;
  preferredRange: number;
  triggerRange: number;
  orbitFactor: number;
  telegraphSec: number;
  attackSec: number;
  recoverSec: number;
  cooldownSec: number;
  areaRadius: number;
  lungeWidth: number;
}

const ATTRIBUTE_BEHAVIOR: Readonly<Record<DemonAttribute, AttributeBehavior>> = {
  fear: {
    attackKind: 'lunge',
    moveSpeed: 10.6,
    preferredRange: 13.5,
    triggerRange: 22,
    orbitFactor: 0.35,
    telegraphSec: 0.88,
    attackSec: 0.34,
    recoverSec: 0.65,
    cooldownSec: 2.4,
    areaRadius: 2.2,
    lungeWidth: 3.4,
  },
  temptation: {
    attackKind: 'flame_ring',
    moveSpeed: 8.6,
    preferredRange: 13,
    triggerRange: 22,
    orbitFactor: 0.72,
    telegraphSec: 0.96,
    attackSec: 0.28,
    recoverSec: 0.7,
    cooldownSec: 2.9,
    areaRadius: 5.4,
    lungeWidth: 0,
  },
  deception: {
    attackKind: 'phantom_barrage',
    moveSpeed: 8.4,
    preferredRange: 16,
    triggerRange: 25,
    orbitFactor: -0.62,
    telegraphSec: 0.88,
    attackSec: 0.3,
    recoverSec: 0.75,
    cooldownSec: 3.1,
    areaRadius: 3.8,
    lungeWidth: 0,
  },
  despair: {
    attackKind: 'frost_chain',
    moveSpeed: 7.4,
    preferredRange: 14,
    triggerRange: 23,
    orbitFactor: 0.24,
    telegraphSec: 1.06,
    attackSec: 0.3,
    recoverSec: 0.74,
    cooldownSec: 3.05,
    areaRadius: 5.8,
    lungeWidth: 0,
  },
  wrath: {
    attackKind: 'thunder_strike',
    moveSpeed: 9.2,
    preferredRange: 15.5,
    triggerRange: 26,
    orbitFactor: 0.45,
    telegraphSec: 0.84,
    attackSec: 0.28,
    recoverSec: 0.68,
    cooldownSec: 2.75,
    areaRadius: 4.1,
    lungeWidth: 0,
  },
};

function clampWorld(x: number, z: number): Vec2 {
  const lim = CITY_HALF_EXTENT - 5;
  return {
    x: Math.max(-lim, Math.min(lim, x)),
    y: Math.max(-lim, Math.min(lim, z)),
  };
}

function speedMult(mode: DifficultyMode): number {
  return mode === 'hard' ? 1.16 : mode === 'endless' ? 1.08 : 1.0;
}

function telegraphScale(mode: DifficultyMode): number {
  return mode === 'hard' ? 0.82 : mode === 'endless' ? 0.9 : 1.0;
}

export function pickOpenWorldSpawn(playerX: number, playerZ: number): Vec2 {
  const angle = Math.random() * Math.PI * 2;
  const dist = 22 + Math.random() * 14;
  return clampWorld(playerX + Math.cos(angle) * dist, playerZ + Math.sin(angle) * dist);
}

export function createDemon(
  id: number,
  attribute: DemonAttribute,
  playerX: number,
  playerZ: number,
  mode: DifficultyMode,
  pos?: Vec2,
): DemonEntity {
  const spawn = pos ? clampWorld(pos.x, pos.y) : pickOpenWorldSpawn(playerX, playerZ);
  const meta = ATTRIBUTE_META[attribute];
  const splitMult = mode === 'hard' ? 0.82 : mode === 'endless' ? 0.9 : 1.0;

  return {
    id,
    attribute,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    radius: 1.9,
    hp: 1,
    maxHp: 1,
    isBoss: false,
    isMiniBoss: false,
    state: 'approach',
    stateTimer: 0,
    splitTimer: 0,
    splitInterval: meta.splitIntervalSec * splitMult,
    attackCooldown: 1.2 + Math.random() * 1.1,
    targetX: playerX,
    targetY: playerZ,
    animPhase: Math.random() * Math.PI * 2,
    hitFlash: 0,
    purifyProgress: 0,
    scale: 1,
  };
}

export function createBossDemon(
  id: number,
  bossCfg: StageBossConfig,
  isFinalBoss: boolean,
  spawnX: number,
  spawnZ: number,
): DemonEntity {
  const phases = bossCfg.phases.length > 0 ? [...bossCfg.phases] : (['fear'] as DemonAttribute[]);
  const initialAttr = phases[0] ?? 'fear';
  const clamped = clampWorld(spawnX, spawnZ);

  return {
    id,
    attribute: initialAttr,
    x: clamped.x,
    y: clamped.y,
    vx: 0,
    vy: 0,
    radius: isFinalBoss ? 3.8 : 2.7,
    hp: bossCfg.maxHp,
    maxHp: bossCfg.maxHp,
    isBoss: true,
    isMiniBoss: !isFinalBoss,
    bossName: bossCfg.name,
    bossPhaseIndex: 0,
    bossPhases: phases,
    state: 'approach',
    stateTimer: 0,
    splitTimer: 0,
    splitInterval: 999,
    attackCooldown: 1.8,
    targetX: clamped.x,
    targetY: clamped.y + 18,
    animPhase: 0,
    hitFlash: 0,
    purifyProgress: 0,
    scale: 1,
  };
}

export function spawnSplitChild(
  nextId: number,
  parent: DemonEntity,
  mode: DifficultyMode,
): DemonEntity {
  const angle = Math.random() * Math.PI * 2;
  const dist = 4.2 + Math.random() * 2.5;
  const pos = clampWorld(parent.x + Math.cos(angle) * dist, parent.y + Math.sin(angle) * dist);
  const child = createDemon(nextId, parent.attribute, pos.x, pos.y, mode, pos);
  child.scale = 0.94;
  child.hitFlash = 0.8;
  return child;
}

export function advanceBossPhase(boss: DemonEntity): DemonAttribute {
  const phases = boss.bossPhases;
  if (!phases || phases.length === 0) return boss.attribute;
  const nextIdx = ((boss.bossPhaseIndex ?? 0) + 1) % phases.length;
  const nextAttr = phases[nextIdx] ?? boss.attribute;
  boss.bossPhaseIndex = nextIdx;
  boss.attribute = nextAttr;
  boss.hitFlash = 1;
  return nextAttr;
}

export function isPointInTelegraph(
  x: number,
  y: number,
  radius: number,
  zone: TelegraphZone,
): boolean {
  const safeR = Math.max(0, radius);
  if (zone.kind === 'lunge' && zone.endX !== undefined && zone.endY !== undefined) {
    const dx = zone.endX - zone.x;
    const dy = zone.endY - zone.y;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0.001 ? Math.max(0, Math.min(1, ((x - zone.x) * dx + (y - zone.y) * dy) / lenSq)) : 0;
    const projX = zone.x + dx * t;
    const projY = zone.y + dy * t;
    const halfW = (zone.width ?? 3.4) * 0.5;
    return Math.hypot(x - projX, y - projY) <= halfW + safeR;
  }
  return Math.hypot(x - zone.x, y - zone.y) <= zone.radius + safeR;
}

export function updateDemonsAndTelegraphs(
  demons: DemonEntity[],
  telegraphs: TelegraphZone[],
  pools: CorruptionPool[],
  player: PlayerState,
  mode: DifficultyMode,
  dt: number,
  nextIds: { demon: () => number; telegraph: () => number; pool: () => number },
  maxDemons: number,
  callbacks: EnemyStepCallbacks,
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;

  const sMult = speedMult(mode);
  const tScale = telegraphScale(mode);

  for (let i = pools.length - 1; i >= 0; i--) {
    const pool = pools[i];
    if (!pool) continue;
    pool.life -= dt;
    if (pool.life <= 0) {
      pools.splice(i, 1);
    }
  }

  for (let i = telegraphs.length - 1; i >= 0; i--) {
    const zone = telegraphs[i];
    if (!zone) continue;
    zone.elapsed += dt;
    if (zone.elapsed >= zone.duration && !zone.triggered) {
      zone.triggered = true;
      const src = demons.find((d) => d.id === zone.sourceDemonId);
      if (src) {
        callbacks.onAttackTrigger(zone, src);
      }
      telegraphs.splice(i, 1);
    }
  }

  const newChildren: DemonEntity[] = [];

  for (const demon of demons) {
    if (demon.state === 'purifying') continue;
    demon.hitFlash = Math.max(0, demon.hitFlash - dt * 3.5);
    const beh = ATTRIBUTE_BEHAVIOR[demon.attribute];

    const dx = player.x - demon.x;
    const dy = player.y - demon.y;
    const dist = Math.hypot(dx, dy) || 0.001;

    if (!demon.isBoss && dist > 62) {
      const relocated = pickOpenWorldSpawn(player.x, player.y);
      demon.x = relocated.x;
      demon.y = relocated.y;
      demon.state = 'approach';
      continue;
    }

    if (!demon.isBoss) {
      demon.splitTimer += dt;
      if (demon.splitTimer >= demon.splitInterval) {
        demon.splitTimer = 0;
        if (demons.length + newChildren.length < maxDemons) {
          const child = spawnSplitChild(nextIds.demon(), demon, mode);
          newChildren.push(child);
          callbacks.onDemonSplit(demon, child);

          const pool: CorruptionPool = {
            id: nextIds.pool(),
            attribute: demon.attribute,
            x: demon.x,
            y: demon.y,
            radius: 4.5,
            maxRadius: 4.5,
            life: 11,
            maxLife: 11,
          };
          pools.push(pool);
          callbacks.onPoolSpawn(pool);
        }
      }
    }

    if (demon.state === 'approach') {
      demon.attackCooldown = Math.max(0, demon.attackCooldown - dt);
      const nx = dx / dist;
      const ny = dy / dist;
      const perpX = -ny * beh.orbitFactor;
      const perpY = nx * beh.orbitFactor;
      const pull = dist > beh.preferredRange ? 1 : dist < beh.preferredRange * 0.65 ? -0.4 : 0.25;
      const spd = beh.moveSpeed * sMult * (demon.isBoss ? 1.08 : 1);
      const catchup = dist > 26 ? 1.55 : 1;

      demon.vx = (nx * pull + perpX) * spd * catchup;
      demon.vy = (ny * pull + perpY) * spd * catchup;
      const next = clampWorld(demon.x + demon.vx * dt, demon.y + demon.vy * dt);
      demon.x = next.x;
      demon.y = next.y;

      if (demon.attackCooldown <= 0 && dist <= beh.triggerRange) {
        demon.state = 'windup';
        const dur = beh.telegraphSec * tScale * (demon.isBoss ? 0.92 : 1);
        demon.stateTimer = dur;
        demon.targetX = player.x + player.vx * 0.25;
        demon.targetY = player.y + player.vy * 0.25;

        if (beh.attackKind === 'lunge') {
          const ldx = demon.targetX - demon.x;
          const ldy = demon.targetY - demon.y;
          const llen = Math.hypot(ldx, ldy) || 1;
          const reach = Math.min(26, Math.max(12, llen + 6));
          const endX = demon.x + (ldx / llen) * reach;
          const endY = demon.y + (ldy / llen) * reach;
          demon.targetX = endX;
          demon.targetY = endY;
          const zone: TelegraphZone = {
            id: nextIds.telegraph(),
            sourceDemonId: demon.id,
            attribute: demon.attribute,
            kind: 'lunge',
            x: demon.x,
            y: demon.y,
            endX,
            endY,
            radius: beh.areaRadius,
            width: demon.isBoss ? beh.lungeWidth * 1.35 : beh.lungeWidth,
            elapsed: 0,
            duration: dur,
            triggered: false,
            justDodged: false,
          };
          telegraphs.push(zone);
          callbacks.onTelegraphStart(zone);
        } else if (beh.attackKind === 'phantom_barrage') {
          for (let k = -1; k <= 1; k++) {
            const offsetAngle = k * 0.65;
            const bx = demon.targetX + Math.cos(offsetAngle) * (k === 0 ? 0 : 6.2);
            const by = demon.targetY + Math.sin(offsetAngle) * (k === 0 ? 0 : 6.2);
            const zone: TelegraphZone = {
              id: nextIds.telegraph(),
              sourceDemonId: demon.id,
              attribute: demon.attribute,
              kind: 'phantom_barrage',
              x: bx,
              y: by,
              radius: beh.areaRadius,
              elapsed: 0,
              duration: dur + Math.abs(k) * 0.14,
              triggered: false,
              justDodged: false,
            };
            telegraphs.push(zone);
            callbacks.onTelegraphStart(zone);
          }
        } else {
          const kind: AttackKind = demon.isBoss && Math.random() < 0.35 ? 'boss_nova' : beh.attackKind;
          const zone: TelegraphZone = {
            id: nextIds.telegraph(),
            sourceDemonId: demon.id,
            attribute: demon.attribute,
            kind,
            x: kind === 'boss_nova' ? demon.x : demon.targetX,
            y: kind === 'boss_nova' ? demon.y : demon.targetY,
            radius: kind === 'boss_nova' ? 11.5 : beh.areaRadius * (demon.isBoss ? 1.25 : 1),
            elapsed: 0,
            duration: dur,
            triggered: false,
            justDodged: false,
          };
          telegraphs.push(zone);
          callbacks.onTelegraphStart(zone);
        }
      }
    } else if (demon.state === 'windup') {
      demon.vx *= 0.85;
      demon.vy *= 0.85;
      demon.stateTimer -= dt;
      if (demon.stateTimer <= 0) {
        demon.state = 'attack';
        demon.stateTimer = beh.attackSec;
        if (beh.attackKind === 'lunge') {
          demon.vx = (demon.targetX - demon.x) / Math.max(0.12, beh.attackSec);
          demon.vy = (demon.targetY - demon.y) / Math.max(0.12, beh.attackSec);
        }
      }
    } else if (demon.state === 'attack') {
      if (beh.attackKind === 'lunge') {
        const next = clampWorld(demon.x + demon.vx * dt, demon.y + demon.vy * dt);
        demon.x = next.x;
        demon.y = next.y;
      }
      demon.stateTimer -= dt;
      if (demon.stateTimer <= 0) {
        demon.state = 'recover';
        demon.stateTimer = beh.recoverSec;
        demon.vx = 0;
        demon.vy = 0;
      }
    } else if (demon.state === 'recover') {
      demon.stateTimer -= dt;
      if (demon.stateTimer <= 0) {
        demon.state = 'approach';
        demon.attackCooldown = beh.cooldownSec * (mode === 'hard' ? 0.82 : 1);
      }
    }
  }

  for (const child of newChildren) {
    demons.push(child);
  }
}
