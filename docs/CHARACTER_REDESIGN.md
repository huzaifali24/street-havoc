# Character Redesign — fix the "stick figure" problem

## Why this exists
The current `tools/art/painter-fighters.js` builds each fighter from bare
primitives — circles for joints, thin rectangles for limbs — essentially a
posable ball-and-stick rig with a color fill. The `docs/ART_DIRECTION.md`
polish pass (shading bands, rim-light, facial glint) made that rig *more
detailed*, but detail on a rig with no real silhouette still reads as
programmer art, not a designed character. That's the actual complaint:
"too basic," "don't like the characters."

This doc replaces that rig-level shape language with real costume
silhouettes, while staying 100% procedural/code-driven (no hand-painted
bitmaps, no new art pipeline, no external tools) — same reasons as before:
fast to iterate, animates automatically, stays data-driven.

**This is a silhouette/costume redesign only.** Do not touch animation
timing, the state machine, hitbox/hurtbox data, or anything in
`FighterController.ts` / `kessa.ts` / `brom.ts`'s *gameplay* fields (frame
counts, `ticks`, `phases`, `hitboxes` stay as-is unless a new costume shape
physically requires a hurtbox-fit change — hurtboxes are auto-fitted to
opaque pixels per `assets/REQUIRED_ASSETS.md`, so this should Just Work).

## The core fix: build from costume shapes, not bare limbs
For each body part, replace "colored rectangle/circle" with a **silhouette
shape that implies clothing/gear**, specifically:
- **Torso**: not a straight-sided rectangle. Give it a drawn silhouette
  with a waist taper and a hem — i.e. render a jacket/vest/harness shape
  *as the torso's outline*, not as a flat overlay on top of a rectangle.
  Add a collar notch and a hem flare/split at the bottom so the silhouette
  has at least 2 concave/convex features, not a straight box.
- **Limbs (upper arm/forearm, thigh/shin)**: taper them (wider at the
  joint nearest the torso, narrower towards the hand/foot) and add a cuff
  — a 1-2px wide band in a secondary shade at wrist and ankle — so each
  limb reads as a sleeve/pant-leg, not a bare bar.
- **Hands/feet**: replace plain circles/blobs with an actual glove/boot
  silhouette — a boot needs a flat sole + a distinct heel notch; a glove
  needs a thumb bump, even at this scale a 2-3px notch sells it.
- **Head**: the hair/headgear shape must be part of the head silhouette,
  not a thin flag floating off it. Add one asymmetric read so the head
  isn't a plain circle — a visor edge, a brim, a swept hair mass with a
  clear directional point.
- **Outline**: confirm there's a consistent 1px dark outline around the
  full exterior silhouette (add one if there isn't) — this alone does a
  lot to make a shape read as "a character" instead of "flat shapes on a
  background."

## Per-fighter direction (stay within existing palettes from GAME_DESIGN.md)
### Kessa "Voltfist" Reyes
- Torso: a fitted combat jacket silhouette — short standing collar, a
  diagonal zip/seam line (just a 1px color-break, not literal zipper
  detail) from shoulder to opposite hip for a dynamic asymmetric read,
  hem cuts up at the sides (not a flat bottom edge) to support her kicks
  visually.
- Arms: fingerless gloves with visible knuckle-plate block (a small
  rectangle of the yellow-white trim color across the knuckles) — this is
  her single strongest new silhouette read since her hands lead on every
  attack.
- Legs: a wide cuffed boot-top (the existing yellow trim, but as a real
  boot-shaft shape, not a sock blob) + a slim lower leg.
- Head: ponytail becomes a fuller, layered shape (2-3 overlapping streak
  shapes instead of one flat flag) so it has volume, plus keep the
  visor/eye glint from the last pass.
- Net effect: should read, in silhouette alone, as "lean fighter in a
  tactical jacket," not "thin figure with a flag on its head."

### Brom Hatch
- Torso: a forge apron/chest-guard silhouette — a thick plate across the
  upper chest and one shoulder (asymmetric, implying armor/work gear),
  with the existing ember-orange seams running along its edge, not
  floating in the middle of a flat rectangle.
- Arms: the existing wrapped-forearm gauntlets stay, but thicken the
  upper arm with a clear short-sleeve cuff break so the arm doesn't read
  as a uniform tube from shoulder to wrist.
- Legs: heavy boots need a visible separate sole block (darker shade,
  flat bottom) distinct from the boot shaft — currently they likely read
  as one blob.
- Head: keep bald/helmet-ish silhouette, but add a brow-ridge shadow
  shape (already partly planned in the last pass) as a real silhouette
  notch, not just a shading line — it should be visible in flat black too.
- Net effect: should read as "armored heavy brawler," not "wide figure
  with circle hands."

## Required self-check: the silhouette test
Before claiming this done, render each fighter's **Idle frame as a flat
black silhouette** (no color, no shading, just the opaque-pixel shape) at
actual in-game size, for both characters side by side. Save it to
`tests/output/silhouette_check.png`. Look at it and confirm:
- [ ] Kessa reads as a distinct design (jacket shape, gloves, layered
      hair) in silhouette alone, not a rig of circles and bars.
- [ ] Brom reads as a distinct design (chest-plate, boot soles, brow
      shadow) in silhouette alone.
- [ ] The two silhouettes are clearly different from each other at a
      glance (this was already true for overall proportions — confirm
      it's still true, and ideally stronger, with the new costume shapes).
If a silhouette still looks like a bare rig, that specific part failed —
fix it before moving on, don't just add more color detail on top.

## Then: full regression
Re-run `npm run qa` and the screenshot pass. All existing checks must
still pass (hitboxes are auto-fit to opaque pixels, so a bigger/different
silhouette shape can shift hurtbox size slightly — that's expected and
fine; a hitbox landing visibly off the new sprite is not). Visually check
the three-aspect-ratio screenshots again too, same as every prior pass —
new costume shapes must not break contrast against the stage or bust the
HUD-safe-area rules.

## What this does NOT include
Same honest boundary as before: this is still procedural/code-generated
art, not hand-drawn final art. It should look like a *designed character*
now, not a rig — but "hand-crafted pixel art" quality is still a separate,
later decision (see the three options discussed with the user). Don't
claim more than "the rig now has real costume silhouettes" in the report.
