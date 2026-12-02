import type * as THREE from 'three';
import type { ExplorationState } from '../../core/exploration';
import type { DemonAttribute, DemonEntity, PlayerState } from '../../core/types';

export interface HeroActor3D {
  root: THREE.Group;
  update: (
    player: PlayerState,
    cameraPos: THREE.Vector3,
    timeSec: number,
    dt: number,
    graceActive: boolean,
    faithShieldActive: boolean,
  ) => void;
  dispose: () => void;
}

export interface DemonActor3D {
  root: THREE.Group;
  attribute: DemonAttribute;
  isBoss: boolean;
  isFinalBoss: boolean;
  headHeight: number;
  setAttributeVisual: (attr: DemonAttribute) => void;
  update: (
    demon: DemonEntity,
    cameraPos: THREE.Vector3,
    timeSec: number,
    dt: number,
  ) => void;
  dispose: () => void;
}

export interface OpenWorldEnvironment3D {
  root: THREE.Group;
  configureWorld: (exploration: ExplorationState) => void;
  update: (params: {
    dt: number;
    timeSec: number;
    playerX: number;
    playerZ: number;
    sanctuaryPct: number;
    rainIntensity: number;
    lightningFlash: number;
    slowMo: boolean;
    endless: boolean;
    bossShieldActive: boolean;
    exploration: ExplorationState;
  }) => void;
  dispose: () => void;
}
