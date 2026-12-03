import { shouldDeliverBlessing } from '../core/blessing';
import { computeRunSummary, resolveScriptureCast } from '../core/combat';
import {
  JUMP_DODGE_HEIGHT,
  JUMP_GRAVITY_MPS2,
  JUMP_GROUND_CLEAR_HEIGHT,
  stepPlayerLocomotion,
  yawToForward,
} from '../core/controls';
import {
  createDeckState,
  deliverBlessingCard,
  ensureHandMatchesActive,
  playCardFromHand,
  rerollHand,
  resetRerollCooldown,
  tickDeckCooldown,
} from '../core/deck';
import {
  applyScriptureGuidanceHint,
  checkBiblicalLandmarks,
  checkClueDiscovery,
  createExplorationState,
  distanceToPoint,
  resolveBlockCollision,
  type ExplorationState,
} from '../core/exploration';
import {
  clampSanctuary,
  computeSanctuaryDelta,
  isSanctuaryCollapsed,
} from '../core/sanctuary';
import { loadProgress, recordRunResult, recordUnlockedScriptures } from '../core/storage';
import type {
  BlessingPayload,
  CorruptionPool,
  DeckState,
  DemonAttribute,
  DemonEntity,
  DifficultyMode,
  GamePhase,
  PlayerState,
  PlayStats,
  SavedProgress,
  Scripture,
  StageConfig,
  TelegraphZone,
} from '../core/types';
import { ATTRIBUTE_META } from '../data/attributes';
import { getRefugeScriptures, SCRIPTURE_BY_ID } from '../data/scriptures';
import { getStageById, TOTAL_DISTANCE_M } from '../data/stages';
import { HudController } from '../ui/hud';
import { ScreenController } from '../ui/screens';
import { SoundEngine } from './audio';
import { CutInController } from './cutin';
import {
  advanceBossPhase,
  createBossDemon,
  createDemon,
  isPointInTelegraph,
  spawnSplitChild,
  updateDemonsAndTelegraphs,
} from './enemyAI';
import { InputManager } from './input';
import type { AssetStore, FloatingText } from './renderer';
import { GameRenderer3D } from './scene3d/renderer3d';

const DASH_DURATION_SEC = 0.25;
const DASH_INVULN_SEC = 0.36;
const DASH_COOLDOWN_SEC = 0.8;
const GRACE_DURATION_SEC = 2.25;
const GRACE_TIME_SCALE = 0.25;
const BASE_RUN_SPEED_MPS = 14.2;
const DASH_SPEED_MPS = 34.5;
const SHELTER_ENTER_RADIUS = 11.5;
const BOSS_TRIGGER_DIST_M = 46;
const EVASION_BREAK_DODGES_REQUIRED = 3;

export class GameEngine {
  private readonly webglCanvas: HTMLCanvasElement;
  private readonly assets: AssetStore;
  private readonly renderer3d: GameRenderer3D;
  private readonly sound = new SoundEngine();
  private readonly cutIn = new CutInController();
  private readonly input: InputManager;
  private readonly hud: HudController;
  private readonly screens: ScreenController;

  private readonly blessing: BlessingPayload | null;
  private progress: SavedProgress;
  private phase: GamePhase = 'title';
  private paused = false;
  private mode: DifficultyMode = 'normal';

  private viewWidth = 390;
  private viewHeight = 844;

  private exploration: ExplorationState = createExplorationState();
  private stage: StageConfig = getStageById(1);
  private remainingDistanceM = 130;
  private initialShelterDistM = 130;
  private sanctuaryPct = 100;
  private player: PlayerState = this.createInitialPlayer();
  private deck: DeckState = createDeckState(['fear', 'temptation'], 'normal');

  private demons: DemonEntity[] = [];
  private telegraphs: TelegraphZone[] = [];
  private pools: CorruptionPool[] = [];
  private floatingTexts: FloatingText[] = [];

  private finalBossSpawned = false;
  private bossShieldBroken = false;
  private bossPerfectDodges = 0;
  private faithShieldActive = false;

  private nextDemonId = 1;
  private nextTelegraphId = 1;
  private nextPoolId = 1;

  private spawnTimer = 1.0;
  private timeSec = 0;
  private lightningTimer = 5;
  private lightningFlash = 0;
  private screenShake = 0;
  private hitFlash = 0;
  private sanctuaryFlash = 0;
  private windBoostTimer = 0;
  private hitStopTimer = 0;
  private scriptureFreezeTimer = 0;
  private rafId = 0;
  private lastFrameMs = 0;
  private stats: PlayStats = this.createInitialStats('normal');
  private unlockedThisRun = new Set<string>();
  private refugeScriptureIndex = 0;

  constructor(
    webglCanvas: HTMLCanvasElement,
    fxCanvas: HTMLCanvasElement,
    assets: AssetStore,
    blessing: BlessingPayload | null,
  ) {
    this.webglCanvas = webglCanvas;
    this.assets = assets;
    this.blessing = blessing;
    this.progress = loadProgress();
    this.renderer3d = new GameRenderer3D(webglCanvas, fxCanvas);
    this.renderer3d.configureWorld(this.exploration);

    this.hud = new HudController({
      onSelectCard: (index) => this.handleCastHandCard(index),
      onReroll: () => this.handleReroll(),
      onJump: () => this.handleManualJump(),
      onDodge: () => this.handleManualDodge(),
      onRefugeBurst: () => this.handleRefugeBurst(),
      onToggleMute: () => this.handleToggleMute(),
      onPause: () => this.togglePause(),
    });

    this.screens = new ScreenController({
      onStartGame: (mode) => this.startNewRun(mode, true),
      onSkipPrologue: () => this.enterPlayingPhase(),
      onEndingComplete: () => this.finishVictoryResult(),
      onReplay: () => this.startNewRun(this.mode, false),
      onBackToTitle: () => this.returnToTitle(),
      onResume: () => this.setPaused(false),
      onRestart: () => {
        this.setPaused(false);
        this.startNewRun(this.mode, false);
      },
      onToggleMute: () => this.handleToggleMute(),
    });

    this.input = new InputManager(this.webglCanvas, {
      onSelectCard: (index) => {
        if (this.phase === 'playing' && !this.paused) {
          this.handleCastHandCard(index);
        }
      },
      onReroll: () => {
        if (this.phase === 'playing' && !this.paused) {
          this.handleReroll();
        }
      },
      onRefugeBurst: () => {
        if (this.phase === 'playing' && !this.paused) {
          this.handleRefugeBurst();
        }
      },
      onTogglePause: () => {
        if (this.phase === 'playing') {
          this.togglePause();
        }
      },
    });

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
  }

  public start(): void {
    this.returnToTitle();
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    this.input.destroy();
    this.sound.stopBgm();
    this.renderer3d.dispose();
  }

  private readonly handleResize = (): void => {
    const rect = this.webglCanvas.getBoundingClientRect();
    this.viewWidth = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.viewHeight = Math.max(480, Math.round(rect.height || window.innerHeight));
    this.renderer3d.resize(this.viewWidth, this.viewHeight);
  };

  private createInitialPlayer(): PlayerState {
    const maxHp = this.mode === 'hard' ? 4 : 5;
    return {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      yaw: 0,
      turnRate: 0,
      jumpHeight: 0,
      jumpVel: 0,
      landingBounce: 0,
      facingX: 0,
      facingY: -1,
      radius: 1.2,
      hp: maxHp,
      maxHp,
      invulnTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 0,
      dashDirY: -1,
      graceTimer: 0,
      slowedTimer: 0,
      faithGauge: 0,
      afterimages: [],
    };
  }

  private createInitialStats(mode: DifficultyMode): PlayStats {
    return {
      mode,
      elapsedSec: 0,
      demonsPurified: 0,
      perfectDodges: 0,
      correctScriptures: 0,
      wrongScriptures: 0,
      maxCombo: 0,
      currentCombo: 0,
      minSanctuaryPct: 100,
      scriptureUseCounts: {},
      refugeBurstsUsed: 0,
      damageTaken: 0,
      distanceCoveredM: 0,
    };
  }

  private returnToTitle(): void {
    this.phase = 'title';
    this.paused = false;
    this.scriptureFreezeTimer = 0;
    this.renderer3d.clearDynamicEntities();
    this.sound.setSlowMotion(false);
    this.sound.setDangerLevel(0);
    this.sound.setRainIntensity(0);
    this.sound.stopBgm();
    this.hud.setVisible(false);
    this.screens.setPaused(false);
    this.progress = loadProgress();
    this.screens.showTitle(this.progress, this.blessing);
  }

  private startNewRun(mode: DifficultyMode, withPrologue: boolean): void {
    this.sound.unlock();
    this.screens.primeEndingVideo();

    this.mode = mode;
    this.paused = false;
    this.exploration = createExplorationState();
    this.renderer3d.configureWorld(this.exploration);

    this.stage = mode === 'endless' ? getStageById(3) : getStageById(1);
    this.initialShelterDistM = distanceToPoint(0, 0, this.exploration.shelterPos);
    this.remainingDistanceM = this.initialShelterDistM;
    this.sanctuaryPct = 100;
    this.player = this.createInitialPlayer();
    this.demons = [];
    this.telegraphs = [];
    this.pools = [];
    this.floatingTexts = [];
    this.renderer3d.clearDynamicEntities();
    this.finalBossSpawned = false;
    this.bossShieldBroken = false;
    this.bossPerfectDodges = 0;
    this.faithShieldActive = false;
    this.unlockedThisRun.clear();
    this.stats = this.createInitialStats(mode);
    this.cutIn.clear();
    this.input.reset();
    this.spawnTimer = 1.2;
    this.screenShake = 0;
    this.hitFlash = 0;
    this.sanctuaryFlash = 0;
    this.windBoostTimer = 0;
    this.hitStopTimer = 0;
    this.scriptureFreezeTimer = 0;

    const blessingScripture = this.blessing ? SCRIPTURE_BY_ID[this.blessing.scriptureId] ?? null : null;
    this.deck = createDeckState(this.stage.allowedAttributes, mode, blessingScripture);

    this.screens.setPaused(false);
    this.hud.setVisible(false);

    if (withPrologue && mode !== 'endless') {
      this.phase = 'prologue';
      this.sound.setRainIntensity(0);
      this.sound.startBgm('title');
      this.screens.playPrologue(() => {
        if (this.phase === 'prologue') {
          this.enterPlayingPhase();
        }
      });
    } else {
      this.enterPlayingPhase();
    }
  }

  private enterPlayingPhase(): void {
    this.phase = 'playing';
    this.screens.hideAll();
    this.hud.setVisible(true);
    this.sound.setRainIntensity(this.stage.rainIntensity);
    this.sound.startBgm(this.stage.id === 1 ? 'stage1' : this.stage.id === 2 ? 'stage2' : 'stage3');

    const a1: DemonAttribute = this.stage.allowedAttributes[0] ?? 'fear';
    const a2: DemonAttribute = this.stage.allowedAttributes[1] ?? a1;
    this.spawnDemon(a1, { x: -9, y: -18 });
    this.spawnDemon(a2, { x: 10, y: -22 });
    this.syncHandToActiveDemons();

    if (this.mode === 'normal') {
      this.hud.showToast('【←/→】向き変更 【↑】前進 【↓】ジャンプ 【SPACE】回避 で手がかりと避難所を探せ！', 5600);
    } else if (this.mode === 'hard') {
      this.hud.showToast('【←/→】向き変更 【↑】前進 【↓】ジャンプ — 聖句の言葉を見極めて避難所へ！', 5000);
    } else {
      this.hud.showToast('エンドレス嵐：【←/→】旋回 【↑】前進 【↓】ジャンプで限界まで生き延びろ！', 4400);
    }

    this.syncHud();
  }

  private handleToggleMute(): boolean {
    this.sound.unlock();
    const muted = this.sound.toggleMute();
    this.screens.syncMuteState(muted);
    this.syncHud();
    return muted;
  }

  private togglePause(): void {
    this.setPaused(!this.paused);
  }

  private setPaused(next: boolean): void {
    if (this.phase !== 'playing') return;
    this.paused = next;
    this.screens.setPaused(next);
    this.sound.setRainIntensity(next ? 0 : this.stage.rainIntensity);
    if (next) this.input.reset();
  }

  private handleManualDodge(): void {
    if (this.phase !== 'playing' || this.paused) return;
    this.sound.unlock();
    this.input.triggerManualDodge();
  }

  private handleManualJump(): void {
    if (this.phase !== 'playing' || this.paused) return;
    this.sound.unlock();
    this.input.triggerManualJump();
  }

  private handleReroll(): void {
    if (this.phase !== 'playing' || this.paused) return;
    this.sound.unlock();
    const activeAttrs = this.getActiveDemonAttributes();
    const result = rerollHand(this.deck, this.stage.allowedAttributes, activeAttrs);
    this.deck = result.deck;
    if (result.rerolled) {
      this.sound.playReroll();
      this.addFloatingText(this.player.x, this.player.y, '祈り：聖句を引き直した', '#fef08a', 0.95);
      this.syncHud();
    }
  }

  private handleRefugeBurst(): void {
    if (this.phase !== 'playing' || this.paused || this.scriptureFreezeTimer > 0.35 || this.player.faithGauge < 100) return;
    this.sound.unlock();
    this.screens.primeEndingVideo();

    const refuges = getRefugeScriptures();
    const scripture = refuges[this.refugeScriptureIndex % refuges.length];
    if (!scripture) return;
    this.refugeScriptureIndex++;
    this.player.faithGauge = 0;
    this.stats.refugeBurstsUsed++;
    this.applyScriptureResolution(scripture);
  }

  private handleCastHandCard(handIndex: 0 | 1 | 2): void {
    if (this.phase !== 'playing' || this.paused || this.scriptureFreezeTimer > 0.35) return;
    this.sound.unlock();
    this.screens.primeEndingVideo();

    const activeAttrs = this.getActiveDemonAttributes();
    const result = playCardFromHand(this.deck, handIndex, this.stage.allowedAttributes, activeAttrs);
    this.deck = result.deck;
    if (!result.played) return;
    this.applyScriptureResolution(result.played);
    this.syncHandToActiveDemons();
    this.syncHud();
  }

  private applyScriptureResolution(scripture: Scripture): void {
    const isGrace = this.player.graceTimer > 0;
    const res = resolveScriptureCast(
      scripture,
      this.demons,
      isGrace,
      this.stats.currentCombo,
      this.mode,
    );

    this.unlockedThisRun.add(scripture.id);

    if (res.matched) {
      this.stats.correctScriptures++;
      this.stats.currentCombo++;
      this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.currentCombo);
      this.stats.scriptureUseCounts[scripture.id] = (this.stats.scriptureUseCounts[scripture.id] ?? 0) + 1;

      if (scripture.attribute === 'refuge') {
        this.sound.playRefugeBurst();
        this.hud.showScriptureSpotlight(scripture, {
          outcome: 'refuge',
          accentColor: '#facc15',
          attrLabel: '✦ エホバの避難所',
          durationMs: 2050,
        });
        this.scriptureFreezeTimer = 1.9;
        this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.65);
        this.renderer3d.spawnRefugeDome3D(this.player.x, this.player.y);
        this.sanctuaryFlash = 1.0;
        this.windBoostTimer = Math.max(this.windBoostTimer, 5.5);
        this.screenShake = 15;
        this.hitStopTimer = 0;
        this.pools = [];
        this.telegraphs = [];
      } else {
        const meta = ATTRIBUTE_META[scripture.attribute];
        this.sound.playScriptureBreak(this.stats.currentCombo, res.isCritical);
        this.hud.showScriptureSpotlight(scripture, {
          outcome: res.isCritical ? 'critical' : 'break',
          accentColor: meta.color,
          attrLabel: `${meta.symbol} ${meta.nameJa}`,
          durationMs: 1700,
        });
        this.scriptureFreezeTimer = 1.55;
        this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.55);
        this.sanctuaryFlash = Math.max(this.sanctuaryFlash, res.isCritical ? 0.65 : 0.42);
        this.windBoostTimer = Math.max(this.windBoostTimer, res.isCritical ? 4.8 : 3.4);
        this.screenShake = Math.max(this.screenShake, res.isCritical ? 11 : 7);
        this.hitStopTimer = 0;
      }

      if (isGrace) {
        this.player.graceTimer = Math.min(this.player.graceTimer, 0.35);
      }

      const guidanceMsg = applyScriptureGuidanceHint(this.exploration, scripture.id);
      if (guidanceMsg && this.mode !== 'endless') {
        this.hud.showToast(guidanceMsg, 4400);
      }

      for (const id of res.purifiedDemonIds) {
        const demon = this.demons.find((d) => d.id === id);
        if (!demon) continue;
        demon.state = 'purifying';
        demon.purifyProgress = 0;
        this.stats.demonsPurified++;
        this.telegraphs = this.telegraphs.filter((t) => t.sourceDemonId !== id);
        this.renderer3d.spawnPurifyPillar3D(demon.x, demon.y, ATTRIBUTE_META[demon.attribute].glowColor);
      }

      let bossDefeated: DemonEntity | null = null;
      for (const bossId of res.bossDamagedIds) {
        const boss = this.demons.find((d) => d.id === bossId);
        if (!boss) continue;
        boss.hp = Math.max(0, boss.hp - res.bossDamage);
        boss.hitFlash = 1;
        this.renderer3d.spawnPurifyPillar3D(boss.x, boss.y, '#fde047');

        if (boss.hp <= 0) {
          boss.state = 'purifying';
          boss.purifyProgress = 0;
          this.stats.demonsPurified++;
          this.telegraphs = this.telegraphs.filter((t) => t.sourceDemonId !== boss.id);
          bossDefeated = boss;
        } else {
          const nextAttr = advanceBossPhase(boss);
          const nextMeta = ATTRIBUTE_META[nextAttr];
          this.addFloatingText(boss.x, boss.y, `属性変化：${nextMeta.nameJa}!`, nextMeta.glowColor, 1.2);
        }
      }

      this.sanctuaryPct = clampSanctuary(this.sanctuaryPct + res.sanctuaryRestorePct);
      this.player.faithGauge = Math.min(100, this.player.faithGauge + res.faithGain);

      const label = res.isCritical
        ? `⚡ ${scripture.reference} CRITICAL浄化！`
        : `✦ ${scripture.reference} 浄化！`;
      this.addFloatingText(this.player.x, this.player.y, label, '#fef08a', res.isCritical ? 1.22 : 1.05);

      if (bossDefeated) {
        this.handleBossDefeated(bossDefeated);
      }
    } else {
      this.stats.wrongScriptures++;
      this.stats.currentCombo = 0;
      this.sound.playWrongScripture();
      const wrongAttrLabel =
        scripture.attribute === 'refuge'
          ? '✦ 励まし'
          : `${ATTRIBUTE_META[scripture.attribute].symbol} ${ATTRIBUTE_META[scripture.attribute].nameJa}`;
      this.hud.showScriptureSpotlight(scripture, {
        outcome: 'wrong',
        accentColor: '#ef4444',
        attrLabel: wrongAttrLabel,
        durationMs: 1600,
      });
      this.scriptureFreezeTimer = 1.45;
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.55);
      this.screenShake = Math.max(this.screenShake, 9);
      this.hitFlash = Math.max(this.hitFlash, 0.35);
      this.sanctuaryPct = clampSanctuary(this.sanctuaryPct - res.sanctuaryPenaltyPct);

      for (const srcId of res.splitSourceIds) {
        const parent = this.demons.find((d) => d.id === srcId && d.state !== 'purifying');
        if (!parent || this.demons.length >= this.stage.maxConcurrentDemons + 4) continue;
        const child = spawnSplitChild(this.nextDemonId++, parent, this.mode);
        this.demons.push(child);
      }

      this.addFloatingText(this.player.x, this.player.y, '合わない聖句… 闇が増殖！', '#f87171', 1.08);
      this.checkCollapseOrDeath();
    }
  }

  private handleBossDefeated(boss: DemonEntity): void {
    this.sound.playStageClear();
    this.sanctuaryFlash = 1.0;
    this.screenShake = 15;
    this.renderer3d.spawnRefugeDome3D(boss.x, boss.y);
    this.addFloatingText(boss.x, boss.y, `${boss.bossName ?? '強敵'}を退けた！`, '#fef08a', 1.35);

    if (this.mode !== 'endless' && !boss.isMiniBoss) {
      this.bossShieldBroken = true;
      this.hud.showToast('✦ 避難所の結界が解かれた！目の前の扉へ駆け込め！', 4800);
    }
  }

  private isShelterBlockedByBoss(): boolean {
    if (this.mode === 'endless' || this.bossShieldBroken) return false;
    const boss = this.getActiveBoss();
    return Boolean(boss && !boss.isMiniBoss);
  }

  private updateWorldExploration(dt: number): void {
    if (this.exploration.lightTrailTimer > 0) {
      this.exploration.lightTrailTimer = Math.max(0, this.exploration.lightTrailTimer - dt);
    }

    const foundClue = checkClueDiscovery(this.exploration, this.player.x, this.player.y);
    if (foundClue) {
      this.sound.playBlessingArrive();
      this.sanctuaryFlash = Math.max(this.sanctuaryFlash, 0.55);
      this.sanctuaryPct = clampSanctuary(this.sanctuaryPct + 14);
      if (foundClue.healsPlayer) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
      }
      if (foundClue.scriptureRef) {
        const match = Object.values(SCRIPTURE_BY_ID).find((s) => s.reference === foundClue.scriptureRef);
        if (match) this.unlockedThisRun.add(match.id);
      }
      this.hud.showClueCard(foundClue, 6200);
      this.addFloatingText(
        foundClue.x,
        foundClue.z,
        foundClue.scriptureRef ? `📖 ${foundClue.scriptureRef} 発見！` : `🔍 ${foundClue.title} 発見！`,
        '#fde047',
        1.25,
      );
    }

    const landmarkEv = checkBiblicalLandmarks(
      this.exploration,
      this.player.x,
      this.player.y,
      this.player.vx,
      this.player.vy,
      dt,
    );
    if (landmarkEv) {
      this.hud.showClueCard(
        {
          id: landmarkEv.kind,
          kind: 'scripture_refuge',
          x: this.player.x,
          z: this.player.y,
          title: landmarkEv.title,
          scriptureRef: landmarkEv.scriptureRef,
          scriptureKeyword: landmarkEv.scriptureKeyword,
          hintText: landmarkEv.message,
          discovered: true,
        },
        6800,
      );

      if (landmarkEv.kind === 'wide_road_trap') {
        this.sound.playThunder();
        this.sound.playWrongScripture();
        this.screenShake = 14;
        this.hitFlash = 0.5;
        this.sanctuaryPct = clampSanctuary(this.sanctuaryPct - 16);
        const trapAttrs: DemonAttribute[] = ['temptation', 'deception', 'fear', 'wrath'];
        trapAttrs.forEach((attr, idx) => {
          const ang = (idx / trapAttrs.length) * Math.PI * 2 + 0.4;
          this.spawnDemon(attr, {
            x: this.player.x + Math.cos(ang) * 14,
            y: this.player.y + Math.sin(ang) * 14,
          });
        });
        this.syncHandToActiveDemons();
        this.addFloatingText(this.player.x, this.player.y, '⚠ 広い道の罠！悪魔が大量発生！', '#f87171', 1.3);
      } else if (landmarkEv.kind === 'narrow_road_blessing') {
        this.sound.playStageClear();
        this.sanctuaryFlash = 0.8;
        this.sanctuaryPct = clampSanctuary(this.sanctuaryPct + 24);
        this.windBoostTimer = Math.max(this.windBoostTimer, 6.5);
        this.addFloatingText(this.player.x, this.player.y, '✦ 狭い門の加護！安全な道が開けた', '#fef08a', 1.3);
      } else if (landmarkEv.kind === 'sand_house_collapse') {
        this.sound.playThunder();
        this.screenShake = 12;
        this.addFloatingText(this.player.x, this.player.y, '砂の上の家が崩落！', '#fb923c', 1.2);
      } else if (landmarkEv.kind === 'faith_shield') {
        this.faithShieldActive = true;
        this.sound.playBlessingArrive();
        this.sanctuaryFlash = 0.65;
        this.addFloatingText(this.player.x, this.player.y, '🛡 信仰の大盾を装備！', '#fde047', 1.25);
      } else if (landmarkEv.kind === 'rest_oasis') {
        this.sound.playStageClear();
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
        this.player.slowedTimer = 0;
        this.sanctuaryPct = clampSanctuary(this.sanctuaryPct + 32);
        this.sanctuaryFlash = 0.65;
        this.addFloatingText(this.player.x, this.player.y, '💧 安らぎの泉：心と逃げ場が回復！', '#7dd3fc', 1.2);
      } else if (landmarkEv.kind === 'lot_wife_warning') {
        this.sound.playWrongScripture();
        this.addFloatingText(this.player.x, this.player.y, '振り返るな！避難所は前方だ！', '#fef08a', 1.15);
      }
    }

    if (this.exploration.narrowRoadGraceTimer > 0) {
      this.sanctuaryPct = clampSanctuary(this.sanctuaryPct + dt * 3.8);
    }

    if (this.mode === 'endless') {
      return;
    }

    const dist = distanceToPoint(this.player.x, this.player.y, this.exploration.shelterPos);
    this.remainingDistanceM = dist;

    if (dist <= 45) {
      this.exploration.exactShelterRevealed = true;
      this.exploration.beaconRevealed = true;
    }

    const targetStageId: 1 | 2 | 3 =
      this.exploration.discoveredCount >= 2 || dist <= 65
        ? 3
        : this.exploration.discoveredCount >= 1 || dist <= 95
          ? 2
          : 1;
    if (targetStageId > this.stage.id) {
      this.stage = getStageById(targetStageId);
      this.sound.setRainIntensity(this.stage.rainIntensity);
      this.sound.startBgm(targetStageId === 2 ? 'stage2' : 'stage3');
    }

    const finalStage = getStageById(3);
    if (!this.finalBossSpawned && dist <= BOSS_TRIGGER_DIST_M && finalStage.boss) {
      this.finalBossSpawned = true;
      const sx = this.exploration.shelterPos.x;
      const sz = this.exploration.shelterPos.y;
      const dx = this.player.x - sx;
      const dz = this.player.y - sz;
      const dLen = Math.hypot(dx, dz) || 1;
      const bx = sx + (dx / dLen) * 18;
      const bz = sz + (dz / dLen) * 18;
      const boss = createBossDemon(this.nextDemonId++, finalStage.boss, true, bx, bz);
      this.demons.push(boss);
      this.sound.startBgm('boss');
      this.sound.playThunder();
      this.lightningFlash = 0.95;
      this.screenShake = 15;
      this.cutIn.triggerDemonAssault(
        finalStage.boss.name,
        'FINAL BOSS — 避難所の門前',
        ATTRIBUTE_META[boss.attribute].color,
        finalStage.boss.spritePath,
      );
      this.syncHandToActiveDemons();
      this.hud.showToast(
        `⚠ ${finalStage.boss.name}が避難所を塞いだ！聖句で倒すか、ジャスト回避3回で結界を突破せよ！`,
        5400,
      );
    }

    if (dist <= SHELTER_ENTER_RADIUS && !this.isShelterBlockedByBoss()) {
      this.remainingDistanceM = 0;
      this.triggerVictorySequence();
    }
  }

  private triggerVictorySequence(): void {
    this.phase = 'ending_video';
    this.paused = false;
    this.sound.setSlowMotion(false);
    this.sound.setDangerLevel(0);
    this.sound.setRainIntensity(0);
    this.sound.stopBgm();
    this.hud.setVisible(false);

    this.screens.playEndingVideo(() => {
      if (this.phase === 'ending_video') {
        this.finishVictoryResult();
      }
    });
  }

  private finishVictoryResult(): void {
    this.phase = 'result';
    this.sound.setRainIntensity(0);
    this.progress = recordUnlockedScriptures([...this.unlockedThisRun]);
    const summary = computeRunSummary(this.stats, true, 'reached_refuge');
    this.progress = recordRunResult(summary);
    this.screens.showResult(summary, this.progress);
  }

  private triggerGameOver(reason: 'sanctuary_lost' | 'hp_depleted'): void {
    this.phase = 'gameover';
    this.paused = false;
    this.sound.setSlowMotion(false);
    this.sound.setDangerLevel(0);
    this.sound.setRainIntensity(0);
    this.sound.stopBgm();
    this.sound.playGameOver();
    this.hud.setVisible(false);

    this.progress = recordUnlockedScriptures([...this.unlockedThisRun]);
    const summary = computeRunSummary(this.stats, false, reason);
    this.progress = recordRunResult(summary);
    this.screens.showResult(summary, this.progress);
  }

  private checkCollapseOrDeath(): void {
    if (this.phase !== 'playing') return;
    if (this.player.hp <= 0) {
      this.triggerGameOver('hp_depleted');
    } else if (isSanctuaryCollapsed(this.sanctuaryPct)) {
      this.triggerGameOver('sanctuary_lost');
    }
  }

  private readonly loop = (nowMs: number): void => {
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    this.timeSec += rawDt;
    this.updateLightning(rawDt);

    if (this.phase === 'title') {
      this.renderer3d.renderTitleAmbient(rawDt, this.timeSec, this.lightningFlash, this.exploration);
    } else if (this.phase === 'playing') {
      if (!this.paused) {
        this.updatePlaying(rawDt);
      }
      this.cutIn.update(rawDt);
      this.renderer3d.render(
        {
          width: this.viewWidth,
          height: this.viewHeight,
          stage: this.stage,
          remainingDistanceM: this.remainingDistanceM,
          sanctuaryPct: this.sanctuaryPct,
          mode: this.mode,
          player: this.player,
          demons: this.demons,
          telegraphs: this.telegraphs,
          pools: this.pools,
          floatingTexts: this.floatingTexts,
          exploration: this.exploration,
          timeSec: this.timeSec,
          lightningFlash: this.lightningFlash,
          screenShake: this.screenShake,
          graceActive: this.player.graceTimer > 0,
          hitFlash: this.hitFlash,
          sanctuaryFlash: this.sanctuaryFlash,
          windBoostActive: this.windBoostTimer > 0,
          bossShieldActive: this.isShelterBlockedByBoss(),
          faithShieldActive: this.faithShieldActive,
          joystick: this.input.getJoystickVisual(),
          cutInRender: (ctx, w, h, sprites) => this.cutIn.render(ctx, w, h, sprites),
        },
        this.assets,
        rawDt,
      );
      this.syncHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateLightning(dt: number): void {
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.4);
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      const freq = this.phase === 'playing' ? this.stage.lightningFrequency : 0.14;
      this.lightningTimer = (3.5 + Math.random() * 6.5) / Math.max(0.12, freq * 4.5);
      this.lightningFlash = 0.75 + Math.random() * 0.25;
      if (this.phase === 'playing') {
        this.sound.playThunder();
      }
    }
  }

  private updatePlaying(rawDt: number): void {
    this.screenShake = Math.max(0, this.screenShake - rawDt * 28);
    this.hitFlash = Math.max(0, this.hitFlash - rawDt * 2.4);
    this.sanctuaryFlash = Math.max(0, this.sanctuaryFlash - rawDt * 1.9);

    if (this.scriptureFreezeTimer > 0) {
      this.scriptureFreezeTimer = Math.max(0, this.scriptureFreezeTimer - rawDt);
      this.player.vx = 0;
      this.player.vy = 0;
      this.updatePurifyingDemons(rawDt);
      this.updateFloatingTexts(rawDt * 0.45);
      if (this.scriptureFreezeTimer === 0) {
        this.input.consumeDodge();
        this.input.consumeJump();
      }
      return;
    }

    this.stats.elapsedSec += rawDt;
    this.windBoostTimer = Math.max(0, this.windBoostTimer - rawDt);

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      this.updateFloatingTexts(rawDt * 0.35);
      return;
    }

    const wasGrace = this.player.graceTimer > 0;
    if (this.player.graceTimer > 0) {
      this.player.graceTimer = Math.max(0, this.player.graceTimer - rawDt);
    }
    const isGrace = this.player.graceTimer > 0;
    if (wasGrace !== isGrace) {
      this.sound.setSlowMotion(isGrace);
    }

    const worldDt = isGrace ? rawDt * GRACE_TIME_SCALE : rawDt;
    this.deck = tickDeckCooldown(this.deck, rawDt);

    this.updatePlayer(rawDt, worldDt);
    this.updateSpawning(worldDt);

    updateDemonsAndTelegraphs(
      this.demons,
      this.telegraphs,
      this.pools,
      this.player,
      this.mode,
      worldDt,
      {
        demon: () => this.nextDemonId++,
        telegraph: () => this.nextTelegraphId++,
        pool: () => this.nextPoolId++,
      },
      this.stage.maxConcurrentDemons + (this.mode === 'endless' ? 3 : 2),
      {
        onTelegraphStart: () => {
          this.sound.playDemonTelegraph();
        },
        onDemonSplit: (_parent, child) => {
          this.addFloatingText(child.x, child.y, '増殖！', '#f87171', 0.95);
        },
        onPoolSpawn: () => {},
        onAttackTrigger: (zone, demon) => {
          this.resolveAttackImpact(zone, demon);
        },
      },
    );

    this.updatePurifyingDemons(rawDt);
    this.updateSanctuaryAndBlessing(worldDt);
    this.updateFloatingTexts(rawDt);
    this.updateWorldExploration(rawDt);
    this.checkCollapseOrDeath();
  }

  private updatePlayer(rawDt: number, worldDt: number): void {
    const p = this.player;
    const prevX = p.x;
    const prevY = p.y;

    p.dashCooldown = Math.max(0, p.dashCooldown - rawDt);
    p.invulnTimer = Math.max(0, p.invulnTimer - rawDt);
    p.slowedTimer = Math.max(0, p.slowedTimer - worldDt);
    this.input.tickJumpBuffer(rawDt);

    const ctrl = this.input.getControlInput();
    const dodgeReq = this.input.consumeDodge();

    if (dodgeReq && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      const fwd = yawToForward(p.yaw);
      p.dashDirX = fwd.x;
      p.dashDirY = fwd.y;
      p.dashTimer = DASH_DURATION_SEC;
      p.invulnTimer = Math.max(p.invulnTimer, DASH_INVULN_SEC);
      p.dashCooldown = DASH_COOLDOWN_SEC;
      this.sound.playDodge();
      this.checkImmediatePerfectDodge();
    }

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - rawDt);
      p.turnRate = ctrl.turn;
      p.vx = p.dashDirX * DASH_SPEED_MPS;
      p.vy = p.dashDirY * DASH_SPEED_MPS;
      p.x += p.vx * rawDt;
      p.y += p.vy * rawDt;
      p.facingX = p.dashDirX;
      p.facingY = p.dashDirY;

      if (p.jumpHeight > 0 || p.jumpVel > 0) {
        p.jumpHeight += p.jumpVel * rawDt;
        p.jumpVel -= JUMP_GRAVITY_MPS2 * rawDt;
        if (p.jumpHeight <= 0) {
          p.jumpHeight = 0;
          p.jumpVel = 0;
          p.landingBounce = 1;
          this.sound.playLand();
          this.renderer3d.spawnJumpRipple3D(p.x, p.y);
        }
      }
      this.checkImmediatePerfectDodge();
    } else {
      const inPool =
        p.jumpHeight <= JUMP_GROUND_CLEAR_HEIGHT &&
        this.pools.some((pool) => Math.hypot(p.x - pool.x, p.y - pool.y) < pool.radius);
      const windMult = this.windBoostTimer > 0 ? 1.48 : 1;
      const speedMult = (p.slowedTimer > 0 ? 0.56 : 1) * (inPool ? 0.78 : 1) * windMult;
      const canJumpNow = p.jumpHeight <= 0.02 && p.jumpVel <= 0;
      const jumpPressed = canJumpNow && this.input.consumeJump();

      const step = stepPlayerLocomotion(
        p,
        { turn: ctrl.turn, forward: ctrl.forward, jumpPressed },
        BASE_RUN_SPEED_MPS * speedMult,
        rawDt,
      );

      if (step.justJumped) {
        this.sound.playJump();
        this.renderer3d.spawnJumpRipple3D(p.x, p.y);
        this.checkImmediatePerfectDodge('⚡ JUMP DODGE! 空中回避');
      } else if (step.justLanded) {
        this.sound.playLand();
        this.renderer3d.spawnJumpRipple3D(p.x, p.y);
      }
    }

    const resolved = resolveBlockCollision(p.x, p.y, p.radius + 0.35, this.exploration.blocks);
    p.x = resolved.x;
    p.y = resolved.y;

    if (this.isShelterBlockedByBoss()) {
      const sx = this.exploration.shelterPos.x;
      const sz = this.exploration.shelterPos.y;
      const d = Math.hypot(p.x - sx, p.y - sz);
      if (d < 14.5 && d > 0.01) {
        p.x = sx + ((p.x - sx) / d) * 14.5;
        p.y = sz + ((p.y - sz) / d) * 14.5;
      }
    }

    this.stats.distanceCoveredM += Math.hypot(p.x - prevX, p.y - prevY);

    for (const demon of this.demons) {
      if (demon.state === 'purifying') continue;
      const d = Math.hypot(p.x - demon.x, p.y - demon.y);
      const hitDist = p.radius + demon.radius * 0.78;
      if (d < hitDist) {
        if (p.jumpHeight >= JUMP_DODGE_HEIGHT) {
          if (demon.state === 'attack') {
            this.triggerPerfectDodge('⚡ JUMP DODGE! 空中回避');
          }
        } else if (p.dashTimer > 0 && demon.state === 'attack') {
          this.triggerPerfectDodge();
        } else if (p.invulnTimer <= 0) {
          this.damagePlayer(demon.x, demon.y, demon.attribute === 'despair');
        }
      }
    }
  }

  private checkImmediatePerfectDodge(bannerText?: string): void {
    const p = this.player;
    for (const zone of this.telegraphs) {
      if (zone.justDodged || zone.triggered) continue;
      const progress = zone.elapsed / Math.max(0.05, zone.duration);
      if (progress >= 0.48 && isPointInTelegraph(p.x, p.y, p.radius + 1.8, zone)) {
        zone.justDodged = true;
        this.triggerPerfectDodge(bannerText);
        return;
      }
    }
  }

  private triggerPerfectDodge(bannerText = '⚡ PERFECT DODGE! 包囲突破'): void {
    if (this.player.graceTimer > GRACE_DURATION_SEC * 0.72) return;
    this.player.graceTimer = GRACE_DURATION_SEC;
    this.player.faithGauge = Math.min(100, this.player.faithGauge + 18);
    this.sanctuaryPct = clampSanctuary(this.sanctuaryPct + 9.5);
    this.windBoostTimer = Math.max(this.windBoostTimer, 2.2);
    this.stats.perfectDodges++;
    this.deck = resetRerollCooldown(this.deck);
    this.sound.playPerfectDodge();
    this.sound.setSlowMotion(true);
    this.screenShake = Math.max(this.screenShake, 8);
    this.addFloatingText(this.player.x, this.player.y, bannerText, '#fde047', 1.3);

    if (this.isShelterBlockedByBoss()) {
      this.bossPerfectDodges++;
      if (this.bossPerfectDodges >= EVASION_BREAK_DODGES_REQUIRED) {
        this.bossShieldBroken = true;
        this.sound.playStageClear();
        this.sanctuaryFlash = 0.85;
        this.hud.showToast('⚡ 極限回避で門の結界を突破！そのまま避難所の扉へ飛び込め！', 4800);
      } else {
        this.hud.showToast(
          `⚡ 結界突破まであとジャスト回避 ${EVASION_BREAK_DODGES_REQUIRED - this.bossPerfectDodges} 回！（聖句撃破でも開放）`,
          3200,
        );
      }
    }
  }

  private resolveAttackImpact(zone: TelegraphZone, _demon: DemonEntity): void {
    const p = this.player;
    this.renderer3d.spawnAttackBurst3D(zone);
    const hit = isPointInTelegraph(p.x, p.y, p.radius, zone);

    if (!hit) return;
    if (p.jumpHeight >= JUMP_DODGE_HEIGHT) {
      if (!zone.justDodged) {
        zone.justDodged = true;
        this.triggerPerfectDodge('⚡ JUMP DODGE! 空中回避');
      }
      return;
    }
    if (p.dashTimer > 0) {
      if (!zone.justDodged) {
        zone.justDodged = true;
        this.triggerPerfectDodge();
      }
      return;
    }
    if (p.invulnTimer <= 0) {
      this.damagePlayer(zone.x, zone.y, zone.attribute === 'despair');
    }
  }

  private damagePlayer(srcX: number, srcY: number, applySlow: boolean): void {
    const p = this.player;
    if (this.faithShieldActive) {
      this.faithShieldActive = false;
      p.invulnTimer = 1.4;
      this.sound.playPerfectDodge();
      this.sanctuaryFlash = 0.7;
      this.screenShake = 8;
      this.renderer3d.spawnRefugeDome3D(p.x, p.y);
      this.addFloatingText(p.x, p.y, '🛡 信仰の大盾が火矢を弾いた！', '#fde047', 1.3);
      return;
    }
    p.hp = Math.max(0, p.hp - 1);
    p.invulnTimer = 1.25;
    if (applySlow) p.slowedTimer = 2.6;
    this.stats.damageTaken++;
    this.stats.currentCombo = 0;
    this.sanctuaryPct = clampSanctuary(this.sanctuaryPct - 5);
    this.hitFlash = 0.95;
    this.screenShake = 13;
    this.sound.playDemonHitPlayer();

    const dx = p.x - srcX;
    const dy = p.y - srcY;
    const len = Math.hypot(dx, dy) || 1;
    p.x += (dx / len) * 2.8;
    p.y += (dy / len) * 2.8;
    this.addFloatingText(p.x, p.y, applySlow ? '氷鎖の衝撃！' : '被弾！', '#ef4444', 1.15);
  }

  private updateSpawning(worldDt: number): void {
    const living = this.demons.filter((d) => d.state !== 'purifying');
    const maxAllowed =
      this.stage.maxConcurrentDemons +
      (this.mode === 'hard' ? 2 : 1) +
      (this.mode === 'endless' ? Math.min(5, Math.floor(this.stats.elapsedSec / 45)) : 0);

    this.spawnTimer -= worldDt;
    const narrowCalm = this.exploration.narrowRoadGraceTimer > 0;
    const effectiveMax = narrowCalm ? Math.max(2, Math.floor(maxAllowed * 0.45)) : maxAllowed;
    if (this.spawnTimer <= 0 && living.length < effectiveMax) {
      const attrs = this.stage.allowedAttributes;
      const attr = attrs[Math.floor(Math.random() * attrs.length)] ?? 'fear';
      this.spawnDemon(attr);
      this.syncHandToActiveDemons();

      const speedFactor = this.mode === 'hard' ? 0.84 : this.mode === 'endless' ? Math.max(0.58, 1 - this.stats.elapsedSec / 320) : 1;
      const bossFactor = this.getActiveBoss() ? 1.45 : 1;
      const narrowFactor = narrowCalm ? 2.4 : 1;
      this.spawnTimer = this.stage.baseSpawnIntervalSec * speedFactor * bossFactor * narrowFactor * (0.85 + Math.random() * 0.3);
    } else if (living.length === 0 && !this.getActiveBoss()) {
      this.spawnTimer = Math.min(this.spawnTimer, narrowCalm ? 1.6 : 0.6);
    }
  }

  private spawnDemon(attribute: DemonAttribute, pos?: { x: number; y: number }): void {
    const demon = createDemon(this.nextDemonId++, attribute, this.player.x, this.player.y, this.mode, pos);
    this.demons.push(demon);
  }

  private updatePurifyingDemons(rawDt: number): void {
    for (let i = this.demons.length - 1; i >= 0; i--) {
      const d = this.demons[i];
      if (!d || d.state !== 'purifying') continue;
      d.purifyProgress += rawDt * 1.9;
      if (d.purifyProgress >= 1) {
        this.demons.splice(i, 1);
      }
    }
  }

  private updateSanctuaryAndBlessing(worldDt: number): void {
    const nearbyDemons = this.demons.filter(
      (d) => d.state !== 'purifying' && Math.hypot(d.x - this.player.x, d.y - this.player.y) <= 34,
    );
    const delta = computeSanctuaryDelta(nearbyDemons, this.pools.length, this.mode, worldDt * 0.7);
    this.sanctuaryPct = clampSanctuary(this.sanctuaryPct + delta);
    this.stats.minSanctuaryPct = Math.min(this.stats.minSanctuaryPct, this.sanctuaryPct);

    const danger = Math.max(0, Math.min(1, (45 - this.sanctuaryPct) / 35));
    this.sound.setDangerLevel(danger);

    if (shouldDeliverBlessing(this.deck, this.sanctuaryPct, this.player.hp)) {
      const delivered = deliverBlessingCard(this.deck);
      this.deck = delivered.deck;
      if (delivered.delivered) {
        const sender = this.blessing?.senderName ?? '友だち';
        this.sound.playBlessingArrive();
        this.cutIn.triggerBlessingArrive(sender, delivered.delivered);
        this.sanctuaryPct = clampSanctuary(this.sanctuaryPct + 12);
        this.hud.showToast(`✦ ${sender}から励ましの聖句「${delivered.delivered.reference}」が届いた！`, 4500);
        this.syncHud();
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      if (!ft) continue;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({ x, y, text, color, life: 1.15, maxLife: 1.15, scale });
  }

  private getActiveDemonAttributes(): DemonAttribute[] {
    return this.demons.filter((d) => d.state !== 'purifying').map((d) => d.attribute);
  }

  private getActiveBoss(): DemonEntity | null {
    return this.demons.find((d) => d.isBoss && d.state !== 'purifying') ?? null;
  }

  private syncHandToActiveDemons(): void {
    const activeAttrs = this.getActiveDemonAttributes();
    if (activeAttrs.length > 0) {
      this.deck = ensureHandMatchesActive(this.deck, this.stage.allowedAttributes, activeAttrs);
    }
  }

  private syncHud(): void {
    const boss = this.getActiveBoss();
    const explorationLabel =
      this.mode === 'endless'
        ? 'エンドレス嵐'
        : this.exploration.exactShelterRevealed
          ? `避難所特定！(${this.exploration.shelterQuadrantJa})`
          : this.exploration.sectorRevealed
            ? `探索中：${this.exploration.shelterQuadrantJa}の方角か…`
            : '嵐の街を探索中';

    this.hud.update({
      mode: this.mode,
      stageName: explorationLabel,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      remainingDistanceM:
        this.mode === 'endless' ? this.stats.distanceCoveredM : this.remainingDistanceM,
      totalDistanceM: this.mode === 'endless' ? TOTAL_DISTANCE_M : this.initialShelterDistM,
      explorationClues: {
        discovered: this.exploration.discoveredCount,
        target: 3,
        exactRevealed: this.exploration.exactShelterRevealed,
        quadrantJa: this.exploration.sectorRevealed ? this.exploration.shelterQuadrantJa : null,
      },
      sanctuaryPct: this.sanctuaryPct,
      combo: this.stats.currentCombo,
      graceActive: this.player.graceTimer > 0,
      faithGauge: this.player.faithGauge,
      dashCooldownRatio: Math.max(0, Math.min(1, 1 - this.player.dashCooldown / DASH_COOLDOWN_SEC)),
      hand: this.deck.hand,
      blessingCardId: this.deck.blessingDelivered ? this.deck.blessingCard?.id ?? null : null,
      blessingSender: this.blessing?.senderName ?? null,
      rerollCooldown: this.deck.rerollCooldown,
      rerollMaxCooldown: this.deck.rerollMaxCooldown,
      boss: boss
        ? {
            name: boss.bossName ?? '強敵デーモン',
            hp: boss.hp,
            maxHp: boss.maxHp,
            attribute: boss.attribute,
          }
        : null,
      muted: this.sound.isMuted(),
    });
  }
}
