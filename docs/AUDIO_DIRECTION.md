# Audio Pass — zero audio currently exists; fix the single biggest gap

## Philosophy (same split as the art pipeline)
Split audio into two buckets, same honest logic as `assets/REQUIRED_ASSETS.md`:
1. **Procedurally synthesized now** — things that can genuinely sound good
   generated in code with the Web Audio API (oscillators, noise, envelopes,
   filters). This is not a lesser approach here: Genesis/arcade-era games
   *actually used* FM-synth chip audio for hits and stingers, so synthesized
   SFX is period-authentic, not a placeholder compromise, for this genre.
2. **Needs real production later** — sustained music composition and real
   character voice lines. These get an exact spec (`docs/REQUIRED_AUDIO.md`)
   so they drop in later with no code changes, same pattern as final art.
   Don't fake these as "final" — a synthesized stand-in stays obviously a
   stand-in, same honesty rule as everything else in this project.

**Hard boundary**: everything synthesized must be generated in code from
scratch (oscillators/noise/envelopes). Never rip or adapt a sample from an
existing game, sound-alike library, or copyrighted source.

## 1. New module: `src/audio/SoundEngine.ts`
A thin wrapper around the Web Audio API (Phaser's `this.sound` can host it,
but build the synthesis yourself — don't depend on pre-rendered files for
the procedural bucket). Responsibilities:
- One shared `AudioContext`.
- **Mobile/browser autoplay gotcha**: browsers (especially mobile Safari/
  Chrome) block audio until a user gesture. Resume/unlock the context on
  the first touch or button press (the existing touch controls already
  give you this moment) — verify audio actually plays on a cold load, not
  just after a keyboard devtools session where this is easy to miss.
- A small synthesis toolkit: tone(freq, type, duration, envelope),
  noiseBurst(duration, filterFreq, envelope), simple pitch-sweep, simple
  ADSR envelope helper. Build hits/stingers by layering these.
- A mute toggle and a master volume, wired into `src/core/options.ts`
  alongside the existing URL options, plus an in-game mute button (HUD
  corner, must not collide with existing HUD-safe-area rules in
  `docs/TECH_SPEC.md`).

## 2. Procedural SFX needed now
Build each as a short layered synth patch (noise burst + pitched tone +
envelope), tuned per character's established identity from
`docs/GAME_DESIGN.md` (Kessa = electric/cyan, Brom = heavy/ember):
- **Hit impacts**, 3 weights × 2 characters' flavor (6 total, reuse/layer
  rather than fully separate patches): Light = short, crisp, high-pass;
  Heavy = deeper thump + longer tail; Special = the weight's thump plus
  Kessa's electric crackle (short noise burst through a resonant filter)
  or Brom's metal clang (a short detuned tone pair).
- **Footstep/landing** taps — very quiet, just enough to feel weight (Brom's
  landing noticeably heavier/lower-pitched than Kessa's).
- **Whiff** (attack that doesn't connect) — a light "woosh" (filtered noise
  sweep), quieter than any impact sound, so hits are never ambiguous with
  misses.
- **UI blips**: button confirm, button press (touch controls), round-pip
  change.
- **Stingers**: short synthesized musical phrases (arpeggio or simple
  chiptune riff, 1-3 seconds) for: "ROUND 1" banner-in, "FIGHT!" banner-in,
  K.O., and a slightly longer victory fanfare on match end. These are the
  highest-value items on this list for "next-level" feel — give them real
  attention, not just a beep.
- **Light "exertion" vocalization stand-in**: a short pitched/filtered noise
  burst shaped to read as an effort grunt on Heavy/Special attacks and on
  taking a Heavy hit — NOT an attempt at a real voice, just enough texture
  that attacks don't feel silent. Must be clearly a stylized synth sound,
  not trying to pass as speech. Document in `docs/REQUIRED_AUDIO.md` that
  real voice lines are the eventual replacement for this.

## 3. `docs/REQUIRED_AUDIO.md` — spec for what needs real production
Same spirit as `assets/REQUIRED_ASSETS.md`. For each of the following,
specify exact format (loop points if looping, sample rate, length,
mood/tempo description, where it hooks into the code) so a composer/voice
actor's output drops in later with no code changes:
- Stage music loop ("Scrapyard Docks at Dusk" — moody, mid-tempo,
  industrial-but-melodic, loopable without a seam).
- Victory fanfare (if a composed replacement for the synthesized stinger
  is wanted later).
- Character voice lines: a short attack-effort line and a hit-reaction
  line per fighter, per `docs/GAME_DESIGN.md`'s personality (Kessa:
  cocky/energetic; Brom: stoic/economical) — plus a KO line each.
- Crowd ambience loop (low, textured, non-distracting — must stay under
  the fighters/hits in the mix, never compete with them).

## 4. Mixing & testing
- Master volume should keep hit SFX and stingers clearly above footstep/
  ambience layers — hits must always read even with everything else
  playing.
- Verify on an actual cold load (not just a devtools session already
  "warmed up") that audio plays after the first touch input, per the
  autoplay-unlock requirement above — this is the #1 way mobile audio
  silently fails and looks "fine" in every desktop test.
- Mute toggle must fully silence output, and the setting should persist
  across a session (in-memory is fine for this pass).
- Re-run the full existing regression (`npm run qa`, screenshots) — audio
  must not affect any visual check. Add a basic automated check that each
  defined sound actually fires on its trigger event (SFX event hooks, not
  waveform analysis) so this doesn't silently rot later.

## What this pass does NOT include
Composed music, real voice acting, and crowd samples are specified in
`docs/REQUIRED_AUDIO.md` but not produced in this pass — same honest
boundary as the art pipeline. Report the synthesized stand-ins as
stand-ins, not final audio.
