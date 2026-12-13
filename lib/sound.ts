/**
 * A tiny chiptune engine for the wrap: an original 4-bar loop plus slide sound effects, all synthesised live with the
 * Web Audio API (no audio files, nothing to license or download). Browser-only; created lazily on the first "sound on".
 */

const BPM = 118;
const STEP = 60 / BPM / 4; // one 16th note, seconds
const STEPS = 64; // 4 bars of 16ths
const LOOKAHEAD = 0.12; // seconds of audio scheduled ahead
const TICK_MS = 25;
/** master level: loud enough for phone speakers, the compressor keeps peaks under clipping */
const MASTER = 1.0;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// I–V–vi–IV in C: the roots, a bass figure, arpeggio chords and an original hook.
const ROOTS = [48, 55, 57, 53]; // C3 G3 A3 F3: an octave up, so phone speakers still play the bass line
const BASS_FIGURE = [0, 0, 12, 0, 0, 12, 0, 7]; // per 8th note, semitones above the bar's root
const CHORDS = [
  [72, 76, 79, 84], // C
  [71, 74, 79, 83], // G
  [72, 76, 81, 84], // Am
  [72, 77, 81, 84], // F
];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 2];
/** Lead hook: [step within the 4 bars, midi note, length in 16ths] */
const HOOK: [number, number, number][] = [
  [0, 76, 2], [2, 79, 3], [6, 81, 2], [8, 79, 3], [12, 76, 2], [14, 74, 2],
  [16, 74, 3], [20, 79, 2], [24, 83, 2], [26, 81, 2], [28, 79, 4],
  [32, 84, 3], [36, 83, 2], [38, 81, 3], [42, 76, 3], [46, 79, 2],
  [48, 81, 3], [52, 79, 2], [54, 77, 2], [56, 76, 3], [60, 74, 4],
];
const KICKS = new Set([0, 6, 8]); // per bar
const CLAPS = new Set([4, 12]);

export type Sfx = 'next' | 'back' | 'reveal' | 'share';

export class WrapSound {
  private ctx: BaseAudioContext;
  private master: GainNode;
  private music: GainNode;
  private noise: AudioBuffer;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private loop = 0;
  private nextTime = 0;

  /** Pass an OfflineAudioContext to render previews/tests; by default a live AudioContext. */
  constructor(ctx?: BaseAudioContext) {
    const AC = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext) : undefined;
    this.ctx = ctx ?? new AC!();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    // gentle limiter so stacked voices never clip
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    this.music = this.ctx.createGain();
    this.music.gain.value = 0.7;
    this.music.connect(this.master);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.5, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
  }

  get playing() {
    return this.timer !== null;
  }

  start() {
    if (this.timer) return;
    // don't await: on some phones resume() never settles, and the scheduler copes with a paused clock
    (this.ctx as AudioContext).resume?.().catch(() => {});
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(MASTER, now + 0.6);
    this.step = 0;
    this.loop = 0;
    this.nextTime = now + 0.05;
    this.timer = setInterval(() => this.schedule(), TICK_MS);
  }

  stop() {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.25);
    setTimeout(() => !this.timer && (this.ctx as AudioContext).suspend(), 400);
  }

  /** Pause/resume with the tab, so nothing plays in the background. */
  setHidden(hidden: boolean) {
    if (!this.timer) return;
    const live = this.ctx as AudioContext;
    if (hidden) live.suspend();
    else live.resume();
  }

  sfx(kind: Sfx) {
    if (this.timer) this.playSfx(kind, this.ctx.currentTime + 0.01);
  }

  /** Offline rendering: `loops` passes of the 4-bar loop from time 0, plus sound effects at given times. */
  render(loops: number, effects: [number, Sfx][] = []) {
    this.master.gain.value = MASTER;
    let t = 0.05;
    for (let l = 0; l < loops; l++) {
      this.loop = l;
      for (let s = 0; s < STEPS; s++, t += STEP) this.playStep(s, t);
    }
    for (const [at, kind] of effects) this.playSfx(kind, at);
    return t;
  }

  private playSfx(kind: Sfx, t: number) {
    const blip = (notes: number[], gap: number, len: number, type: OscillatorType = 'square', vol = 0.24) =>
      notes.forEach((m, k) => this.tone(hz(m), t + k * gap, len, type, vol, this.master));
    if (kind === 'next') blip([88, 93], 0.05, 0.06);
    if (kind === 'back') blip([93, 86], 0.05, 0.06);
    if (kind === 'share') blip([83, 88], 0.07, 0.25, 'triangle', 0.35);
    if (kind === 'reveal') {
      blip([72, 76, 79, 84, 88], 0.06, 0.09);
      this.tone(hz(91), t + 0.32, 0.6, 'triangle', 0.3, this.master);
    }
  }

  private schedule() {
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % STEPS;
      if (this.step === 0) this.loop++;
    }
  }

  private playStep(s: number, t: number) {
    const bar = Math.floor(s / 16);
    const inBar = s % 16;
    if (KICKS.has(inBar)) this.kick(t);
    if (CLAPS.has(inBar)) this.clap(t);
    if (inBar % 4 === 2) this.hat(t, 0.05);
    if (inBar % 2 === 0) this.tone(hz(ROOTS[bar] + BASS_FIGURE[inBar / 2]), t, STEP * 1.7, 'triangle', 0.3, this.music);
    this.tone(hz(CHORDS[bar][ARP[inBar]]), t, STEP * 0.6, 'square', 0.055, this.music);
    // the hook joins on the second time round, so the loop builds
    if (this.loop > 0) for (const [at, m, len] of HOOK) if (at === s) this.tone(hz(m), t, STEP * len * 0.9, 'square', 0.12, this.music, true);
  }

  private tone(freq: number, t: number, len: number, type: OscillatorType, vol: number, out: AudioNode, vibrato = false) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (vibrato && len > 0.2) {
      const lfo = this.ctx.createOscillator();
      const depth = this.ctx.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.value = freq * 0.006;
      lfo.connect(depth).connect(o.frequency);
      lfo.start(t + 0.12);
      lfo.stop(t + len);
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(vol * 0.5, t + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  private kick(t: number) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 0.22);
  }

  private noiseHit(t: number, len: number, vol: number, filter: BiquadFilterType, freq: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.music);
    src.start(t);
    src.stop(t + len + 0.02);
  }

  private clap(t: number) {
    this.noiseHit(t, 0.14, 0.4, 'bandpass', 1800);
  }

  private hat(t: number, vol: number) {
    this.noiseHit(t, 0.04, vol, 'highpass', 7000);
  }
}
