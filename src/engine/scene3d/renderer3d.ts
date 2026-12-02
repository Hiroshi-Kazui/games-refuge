import * as THREE from 'three';
import type { ExplorationState } from '../../core/exploration';
import type {
  CorruptionPool,
  DemonEntity,
  DifficultyMode,
  PlayerState,
  StageConfig,
  TelegraphZone,
} from '../../core/types';
import { ATTRIBUTE_META } from '../../data/attributes';
import type { JoystickVisualState } from '../input';
import type { AssetStore, FloatingText } from '../renderer';
import { createOpenWorldEnvironment3D } from './environment';
import { createDemonActor3D, createHeroActor3D } from './models';
import type { DemonActor3D, HeroActor3D, OpenWorldEnvironment3D } from './types3d';

export interface RenderState3D {
  width: number;
  height: number;
  stage: StageConfig;
  remainingDistanceM: number;
  sanctuaryPct: number;
  mode: DifficultyMode;
  player: PlayerState;
  demons: readonly DemonEntity[];
  telegraphs: readonly TelegraphZone[];
  pools: readonly CorruptionPool[];
  floatingTexts: readonly FloatingText[];
  exploration: ExplorationState;
  timeSec: number;
  lightningFlash: number;
  screenShake: number;
  graceActive: boolean;
  hitFlash: number;
  sanctuaryFlash: number;
  windBoostActive: boolean;
  bossShieldActive: boolean;
  faithShieldActive: boolean;
  joystick: JoystickVisualState;
  cutInRender: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    sprites: Map<string, HTMLImageElement>,
  ) => void;
}

interface TelegraphMeshEntry {
  group: THREE.Group;
  fillMesh: THREE.Mesh;
  outlineMesh: THREE.Mesh;
  materialFill: THREE.MeshBasicMaterial;
  materialOutline: THREE.MeshBasicMaterial;
  kind: TelegraphZone['kind'];
}

interface PoolMeshEntry {
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  ringMaterial: THREE.MeshBasicMaterial;
}

interface Effect3D {
  object: THREE.Object3D;
  life: number;
  maxLife: number;
  update: (progress: number, dt: number) => void;
  dispose: () => void;
}

function createCircleRingGeometry(innerR: number, outerR: number): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerR, outerR, 40);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export class GameRenderer3D {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly fxCanvas: HTMLCanvasElement;
  private readonly fxCtx: CanvasRenderingContext2D;
  private readonly environment: OpenWorldEnvironment3D;
  private readonly heroActor: HeroActor3D;

  private readonly demonActors = new Map<number, DemonActor3D>();
  private readonly telegraphMeshes = new Map<number, TelegraphMeshEntry>();
  private readonly poolMeshes = new Map<number, PoolMeshEntry>();
  private readonly effects: Effect3D[] = [];
  private readonly dashGhosts: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number }> = [];

  private readonly effectsGroup = new THREE.Group();
  private readonly telegraphsGroup = new THREE.Group();
  private readonly poolsGroup = new THREE.Group();
  private readonly actorsGroup = new THREE.Group();

  private readonly cameraPos = new THREE.Vector3(0, 9.2, 17);
  private readonly cameraLook = new THREE.Vector3(0, 2.2, -14);
  private readonly projVec = new THREE.Vector3();

  private width = 390;
  private height = 844;
  private dpr = 1;
  private ghostSpawnAccum = 0;

  constructor(webglCanvas: HTMLCanvasElement, fxCanvas: HTMLCanvasElement) {
    const fxCtx = fxCanvas.getContext('2d');
    if (!fxCtx) {
      throw new Error('2D FX overlay context unavailable');
    }
    this.fxCanvas = fxCanvas;
    this.fxCtx = fxCtx;

    this.renderer = new THREE.WebGLRenderer({
      canvas: webglCanvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.4, 340);
    this.camera.position.copy(this.cameraPos);

    this.environment = createOpenWorldEnvironment3D(this.scene);
    this.scene.add(this.environment.root);
    this.scene.add(this.poolsGroup);
    this.scene.add(this.telegraphsGroup);
    this.scene.add(this.actorsGroup);
    this.scene.add(this.effectsGroup);

    this.heroActor = createHeroActor3D();
    this.actorsGroup.add(this.heroActor.root);
  }

  public configureWorld(exploration: ExplorationState): void {
    this.environment.configureWorld(exploration);
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(320, Math.round(width));
    this.height = Math.max(480, Math.round(height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);

    const aspect = this.width / this.height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.72 ? 68 : aspect < 1.1 ? 60 : 54;
    this.camera.updateProjectionMatrix();

    this.fxCanvas.width = Math.round(this.width * this.dpr);
    this.fxCanvas.height = Math.round(this.height * this.dpr);
    this.fxCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public clearDynamicEntities(): void {
    for (const actor of this.demonActors.values()) {
      this.actorsGroup.remove(actor.root);
      actor.dispose();
    }
    this.demonActors.clear();

    for (const entry of this.telegraphMeshes.values()) {
      this.telegraphsGroup.remove(entry.group);
      this.disposeObject(entry.group);
    }
    this.telegraphMeshes.clear();

    for (const entry of this.poolMeshes.values()) {
      this.poolsGroup.remove(entry.mesh);
      this.poolsGroup.remove(entry.ring);
      entry.mesh.geometry.dispose();
      entry.ring.geometry.dispose();
      entry.material.dispose();
      entry.ringMaterial.dispose();
    }
    this.poolMeshes.clear();

    for (const fx of this.effects) {
      this.effectsGroup.remove(fx.object);
      fx.dispose();
    }
    this.effects.length = 0;

    for (const ghost of this.dashGhosts) {
      this.effectsGroup.remove(ghost.mesh);
      ghost.mesh.geometry.dispose();
      ghost.mat.dispose();
    }
    this.dashGhosts.length = 0;

    const isPortrait = this.width < this.height;
    this.cameraPos.set(0, isPortrait ? 8.2 : 6.4, isPortrait ? 14.8 : 12.2);
    this.cameraLook.set(0, 2.55, -16.5);
  }

  public spawnPurifyPillar3D(wx: number, wz: number, colorHex: string): void {
    const group = new THREE.Group();
    group.position.set(wx, 0, wz);

    const pillarGeo = new THREE.CylinderGeometry(1.6, 2.8, 42, 18, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = 21;
    group.add(pillar);

    const coreGeo = new THREE.CylinderGeometry(0.6, 1.1, 42, 12, 1, true);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.y = 21;
    group.add(core);

    const ringGeo = createCircleRingGeometry(1.1, 2.0);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.16;
    group.add(ring);

    const flashLight = new THREE.PointLight(0xfde047, 14, 28);
    flashLight.position.y = 4.5;
    group.add(flashLight);

    const sparks: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }> = [];
    const sparkGeo = new THREE.OctahedronGeometry(0.32, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 3.5 + Math.random() * 7;
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.position.set(0, 1.5 + Math.random() * 2.4, 0);
      group.add(m);
      sparks.push({ mesh: m, vx: Math.cos(a) * spd, vy: 5 + Math.random() * 8, vz: Math.sin(a) * spd });
    }

    this.effectsGroup.add(group);
    this.effects.push({
      object: group,
      life: 0.85,
      maxLife: 0.85,
      update: (p, dt) => {
        const inv = 1 - p;
        pillar.scale.set(1 + p * 0.9, 1, 1 + p * 0.9);
        pillar.rotation.y += dt * 4.5;
        pillarMat.opacity = inv * 0.9;
        core.scale.set(1 - p * 0.45, 1, 1 - p * 0.45);
        coreMat.opacity = inv * 0.95;
        ring.scale.setScalar(1 + p * 5.2);
        ringMat.opacity = inv * 0.9;
        flashLight.intensity = inv * 14;
        sparkMat.opacity = inv;
        for (const s of sparks) {
          s.mesh.position.x += s.vx * dt;
          s.mesh.position.y += s.vy * dt;
          s.mesh.position.z += s.vz * dt;
          s.mesh.rotation.x += dt * 6;
          s.mesh.rotation.y += dt * 8;
        }
      },
      dispose: () => {
        pillarGeo.dispose();
        pillarMat.dispose();
        coreGeo.dispose();
        coreMat.dispose();
        ringGeo.dispose();
        ringMat.dispose();
        sparkGeo.dispose();
        sparkMat.dispose();
      },
    });
  }

  public spawnRefugeDome3D(wx: number, wz: number): void {
    const group = new THREE.Group();
    group.position.set(wx, 0, wz);

    const domeGeo = new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    group.add(dome);

    const waveGeo = createCircleRingGeometry(0.85, 1.35);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wave = new THREE.Mesh(waveGeo, waveMat);
    wave.position.y = 0.2;
    group.add(wave);

    const light = new THREE.PointLight(0xfef08a, 18, 48);
    light.position.y = 5.5;
    group.add(light);

    this.effectsGroup.add(group);
    this.effects.push({
      object: group,
      life: 1.2,
      maxLife: 1.2,
      update: (p) => {
        const ease = 1 - Math.pow(1 - p, 3);
        const radius = 2 + ease * 32;
        dome.scale.setScalar(radius);
        domeMat.opacity = (1 - p) * 0.48;
        wave.scale.setScalar(radius * 1.15);
        waveMat.opacity = (1 - p) * 0.95;
        light.intensity = (1 - p) * 18;
      },
      dispose: () => {
        domeGeo.dispose();
        domeMat.dispose();
        waveGeo.dispose();
        waveMat.dispose();
      },
    });
  }

  public spawnAttackBurst3D(zone: TelegraphZone): void {
    const wx = zone.x;
    const wz = zone.y;
    const radiusW = Math.max(1.8, zone.radius);
    const meta = ATTRIBUTE_META[zone.attribute];
    const color = new THREE.Color(meta.color);

    const group = new THREE.Group();
    group.position.set(wx, 0, wz);
    const disposables: Array<{ dispose: () => void }> = [];

    if (zone.kind === 'thunder_strike') {
      const boltGeo = new THREE.CylinderGeometry(0.4, 1.1, 34, 8, 1, true);
      const boltMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.y = 17;
      group.add(bolt);
      disposables.push(boltGeo, boltMat);

      const shockGeo = createCircleRingGeometry(radiusW * 0.55, radiusW);
      const shockMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const shock = new THREE.Mesh(shockGeo, shockMat);
      shock.position.y = 0.16;
      group.add(shock);
      disposables.push(shockGeo, shockMat);

      this.effectsGroup.add(group);
      this.effects.push({
        object: group,
        life: 0.45,
        maxLife: 0.45,
        update: (p) => {
          boltMat.opacity = 1 - p;
          bolt.scale.set(1 - p * 0.5, 1, 1 - p * 0.5);
          shock.scale.setScalar(1 + p * 0.8);
          shockMat.opacity = (1 - p) * 0.9;
        },
        dispose: () => disposables.forEach((d) => d.dispose()),
      });
      return;
    }

    if (zone.kind === 'frost_chain') {
      const spikeGeo = new THREE.ConeGeometry(0.6, 3.8, 5);
      const spikeMat = new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.8,
        roughness: 0.18,
        transparent: true,
        opacity: 0.92,
      });
      disposables.push(spikeGeo, spikeMat);

      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const dist = radiusW * (0.42 + (i % 2) * 0.35);
        const spike = new THREE.Mesh(spikeGeo, spikeMat);
        spike.position.set(Math.cos(a) * dist, 1.5, Math.sin(a) * dist);
        spike.rotation.z = (Math.random() - 0.5) * 0.42;
        spike.rotation.x = (Math.random() - 0.5) * 0.42;
        group.add(spike);
      }

      this.effectsGroup.add(group);
      this.effects.push({
        object: group,
        life: 0.7,
        maxLife: 0.7,
        update: (p) => {
          const rise = p < 0.22 ? p / 0.22 : 1;
          group.scale.set(1, rise, 1);
          spikeMat.opacity = (1 - p) * 0.92;
        },
        dispose: () => disposables.forEach((d) => d.dispose()),
      });
      return;
    }

    const ringGeo = createCircleRingGeometry(radiusW * 0.4, radiusW);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.2;
    group.add(ring);

    const wallGeo = new THREE.CylinderGeometry(radiusW, radiusW * 0.85, 3.4, 24, 1, true);
    const wallMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.y = 1.7;
    group.add(wall);
    disposables.push(ringGeo, ringMat, wallGeo, wallMat);

    this.effectsGroup.add(group);
    this.effects.push({
      object: group,
      life: 0.5,
      maxLife: 0.5,
      update: (p) => {
        const s = 0.85 + p * 0.55;
        group.scale.set(s, 1 + p * 0.45, s);
        ringMat.opacity = (1 - p) * 0.88;
        wallMat.opacity = (1 - p) * 0.58;
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    });
  }

  public spawnJumpRipple3D(wx: number, wz: number): void {
    const group = new THREE.Group();
    group.position.set(wx, 0.12, wz);

    const ringGeo = createCircleRingGeometry(0.7, 1.15);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    this.effectsGroup.add(group);
    this.effects.push({
      object: group,
      life: 0.38,
      maxLife: 0.38,
      update: (p) => {
        ring.scale.setScalar(1 + p * 2.6);
        ringMat.opacity = (1 - p) * 0.82;
      },
      dispose: () => {
        ringGeo.dispose();
        ringMat.dispose();
      },
    });
  }

  public renderTitleAmbient(
    dt: number,
    timeSec: number,
    lightningFlash: number,
    exploration: ExplorationState,
  ): void {
    this.fxCtx.clearRect(0, 0, this.width, this.height);
    this.heroActor.root.visible = false;

    const angle = timeSec * 0.14;
    const cx = Math.cos(angle) * 28;
    const cz = Math.sin(angle) * 28;
    this.camera.position.set(cx, 11.5, cz);
    this.camera.lookAt(0, 4.2, 0);

    this.environment.update({
      dt,
      timeSec,
      playerX: 0,
      playerZ: 0,
      sanctuaryPct: 100,
      rainIntensity: 0.9,
      lightningFlash,
      slowMo: false,
      endless: false,
      bossShieldActive: false,
      exploration,
    });

    this.renderer.render(this.scene, this.camera);
  }

  public render(state: RenderState3D, assets: AssetStore, dt: number): void {
    const { stage, player, timeSec } = state;

    this.updateCamera(state, dt);

    this.heroActor.root.visible = true;
    this.heroActor.root.position.set(player.x, 0, player.y);
    this.heroActor.update(player, this.camera.position, timeSec, dt, state.graceActive, state.faithShieldActive);

    this.updateDashGhosts(player, state.graceActive, dt);
    this.syncDemons(state.demons, timeSec, dt);
    this.syncTelegraphs(state.telegraphs, timeSec);
    this.syncPools(state.pools, timeSec);
    this.updateEffects(dt);

    this.environment.update({
      dt,
      timeSec,
      playerX: player.x,
      playerZ: player.y,
      sanctuaryPct: state.sanctuaryPct,
      rainIntensity: stage.rainIntensity,
      lightningFlash: state.lightningFlash,
      slowMo: state.graceActive,
      endless: state.mode === 'endless',
      bossShieldActive: state.bossShieldActive,
      exploration: state.exploration,
    });

    this.renderer.render(this.scene, this.camera);
    this.renderOverlay2D(state, assets);
  }

  private updateDashGhosts(player: PlayerState, graceActive: boolean, dt: number): void {
    if (player.dashTimer > 0) {
      this.ghostSpawnAccum += dt;
      if (this.ghostSpawnAccum >= 0.035) {
        this.ghostSpawnAccum = 0;
        const geo = new THREE.CapsuleGeometry(0.5, 1.3, 4, 8);
        const mat = new THREE.MeshBasicMaterial({
          color: graceActive ? 0xfde047 : 0x38bdf8,
          transparent: true,
          opacity: 0.56,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(player.x, 1.35 + player.jumpHeight, player.y);
        this.effectsGroup.add(mesh);
        this.dashGhosts.push({ mesh, mat, life: 0.28 });
      }
    } else {
      this.ghostSpawnAccum = 0;
    }

    for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
      const g = this.dashGhosts[i];
      if (!g) continue;
      g.life -= dt;
      g.mat.opacity = Math.max(0, (g.life / 0.28) * 0.55);
      if (g.life <= 0) {
        this.effectsGroup.remove(g.mesh);
        g.mesh.geometry.dispose();
        g.mat.dispose();
        this.dashGhosts.splice(i, 1);
      }
    }
  }

  private syncDemons(demons: readonly DemonEntity[], timeSec: number, dt: number): void {
    const aliveIds = new Set<number>();

    for (const d of demons) {
      aliveIds.add(d.id);
      let actor = this.demonActors.get(d.id);
      const isFinalBoss = d.isBoss && !d.isMiniBoss;
      if (!actor) {
        actor = createDemonActor3D(d.attribute, d.isBoss, isFinalBoss);
        this.demonActors.set(d.id, actor);
        this.actorsGroup.add(actor.root);
      }
      if (actor.attribute !== d.attribute) {
        actor.setAttributeVisual(d.attribute);
      }
      actor.root.position.set(d.x, 0, d.y);
      actor.update(d, this.camera.position, timeSec, dt);
    }

    for (const [id, actor] of this.demonActors.entries()) {
      if (!aliveIds.has(id)) {
        this.actorsGroup.remove(actor.root);
        actor.dispose();
        this.demonActors.delete(id);
      }
    }
  }

  private syncTelegraphs(telegraphs: readonly TelegraphZone[], timeSec: number): void {
    const aliveIds = new Set<number>();

    for (const zone of telegraphs) {
      aliveIds.add(zone.id);
      const progress = Math.max(0, Math.min(1, zone.elapsed / Math.max(0.05, zone.duration)));
      const urgent = progress >= 0.62;
      const meta = ATTRIBUTE_META[zone.attribute];

      let entry = this.telegraphMeshes.get(zone.id);
      if (!entry) {
        entry = this.createTelegraphMesh(zone, meta.color);
        this.telegraphMeshes.set(zone.id, entry);
        this.telegraphsGroup.add(entry.group);
      }

      if (zone.kind === 'lunge' && zone.endX !== undefined && zone.endY !== undefined) {
        const dx = zone.endX - zone.x;
        const dz = zone.endY - zone.y;
        const len = Math.max(1, Math.hypot(dx, dz));
        const widthW = Math.max(2.2, zone.width ?? 3.6);

        entry.group.position.set(zone.x + dx * 0.5, 0.11, zone.y + dz * 0.5);
        entry.group.rotation.y = Math.atan2(dx, dz);
        entry.outlineMesh.scale.set(widthW, 1, len);
        entry.fillMesh.scale.set(widthW * (0.4 + progress * 0.6), 1, len * progress);
      } else {
        const r = Math.max(1.8, zone.radius);
        const pulse = 1 + Math.sin(timeSec * 18) * (urgent ? 0.045 : 0.015);
        entry.group.position.set(zone.x, 0.12, zone.y);
        entry.outlineMesh.scale.setScalar(r * pulse);
        entry.fillMesh.scale.setScalar(Math.max(0.1, r * progress));
      }

      entry.materialOutline.color.set(urgent ? '#fde047' : meta.color);
      entry.materialFill.color.set(urgent ? '#ef4444' : meta.glowColor);
      entry.materialFill.opacity = urgent ? 0.56 : 0.3;
      entry.materialOutline.opacity = urgent ? 0.96 : 0.76;
    }

    for (const [id, entry] of this.telegraphMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.telegraphsGroup.remove(entry.group);
        this.disposeObject(entry.group);
        this.telegraphMeshes.delete(id);
      }
    }
  }

  private createTelegraphMesh(zone: TelegraphZone, colorHex: string): TelegraphMeshEntry {
    const group = new THREE.Group();
    const materialOutline = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const materialFill = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    let outlineMesh: THREE.Mesh;
    let fillMesh: THREE.Mesh;

    if (zone.kind === 'lunge') {
      const p1 = new THREE.PlaneGeometry(1, 1);
      p1.rotateX(-Math.PI / 2);
      const p2 = new THREE.PlaneGeometry(1, 1);
      p2.rotateX(-Math.PI / 2);
      outlineMesh = new THREE.Mesh(p1, materialOutline);
      fillMesh = new THREE.Mesh(p2, materialFill);
      fillMesh.position.y = 0.02;
    } else {
      const ringGeo = createCircleRingGeometry(0.84, 1);
      const discGeo = new THREE.CircleGeometry(1, 32);
      discGeo.rotateX(-Math.PI / 2);
      outlineMesh = new THREE.Mesh(ringGeo, materialOutline);
      fillMesh = new THREE.Mesh(discGeo, materialFill);
      fillMesh.position.y = 0.02;
    }

    group.add(outlineMesh);
    group.add(fillMesh);
    return { group, fillMesh, outlineMesh, materialFill, materialOutline, kind: zone.kind };
  }

  private syncPools(pools: readonly CorruptionPool[], timeSec: number): void {
    const aliveIds = new Set<number>();

    for (const pool of pools) {
      aliveIds.add(pool.id);
      const meta = ATTRIBUTE_META[pool.attribute];
      let entry = this.poolMeshes.get(pool.id);
      if (!entry) {
        const discGeo = new THREE.CircleGeometry(1, 24);
        discGeo.rotateX(-Math.PI / 2);
        const material = new THREE.MeshBasicMaterial({
          color: 0x0a0414,
          transparent: true,
          opacity: 0.74,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(discGeo, material);

        const ringGeo = createCircleRingGeometry(0.76, 1);
        const ringMaterial = new THREE.MeshBasicMaterial({
          color: new THREE.Color(meta.color),
          transparent: true,
          opacity: 0.56,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMaterial);

        this.poolsGroup.add(mesh);
        this.poolsGroup.add(ring);
        entry = { mesh, ring, material, ringMaterial };
        this.poolMeshes.set(pool.id, entry);
      }

      const r = pool.radius * (0.95 + Math.sin(timeSec * 3.5 + pool.id) * 0.05);
      const fade = Math.min(1, pool.life / 1.4, (pool.maxLife - pool.life) / 0.35 + 0.15);

      entry.mesh.position.set(pool.x, 0.06, pool.y);
      entry.mesh.scale.setScalar(r);
      entry.material.opacity = fade * 0.74;

      entry.ring.position.set(pool.x, 0.07, pool.y);
      entry.ring.scale.setScalar(r);
      entry.ring.rotation.y = timeSec * 0.8;
      entry.ringMaterial.opacity = fade * 0.52;
    }

    for (const [id, entry] of this.poolMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.poolsGroup.remove(entry.mesh);
        this.poolsGroup.remove(entry.ring);
        entry.mesh.geometry.dispose();
        entry.ring.geometry.dispose();
        entry.material.dispose();
        entry.ringMaterial.dispose();
        this.poolMeshes.delete(id);
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      if (!fx) continue;
      fx.life -= dt;
      const p = Math.min(1, Math.max(0, 1 - fx.life / fx.maxLife));
      fx.update(p, dt);
      if (fx.life <= 0) {
        this.effectsGroup.remove(fx.object);
        fx.dispose();
        this.effects.splice(i, 1);
      }
    }
  }

  private updateCamera(state: RenderState3D, dt: number): void {
    const isPortrait = this.width < this.height;
    const baseHeight = isPortrait ? 8.2 : 6.4;
    const baseBack = isPortrait ? 14.8 : 12.2;
    const zoom = state.graceActive ? 0.78 : state.windBoostActive ? 1.07 : 1;

    const { player } = state;
    const fwdX = Math.sin(player.yaw);
    const fwdZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw);
    const rightZ = Math.sin(player.yaw);
    const graceSide = state.graceActive ? 1.6 : 0;

    const targetX = player.x - fwdX * baseBack * zoom + rightX * graceSide;
    const targetY = baseHeight * zoom + player.jumpHeight * 0.26;
    const targetZ = player.y - fwdZ * baseBack * zoom + rightZ * graceSide;

    const posLerp = Math.min(1, dt * 8.2);
    this.cameraPos.x += (targetX - this.cameraPos.x) * posLerp;
    this.cameraPos.y += (targetY - this.cameraPos.y) * posLerp;
    this.cameraPos.z += (targetZ - this.cameraPos.z) * posLerp;

    const lookX = player.x + fwdX * 16.5;
    const lookY = (state.graceActive ? 2.8 : 2.55) + player.jumpHeight * 0.42;
    const lookZ = player.y + fwdZ * 16.5;

    const lookLerp = Math.min(1, dt * 10.5);
    this.cameraLook.x += (lookX - this.cameraLook.x) * lookLerp;
    this.cameraLook.y += (lookY - this.cameraLook.y) * lookLerp;
    this.cameraLook.z += (lookZ - this.cameraLook.z) * lookLerp;

    let shakeX = 0;
    let shakeY = 0;
    if (state.screenShake > 0.3) {
      shakeX = (Math.random() - 0.5) * state.screenShake * 0.085;
      shakeY = (Math.random() - 0.5) * state.screenShake * 0.085;
    }

    this.camera.position.set(this.cameraPos.x + shakeX, this.cameraPos.y + shakeY, this.cameraPos.z);
    this.camera.lookAt(this.cameraLook);
  }

  private projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number; visible: boolean } {
    this.projVec.set(wx, wy, wz).project(this.camera);
    const visible = this.projVec.z >= -1 && this.projVec.z <= 1;
    return {
      x: (this.projVec.x * 0.5 + 0.5) * this.width,
      y: (-this.projVec.y * 0.5 + 0.5) * this.height,
      visible,
    };
  }

  private renderOverlay2D(state: RenderState3D, assets: AssetStore): void {
    const ctx = this.fxCtx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (state.graceActive || state.windBoostActive) {
      this.drawSpeedLines2D(ctx, state.timeSec, state.graceActive);
    }

    if (state.sanctuaryFlash > 0.01) {
      const heroScr = this.projectToScreen(state.player.x, 1.8, state.player.y);
      const grad = ctx.createRadialGradient(
        heroScr.x,
        heroScr.y,
        12,
        heroScr.x,
        heroScr.y,
        Math.max(this.width, this.height) * 0.72,
      );
      grad.addColorStop(0, `rgba(254, 240, 138, ${state.sanctuaryFlash * 0.62})`);
      grad.addColorStop(0.55, `rgba(250, 204, 21, ${state.sanctuaryFlash * 0.22})`);
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (state.hitFlash > 0.01) {
      ctx.fillStyle = `rgba(220, 38, 38, ${state.hitFlash * 0.36})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    for (const clue of state.exploration.clues) {
      if (clue.discovered) continue;
      const dist = Math.hypot(clue.x - state.player.x, clue.z - state.player.y);
      if (dist > 68) continue;
      const scr = this.projectToScreen(clue.x, 4.9, clue.z);
      if (!scr.visible) continue;
      if (scr.x < 10 || scr.x > this.width - 10 || scr.y < 60 || scr.y > this.height - 190) continue;
      this.drawClueMarker2D(ctx, scr.x, scr.y, clue.kind.startsWith('scripture_') ? '📖 聖句の道標' : '🔍 手がかり', clue.kind.startsWith('scripture_'));
    }

    const landmarkLabels: Array<{ x: number; y: number; z: number; text: string; gold: boolean }> = [
      {
        x: state.exploration.wideRoadGate.x,
        y: 13.6,
        z: state.exploration.wideRoadGate.z,
        text: state.exploration.wideRoadGate.triggered ? '⚠ 広い道（罠）' : '✨ 広い道（人だかり）',
        gold: false,
      },
      {
        x: state.exploration.narrowRoadGate.x,
        y: 8.8,
        z: state.exploration.narrowRoadGate.z,
        text: state.exploration.narrowRoadGate.triggered ? '✦ 狭い門（安全路）' : '🚪 狭い門',
        gold: true,
      },
    ];
    for (const sh of state.exploration.faithShields) {
      if (!sh.collected) {
        landmarkLabels.push({ x: sh.x, y: 4.5, z: sh.z, text: '🛡 信仰の大盾', gold: true });
      }
    }
    if (!state.exploration.restOasis.used) {
      landmarkLabels.push({
        x: state.exploration.restOasis.x,
        y: 3.4,
        z: state.exploration.restOasis.z,
        text: '💧 安らぎの水辺',
        gold: false,
      });
    }
    for (const lm of landmarkLabels) {
      if (Math.hypot(lm.x - state.player.x, lm.z - state.player.y) > 74) continue;
      const scr = this.projectToScreen(lm.x, lm.y, lm.z);
      if (!scr.visible) continue;
      if (scr.x < 12 || scr.x > this.width - 12 || scr.y < 58 || scr.y > this.height - 190) continue;
      this.drawClueMarker2D(ctx, scr.x, scr.y, lm.text, lm.gold);
    }

    for (const demon of state.demons) {
      if (demon.state === 'purifying') continue;
      const actor = this.demonActors.get(demon.id);
      if (!actor) continue;
      const scr = this.projectToScreen(actor.root.position.x, actor.headHeight, actor.root.position.z);
      if (!scr.visible) continue;
      if (scr.x < -40 || scr.x > this.width + 40 || scr.y < 52 || scr.y > this.height - 175) continue;
      this.drawDemonBadge2D(ctx, scr.x, scr.y, demon);
    }

    for (const ft of state.floatingTexts) {
      const scr = this.projectToScreen(ft.x, 3.4, ft.y);
      if (!scr.visible) continue;
      const ratio = Math.max(0, ft.life / Math.max(0.01, ft.maxLife));
      const yOffset = (1 - ratio) * 48;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.45);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${Math.round(18 * ft.scale)}px "Yu Gothic UI", sans-serif`;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
      ctx.strokeText(ft.text, scr.x, scr.y - yOffset);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, scr.x, scr.y - yOffset);
      ctx.restore();
    }

    this.drawMiniMap2D(ctx, state);
    this.drawJoystick2D(ctx, state.joystick);
    state.cutInRender(ctx, this.width, this.height, assets.sprites);
  }

  private drawClueMarker2D(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    label: string,
    isScripture: boolean,
  ): void {
    ctx.save();
    ctx.font = '800 11px "Yu Gothic UI", sans-serif';
    const tw = ctx.measureText(label).width;
    const bw = tw + 16;
    const bh = 22;
    ctx.fillStyle = isScripture ? 'rgba(66, 44, 8, 0.9)' : 'rgba(8, 34, 58, 0.9)';
    ctx.strokeStyle = isScripture ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, y, bw, bh, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isScripture ? '#fef08a' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + bh / 2 + 0.5);
    ctx.restore();
  }

  private drawMiniMap2D(ctx: CanvasRenderingContext2D, state: RenderState3D): void {
    const r = this.width < 520 ? 38 : 48;
    const cx = 14 + r;
    const cy = (this.width < 520 ? 64 : 74) + r;
    const rangeM = 95;
    const { exploration, player } = state;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7, 11, 22, 0.84)';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = 'rgba(254, 240, 138, 0.09)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-player.yaw);

    if (state.mode !== 'endless' && exploration.sectorRevealed) {
      const ang = Math.atan2(exploration.shelterPos.y - player.y, exploration.shelterPos.x - player.x);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, ang - 0.45, ang + 0.45);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
    for (const blk of exploration.blocks) {
      const bx = ((blk.minX - player.x) / rangeM) * r;
      const bz = ((blk.minZ - player.y) / rangeM) * r;
      const bw = ((blk.maxX - blk.minX) / rangeM) * r;
      const bd = ((blk.maxZ - blk.minZ) / rangeM) * r;
      ctx.fillRect(bx, bz, bw, bd);
    }

    for (const clue of exploration.clues) {
      if (clue.discovered) continue;
      const rx = ((clue.x - player.x) / rangeM) * (r - 5);
      const ry = ((clue.z - player.y) / rangeM) * (r - 5);
      const dist = Math.hypot(rx, ry);
      const scale = dist > r - 5 ? (r - 5) / dist : 1;
      ctx.fillStyle = clue.kind.startsWith('scripture_') ? '#facc15' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(rx * scale, ry * scale, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.mode !== 'endless' && (exploration.exactShelterRevealed || state.remainingDistanceM <= 48)) {
      const dx = exploration.shelterPos.x - player.x;
      const dz = exploration.shelterPos.y - player.y;
      const dist = Math.hypot(dx, dz) || 1;
      const clamped = Math.min(r - 6, (dist / rangeM) * (r - 6));
      const sx = (dx / dist) * clamped;
      const sy = (dz / dist) * clamped;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    for (const d of state.demons) {
      if (d.state === 'purifying') continue;
      const rx = ((d.x - player.x) / rangeM) * (r - 5);
      const ry = ((d.y - player.y) / rangeM) * (r - 5);
      const dist = Math.hypot(rx, ry);
      const scale = dist > r - 5 ? (r - 5) / dist : 1;
      ctx.fillStyle = ATTRIBUTE_META[d.attribute].color;
      ctx.beginPath();
      ctx.arc(rx * scale, ry * scale, d.isBoss ? 4.4 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5.5);
    ctx.lineTo(cx + 4.2, cy + 4);
    ctx.lineTo(cx, cy + 1.8);
    ctx.lineTo(cx - 4.2, cy + 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.56)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const northX = cx - Math.sin(player.yaw) * (r - 9);
    const northY = cy - Math.cos(player.yaw) * (r - 9);
    ctx.font = '800 9px "Yu Gothic UI", sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', northX, northY);
    ctx.restore();
  }

  private drawDemonBadge2D(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    demon: DemonEntity,
  ): void {
    const meta = ATTRIBUTE_META[demon.attribute];
    const label = demon.isBoss ? `${meta.symbol} ${meta.shortLabel}（BOSS）` : `${meta.symbol} ${meta.shortLabel}`;

    ctx.save();
    ctx.font = '900 13px "Yu Gothic UI", sans-serif';
    const tw = ctx.measureText(label).width;
    const bw = tw + 18;
    const bh = 24;
    const bx = Math.max(12 + bw / 2, Math.min(this.width - 12 - bw / 2, x));
    const by = Math.max(58, Math.min(this.height - 175, y));

    if (!demon.isBoss) {
      const splitRatio = demon.splitTimer / Math.max(1, demon.splitInterval);
      if (splitRatio > 0.55) {
        const barW = bw * Math.min(1, splitRatio);
        ctx.fillStyle = splitRatio > 0.82 ? '#ef4444' : meta.glowColor;
        ctx.fillRect(bx - bw / 2, by + bh + 2, barW, 3.5);
      }
    }

    ctx.fillStyle = 'rgba(6, 9, 20, 0.9)';
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx - bw / 2, by, bw, bh, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx, by + bh / 2 + 0.5);
    ctx.restore();
  }

  private drawSpeedLines2D(ctx: CanvasRenderingContext2D, timeSec: number, isGrace: boolean): void {
    const cx = this.width * 0.5;
    const cy = this.height * 0.42;
    ctx.save();
    if (isGrace) {
      const grad = ctx.createRadialGradient(
        cx,
        cy,
        Math.min(this.width, this.height) * 0.24,
        cx,
        cy,
        Math.max(this.width, this.height) * 0.78,
      );
      grad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      grad.addColorStop(1, 'rgba(30, 58, 138, 0.34)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.strokeStyle = isGrace ? 'rgba(254, 240, 138, 0.28)' : 'rgba(186, 230, 253, 0.2)';
    ctx.lineWidth = 2;
    const outer = Math.hypot(this.width, this.height) * 0.68;
    const inner = Math.min(this.width, this.height) * 0.38;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + timeSec * (isGrace ? 0.5 : 1.4);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawJoystick2D(ctx: CanvasRenderingContext2D, joy: JoystickVisualState): void {
    if (!joy.active) return;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(254, 240, 138, 0.8)';
    ctx.beginPath();
    ctx.arc(joy.knobX, joy.knobY, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private disposeObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.clearDynamicEntities();
    this.heroActor.dispose();
    this.environment.dispose();
    this.renderer.dispose();
  }
}
