export type BgmTrack = 'title' | 'stage1' | 'stage2' | 'stage3' | 'boss';

interface TrackPattern {
  bpm: number;
  bass: ReadonlyArray<number | null>;
  arp: ReadonlyArray<number | null>;
  chords: ReadonlyArray<ReadonlyArray<number>>;
  kick: ReadonlyArray<number>;
  hat: ReadonlyArray<number>;
  snare: ReadonlyArray<number>;
  bassWave: OscillatorType;
  arpWave: OscillatorType;
  padCutoff: number;
  padGain: number;
  arpGain: number;
  bassGain: number;
}

const TRACK_PATTERNS: Record<BgmTrack, TrackPattern> = {
  title: {
    bpm: 74,
    bass: [38, null, null, null, null, null, null, null, 34, null, null, null, 31, null, 33, null],
    arp: [62, null, 69, null, 65, null, 72, null, 62, null, 70, null, 69, null, 64, null],
    chords: [
      [50, 57, 62, 65],
      [46, 53, 57, 62],
      [43, 50, 55, 58],
      [45, 52, 57, 61],
    ],
    kick: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    hat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bassWave: 'sine',
    arpWave: 'triangle',
    padCutoff: 950,
    padGain: 0.055,
    arpGain: 0.036,
    bassGain: 0.075,
  },
  stage1: {
    bpm: 108,
    bass: [38, null, 38, null, 41, null, 38, null, 34, null, 34, null, 36, null, 33, null],
    arp: [62, 65, 69, 74, 69, 65, 62, 69, 62, 65, 70, 74, 69, 64, 61, 64],
    chords: [
      [50, 57, 62, 65],
      [46, 53, 58, 62],
      [48, 55, 60, 64],
      [45, 52, 57, 61],
    ],
    kick: [1, 0, 0, 0, 0, 0, 0.5, 0, 1, 0, 0, 0, 0, 0, 0.4, 0],
    hat: [0, 0, 0.4, 0, 0, 0, 0.4, 0, 0, 0, 0.4, 0, 0, 0, 0.5, 0.25],
    snare: [0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0],
    bassWave: 'triangle',
    arpWave: 'triangle',
    padCutoff: 1150,
    padGain: 0.048,
    arpGain: 0.04,
    bassGain: 0.095,
  },
  stage2: {
    bpm: 118,
    bass: [40, null, 40, 43, 40, null, 38, null, 36, null, 36, 40, 35, null, 38, null],
    arp: [64, 67, 71, 76, 71, 67, 64, 71, 64, 67, 72, 76, 71, 66, 63, 66],
    chords: [
      [52, 59, 64, 67],
      [48, 55, 60, 64],
      [45, 52, 57, 60],
      [47, 54, 59, 63],
    ],
    kick: [1, 0, 0, 0, 0.7, 0, 0.5, 0, 1, 0, 0, 0.4, 0.7, 0, 0, 0.4],
    hat: [0.3, 0, 0.5, 0.2, 0.3, 0, 0.5, 0.2, 0.3, 0, 0.5, 0.2, 0.3, 0.2, 0.6, 0.3],
    snare: [0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.75, 0, 0, 0.2],
    bassWave: 'sawtooth',
    arpWave: 'triangle',
    padCutoff: 1350,
    padGain: 0.048,
    arpGain: 0.044,
    bassGain: 0.085,
  },
  stage3: {
    bpm: 126,
    bass: [42, 42, null, 45, 42, null, 40, 42, 38, 38, null, 42, 37, null, 40, 44],
    arp: [66, 69, 73, 78, 73, 69, 66, 73, 66, 71, 74, 78, 73, 68, 65, 68],
    chords: [
      [54, 61, 66, 69],
      [50, 57, 62, 66],
      [47, 54, 59, 62],
      [49, 56, 61, 65],
    ],
    kick: [1, 0, 0, 0.5, 0, 0, 0.8, 0, 1, 0, 0.5, 0, 0, 0.4, 0.7, 0],
    hat: [0.4, 0.2, 0.6, 0.2, 0.4, 0.2, 0.6, 0.3, 0.4, 0.2, 0.6, 0.2, 0.4, 0.3, 0.7, 0.4],
    snare: [0, 0, 0, 0, 0.85, 0, 0, 0.25, 0, 0, 0, 0, 0.9, 0, 0.25, 0],
    bassWave: 'sawtooth',
    arpWave: 'sawtooth',
    padCutoff: 1550,
    padGain: 0.05,
    arpGain: 0.036,
    bassGain: 0.09,
  },
  boss: {
    bpm: 138,
    bass: [36, 36, 48, 36, 39, 36, 43, 36, 32, 32, 44, 32, 35, 35, 43, 38],
    arp: [60, 63, 67, 72, 75, 72, 67, 63, 60, 65, 68, 72, 74, 71, 67, 62],
    chords: [
      [48, 55, 60, 63],
      [44, 51, 56, 60],
      [41, 48, 53, 56],
      [43, 50, 55, 59],
    ],
    kick: [1, 0, 0.5, 0, 1, 0, 0.6, 0.3, 1, 0, 0.5, 0, 1, 0.4, 0.7, 0.4],
    hat: [0.5, 0.25, 0.7, 0.25, 0.5, 0.25, 0.7, 0.35, 0.5, 0.25, 0.7, 0.25, 0.5, 0.35, 0.8, 0.4],
    snare: [0, 0, 0, 0, 0.95, 0, 0, 0.3, 0, 0, 0.25, 0, 1.0, 0, 0.3, 0.2],
    bassWave: 'sawtooth',
    arpWave: 'sawtooth',
    padCutoff: 1750,
    padGain: 0.055,
    arpGain: 0.038,
    bassGain: 0.1,
  },
};

const COMBO_SCALE_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private slowMoFilter: BiquadFilterNode | null = null;
  private bgmBus: GainNode | null = null;
  private rainBus: GainNode | null = null;
  private sfxMuffledBus: GainNode | null = null;
  private sfxCrispBus: GainNode | null = null;

  private rainHighGain: GainNode | null = null;
  private rainLowGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private rainIntensity = 0;
  private slowMotion = false;
  private dangerLevel = 0;

  private currentTrack: BgmTrack | null = null;
  private schedulerId: number | null = null;
  private bgmStep = 0;
  private nextStepTime = 0;
  private nextHeartbeatTime = 0;

  unlock(): void {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;

    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      this.setupGraph(this.ctx);
    }

    const ctx = this.ctx;
    if (ctx.state !== 'running' && ctx.state !== 'closed') {
      void ctx.resume().catch(() => undefined);
    }

    try {
      const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const silentSrc = ctx.createBufferSource();
      silentSrc.buffer = silentBuf;
      silentSrc.connect(ctx.destination);
      silentSrc.start(ctx.currentTime);
    } catch {
    }

    this.applyMasterMute();
    this.applySlowMotion();
    this.applyRainIntensity();
    this.syncScheduler();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterMute();
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setRainIntensity(intensity: number): void {
    this.rainIntensity = clamp(intensity, 0, 1);
    this.applyRainIntensity();
  }

  setSlowMotion(active: boolean): void {
    this.slowMotion = active;
    this.applySlowMotion();
  }

  startBgm(track: BgmTrack): void {
    if (this.currentTrack === track && this.schedulerId !== null) {
      return;
    }
    const trackChanged = this.currentTrack !== track;
    this.currentTrack = track;
    if (trackChanged) {
      this.bgmStep = 0;
      if (this.ctx) {
        this.nextStepTime = this.ctx.currentTime + 0.04;
      }
    }
    this.syncScheduler();
  }

  stopBgm(): void {
    this.currentTrack = null;
    this.bgmStep = 0;
    this.syncScheduler();
  }

  setDangerLevel(level: number): void {
    this.dangerLevel = clamp(level, 0, 1);
    if (this.dangerLevel > 0.5 && this.ctx && this.nextHeartbeatTime < this.ctx.currentTime) {
      this.nextHeartbeatTime = this.ctx.currentTime + 0.05;
    }
    this.syncScheduler();
  }

  playThunder(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.sfxMuffledBus || !this.whiteNoiseBuffer || !this.pinkNoiseBuffer) return;

    const now = ctx.currentTime;

    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = this.whiteNoiseBuffer;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(1400, now);
    crackFilter.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    crackFilter.Q.value = 1.1;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.0001, now);
    crackGain.gain.linearRampToValueAtTime(0.32, now + 0.01);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    crackSrc.connect(crackFilter).connect(crackGain).connect(this.sfxMuffledBus);
    crackSrc.start(now);
    crackSrc.stop(now + 0.24);

    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.pinkNoiseBuffer;
    rumbleSrc.loop = true;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(180, now + 0.04);
    rumbleFilter.frequency.exponentialRampToValueAtTime(48, now + 1.85);
    rumbleFilter.Q.value = 0.9;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.0001, now);
    rumbleGain.gain.linearRampToValueAtTime(0.38, now + 0.08);
    rumbleGain.gain.linearRampToValueAtTime(0.22, now + 0.45);
    rumbleGain.gain.linearRampToValueAtTime(0.29, now + 0.72);
    rumbleGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
    rumbleSrc.connect(rumbleFilter).connect(rumbleGain).connect(this.sfxMuffledBus);
    rumbleSrc.start(now);
    rumbleSrc.stop(now + 1.95);
  }

  playDodge(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.sfxCrispBus || !this.whiteNoiseBuffer) return;

    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(1900, now + 0.06);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    bp.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    noise.connect(bp).connect(nGain).connect(this.sfxCrispBus);
    noise.start(now);
    noise.stop(now + 0.19);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.1);
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.14, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(oGain).connect(this.sfxCrispBus);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playJump(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.sfxCrispBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    osc.connect(gain).connect(this.sfxCrispBus);
    osc.start(now);
    osc.stop(now + 0.18);

    if (this.whiteNoiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.whiteNoiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(900, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.09, now + 0.02);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      noise.connect(hp).connect(nGain).connect(this.sfxCrispBus);
      noise.start(now);
      noise.stop(now + 0.14);
    }
  }

  playLand(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.sfxCrispBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain).connect(this.sfxCrispBus);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playPerfectDodge(): void {
    const ctx = this.getPlayableContext();
    const bus = this.sfxCrispBus;
    if (!ctx || !bus) return;

    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(240, now);
    sub.frequency.exponentialRampToValueAtTime(58, now + 0.24);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.2, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    sub.connect(subGain).connect(bus);
    sub.start(now);
    sub.stop(now + 0.28);

    const notes = [74, 81, 88, 93];
    notes.forEach((midi, idx) => {
      const start = now + idx * 0.03;
      this.playBellTone(ctx, bus, midiToFreq(midi), start, 0.58, 0.095);
    });
  }

  playScriptureBreak(combo: number, critical: boolean): void {
    const ctx = this.getPlayableContext();
    const bus = this.sfxCrispBus;
    if (!ctx || !bus) return;

    const now = ctx.currentTime;
    const clampedIndex = clamp(Math.floor(combo), 0, COMBO_SCALE_SEMITONES.length - 1);
    const shift = COMBO_SCALE_SEMITONES[clampedIndex] ?? 0;
    const baseMidi = 62 + shift;

    const chord = critical ? [0, 4, 7, 12, 16] : [0, 4, 7, 12];
    chord.forEach((interval, idx) => {
      const start = now + idx * 0.028;
      const freq = midiToFreq(baseMidi + interval);
      this.playBellTone(
        ctx,
        bus,
        freq,
        start,
        critical ? 0.72 : 0.46,
        critical ? 0.11 : 0.085,
      );
    });

    const punch = ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(critical ? 160 : 130, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + (critical ? 0.22 : 0.14));
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(critical ? 0.28 : 0.17, now);
    pGain.gain.exponentialRampToValueAtTime(0.0001, now + (critical ? 0.24 : 0.16));
    punch.connect(pGain).connect(bus);
    punch.start(now);
    punch.stop(now + 0.26);

    if (critical && this.whiteNoiseBuffer) {
      const shimmer = ctx.createBufferSource();
      shimmer.buffer = this.whiteNoiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200, now);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.0001, now);
      sGain.gain.linearRampToValueAtTime(0.12, now + 0.025);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      shimmer.connect(hp).connect(sGain).connect(bus);
      shimmer.start(now);
      shimmer.stop(now + 0.48);
    }
  }

  playRefugeBurst(): void {
    const ctx = this.getPlayableContext();
    const bus = this.sfxCrispBus;
    if (!ctx || !bus) return;

    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.32, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    sub.connect(subGain).connect(bus);
    sub.start(now);
    sub.stop(now + 0.66);

    const chorusNotes = [50, 57, 62, 66, 69, 74];
    chorusNotes.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), now);
      osc.detune.setValueAtTime((idx % 2 === 0 ? -1 : 1) * 7, now);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(3200, now + 0.35);
      filter.frequency.exponentialRampToValueAtTime(900, now + 1.55);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);

      osc.connect(filter).connect(gain).connect(bus);
      osc.start(now);
      osc.stop(now + 1.65);
    });

    const sparkle = [74, 78, 81, 86, 90, 93];
    sparkle.forEach((midi, idx) => {
      this.playBellTone(ctx, bus, midiToFreq(midi), now + 0.08 + idx * 0.055, 0.72, 0.07);
    });
  }

  playWrongScripture(): void {
    const ctx = this.getPlayableContext();
    const bus = this.sfxCrispBus;
    if (!ctx || !bus) return;

    const now = ctx.currentTime;
    const freqs = [196, 208];
    freqs.forEach((baseFreq) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.82, now + 0.22);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.13, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(filter).connect(gain).connect(bus);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  }

  playDemonTelegraph(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.sfxMuffledBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(265, now + 0.34);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.32);
    filter.Q.value = 4.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(filter).connect(gain).connect(this.sfxMuffledBus);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playDemonHitPlayer(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.sfxCrispBus || !this.whiteNoiseBuffer) return;

    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    thud.type = 'sawtooth';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.22);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 320;
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.28, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    thud.connect(lpf).connect(tGain).connect(this.sfxCrispBus);
    thud.start(now);
    thud.stop(now + 0.26);

    const crack = ctx.createBufferSource();
    crack.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.Q.value = 2.0;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.22, now);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    crack.connect(bp).connect(cGain).connect(this.sfxCrispBus);
    crack.start(now);
    crack.stop(now + 0.18);
  }

  playReroll(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.sfxCrispBus || !this.whiteNoiseBuffer) return;

    const now = ctx.currentTime;
    for (let i = 0; i < 3; i += 1) {
      const start = now + i * 0.045;
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200 + i * 450, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);
      src.connect(hp).connect(gain).connect(this.sfxCrispBus);
      src.start(start);
      src.stop(start + 0.065);
    }

    this.playBellTone(ctx, this.sfxCrispBus, midiToFreq(74), now + 0.1, 0.16, 0.055);
    this.playBellTone(ctx, this.sfxCrispBus, midiToFreq(81), now + 0.15, 0.2, 0.065);
  }

  playBlessingArrive(): void {
    const ctx = this.getPlayableContext();
    const bus = this.sfxCrispBus;
    if (!ctx || !bus) return;

    const now = ctx.currentTime;
    const harp = [65, 69, 72, 76, 77, 81];
    harp.forEach((midi, idx) => {
      this.playBellTone(ctx, bus, midiToFreq(midi), now + idx * 0.065, 0.85, 0.085);
    });
  }

  playStageClear(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.sfxCrispBus) return;

    const now = ctx.currentTime;
    const fanfare: ReadonlyArray<readonly [number, number, number]> = [
      [62, 0.0, 0.4],
      [66, 0.12, 0.42],
      [69, 0.24, 0.48],
      [74, 0.38, 0.95],
      [76, 0.56, 0.45],
      [78, 0.72, 1.15],
    ];
    for (const [midi, offset, dur] of fanfare) {
      this.playBellTone(ctx, this.sfxCrispBus, midiToFreq(midi), now + offset, dur, 0.095);
    }

    const warmChord = [50, 57, 62, 66];
    for (const midi of warmChord) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), now + 0.35);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + 0.35);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.58);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
      osc.connect(gain).connect(this.sfxCrispBus);
      osc.start(now + 0.35);
      osc.stop(now + 1.95);
    }
  }

  playGameOver(): void {
    const ctx = this.getPlayableContext();
    const bus = this.sfxCrispBus;
    if (!ctx || !bus) return;

    const now = ctx.currentTime;
    const descent = [62, 60, 58, 57];
    descent.forEach((midi, idx) => {
      const start = now + idx * 0.26;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), start);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100 - idx * 200, start);
      filter.frequency.exponentialRampToValueAtTime(240, start + 0.55);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(filter).connect(gain).connect(bus);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  private setupGraph(ctx: AudioContext): void {
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.85;
    this.masterGain.connect(ctx.destination);

    this.slowMoFilter = ctx.createBiquadFilter();
    this.slowMoFilter.type = 'lowpass';
    this.slowMoFilter.frequency.value = this.slowMotion ? 520 : 18000;
    this.slowMoFilter.Q.value = this.slowMotion ? 1.4 : 0.7;
    this.slowMoFilter.connect(this.masterGain);

    this.bgmBus = ctx.createGain();
    this.bgmBus.gain.value = 0.85;
    this.bgmBus.connect(this.slowMoFilter);

    this.rainBus = ctx.createGain();
    this.rainBus.gain.value = 1.0;
    this.rainBus.connect(this.slowMoFilter);

    this.sfxMuffledBus = ctx.createGain();
    this.sfxMuffledBus.gain.value = 0.95;
    this.sfxMuffledBus.connect(this.slowMoFilter);

    this.sfxCrispBus = ctx.createGain();
    this.sfxCrispBus.gain.value = 0.95;
    this.sfxCrispBus.connect(this.masterGain);

    this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.0);
    this.pinkNoiseBuffer = this.createPinkNoiseBuffer(ctx, 2.5);
    this.startRainAmbience(ctx);
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      data[i] = clamp(pink, -1, 1);
    }
    return buffer;
  }

  private startRainAmbience(ctx: AudioContext): void {
    if (this.rainSource || !this.rainBus || !this.pinkNoiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    src.loop = true;

    const highFilter = ctx.createBiquadFilter();
    highFilter.type = 'bandpass';
    highFilter.frequency.value = 1650;
    highFilter.Q.value = 0.75;

    const highGain = ctx.createGain();
    highGain.gain.value = 0;

    const lowFilter = ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 340;
    lowFilter.Q.value = 0.6;

    const lowGain = ctx.createGain();
    lowGain.gain.value = 0;

    src.connect(highFilter).connect(highGain).connect(this.rainBus);
    src.connect(lowFilter).connect(lowGain).connect(this.rainBus);
    src.start(ctx.currentTime);

    this.rainSource = src;
    this.rainHighGain = highGain;
    this.rainLowGain = lowGain;
  }

  private getPlayableContext(): AudioContext | null {
    if (!this.ctx || this.muted || this.ctx.state === 'closed') return null;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private applyMasterMute(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : 0.85;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.025);
  }

  private applySlowMotion(): void {
    if (!this.ctx || !this.slowMoFilter) return;
    const now = this.ctx.currentTime;
    const freq = this.slowMotion ? 520 : 18000;
    const q = this.slowMotion ? 1.4 : 0.7;
    this.slowMoFilter.frequency.cancelScheduledValues(now);
    this.slowMoFilter.frequency.setTargetAtTime(freq, now, 0.055);
    this.slowMoFilter.Q.cancelScheduledValues(now);
    this.slowMoFilter.Q.setTargetAtTime(q, now, 0.055);
  }

  private applyRainIntensity(): void {
    if (!this.ctx || !this.rainHighGain || !this.rainLowGain) return;
    const now = this.ctx.currentTime;
    const i = this.rainIntensity;
    const tc = i <= 0.001 ? 0.035 : 0.15;
    this.rainHighGain.gain.cancelScheduledValues(now);
    this.rainHighGain.gain.setTargetAtTime(i * 0.14, now, tc);
    this.rainLowGain.gain.cancelScheduledValues(now);
    this.rainLowGain.gain.setTargetAtTime(i * 0.2, now, tc);
  }

  private syncScheduler(): void {
    const needsLoop = this.ctx !== null && this.currentTrack !== null;
    if (needsLoop && this.schedulerId === null) {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        this.nextStepTime = now + 0.04;
        this.nextHeartbeatTime = now + 0.05;
      }
      this.schedulerId = window.setInterval(() => this.tickScheduler(), 45);
    } else if (!needsLoop && this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private tickScheduler(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.muted) return;

    const now = ctx.currentTime;
    const lookahead = now + 0.13;

    if (this.currentTrack !== null && this.bgmBus) {
      const pattern = TRACK_PATTERNS[this.currentTrack];
      const stepDur = 60 / pattern.bpm / 4;

      if (this.nextStepTime < now - 0.25) {
        this.nextStepTime = now + 0.02;
      }

      while (this.nextStepTime < lookahead) {
        this.scheduleBgmStep(ctx, this.bgmBus, pattern, this.bgmStep, this.nextStepTime, stepDur);
        this.bgmStep = (this.bgmStep + 1) % 64;
        this.nextStepTime += stepDur;
      }
    }

    if (this.currentTrack !== null && this.currentTrack !== 'title' && this.dangerLevel > 0.5 && this.bgmBus) {
      if (this.nextHeartbeatTime < now - 0.3) {
        this.nextHeartbeatTime = now + 0.03;
      }
      const intensity = clamp((this.dangerLevel - 0.5) / 0.5, 0, 1);
      const beatPeriod = 0.88 - intensity * 0.34;
      while (this.nextHeartbeatTime < lookahead) {
        this.scheduleHeartbeat(ctx, this.bgmBus, this.nextHeartbeatTime, intensity);
        this.nextHeartbeatTime += beatPeriod;
      }
    }
  }

  private scheduleBgmStep(
    ctx: AudioContext,
    dest: AudioNode,
    pattern: TrackPattern,
    globalStep: number,
    time: number,
    stepDur: number,
  ): void {
    const stepInBar = globalStep % 16;
    const barIndex = Math.floor(globalStep / 16) % pattern.chords.length;

    if (stepInBar === 0) {
      const chord = pattern.chords[barIndex];
      if (chord) {
        const barDur = stepDur * 16;
        for (const midi of chord) {
          this.schedulePadNote(ctx, dest, midiToFreq(midi), time, barDur, pattern.padCutoff, pattern.padGain / chord.length);
        }
      }
    }

    const bassMidi = pattern.bass[stepInBar];
    if (bassMidi !== undefined && bassMidi !== null) {
      this.scheduleBassNote(ctx, dest, midiToFreq(bassMidi), time, stepDur * 1.7, pattern.bassWave, pattern.bassGain);
    }

    const arpMidi = pattern.arp[stepInBar];
    if (arpMidi !== undefined && arpMidi !== null) {
      this.scheduleArpNote(ctx, dest, midiToFreq(arpMidi), time, stepDur * 1.5, pattern.arpWave, pattern.arpGain);
    }

    const kickVel = pattern.kick[stepInBar] ?? 0;
    if (kickVel > 0) {
      this.scheduleKick(ctx, dest, time, kickVel * 0.14);
    }

    const hatVel = pattern.hat[stepInBar] ?? 0;
    if (hatVel > 0 && this.whiteNoiseBuffer) {
      const dangerBoost = 1 + this.dangerLevel * 0.35;
      this.scheduleHat(ctx, dest, time, hatVel * 0.032 * dangerBoost);
    }

    const snareVel = pattern.snare[stepInBar] ?? 0;
    if (snareVel > 0 && this.whiteNoiseBuffer) {
      this.scheduleSnare(ctx, dest, time, snareVel * 0.065);
    }
  }

  private schedulePadNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    cutoff: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 6, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff * 0.7, time);
    filter.frequency.linearRampToValueAtTime(cutoff, time + dur * 0.4);
    filter.frequency.linearRampToValueAtTime(cutoff * 0.6, time + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + Math.min(0.28, dur * 0.25));
    gain.gain.setValueAtTime(peakGain * 0.85, time + dur * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.08);

    osc.connect(filter).connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.1);
  }

  private scheduleBassNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    wave: OscillatorType,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter).connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private scheduleArpNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    wave: OscillatorType,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, time);
    filter.frequency.exponentialRampToValueAtTime(900, time + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter).connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private scheduleKick(ctx: AudioContext, dest: AudioNode, time: number, peakGain: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    osc.connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  private scheduleHat(ctx: AudioContext, dest: AudioNode, time: number, peakGain: number): void {
    if (!this.whiteNoiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    src.connect(hp).connect(gain).connect(dest);
    src.start(time);
    src.stop(time + 0.055);
  }

  private scheduleSnare(ctx: AudioContext, dest: AudioNode, time: number, peakGain: number): void {
    if (!this.whiteNoiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, time);
    bp.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);

    src.connect(bp).connect(gain).connect(dest);
    src.start(time);
    src.stop(time + 0.14);
  }

  private scheduleHeartbeat(ctx: AudioContext, dest: AudioNode, time: number, intensity: number): void {
    const vol = 0.08 + intensity * 0.18;
    const pulses: ReadonlyArray<readonly [number, number]> = [
      [0, vol],
      [0.18, vol * 0.72],
    ];
    for (const [offset, gainPeak] of pulses) {
      const start = time + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(62, start);
      osc.frequency.exponentialRampToValueAtTime(36, start + 0.12);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gainPeak, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);

      osc.connect(gain).connect(dest);
      osc.start(start);
      osc.stop(start + 0.18);
    }
  }

  private playBellTone(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.0001, startTime);
    overGain.gain.linearRampToValueAtTime(peakGain * 0.28, startTime + 0.01);
    overGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.55);

    osc.connect(gain).connect(dest);
    overtone.connect(overGain).connect(dest);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + duration + 0.03);
    overtone.stop(startTime + duration * 0.58 + 0.03);
  }
}
