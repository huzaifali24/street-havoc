// Every procedural sound in the game, built by layering SoundEngine primitives.
// All original: oscillators + noise + filters + envelopes, no samples, no borrowed tunes.
//
// Character flavour (docs/GAME_DESIGN.md): Kessa = electric/cyan (bright, crackling, fast),
// Brom = heavy/ember (low, metallic clang, long tails).
import type { SoundEngine } from './SoundEngine';

export const SOUND_NAMES = [
  'hit_light_kessa', 'hit_heavy_kessa', 'hit_special_kessa',
  'hit_light_brom', 'hit_heavy_brom', 'hit_special_brom',
  'step_kessa', 'step_brom', 'land_kessa', 'land_brom',
  'whiff',
  'grunt_kessa', 'grunt_brom', 'hurt_kessa', 'hurt_brom',
  'ui_press', 'ui_confirm', 'ui_pip',
  'stinger_round', 'stinger_fight', 'stinger_ko', 'stinger_victory',
] as const;
export type SoundName = typeof SOUND_NAMES[number];

type Patch = (e: SoundEngine, t: number) => void;
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ---------------------------------------------------------------- shared layers
/** body thump of a solid hit: sine pitch-drop + low noise */
function thump(e: SoundEngine, t: number, from: number, to: number, len: number, gain: number) {
  e.tone({ freq: from, sweepTo: to, sweepTime: len * 0.8, type: 'sine', dur: len * 0.4, gain, when: t, bus: 'sfx', env: { a: 0.002, d: len * 0.4, s: 0.5, r: len * 0.6 } });
  e.noise({ dur: len * 0.5, gain: gain * 0.6, when: t, bus: 'sfx', filter: 'lowpass', freq: 1500, sweepTo: 260, env: { a: 0.001, d: 0.04, s: 0.4, r: len * 0.6 } });
}
/** Kessa's electric crackle: micro-bursts through a resonant band-pass + a falling zap */
function crackle(e: SoundEngine, t: number, n: number, gain: number) {
  for (let i = 0; i < n; i++) {
    const f = 2400 + ((i * 1637) % 3200);
    e.noise({ dur: 0.012, gain, when: t + i * 0.022, bus: 'sfx', filter: 'bandpass', freq: f, Q: 14, env: { a: 0.001, d: 0.008, s: 0.3, r: 0.02 } });
  }
  e.tone({ freq: 1900, sweepTo: 320, type: 'sawtooth', dur: 0.06, gain: gain * 0.45, when: t, bus: 'sfx', filter: { type: 'bandpass', freq: 1800, Q: 3 }, env: { a: 0.001, d: 0.05, s: 0.3, r: 0.08 } });
}
/** Brom's metal clang: detuned inharmonic tone pair with a long ring */
function clang(e: SoundEngine, t: number, gain: number) {
  e.tone({ freq: 311, type: 'triangle', dur: 0.08, gain, when: t, bus: 'sfx', env: { a: 0.001, d: 0.06, s: 0.5, r: 0.45 } });
  e.tone({ freq: 329, type: 'triangle', dur: 0.08, gain: gain * 0.8, when: t, bus: 'sfx', env: { a: 0.001, d: 0.06, s: 0.5, r: 0.4 } });
  e.tone({ freq: 787, type: 'square', dur: 0.04, gain: gain * 0.25, when: t, bus: 'sfx', filter: { type: 'bandpass', freq: 800, Q: 6 }, env: { a: 0.001, d: 0.05, s: 0.3, r: 0.3 } });
}
/** crisp high-passed snap for light hits */
function snap(e: SoundEngine, t: number, toneFrom: number, gain: number) {
  e.noise({ dur: 0.035, gain, when: t, bus: 'sfx', filter: 'highpass', freq: 2200, env: { a: 0.001, d: 0.02, s: 0.3, r: 0.04 } });
  e.tone({ freq: toneFrom, sweepTo: toneFrom / 2, type: 'square', dur: 0.025, gain: gain * 0.45, when: t, bus: 'sfx', env: { a: 0.001, d: 0.02, s: 0.3, r: 0.03 } });
}
/** stylised effort "grunt": a buzzy pitched tone through a vowel-ish band-pass + breath noise.
 *  Deliberately synthetic — a stand-in until real voice lines exist (docs/REQUIRED_AUDIO.md). */
function grunt(e: SoundEngine, t: number, f0: number, f1: number, formant: number, len: number, gain: number) {
  e.tone({ freq: f0, sweepTo: f1, type: 'sawtooth', dur: len, gain, when: t, bus: 'voice', filter: { type: 'bandpass', freq: formant, Q: 4 }, env: { a: 0.01, d: 0.04, s: 0.6, r: 0.06 } });
  e.noise({ dur: len * 0.7, gain: gain * 0.5, when: t, bus: 'voice', filter: 'bandpass', freq: formant * 1.4, Q: 3, env: { a: 0.01, d: 0.04, s: 0.4, r: 0.05 } });
}
/** one chiptune note on the stinger bus */
function note(e: SoundEngine, t: number, m: number, len: number, gain: number, type: OscillatorType = 'square') {
  e.tone({ freq: midi(m), type, dur: len * 0.8, gain, when: t, bus: 'stinger', env: { a: 0.004, d: 0.05, s: 0.55, r: Math.min(0.25, len * 0.6) } });
}
function hat(e: SoundEngine, t: number, gain = 0.25) {
  e.noise({ dur: 0.02, gain, when: t, bus: 'stinger', filter: 'highpass', freq: 6000, env: { a: 0.001, d: 0.015, s: 0.2, r: 0.03 } });
}
function snare(e: SoundEngine, t: number, gain = 0.5) {
  e.noise({ dur: 0.06, gain, when: t, bus: 'stinger', filter: 'bandpass', freq: 1800, Q: 0.7, env: { a: 0.001, d: 0.04, s: 0.3, r: 0.1 } });
  e.tone({ freq: 220, sweepTo: 140, type: 'triangle', dur: 0.04, gain: gain * 0.6, when: t, bus: 'stinger', env: { a: 0.001, d: 0.03, s: 0.3, r: 0.06 } });
}

export const PATCHES: Record<SoundName, Patch> = {
  // ---------------------------------------------------------------- hits (3 weights x 2 flavours)
  hit_light_kessa: (e, t) => { snap(e, t, 1500, 0.55); crackle(e, t, 1, 0.35); },
  hit_light_brom: (e, t) => { snap(e, t, 700, 0.6); e.tone({ freq: 180, sweepTo: 90, type: 'sine', dur: 0.04, gain: 0.5, when: t, bus: 'sfx', env: { a: 0.001, d: 0.03, s: 0.3, r: 0.05 } }); },
  hit_heavy_kessa: (e, t) => { thump(e, t, 170, 55, 0.22, 0.9); snap(e, t, 1100, 0.4); },
  hit_heavy_brom: (e, t) => { thump(e, t, 130, 38, 0.34, 1.0); e.noise({ dur: 0.08, gain: 0.45, when: t, bus: 'sfx', filter: 'lowpass', freq: 900, env: { a: 0.001, d: 0.05, s: 0.4, r: 0.25 } }); },
  hit_special_kessa: (e, t) => { thump(e, t, 170, 55, 0.24, 0.85); crackle(e, t + 0.01, 6, 0.55); },
  hit_special_brom: (e, t) => { thump(e, t, 125, 36, 0.36, 0.95); clang(e, t + 0.005, 0.42); },

  // ---------------------------------------------------------------- foley (quiet)
  step_kessa: (e, t) => e.noise({ dur: 0.02, gain: 0.45, when: t, bus: 'foley', filter: 'lowpass', freq: 520, env: { a: 0.001, d: 0.015, s: 0.3, r: 0.03 } }),
  step_brom: (e, t) => {
    e.noise({ dur: 0.035, gain: 0.55, when: t, bus: 'foley', filter: 'lowpass', freq: 300, env: { a: 0.001, d: 0.02, s: 0.4, r: 0.05 } });
    e.tone({ freq: 75, type: 'sine', dur: 0.04, gain: 0.5, when: t, bus: 'foley', env: { a: 0.001, d: 0.03, s: 0.3, r: 0.06 } });
  },
  land_kessa: (e, t) => e.noise({ dur: 0.05, gain: 0.7, when: t, bus: 'foley', filter: 'lowpass', freq: 700, env: { a: 0.001, d: 0.03, s: 0.4, r: 0.06 } }),
  land_brom: (e, t) => {
    e.tone({ freq: 95, sweepTo: 38, type: 'sine', dur: 0.1, gain: 1.0, when: t, bus: 'foley', env: { a: 0.001, d: 0.08, s: 0.4, r: 0.18 } });
    e.noise({ dur: 0.14, gain: 0.9, when: t, bus: 'foley', filter: 'lowpass', freq: 360, env: { a: 0.002, d: 0.06, s: 0.5, r: 0.2 } });
  },
  whiff: (e, t) => e.noise({ dur: 0.12, gain: 0.18, when: t, bus: 'sfx', filter: 'bandpass', freq: 700, sweepTo: 2600, Q: 1.2, env: { a: 0.03, d: 0.05, s: 0.5, r: 0.06 } }),

  // ---------------------------------------------------------------- exertion / hurt stand-ins (stylised, not speech)
  grunt_kessa: (e, t) => grunt(e, t, 240, 195, 950, 0.11, 0.55),
  grunt_brom: (e, t) => grunt(e, t, 112, 86, 560, 0.16, 0.6),
  hurt_kessa: (e, t) => grunt(e, t, 330, 215, 1100, 0.09, 0.5),
  hurt_brom: (e, t) => grunt(e, t, 150, 96, 620, 0.12, 0.55),

  // ---------------------------------------------------------------- UI blips
  ui_press: (e, t) => e.tone({ freq: 520, type: 'triangle', dur: 0.025, gain: 0.5, when: t, bus: 'ui', env: { a: 0.001, d: 0.02, s: 0.3, r: 0.03 } }),
  ui_confirm: (e, t) => {
    e.tone({ freq: 660, type: 'square', dur: 0.04, gain: 0.35, when: t, bus: 'ui', env: { a: 0.001, d: 0.03, s: 0.4, r: 0.03 } });
    e.tone({ freq: 990, type: 'square', dur: 0.06, gain: 0.35, when: t + 0.06, bus: 'ui', env: { a: 0.001, d: 0.04, s: 0.4, r: 0.06 } });
  },
  ui_pip: (e, t) => {
    e.tone({ freq: 1320, type: 'triangle', dur: 0.03, gain: 0.45, when: t, bus: 'ui', env: { a: 0.001, d: 0.03, s: 0.4, r: 0.3 } });
    e.tone({ freq: 1980, type: 'triangle', dur: 0.03, gain: 0.25, when: t + 0.002, bus: 'ui', env: { a: 0.001, d: 0.03, s: 0.3, r: 0.25 } });
  },

  // ---------------------------------------------------------------- stingers (original chiptune phrases)
  // ROUND N: rising arpeggio over a pulsing bass, closing on an open fifth (~1.1 s)
  stinger_round: (e, t) => {
    const s = 0.085;
    [57, 60, 64, 69, 72].forEach((m, i) => { note(e, t + i * s, m, s * 1.1, 0.32); hat(e, t + i * s, 0.12); });
    note(e, t + 5 * s, 76, 0.55, 0.34); note(e, t + 5 * s, 69, 0.55, 0.2, 'triangle');
    [45, 45, 52, 45].forEach((m, i) => note(e, t + i * s * 1.6, m, s * 1.4, 0.4, 'triangle'));
    snare(e, t + 5 * s, 0.45);
  },
  // FIGHT!: two hard stabs, an upward sweep, and a bright landing chord (~0.8 s)
  stinger_fight: (e, t) => {
    [[50, 57], [52, 59]].forEach(([a, b], i) => {
      note(e, t + i * 0.12, a, 0.09, 0.4); note(e, t + i * 0.12, b, 0.09, 0.3); snare(e, t + i * 0.12, 0.5);
    });
    e.tone({ freq: 260, sweepTo: 1300, type: 'square', dur: 0.18, gain: 0.18, when: t + 0.24, bus: 'stinger', env: { a: 0.01, d: 0.1, s: 0.6, r: 0.05 } });
    [64, 71, 76].forEach((m) => note(e, t + 0.44, m, 0.35, 0.26));
    note(e, t + 0.44, 40, 0.4, 0.45, 'triangle');
    e.noise({ dur: 0.25, gain: 0.35, when: t + 0.44, bus: 'stinger', filter: 'highpass', freq: 3500, env: { a: 0.001, d: 0.08, s: 0.3, r: 0.3 } });
  },
  // K.O.: a deep boom and crash, then a falling arpeggio that settles low (~1.5 s)
  stinger_ko: (e, t) => {
    e.tone({ freq: 110, sweepTo: 32, type: 'sine', dur: 0.5, gain: 0.8, when: t, bus: 'stinger', env: { a: 0.002, d: 0.2, s: 0.6, r: 0.5 } });
    e.noise({ dur: 0.9, gain: 0.5, when: t, bus: 'stinger', filter: 'lowpass', freq: 5000, sweepTo: 250, env: { a: 0.002, d: 0.2, s: 0.4, r: 0.5 } });
    [79, 74, 70, 67, 62, 58].forEach((m, i) => note(e, t + 0.18 + i * 0.09, m, 0.09, 0.26));
    note(e, t + 0.18 + 6 * 0.09, 55, 0.6, 0.3); note(e, t + 0.18 + 6 * 0.09, 43, 0.6, 0.4, 'triangle');
  },
  // victory fanfare: a short original phrase with harmony, bass and drums (~2.7 s)
  stinger_victory: (e, t) => {
    const b = 0.15;
    const lead: [number, number][] = [[67, 1], [72, 1], [76, 1], [79, 3], [76, 1], [79, 1], [84, 4]];
    const harm: [number, number][] = [[64, 1], [67, 1], [72, 1], [76, 3], [72, 1], [76, 1], [79, 4]];
    let at = t;
    lead.forEach(([m, d], i) => { note(e, at, m, d * b, 0.3); note(e, at, harm[i][0], d * b, 0.16, 'triangle'); at += d * b; });
    [48, 48, 55, 55, 53, 53, 48, 48].forEach((m, i) => note(e, t + i * b * 1.5, m, b * 1.3, 0.42, 'triangle'));
    for (let i = 0; i < 12; i++) { hat(e, t + i * b, 0.1); if (i % 4 === 2) snare(e, t + i * b, 0.35); }
    snare(e, at - 4 * b, 0.5);
    e.noise({ dur: 0.6, gain: 0.25, when: at - 4 * b, bus: 'stinger', filter: 'highpass', freq: 4000, env: { a: 0.002, d: 0.1, s: 0.4, r: 0.6 } });
  },
};
