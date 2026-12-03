import type { ClueSpot } from '../core/exploration';
import { ATTRIBUTE_META } from '../data/attributes';
import type { DemonAttribute, DifficultyMode, Scripture } from '../core/types';

export interface HudSnapshot {
  mode: DifficultyMode;
  stageName: string;
  hp: number;
  maxHp: number;
  remainingDistanceM: number;
  totalDistanceM: number;
  explorationClues?: {
    discovered: number;
    target: number;
    exactRevealed: boolean;
    quadrantJa: string | null;
  };
  sanctuaryPct: number;
  combo: number;
  graceActive: boolean;
  faithGauge: number;
  dashCooldownRatio: number;
  hand: Scripture[];
  blessingCardId: string | null;
  blessingSender: string | null;
  rerollCooldown: number;
  rerollMaxCooldown: number;
  boss: { name: string; hp: number; maxHp: number; attribute: DemonAttribute } | null;
  muted: boolean;
}

export interface ScriptureSpotlightOptions {
  outcome: 'break' | 'critical' | 'refuge' | 'wrong';
  accentColor: string;
  attrLabel: string;
  durationMs?: number;
}

export interface HudCallbacks {
  onSelectCard: (index: 0 | 1 | 2) => void;
  onReroll: () => void;
  onJump: () => void;
  onDodge: () => void;
  onRefugeBurst: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

const ORB_CIRCUMFERENCE = 175.9;
const POINTER_CLICK_GUARD_MS = 450;
const DANGER_SANCTUARY_THRESHOLD = 35;

function requireEl<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required HUD element: #${id}`);
  }
  return el as unknown as T;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function bindButtonPress(button: HTMLButtonElement, handler: () => void): void {
  let lastPointerMs = -POINTER_CLICK_GUARD_MS;

  button.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (button.disabled) return;
    e.preventDefault();
    e.stopPropagation();
    lastPointerMs = performance.now();
    handler();
  });

  button.addEventListener('click', (e) => {
    if (button.disabled) return;
    if (performance.now() - lastPointerMs < POINTER_CLICK_GUARD_MS) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    handler();
  });
}

function appendHighlightedExcerpt(container: HTMLElement, excerpt: string, keyword: string): void {
  if (!keyword) {
    container.textContent = excerpt;
    return;
  }

  const index = excerpt.indexOf(keyword);
  if (index === -1) {
    container.textContent = excerpt;
    return;
  }

  const before = excerpt.slice(0, index);
  const after = excerpt.slice(index + keyword.length);

  if (before) {
    container.appendChild(document.createTextNode(before));
  }
  const mark = document.createElement('mark');
  mark.textContent = keyword;
  container.appendChild(mark);
  if (after) {
    container.appendChild(document.createTextNode(after));
  }
}

function buildHandSignature(snap: HudSnapshot): string {
  const ids = snap.hand.slice(0, 3).map((card) => card.id).join(',');
  return `${snap.mode}|${snap.graceActive ? '1' : '0'}|${snap.blessingCardId ?? ''}|${snap.blessingSender ?? ''}|${ids}`;
}

export class HudController {
  private readonly callbacks: HudCallbacks;

  private readonly layer: HTMLElement;
  private readonly hpContainer: HTMLElement;
  private readonly stageLabel: HTMLElement;
  private readonly distanceTag: HTMLElement | null;
  private readonly distanceText: HTMLElement;
  private readonly distanceFill: HTMLElement;
  private readonly sanctuaryBox: HTMLElement;
  private readonly sanctuaryText: HTMLElement;
  private readonly sanctuaryFill: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly bossBar: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly bossAttr: HTMLElement;
  private readonly bossSegments: HTMLElement;
  private readonly comboBadge: HTMLElement;
  private readonly comboNum: HTMLElement;
  private readonly graceBanner: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly clueCardEl: HTMLElement;
  private readonly clueCardTitle: HTMLElement;
  private readonly clueCardRef: HTMLElement;
  private readonly clueCardKeyword: HTMLElement;
  private readonly clueCardText: HTMLElement;
  private readonly spotlightEl: HTMLElement;
  private readonly spotlightStatus: HTMLElement;
  private readonly spotlightAttr: HTMLElement;
  private readonly spotlightKeyword: HTMLElement;
  private readonly spotlightRef: HTMLElement;
  private readonly spotlightText: HTMLElement;
  private readonly spotlightReflection: HTMLElement;
  private readonly burstBtn: HTMLButtonElement;
  private readonly burstRingFill: SVGCircleElement;
  private readonly burstPctText: HTMLElement;
  private readonly jumpBtn: HTMLButtonElement;
  private readonly dodgeBtn: HTMLButtonElement;
  private readonly dodgeRingFill: SVGCircleElement;
  private readonly cardGrid: HTMLElement;
  private readonly rerollBtn: HTMLButtonElement;
  private readonly rerollCdText: HTMLElement;

  private toastTimerId: number | null = null;
  private clueTimerId: number | null = null;
  private spotlightTimerId: number | null = null;
  private spotlightFadeTimerId: number | null = null;
  private lastHandSignature = '';
  private lastHpKey = '';
  private lastStageName = '';
  private lastBossKey = '';
  private lastCardPointerMs = -POINTER_CLICK_GUARD_MS;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;

    this.layer = requireEl<HTMLElement>('hud-layer');
    this.hpContainer = requireEl<HTMLElement>('hud-hp');
    this.stageLabel = requireEl<HTMLElement>('hud-stage-label');
    this.distanceTag = this.layer.querySelector('.distance-tag');
    this.distanceText = requireEl<HTMLElement>('hud-distance-text');
    this.distanceFill = requireEl<HTMLElement>('hud-distance-fill');
    this.sanctuaryBox = requireEl<HTMLElement>('hud-sanctuary-box');
    this.sanctuaryText = requireEl<HTMLElement>('hud-sanctuary-text');
    this.sanctuaryFill = requireEl<HTMLElement>('hud-sanctuary-fill');
    this.muteBtn = requireEl<HTMLButtonElement>('btn-hud-mute');
    this.pauseBtn = requireEl<HTMLButtonElement>('btn-hud-pause');
    this.bossBar = requireEl<HTMLElement>('hud-boss-bar');
    this.bossName = requireEl<HTMLElement>('hud-boss-name');
    this.bossAttr = requireEl<HTMLElement>('hud-boss-attr');
    this.bossSegments = requireEl<HTMLElement>('hud-boss-hp-segments');
    this.comboBadge = requireEl<HTMLElement>('hud-combo-badge');
    this.comboNum = requireEl<HTMLElement>('hud-combo-num');
    this.graceBanner = requireEl<HTMLElement>('hud-grace-banner');
    this.toastEl = requireEl<HTMLElement>('hud-toast');
    this.clueCardEl = requireEl<HTMLElement>('hud-clue-card');
    this.clueCardTitle = requireEl<HTMLElement>('clue-card-title');
    this.clueCardRef = requireEl<HTMLElement>('clue-card-ref');
    this.clueCardKeyword = requireEl<HTMLElement>('clue-card-keyword');
    this.clueCardText = requireEl<HTMLElement>('clue-card-text');
    this.spotlightEl = requireEl<HTMLElement>('hud-scripture-spotlight');
    this.spotlightStatus = requireEl<HTMLElement>('spotlight-status');
    this.spotlightAttr = requireEl<HTMLElement>('spotlight-attr');
    this.spotlightKeyword = requireEl<HTMLElement>('spotlight-keyword');
    this.spotlightRef = requireEl<HTMLElement>('spotlight-ref');
    this.spotlightText = requireEl<HTMLElement>('spotlight-text');
    this.spotlightReflection = requireEl<HTMLElement>('spotlight-reflection');
    this.burstBtn = requireEl<HTMLButtonElement>('btn-refuge-burst');
    this.burstRingFill = requireEl<SVGCircleElement>('burst-ring-fill');
    this.burstPctText = requireEl<HTMLElement>('burst-pct-text');
    this.jumpBtn = requireEl<HTMLButtonElement>('btn-jump');
    this.dodgeBtn = requireEl<HTMLButtonElement>('btn-dodge');
    this.dodgeRingFill = requireEl<SVGCircleElement>('dodge-ring-fill');
    this.cardGrid = requireEl<HTMLElement>('hud-card-grid');
    this.rerollBtn = requireEl<HTMLButtonElement>('btn-reroll');
    this.rerollCdText = requireEl<HTMLElement>('reroll-cd-text');

    this.bindControls();
  }

  setVisible(visible: boolean): void {
    this.layer.classList.toggle('hidden', !visible);
    if (!visible) {
      this.clearToast();
    }
  }

  update(snap: HudSnapshot): void {
    this.updateHp(snap.hp, snap.maxHp);
    this.updateStage(snap.stageName);
    this.updateDistance(snap.mode, snap.remainingDistanceM, snap.totalDistanceM, snap.explorationClues);
    this.updateSanctuary(snap.sanctuaryPct);
    this.updateBoss(snap.boss);
    this.updateCombo(snap.combo);
    this.graceBanner.classList.toggle('hidden', !snap.graceActive);
    this.updateActionOrbs(snap.dashCooldownRatio, snap.faithGauge);
    this.updateReroll(snap.rerollCooldown);
    this.updateMuteIcon(snap.muted);

    const handSig = buildHandSignature(snap);
    if (handSig !== this.lastHandSignature) {
      this.lastHandSignature = handSig;
      this.renderHand(snap);
    }
  }

  showToast(message: string, durationMs = 2400): void {
    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
      this.toastTimerId = null;
    }

    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');

    this.toastTimerId = window.setTimeout(() => {
      this.toastTimerId = null;
      this.toastEl.classList.add('hidden');
    }, Math.max(400, durationMs));
  }

  showClueCard(clue: ClueSpot, durationMs = 6000): void {
    if (this.clueTimerId !== null) {
      window.clearTimeout(this.clueTimerId);
      this.clueTimerId = null;
    }
    this.clearToast();
    this.clueCardTitle.textContent = clue.scriptureRef ? `📖 ${clue.title}` : `🔍 ${clue.title}`;
    if (clue.scriptureRef) {
      this.clueCardRef.textContent = clue.scriptureRef;
      this.clueCardRef.classList.remove('hidden');
    } else {
      this.clueCardRef.classList.add('hidden');
    }
    if (clue.scriptureKeyword) {
      this.clueCardKeyword.textContent = `『${clue.scriptureKeyword}』`;
      this.clueCardKeyword.classList.remove('hidden');
    } else {
      this.clueCardKeyword.classList.add('hidden');
    }
    this.clueCardText.textContent = clue.hintText;
    this.clueCardEl.classList.remove('hidden');

    this.clueTimerId = window.setTimeout(() => {
      this.clueTimerId = null;
      this.clueCardEl.classList.add('hidden');
    }, Math.max(1200, durationMs));
  }

  showScriptureSpotlight(scripture: Scripture, opts: ScriptureSpotlightOptions): void {
    this.clearSpotlight();

    const durationMs = Math.max(1200, opts.durationMs ?? (opts.outcome === 'refuge' ? 2400 : 2050));
    const statusMap: Record<ScriptureSpotlightOptions['outcome'], string> = {
      break: '✦ 聖句発動 — 闇を退けた',
      critical: '⚡ CRITICAL — 闇を一掃！',
      refuge: '✦ 究極聖句 — エホバの避難所',
      wrong: '⚠ 合わない聖句 — 内容を確認しよう',
    };

    this.spotlightEl.style.setProperty('--spot-accent', opts.accentColor);
    this.spotlightEl.classList.remove('hidden', 'fading-out', 'is-wrong', 'is-refuge', 'is-critical');
    if (opts.outcome === 'wrong') this.spotlightEl.classList.add('is-wrong');
    if (opts.outcome === 'refuge') this.spotlightEl.classList.add('is-refuge');
    if (opts.outcome === 'critical') this.spotlightEl.classList.add('is-critical');

    this.spotlightStatus.textContent = statusMap[opts.outcome];
    this.spotlightAttr.textContent = opts.attrLabel;
    this.spotlightKeyword.textContent = `『${scripture.keyword}』`;
    this.spotlightRef.textContent = `${scripture.reference}（新世界訳聖書）`;
    this.spotlightText.replaceChildren();
    appendHighlightedExcerpt(this.spotlightText, scripture.text, scripture.keyword);
    this.spotlightReflection.textContent = scripture.reflection;

    void this.spotlightEl.offsetWidth;
    this.spotlightEl.classList.add('active');

    this.spotlightFadeTimerId = window.setTimeout(() => {
      this.spotlightFadeTimerId = null;
      this.spotlightEl.classList.add('fading-out');
    }, Math.max(600, durationMs - 340));

    this.spotlightTimerId = window.setTimeout(() => {
      this.spotlightTimerId = null;
      this.spotlightEl.classList.remove('active', 'fading-out');
      this.spotlightEl.classList.add('hidden');
    }, durationMs);
  }

  private clearSpotlight(): void {
    if (this.spotlightFadeTimerId !== null) {
      window.clearTimeout(this.spotlightFadeTimerId);
      this.spotlightFadeTimerId = null;
    }
    if (this.spotlightTimerId !== null) {
      window.clearTimeout(this.spotlightTimerId);
      this.spotlightTimerId = null;
    }
    this.spotlightEl.classList.remove('active', 'fading-out');
    this.spotlightEl.classList.add('hidden');
  }

  private clearToast(): void {
    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
      this.toastTimerId = null;
    }
    this.toastEl.classList.add('hidden');
    if (this.clueTimerId !== null) {
      window.clearTimeout(this.clueTimerId);
      this.clueTimerId = null;
    }
    this.clueCardEl.classList.add('hidden');
    this.clearSpotlight();
  }

  private bindControls(): void {
    bindButtonPress(this.jumpBtn, () => this.callbacks.onJump());
    bindButtonPress(this.dodgeBtn, () => this.callbacks.onDodge());
    bindButtonPress(this.burstBtn, () => this.callbacks.onRefugeBurst());
    bindButtonPress(this.rerollBtn, () => this.callbacks.onReroll());
    bindButtonPress(this.muteBtn, () => this.callbacks.onToggleMute());
    bindButtonPress(this.pauseBtn, () => this.callbacks.onPause());

    this.cardGrid.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const index = this.extractCardIndex(e.target);
      if (index === null) return;
      e.preventDefault();
      e.stopPropagation();
      this.lastCardPointerMs = performance.now();
      this.callbacks.onSelectCard(index);
    });

    this.cardGrid.addEventListener('click', (e) => {
      const index = this.extractCardIndex(e.target);
      if (index === null) return;
      if (performance.now() - this.lastCardPointerMs < POINTER_CLICK_GUARD_MS) {
        e.preventDefault();
        return;
      }
      e.stopPropagation();
      this.callbacks.onSelectCard(index);
    });
  }

  private extractCardIndex(target: EventTarget | null): 0 | 1 | 2 | null {
    if (!(target instanceof Element)) return null;
    const cardBtn = target.closest<HTMLButtonElement>('button.scripture-card');
    if (!cardBtn || cardBtn.disabled) return null;
    const raw = Number(cardBtn.dataset['cardIndex']);
    if (raw === 0 || raw === 1 || raw === 2) {
      return raw;
    }
    return null;
  }

  private updateHp(hp: number, maxHp: number): void {
    const safeMax = Math.max(1, Math.round(maxHp));
    const safeHp = clamp(Math.round(hp), 0, safeMax);
    const key = `${safeHp}/${safeMax}`;
    if (key === this.lastHpKey) return;
    this.lastHpKey = key;

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < safeMax; i += 1) {
      const heart = document.createElement('span');
      heart.className = i < safeHp ? 'hp-heart' : 'hp-heart lost';
      heart.textContent = '🔥';
      heart.setAttribute('aria-hidden', 'true');
      fragment.appendChild(heart);
    }
    this.hpContainer.replaceChildren(fragment);
  }

  private updateStage(stageName: string): void {
    if (stageName === this.lastStageName) return;
    this.lastStageName = stageName;
    this.stageLabel.textContent = stageName;
  }

  private updateDistance(
    mode: DifficultyMode,
    remainingDistanceM: number,
    totalDistanceM: number,
    clues?: HudSnapshot['explorationClues'],
  ): void {
    if (mode === 'endless') {
      if (this.distanceTag) {
        this.distanceTag.textContent = '走破距離';
      }
      const distanceCovered =
        totalDistanceM === 0 && remainingDistanceM > 0
          ? remainingDistanceM
          : Math.max(0, totalDistanceM - remainingDistanceM);
      this.distanceText.textContent = `${Math.floor(distanceCovered)}m 突破`;
      const cyclePct =
        distanceCovered > 0 && distanceCovered % 500 === 0
          ? 100
          : ((distanceCovered % 500) / 500) * 100;
      this.distanceFill.style.width = `${cyclePct.toFixed(1)}%`;
      return;
    }

    if (clues && !clues.exactRevealed) {
      if (this.distanceTag) {
        this.distanceTag.textContent = clues.quadrantJa ? `手がかり(${clues.quadrantJa})` : '手がかり探索';
      }
      this.distanceText.textContent = `${clues.discovered} / ${clues.target}`;
      const cluePct = clamp((clues.discovered / Math.max(1, clues.target)) * 100, 0, 100);
      this.distanceFill.style.width = `${cluePct.toFixed(1)}%`;
      return;
    }

    if (this.distanceTag) {
      this.distanceTag.textContent = '避難所まで';
    }
    const safeTotal = Math.max(1, totalDistanceM);
    const remaining = Math.max(0, remainingDistanceM);
    const progressPct = clamp(((safeTotal - remaining) / safeTotal) * 100, 0, 100);
    this.distanceText.textContent = `${Math.ceil(remaining)}m`;
    this.distanceFill.style.width = `${progressPct.toFixed(1)}%`;
  }

  private updateSanctuary(sanctuaryPct: number): void {
    const pct = clamp(sanctuaryPct, 0, 100);
    this.sanctuaryText.textContent = `${Math.round(pct)}%`;
    this.sanctuaryFill.style.width = `${pct.toFixed(1)}%`;
    this.sanctuaryBox.classList.toggle('danger', pct <= DANGER_SANCTUARY_THRESHOLD);
  }

  private updateBoss(boss: HudSnapshot['boss']): void {
    if (!boss) {
      if (this.lastBossKey !== '') {
        this.lastBossKey = '';
        this.bossBar.classList.add('hidden');
      }
      return;
    }

    const safeMax = Math.max(1, Math.round(boss.maxHp));
    const safeHp = clamp(Math.round(boss.hp), 0, safeMax);
    const bossKey = `${boss.name}|${boss.attribute}|${safeHp}/${safeMax}`;
    if (bossKey === this.lastBossKey) return;
    this.lastBossKey = bossKey;

    this.bossBar.classList.remove('hidden');
    this.bossName.textContent = boss.name;

    const meta = ATTRIBUTE_META[boss.attribute];
    this.bossAttr.textContent = `${meta.symbol} ${meta.shortLabel}`;
    this.bossAttr.style.background = meta.color;

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < safeMax; i += 1) {
      const seg = document.createElement('div');
      seg.className = i < safeHp ? 'boss-seg filled' : 'boss-seg';
      fragment.appendChild(seg);
    }
    this.bossSegments.replaceChildren(fragment);
  }

  private updateCombo(combo: number): void {
    const visible = combo >= 2;
    this.comboBadge.classList.toggle('hidden', !visible);
    if (visible) {
      this.comboNum.textContent = String(Math.floor(combo));
    }
  }

  private updateActionOrbs(dashCooldownRatio: number, faithGauge: number): void {
    const clampedDash = clamp(dashCooldownRatio, 0, 1);
    const dodgeOffset = clampedDash * ORB_CIRCUMFERENCE;
    this.dodgeRingFill.style.strokeDashoffset = dodgeOffset.toFixed(1);

    const clampedFaith = clamp(faithGauge, 0, 100);
    const burstOffset = (1 - clampedFaith / 100) * ORB_CIRCUMFERENCE;
    this.burstRingFill.style.strokeDashoffset = burstOffset.toFixed(1);

    const ready = clampedFaith >= 100;
    this.burstBtn.disabled = !ready;
    this.burstBtn.classList.toggle('ready', ready);
    this.burstPctText.textContent = ready ? 'READY!' : `${Math.floor(clampedFaith)}%`;
  }

  private updateReroll(rerollCooldown: number): void {
    const onCooldown = rerollCooldown > 0.05;
    this.rerollBtn.disabled = onCooldown;
    this.rerollCdText.textContent = onCooldown ? `${Math.ceil(rerollCooldown)}s` : '引直';
  }

  private updateMuteIcon(muted: boolean): void {
    const nextIcon = muted ? '🔇' : '🔊';
    if (this.muteBtn.textContent !== nextIcon) {
      this.muteBtn.textContent = nextIcon;
    }
  }

  private renderHand(snap: HudSnapshot): void {
    const fragment = document.createDocumentFragment();
    const cards = snap.hand.slice(0, 3);

    cards.forEach((card, idx) => {
      const isBlessing = snap.blessingCardId !== null && card.id === snap.blessingCardId;
      const isHardHidden = snap.mode === 'hard' && !isBlessing;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scripture-card';
      btn.dataset['cardIndex'] = String(idx);

      if (snap.graceActive) {
        btn.classList.add('grace-lit');
      }
      if (isBlessing) {
        btn.classList.add('blessing-gold');
        btn.style.setProperty('--card-accent', '#facc15');
      } else if (isHardHidden) {
        btn.classList.add('hard-mode');
      } else {
        const accent =
          card.attribute === 'refuge' ? '#facc15' : ATTRIBUTE_META[card.attribute].color;
        btn.style.setProperty('--card-accent', accent);
      }

      const topRow = document.createElement('div');
      topRow.className = 'card-top-row';

      const refBadge = document.createElement('span');
      refBadge.className = 'card-ref-badge';
      refBadge.textContent = card.reference;
      topRow.appendChild(refBadge);

      const metaRight = document.createElement('div');
      metaRight.className = 'card-top-right';

      if (isBlessing) {
        const chip = document.createElement('span');
        chip.className = 'card-attr-chip';
        chip.style.background = '#b45309';
        chip.textContent = `✦ ${snap.blessingSender ?? '友だち'}より`;
        metaRight.appendChild(chip);
      } else if (!isHardHidden) {
        const chip = document.createElement('span');
        chip.className = 'card-attr-chip';
        if (card.attribute === 'refuge') {
          chip.style.background = '#b45309';
          chip.textContent = '✦ 励まし';
        } else {
          const meta = ATTRIBUTE_META[card.attribute];
          chip.textContent = `${meta.symbol} ${meta.shortLabel}`;
        }
        metaRight.appendChild(chip);
      }

      const keyHint = document.createElement('span');
      keyHint.className = 'card-key-hint';
      keyHint.textContent = `[${idx + 1}]`;
      metaRight.appendChild(keyHint);
      topRow.appendChild(metaRight);
      btn.appendChild(topRow);

      const keywordLine = document.createElement('div');
      keywordLine.className = 'card-keyword-hero';
      keywordLine.textContent = `『${card.keyword}』`;
      btn.appendChild(keywordLine);

      const excerpt = document.createElement('div');
      excerpt.className = 'card-excerpt';
      appendHighlightedExcerpt(excerpt, card.cardExcerpt, card.keyword);
      btn.appendChild(excerpt);

      fragment.appendChild(btn);
    });

    this.cardGrid.replaceChildren(fragment);
  }
}
