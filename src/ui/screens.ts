import { buildBlessingUrl } from '../core/blessing';
import { SCRIPTURES, SCRIPTURE_BY_ID } from '../data/scriptures';
import type {
  BlessingPayload,
  DifficultyMode,
  RunSummary,
  SavedProgress,
} from '../core/types';
import { CodexModal } from './codex';
import {
  copyToClipboard,
  downloadCardImage,
  formatRunDuration,
  generateResultCardDataUrl,
  getCleanGameUrl,
  openLineShare,
  shareResultViaLineOrNative,
} from './share';

export interface ScreenCallbacks {
  onStartGame: (mode: DifficultyMode) => void;
  onSkipPrologue: () => void;
  onEndingComplete: () => void;
  onReplay: () => void;
  onBackToTitle: () => void;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => boolean;
}

const PROLOGUE_DURATION_MS = 6200;
const PROLOGUE_LINE_DELAYS_MS: readonly [number, number, number] = [350, 2000, 3800];
const TRANSITION_FADE_MS = 280;

function requireEl<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required screen element: #${id}`);
  }
  return el as unknown as T;
}

function isDifficultyMode(value: string | undefined): value is DifficultyMode {
  return value === 'normal' || value === 'hard' || value === 'endless';
}

function createEmptyProgress(): SavedProgress {
  return {
    unlockedScriptureIds: [],
    normalCleared: false,
    hardCleared: false,
    bestScores: { normal: 0, hard: 0, endless: 0 },
    bestRank: { normal: null, hard: null, endless: null },
    totalPurified: 0,
  };
}

function buildResultSubtext(summary: RunSummary): string {
  if (summary.cleared) {
    if (summary.mode === 'hard') {
      return '属性ヒントなしで見事に嵐を越え、エホバの避難所へたどり着きました！';
    }
    return '激しい嵐の夜を乗り越え、確かな守りの中へ駆け込みました！';
  }

  if (summary.mode === 'endless') {
    return '終わらない嵐の中で力いっぱい戦い抜いた記録です。さらなる高みを目指そう！';
  }

  if (summary.reason === 'sanctuary_lost') {
    return '逃げ場が闇に閉ざされてしまった。ふさわしい聖句の連鎖でもう一度切り開こう。';
  }
  if (summary.reason === 'hp_depleted') {
    return '心の灯火が尽きてしまった。ジャスト回避とエホバの助けを頼りに再挑戦しよう。';
  }
  return '何度でも立ち上がり、聖句の力でエホバの避難所を目指そう。';
}

function buildGiftInviteText(scriptureId: string, senderInput: string, url: string): string {
  const scripture = SCRIPTURE_BY_ID[scriptureId] ?? SCRIPTURES[0];
  const trimmedSender = senderInput.trim();
  const fromLine = trimmedSender
    ? `${trimmedSender}さんから励ましの聖句が届いています！`
    : '友だちから励ましの聖句が届いています！';

  return [
    fromLine,
    scripture ? `✦ ${scripture.reference}「${scripture.shortTitle}」` : '',
    '',
    'このリンクから「REFUGE 〜嵐の夜、エホバの避難所へ〜」を遊ぶと、ピンチの時に黄金カードとして手札に届くよ✨',
    url,
  ]
    .filter((line, idx) => idx !== 1 || line.length > 0)
    .join('\n');
}

export class ScreenController {
  private readonly callbacks: ScreenCallbacks;
  private readonly codex: CodexModal;

  private readonly screenTitle: HTMLElement;
  private readonly titleBlessingBanner: HTMLElement;
  private readonly titleBlessingSender: HTMLElement;
  private readonly titleBlessingRef: HTMLElement;
  private readonly titleCodexCount: HTMLElement;
  private readonly modeCards: HTMLButtonElement[];
  private readonly btnStartGame: HTMLButtonElement;
  private readonly btnOpenCodex: HTMLButtonElement;
  private readonly btnOpenHowto: HTMLButtonElement;
  private readonly btnTitleMute: HTMLButtonElement;

  private readonly screenPrologue: HTMLElement;
  private readonly videoIntro: HTMLVideoElement;
  private readonly prologueLines: [HTMLElement, HTMLElement, HTMLElement];
  private readonly btnSkipPrologue: HTMLButtonElement;

  private readonly screenTransition: HTMLElement;
  private readonly transitionStageNum: HTMLElement;
  private readonly transitionTitle: HTMLElement;
  private readonly transitionMessage: HTMLElement;
  private readonly transitionHealNote: HTMLElement;

  private readonly screenEnding: HTMLElement;
  private readonly videoEnding: HTMLVideoElement;
  private readonly endingPortraitCaption: HTMLElement;
  private readonly endingCaptionMain: HTMLElement;
  private readonly endingCaptionRef: HTMLElement;
  private readonly endingFallback: HTMLElement;
  private readonly btnEndingPlay: HTMLButtonElement;
  private readonly btnSkipEnding: HTMLButtonElement;

  private readonly screenResult: HTMLElement;
  private readonly resultScroll: HTMLElement | null;
  private readonly resultStatusEyebrow: HTMLElement;
  private readonly resultHeading: HTMLElement;
  private readonly resultSubtext: HTMLElement;
  private readonly resultRank: HTMLElement;
  private readonly resScore: HTMLElement;
  private readonly resTime: HTMLElement;
  private readonly resPurified: HTMLElement;
  private readonly resDodge: HTMLElement;
  private readonly resCombo: HTMLElement;
  private readonly resAccuracy: HTMLElement;
  private readonly resScriptureText: HTMLElement;
  private readonly resScriptureRef: HTMLElement;
  private readonly resScriptureReflection: HTMLElement;
  private readonly resultCardPreview: HTMLImageElement;
  private readonly btnShareLine: HTMLButtonElement;
  private readonly btnSaveCard: HTMLButtonElement;
  private readonly selectBlessing: HTMLSelectElement;
  private readonly inputSenderName: HTMLInputElement;
  private readonly btnGiftLine: HTMLButtonElement;
  private readonly btnCopyGift: HTMLButtonElement;
  private readonly giftFeedback: HTMLElement;
  private readonly btnReplay: HTMLButtonElement;
  private readonly btnResultCodex: HTMLButtonElement;
  private readonly btnBackTitle: HTMLButtonElement;

  private readonly modalPause: HTMLElement;
  private readonly btnResume: HTMLButtonElement;
  private readonly btnRestartRun: HTMLButtonElement;
  private readonly btnQuitTitle: HTMLButtonElement;

  private readonly modalHowto: HTMLElement;
  private readonly btnCloseHowto: HTMLButtonElement;
  private readonly btnHowtoOk: HTMLButtonElement;

  private selectedMode: DifficultyMode = 'normal';
  private latestProgress: SavedProgress = createEmptyProgress();
  private latestSummary: RunSummary | null = null;
  private latestCardDataUrl: string | null = null;
  private resultRenderToken = 0;

  private prologueTimers: number[] = [];
  private prologueCleanup: (() => void) | null = null;
  private transitionTimers: number[] = [];
  private endingCleanup: (() => void) | null = null;
  private endingActive = false;
  private endingPrimed = false;
  private giftFeedbackTimer: number | null = null;

  constructor(callbacks: ScreenCallbacks) {
    this.callbacks = callbacks;
    this.codex = new CodexModal();

    this.screenTitle = requireEl<HTMLElement>('screen-title');
    this.titleBlessingBanner = requireEl<HTMLElement>('title-blessing-banner');
    this.titleBlessingSender = requireEl<HTMLElement>('title-blessing-sender');
    this.titleBlessingRef = requireEl<HTMLElement>('title-blessing-ref');
    this.titleCodexCount = requireEl<HTMLElement>('title-codex-count');
    this.modeCards = Array.from(
      this.screenTitle.querySelectorAll<HTMLButtonElement>('.mode-card[data-mode]')
    );
    this.btnStartGame = requireEl<HTMLButtonElement>('btn-start-game');
    this.btnOpenCodex = requireEl<HTMLButtonElement>('btn-open-codex');
    this.btnOpenHowto = requireEl<HTMLButtonElement>('btn-open-howto');
    this.btnTitleMute = requireEl<HTMLButtonElement>('btn-title-mute');

    this.screenPrologue = requireEl<HTMLElement>('screen-prologue');
    this.videoIntro = requireEl<HTMLVideoElement>('video-intro');
    this.prologueLines = [
      requireEl<HTMLElement>('prologue-line-1'),
      requireEl<HTMLElement>('prologue-line-2'),
      requireEl<HTMLElement>('prologue-line-3'),
    ];
    this.btnSkipPrologue = requireEl<HTMLButtonElement>('btn-skip-prologue');

    this.screenTransition = requireEl<HTMLElement>('screen-transition');
    this.transitionStageNum = requireEl<HTMLElement>('transition-stage-num');
    this.transitionTitle = requireEl<HTMLElement>('transition-title');
    this.transitionMessage = requireEl<HTMLElement>('transition-message');
    this.transitionHealNote = requireEl<HTMLElement>('transition-heal-note');

    this.screenEnding = requireEl<HTMLElement>('screen-ending');
    this.videoEnding = requireEl<HTMLVideoElement>('video-ending');
    this.endingPortraitCaption = requireEl<HTMLElement>('ending-portrait-caption');
    this.endingCaptionMain = requireEl<HTMLElement>('ending-caption-main');
    this.endingCaptionRef = requireEl<HTMLElement>('ending-caption-ref');
    this.endingFallback = requireEl<HTMLElement>('ending-play-fallback');
    this.btnEndingPlay = requireEl<HTMLButtonElement>('btn-ending-play');
    this.btnSkipEnding = requireEl<HTMLButtonElement>('btn-skip-ending');

    this.screenResult = requireEl<HTMLElement>('screen-result');
    this.resultScroll = this.screenResult.querySelector('.result-scroll');
    this.resultStatusEyebrow = requireEl<HTMLElement>('result-status-eyebrow');
    this.resultHeading = requireEl<HTMLElement>('result-heading');
    this.resultSubtext = requireEl<HTMLElement>('result-subtext');
    this.resultRank = requireEl<HTMLElement>('result-rank');
    this.resScore = requireEl<HTMLElement>('res-score');
    this.resTime = requireEl<HTMLElement>('res-time');
    this.resPurified = requireEl<HTMLElement>('res-purified');
    this.resDodge = requireEl<HTMLElement>('res-dodge');
    this.resCombo = requireEl<HTMLElement>('res-combo');
    this.resAccuracy = requireEl<HTMLElement>('res-accuracy');
    this.resScriptureText = requireEl<HTMLElement>('res-scripture-text');
    this.resScriptureRef = requireEl<HTMLElement>('res-scripture-ref');
    this.resScriptureReflection = requireEl<HTMLElement>('res-scripture-reflection');
    this.resultCardPreview = requireEl<HTMLImageElement>('result-card-preview');
    this.btnShareLine = requireEl<HTMLButtonElement>('btn-share-line');
    this.btnSaveCard = requireEl<HTMLButtonElement>('btn-save-card');
    this.selectBlessing = requireEl<HTMLSelectElement>('select-blessing-scripture');
    this.inputSenderName = requireEl<HTMLInputElement>('input-sender-name');
    this.btnGiftLine = requireEl<HTMLButtonElement>('btn-gift-line');
    this.btnCopyGift = requireEl<HTMLButtonElement>('btn-copy-gift');
    this.giftFeedback = requireEl<HTMLElement>('gift-feedback');
    this.btnReplay = requireEl<HTMLButtonElement>('btn-replay');
    this.btnResultCodex = requireEl<HTMLButtonElement>('btn-result-codex');
    this.btnBackTitle = requireEl<HTMLButtonElement>('btn-back-title');

    this.modalPause = requireEl<HTMLElement>('modal-pause');
    this.btnResume = requireEl<HTMLButtonElement>('btn-resume');
    this.btnRestartRun = requireEl<HTMLButtonElement>('btn-restart-run');
    this.btnQuitTitle = requireEl<HTMLButtonElement>('btn-quit-title');

    this.modalHowto = requireEl<HTMLElement>('modal-howto');
    this.btnCloseHowto = requireEl<HTMLButtonElement>('btn-close-howto');
    this.btnHowtoOk = requireEl<HTMLButtonElement>('btn-howto-ok');

    this.populateBlessingSelect();
    this.bindStaticEvents();
  }

  getSelectedMode(): DifficultyMode {
    return this.selectedMode;
  }

  isCodexOpen(): boolean {
    return this.codex.isOpen();
  }

  hideAll(): void {
    this.stopPrologue();
    this.stopTransition();
    this.stopEnding();
    this.setPaused(false);
    this.closeHowto();
    this.codex.close();

    this.screenTitle.classList.add('hidden');
    this.screenPrologue.classList.add('hidden');
    this.screenTransition.classList.add('hidden');
    this.screenEnding.classList.add('hidden');
    this.screenResult.classList.add('hidden');
  }

  showTitle(progress: SavedProgress, blessing: BlessingPayload | null): void {
    this.latestProgress = progress;
    this.hideAll();
    this.screenTitle.classList.remove('hidden');

    this.titleCodexCount.textContent = `${progress.unlockedScriptureIds.length}/${SCRIPTURES.length}`;

    const blessingScripture = blessing ? SCRIPTURE_BY_ID[blessing.scriptureId] : undefined;
    if (blessing && blessingScripture) {
      this.titleBlessingSender.textContent = blessing.senderName;
      this.titleBlessingRef.textContent = `${blessingScripture.reference}「${blessingScripture.shortTitle}」`;
      this.titleBlessingBanner.classList.remove('hidden');
    } else {
      this.titleBlessingBanner.classList.add('hidden');
    }
  }

  playPrologue(onFinished?: () => void): void {
    this.hideAll();
    this.screenPrologue.classList.remove('hidden');

    for (const line of this.prologueLines) {
      line.classList.remove('visible');
    }

    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      this.stopPrologue();
      this.screenPrologue.classList.add('hidden');
      (onFinished ?? this.callbacks.onSkipPrologue)();
    };

    const handleSkip = (): void => {
      finish();
    };

    this.btnSkipPrologue.addEventListener('click', handleSkip);
    this.prologueCleanup = () => {
      this.btnSkipPrologue.removeEventListener('click', handleSkip);
    };

    this.videoIntro.muted = true;
    this.videoIntro.loop = true;
    try {
      this.videoIntro.currentTime = 0;
    } catch {
      void 0;
    }
    const playPromise = this.videoIntro.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }

    PROLOGUE_LINE_DELAYS_MS.forEach((delay, idx) => {
      const line = this.prologueLines[idx];
      if (!line) return;
      const timer = window.setTimeout(() => {
        if (!done) {
          line.classList.add('visible');
        }
      }, delay);
      this.prologueTimers.push(timer);
    });

    const autoFinishTimer = window.setTimeout(finish, PROLOGUE_DURATION_MS);
    this.prologueTimers.push(autoFinishTimer);
  }

  showStageTransition(
    stageNumLabel: string,
    title: string,
    message: string,
    showHeal: boolean,
    durationMs = 2600,
    onDone?: () => void
  ): void {
    this.stopTransition();

    this.transitionStageNum.textContent = stageNumLabel;
    this.transitionTitle.textContent = title;
    this.transitionMessage.textContent = message;
    this.transitionHealNote.classList.toggle('hidden', !showHeal);

    this.screenTransition.style.transition = `opacity ${TRANSITION_FADE_MS}ms ease`;
    this.screenTransition.style.opacity = '1';
    this.screenTransition.classList.remove('hidden');

    const totalMs = Math.max(400, durationMs);
    const fadeStartMs = Math.max(120, totalMs - TRANSITION_FADE_MS);

    let completed = false;
    const fadeTimer = window.setTimeout(() => {
      this.screenTransition.style.opacity = '0';
    }, fadeStartMs);

    const endTimer = window.setTimeout(() => {
      if (completed) return;
      completed = true;
      this.stopTransition();
      this.screenTransition.classList.add('hidden');
      this.screenTransition.style.opacity = '';
      onDone?.();
    }, totalMs);

    this.transitionTimers.push(fadeTimer, endTimer);
  }

  primeEndingVideo(): void {
    if (this.endingActive || this.endingPrimed) return;
    this.endingPrimed = true;

    this.videoEnding.preload = 'auto';
    if (this.videoEnding.readyState === 0) {
      try {
        this.videoEnding.load();
      } catch {
        void 0;
      }
    }

    const wasMuted = this.videoEnding.muted;
    this.videoEnding.muted = true;
    const attempt = this.videoEnding.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt
        .then(() => {
          if (this.endingActive) return;
          this.videoEnding.pause();
          try {
            this.videoEnding.currentTime = 0;
          } catch {
            void 0;
          }
          this.videoEnding.muted = wasMuted;
        })
        .catch(() => {
          if (!this.endingActive) {
            this.videoEnding.muted = wasMuted;
          }
        });
    } else if (!this.endingActive) {
      this.videoEnding.muted = wasMuted;
    }
  }

  playEndingVideo(onFinished?: () => void): void {
    this.hideAll();
    this.screenEnding.classList.remove('hidden');
    this.endingFallback.classList.add('hidden');
    this.endingActive = true;

    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      this.stopEnding();
      this.screenEnding.classList.add('hidden');
      (onFinished ?? this.callbacks.onEndingComplete)();
    };

    const handleEnded = (): void => {
      finish();
    };

    const handleSkip = (): void => {
      finish();
    };

    const handleFallbackPlay = (): void => {
      this.endingFallback.classList.add('hidden');
      this.videoEnding.muted = false;
      try {
        this.videoEnding.currentTime = 0;
      } catch {
        void 0;
      }
      const retry = this.videoEnding.play();
      if (retry && typeof retry.catch === 'function') {
        retry.catch(() => {
          if (done) return;
          this.videoEnding.muted = true;
          const mutedRetry = this.videoEnding.play();
          if (mutedRetry && typeof mutedRetry.catch === 'function') {
            mutedRetry.catch(() => {
              finish();
            });
          }
        });
      }
    };

    const updatePortraitCaption = (): void => {
      const t = this.videoEnding.currentTime;
      let mainText = '';
      let refText = '';
      if (t >= 5.3 && t < 8.7) {
        mainText = '嵐を抜けて、ついに避難所へ――';
      } else if (t >= 9.4 && t < 12.9) {
        mainText = '「無事で本当によかった……よく頑張ったね」';
      } else if (t >= 13.4 && t < 17.2) {
        mainText = '「よかった、よかった！」\nみんなが温かく迎え入れてくれた';
      } else if (t >= 17.8 && t < 21.9) {
        mainText = '「あなたは私の避難所，私のとりで，\n私が信頼する神」';
        refText = '― 詩編 91:2（新世界訳聖書）―';
      }

      if (mainText) {
        this.endingCaptionMain.textContent = mainText;
        this.endingCaptionMain.style.whiteSpace = 'pre-line';
        this.endingCaptionRef.textContent = refText;
        this.endingPortraitCaption.classList.add('visible');
      } else {
        this.endingPortraitCaption.classList.remove('visible');
      }
    };

    this.endingPortraitCaption.classList.remove('visible');
    this.videoEnding.addEventListener('timeupdate', updatePortraitCaption);
    this.videoEnding.addEventListener('ended', handleEnded);
    this.btnSkipEnding.addEventListener('click', handleSkip);
    this.btnEndingPlay.addEventListener('click', handleFallbackPlay);

    this.endingCleanup = () => {
      this.videoEnding.removeEventListener('timeupdate', updatePortraitCaption);
      this.videoEnding.removeEventListener('ended', handleEnded);
      this.btnSkipEnding.removeEventListener('click', handleSkip);
      this.btnEndingPlay.removeEventListener('click', handleFallbackPlay);
      this.endingPortraitCaption.classList.remove('visible');
    };

    this.videoEnding.loop = false;
    this.videoEnding.muted = false;
    try {
      this.videoEnding.currentTime = 0;
    } catch {
      void 0;
    }

    const playPromise = this.videoEnding.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (!done) {
          this.endingFallback.classList.remove('hidden');
        }
      });
    }
  }

  showResult(summary: RunSummary, progress: SavedProgress): void {
    this.latestSummary = summary;
    this.latestProgress = progress;
    this.latestCardDataUrl = null;

    this.hideAll();
    this.screenResult.classList.remove('hidden');
    if (this.resultScroll) {
      this.resultScroll.scrollTop = 0;
    }

    if (summary.cleared) {
      this.resultStatusEyebrow.textContent = 'SHELTER REACHED';
      this.resultHeading.textContent = 'エホバの避難所へ到達！';
    } else if (summary.mode === 'endless') {
      this.resultStatusEyebrow.textContent = 'ENDLESS STORM RECORD';
      this.resultHeading.textContent = 'エンドレス嵐 挑戦記録';
    } else {
      this.resultStatusEyebrow.textContent = 'STORM CONTINUES';
      this.resultHeading.textContent = '嵐に押し戻された……';
    }

    this.resultSubtext.textContent = buildResultSubtext(summary);
    this.resultRank.textContent = summary.rank;
    this.resScore.textContent = summary.score.toLocaleString('ja-JP');
    this.resTime.textContent = formatRunDuration(summary.elapsedSec);
    this.resPurified.textContent = `${summary.demonsPurified}体`;
    this.resDodge.textContent = `${summary.perfectDodges}回`;
    this.resCombo.textContent = String(summary.maxCombo);
    this.resAccuracy.textContent = `${Math.round(summary.accuracyPct)}%`;

    this.resScriptureText.textContent = `「${summary.bestScripture.text}」`;
    this.resScriptureRef.textContent = `— ${summary.bestScripture.reference}（新世界訳聖書）`;
    this.resScriptureReflection.textContent = summary.bestScripture.reflection;

    this.selectBlessing.value = summary.bestScripture.id;
    this.setGiftFeedback('');

    this.resultCardPreview.removeAttribute('src');
    const token = ++this.resultRenderToken;
    void generateResultCardDataUrl(summary).then((dataUrl) => {
      if (token !== this.resultRenderToken || !dataUrl) return;
      this.latestCardDataUrl = dataUrl;
      this.resultCardPreview.src = dataUrl;
    });
  }

  setPaused(paused: boolean): void {
    this.modalPause.classList.toggle('hidden', !paused);
  }

  syncMuteState(muted: boolean): void {
    this.btnTitleMute.textContent = muted ? '🔇 音 OFF' : '🔊 音 ON';
  }

  private populateBlessingSelect(): void {
    const fragment = document.createDocumentFragment();
    for (const scripture of SCRIPTURES) {
      const opt = document.createElement('option');
      opt.value = scripture.id;
      opt.textContent = `${scripture.reference}：${scripture.shortTitle}`;
      fragment.appendChild(opt);
    }
    this.selectBlessing.replaceChildren(fragment);
  }

  private bindStaticEvents(): void {
    for (const card of this.modeCards) {
      card.addEventListener('click', () => {
        const mode = card.dataset['mode'];
        if (!isDifficultyMode(mode)) return;
        this.selectedMode = mode;
        for (const item of this.modeCards) {
          const active = item === card;
          item.classList.toggle('selected', active);
          item.setAttribute('aria-checked', active ? 'true' : 'false');
        }
      });
    }

    this.btnStartGame.addEventListener('click', () => {
      this.primeEndingVideo();
      this.callbacks.onStartGame(this.selectedMode);
    });

    this.btnOpenCodex.addEventListener('click', () => {
      this.codex.open(this.latestProgress);
    });

    this.btnOpenHowto.addEventListener('click', () => {
      this.modalHowto.classList.remove('hidden');
    });

    this.btnCloseHowto.addEventListener('click', () => {
      this.closeHowto();
    });

    this.btnHowtoOk.addEventListener('click', () => {
      this.closeHowto();
    });

    this.modalHowto.addEventListener('click', (e) => {
      if (e.target === this.modalHowto) {
        this.closeHowto();
      }
    });

    this.btnTitleMute.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.syncMuteState(muted);
    });

    this.btnShareLine.addEventListener('click', () => {
      if (!this.latestSummary) return;
      void shareResultViaLineOrNative(this.latestSummary, this.latestCardDataUrl);
    });

    this.btnSaveCard.addEventListener('click', () => {
      if (!this.latestSummary) return;
      const summary = this.latestSummary;
      if (this.latestCardDataUrl) {
        downloadCardImage(this.latestCardDataUrl, `refuge-rank-${summary.rank}.png`);
        return;
      }
      void generateResultCardDataUrl(summary).then((dataUrl) => {
        if (!dataUrl) return;
        this.latestCardDataUrl = dataUrl;
        this.resultCardPreview.src = dataUrl;
        downloadCardImage(dataUrl, `refuge-rank-${summary.rank}.png`);
      });
    });

    this.btnGiftLine.addEventListener('click', () => {
      const scriptureId = this.selectBlessing.value || SCRIPTURES[0]?.id;
      if (!scriptureId) return;
      const sender = this.inputSenderName.value.trim();
      const url = buildBlessingUrl(getCleanGameUrl(), scriptureId, sender || undefined);
      const inviteText = buildGiftInviteText(scriptureId, sender, url);
      openLineShare(inviteText);
      this.setGiftFeedback('LINEの共有画面を開きました！');
    });

    this.btnCopyGift.addEventListener('click', () => {
      const scriptureId = this.selectBlessing.value || SCRIPTURES[0]?.id;
      if (!scriptureId) return;
      const sender = this.inputSenderName.value.trim();
      const url = buildBlessingUrl(getCleanGameUrl(), scriptureId, sender || undefined);
      void copyToClipboard(url).then((copied) => {
        this.setGiftFeedback(
          copied
            ? '招待リンクをコピーしました！友だちに送ってね'
            : 'コピーできませんでした。ブラウザの設定を確認してください'
        );
      });
    });

    this.btnReplay.addEventListener('click', () => {
      this.primeEndingVideo();
      this.callbacks.onReplay();
    });

    this.btnResultCodex.addEventListener('click', () => {
      this.codex.open(this.latestProgress);
    });

    this.btnBackTitle.addEventListener('click', () => {
      this.callbacks.onBackToTitle();
    });

    this.btnResume.addEventListener('click', () => {
      this.callbacks.onResume();
    });

    this.btnRestartRun.addEventListener('click', () => {
      this.setPaused(false);
      this.callbacks.onRestart();
    });

    this.btnQuitTitle.addEventListener('click', () => {
      this.setPaused(false);
      this.callbacks.onBackToTitle();
    });
  }

  private closeHowto(): void {
    this.modalHowto.classList.add('hidden');
  }

  private setGiftFeedback(message: string): void {
    if (this.giftFeedbackTimer !== null) {
      window.clearTimeout(this.giftFeedbackTimer);
      this.giftFeedbackTimer = null;
    }
    this.giftFeedback.textContent = message;
    if (message) {
      this.giftFeedbackTimer = window.setTimeout(() => {
        this.giftFeedbackTimer = null;
        this.giftFeedback.textContent = '';
      }, 3600);
    }
  }

  private stopPrologue(): void {
    for (const id of this.prologueTimers) {
      window.clearTimeout(id);
    }
    this.prologueTimers = [];
    this.prologueCleanup?.();
    this.prologueCleanup = null;
    this.videoIntro.pause();
  }

  private stopTransition(): void {
    for (const id of this.transitionTimers) {
      window.clearTimeout(id);
    }
    this.transitionTimers = [];
    this.screenTransition.style.opacity = '';
  }

  private stopEnding(): void {
    this.endingActive = false;
    this.endingCleanup?.();
    this.endingCleanup = null;
    this.videoEnding.pause();
    this.endingFallback.classList.add('hidden');
  }
}
