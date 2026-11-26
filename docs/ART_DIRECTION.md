# Art & Presentation Polish Pass — target: ~75% complete

Milestone 1 (stage + 2 fighters, full combat, responsive camera, 186/186
tests passing) is functionally done. This pass pushes **fidelity and
arcade-game presentation** so the slice reads as a real, polished product —
without yet doing final hand-authored art or device testing (those remain
the honest last 25%, see "What stays out of scope" below).

## Hard boundary (do not cross)
Genre feel is the goal, not reproduction. Classic arcade-fighter *tropes*
(VS screens, round banners, combo counters, health-bar portraits, crowd
silhouettes) are genre conventions, not anyone's IP — use them freely.
What's off-limits is anything that reads as a specific existing game's
actual content:
- DON'T: reuse Street Fighter/Mortal Kombat/Sega character silhouettes,
  outfits, color-coding (e.g. a white gi + red headband, a blonde
  flat-top), named moves copied verbatim (e.g. "Hadouken"), specific stage
  layouts, or any logo/wordmark styling that imitates a real game's.
- DO: original character art (already defined in GAME_DESIGN.md), original
  typography, original "FIGHT!" banner design, original crowd shapes —
  genre-authentic, not game-specific.
If in doubt on any single asset, keep it generic/abstract rather than
detailed — an indistinct silhouette can't infringe; a detailed copy can.

## 1. Presentation layer (new)
- **VS intro screen** (plays once before round 1): both fighters' bust
  portraits (new small original headshot art, ~96×96px) facing each other
  on a darkened/blurred stage backdrop, names below each portrait, a bold
  original "VS" mark between them. Hold ~1.5s, then cut to the fight.
- **Round banner**: "ROUND 1" flashes in, holds briefly, flashes out, then
  "FIGHT!" flashes in/out the same way, both fighters locked (no input)
  until "FIGHT!" clears. Reuse this for a rematch too ("ROUND 1" again is
  fine — no multi-round scoring needed yet, best-of-1 is okay for this
  pass).
- **Combo counter**: small original numeral + "HIT" readout that appears
  near the damaged fighter when 2+ hits land within a short window (reset
  on a gap), fades out after. Keep it small and off to the side — must not
  sit on top of either fighter (reuse the HUD safe-area rules in
  TECH_SPEC.md).
- **Win screen flavor line**: one short original one-line quote per
  fighter on round win, under the existing "<NAME> WINS" text —
  reinforcing personality (Kessa: cocky/playful; Brom: stoic/economical).
  Write 2–3 line variants per fighter and pick one at random so it's not
  identical every time.
- **Health bar portraits**: add the new small headshot art (from the VS
  screen) as a chip at the health-bar end nearest each fighter's name.
- **Health bar damage trail**: when hit, the bar should drop to the new
  value immediately but leave a brief lighter "ghost" segment behind that
  drains out over ~0.4s — standard arcade-fighter juice, cheap to read.

## 2. Impact feel polish
- **Screen shake**: a few pixels, 2–4 ticks, on Heavy and Special hits
  only (not Light — keep Light crisp/snappy, not shaky). Must stay subtle
  per the original brief's "no excessive effects" rule — this is a nudge,
  not a camera flail.
- **Hit spark refinement**: reuse the existing restrained spark VFX but
  vary it slightly by attack weight (Light = small single spark, Heavy/
  Special = slightly larger, still brief, still not screen-filling).

## 3. Fighter art fidelity pass (same procedural pipeline, more detail)
Working in `tools/art/painter-fighters.js` (keep it data/procedural —
don't hand-paint bitmaps, we're improving the generator, not abandoning
it):
- Add a third shading band (currently flat/2-tone in places) per major
  limb/torso segment for more depth, still within the 12–20 color budget
  per character.
- Add minimal facial readability: Kessa gets a small visor/eye glint
  (2–3 pixels) so her face isn't a blank shape; Brom gets a simple
  brow/jaw shadow line for a stoic, weighty expression. Keep both
  abstract/iconic, not detailed faces — this is 16-bit-era economy, not a
  portrait.
- Add a rim-light accent pass: a 1px cyan-white rim on Kessa during her
  Special's active frames; a 1px ember-orange rim on Brom during his
  Heavy/Special active frames. This should read as "charged up," reusing
  colors already in each palette — no new hues.
- Add a small dust-kick particle (reuse existing restrained particle
  system) on alternating footsteps during Walk, and on Jump landings
  (Brom's landing already describes a dust VFX in GAME_DESIGN.md — make
  sure it's actually wired in, and add a lighter version for Kessa's
  landing too).

## 4. Stage fidelity pass
Working in `tools/art/painter-stage.js`:
- Add a **faint, indistinct crowd silhouette** low in the background layer,
  behind the existing fence/crates — simple dark rounded-blob shapes
  implying spectators at a dockside match, no individual figures, no
  detail, very low contrast against the sky so it never competes with the
  fighters. This is the single biggest "arcade fighting game" presentation
  cue to add.
- Keep every existing no-seam / no-black-bar / contrast rule from
  TECH_SPEC.md — this pass must not regress any of the 186 passing checks.

## What this pass does NOT include (the honest remaining ~25%)
- Final hand-authored pixel art (current art stays procedurally generated,
  just higher-fidelity — `assets/REQUIRED_ASSETS.md` stays the source of
  truth for anyone replacing it later).
- Real device/touchscreen testing (browser/Playwright only, still).
- Capacitor mobile packaging.
- Any roster/stage expansion beyond the two fighters and one stage.
Don't claim any of the above as done in the end-of-session report.

## Definition of "~75% complete" for this project
- Core combat system, camera, HUD, controls: done (Milestone 1).
- Presentation layer + art fidelity pass (this doc): done once implemented
  and verified.
- Final art + real-device testing + mobile packaging: intentionally still
  outstanding — that's the remaining ~25%, not a gap in this pass.

## Verification
Re-run the full existing suite (`npm run qa`, `npm run screenshots`) after
this pass — all 186 existing checks must still pass, plus visually confirm
(actually look at the new screenshots) that: the VS screen, round banner,
combo counter, and win-quote all render without covering a fighter or
going off-frame on all three aspect-ratio buckets. Add new QA checks for
any of the new systems that can be asserted on (combo counter
appears/clears correctly, screen shake only on Heavy/Special, etc.) rather
than just eyeballing them.
