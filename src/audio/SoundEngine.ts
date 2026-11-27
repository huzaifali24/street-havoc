// Procedural audio engine (docs/AUDIO_DIRECTION.md). Everything in the "synthesized now"
// bucket is generated here from oscillators, noise, filters and envelopes — no samples.
//
// Graph:  patch voices -> bus (sfx | stinger | voice | foley | ui | music) -> master -> analyser -> speakers
// The analyser is a measurement tap (tests read output level from it); it doesn't colour the sound.
//
// Mobile/browser autoplay: the AudioContext starts "suspended" until a user gesture. We resume
// it (and play a 1-sample silent buffer, which iOS Safari needs) on the first touch / pointer /
// key event. Sounds requested before that are logged but not rendered.
import { PATCHES, type SoundName } from './patches';
import { AUDIO_FILES, type AudioFileDef, type AudioFileKey } from './audioManifest';

export type BusName = 'sfx' | 'stinger' | 'voice' | 'foley' | 'ui' | 'music';

/** Relative bus levels: hits + stingers on top, foley (footsteps) and ambience well underneath. */
const BUS_GAIN: Record<BusName, number> = { sfx: 0.9, stinger: 0.62, voice: 0.38, foley: 0.2, ui: 0.42, music: 0.32 };

export interface Env { a?: number; d?: number; s?: number; r?: number }

const MUTE_KEY = 'sh16.muted';

export class SoundEngine {
  readonly ctx: BaseAudioContext | null;
  /** offline engines render into an OfflineAudioContext (QA measurement); no unlock, no files */
  private readonly offline: boolean;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buses = {} as Record<BusName, GainNode>;
  private noiseBuf: AudioBuffer | null = null;
  private files = new Map<AudioFileKey, AudioBuffer>();
  private loops = new Map<AudioFileKey, AudioBufferSourceNode>();
  muted: boolean;
  volume: number;
  /** every play() request, rendered or not — used by the QA trigger checks */
  readonly log: { name: string; at: number; rendered: boolean }[] = [];
  onMuteChange: ((m: boolean) => void) | null = null;

  constructor(opts: { muted?: boolean | null; volume?: number; context?: BaseAudioContext }) {
    const stored = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(MUTE_KEY) : null;
    this.muted = opts.muted ?? (stored === '1');
    this.volume = Math.max(0, Math.min(1, opts.volume ?? 0.8));
    this.offline = !!opts.context;
    const AC = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    this.ctx = opts.context ?? (AC ? new AC() : null);
    if (!this.ctx) return;
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    // gentle safety limiter so stacked hits never clip harshly
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.12;
    this.analyser = (ctx as AudioContext).createAnalyser();
    this.analyser.fftSize = 2048;
    this.master.connect(comp); comp.connect(this.analyser); this.analyser.connect(ctx.destination);
    (Object.keys(BUS_GAIN) as BusName[]).forEach((b) => {
      const g = ctx.createGain(); g.gain.value = BUS_GAIN[b]; g.connect(this.master!); this.buses[b] = g;
    });
    // 1 s of white noise reused by every noise voice
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (this.offline) return;
    this.installUnlock();
    void this.loadOptionalFiles();
  }

  get state(): string { return this.ctx ? this.ctx.state : 'unavailable'; }
  get running(): boolean { return this.offline || this.ctx?.state === 'running'; }

  // ------------------------------------------------------------------ unlock
  private installUnlock(): void {
    const events = ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown'];
    const handler = () => {
      this.unlock();
      if (this.running) events.forEach((e) => window.removeEventListener(e, handler, true));
    };
    events.forEach((e) => window.addEventListener(e, handler, { capture: true, passive: true }));
  }

  /** Resume the context inside a user gesture (and prime iOS with a silent buffer). */
  unlock(): void {
    const ctx = this.ctx as AudioContext | null; if (!ctx || this.offline) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => { /* not inside a gesture yet; the next one retries */ });
    const src = ctx.createBufferSource(); src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination); src.start(0);
  }

  // ------------------------------------------------------------------ mute / volume
  setMuted(m: boolean): void {
    this.muted = m;
    try { sessionStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* storage unavailable */ }
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(m ? 0 : this.volume, t);
    }
    this.onMuteChange?.(m);
  }
  toggleMute(): boolean { this.setMuted(!this.muted); return this.muted; }
  setVolume(v: number): void { this.volume = Math.max(0, Math.min(1, v)); if (!this.muted) this.setMuted(false); }

  /** Current output RMS (post-master, post-mute) — 0 when silent. */
  level(): number {
    if (!this.analyser) return 0;
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  /**
   * Render one patch offline through the full mix chain (bus gain + master + limiter) and return
   * its peak and RMS. Deterministic — used by QA to check every sound is audible and the mix order.
   */
  static async measure(name: SoundName, volume = 0.8): Promise<{ peak: number; rms: number }> {
    const sr = 44100, len = sr * 3;
    const off = new OfflineAudioContext(1, len, sr);
    const eng = new SoundEngine({ muted: false, volume, context: off });
    PATCHES[name](eng, 0.01);
    const buf = await off.startRendering();
    const d = buf.getChannelData(0);
    let peak = 0, sum = 0, n = 0;
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a > 1e-4) { sum += d[i] * d[i]; n++; } }
    return { peak, rms: n ? Math.sqrt(sum / n) : 0 };
  }

  // ------------------------------------------------------------------ playback
  /** Play a procedural patch. Returns true if it was actually rendered (unlocked + unmuted). */
  play(name: SoundName): boolean {
    const rendered = !!this.ctx && this.running && !this.muted;
    this.log.push({ name, at: performance.now(), rendered });
    if (this.log.length > 500) this.log.splice(0, this.log.length - 500);
    if (!rendered) return false;
    PATCHES[name](this, this.ctx!.currentTime + 0.005);
    return true;
  }

  /** Play a produced audio file if one was dropped into assets/audio (see docs/REQUIRED_AUDIO.md). */
  hasFile(key: AudioFileKey): boolean { return this.files.has(key); }
  playFile(key: AudioFileKey, bus: BusName = 'voice'): boolean {
    const buf = this.files.get(key);
    if (!buf || !this.ctx || !this.running || this.muted) return false;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.connect(this.buses[bus]); src.start();
    return true;
  }
  /** Start a seamless loop (music / crowd) if its file exists; loop points come from the manifest. */
  startLoop(key: AudioFileKey, bus: BusName): void {
    const buf = this.files.get(key); const ctx = this.ctx;
    if (!buf || !ctx || this.loops.has(key)) return;
    const def: AudioFileDef = AUDIO_FILES[key];
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    if (def.loopStart != null) src.loopStart = def.loopStart;
    if (def.loopEnd != null) src.loopEnd = def.loopEnd;
    src.connect(this.buses[bus]); src.start();
    this.loops.set(key, src);
  }
  stopLoop(key: AudioFileKey): void { this.loops.get(key)?.stop(); this.loops.delete(key); }

  private async loadOptionalFiles(): Promise<void> {
    const ctx = this.ctx; if (!ctx) return;
    await Promise.all((Object.keys(AUDIO_FILES) as AudioFileKey[]).map(async (key) => {
      try {
        const res = await fetch(AUDIO_FILES[key].path);
        const type = res.headers.get('content-type') || '';
        if (!res.ok || !type.startsWith('audio/')) return;   // dev servers answer missing files with index.html
        this.files.set(key, await ctx.decodeAudioData(await res.arrayBuffer()));
      } catch { /* not produced yet — synthesized stand-ins are used */ }
    }));
  }

  // ------------------------------------------------------------------ synthesis toolkit
  bus(b: BusName): GainNode { return this.buses[b]; }

  /** ADSR on a gain param: attack to peak, decay to sustain level, hold to `dur`, release to silence. */
  envelope(p: AudioParam, t0: number, peak: number, dur: number, e: Env = {}): number {
    const a = e.a ?? 0.004, d = e.d ?? 0.05, s = e.s ?? 0.4, r = e.r ?? 0.08;
    p.cancelScheduledValues(t0);
    p.setValueAtTime(0.0001, t0);
    p.linearRampToValueAtTime(peak, t0 + a);
    p.exponentialRampToValueAtTime(Math.max(0.0001, peak * s), t0 + a + d);
    const hold = Math.max(t0 + a + d, t0 + dur);
    p.setValueAtTime(Math.max(0.0001, peak * s), hold);
    p.exponentialRampToValueAtTime(0.0001, hold + r);
    return hold + r;
  }

  /** Oscillator voice with optional pitch sweep, detune and filter. */
  tone(o: {
    freq: number; type?: OscillatorType; dur: number; gain: number; when: number; bus: BusName;
    env?: Env; sweepTo?: number; sweepTime?: number; detune?: number; filter?: { type: BiquadFilterType; freq: number; Q?: number };
  }): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator(); osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(o.freq, o.when);
    if (o.sweepTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.sweepTo), o.when + (o.sweepTime ?? o.dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    let node: AudioNode = osc;
    if (o.filter) { const f = ctx.createBiquadFilter(); f.type = o.filter.type; f.frequency.value = o.filter.freq; f.Q.value = o.filter.Q ?? 1; osc.connect(f); node = f; }
    node.connect(g); g.connect(this.buses[o.bus]);
    const end = this.envelope(g.gain, o.when, o.gain, o.dur, o.env);
    osc.start(o.when); osc.stop(end + 0.02);
  }

  /** Filtered noise burst with optional filter-frequency sweep (whooshes, crackle, hits). */
  noise(o: {
    dur: number; gain: number; when: number; bus: BusName; env?: Env;
    filter: BiquadFilterType; freq: number; Q?: number; sweepTo?: number; rate?: number;
  }): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    src.playbackRate.value = o.rate ?? 1;
    const f = ctx.createBiquadFilter(); f.type = o.filter; f.frequency.setValueAtTime(o.freq, o.when); f.Q.value = o.Q ?? 0.8;
    if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.sweepTo), o.when + o.dur);
    const g = ctx.createGain();
    src.connect(f); f.connect(g); g.connect(this.buses[o.bus]);
    const end = this.envelope(g.gain, o.when, o.gain, o.dur, o.env);
    src.start(o.when, Math.random() * 0.5); src.stop(end + 0.02);
  }
}
