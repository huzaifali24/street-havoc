# Animation Craft Pass — make every move feel heavier and more deliberate

## Why this is the biggest lever
Street-Fighter-caliber animation isn't about character design, it's about
classic 2D animation principles applied frame-by-frame: anticipation,
follow-through/overshoot, squash & stretch, secondary motion, and smear
frames on fast movement. Right now the fighters move correctly (per
`docs/GAME_DESIGN.md`'s timing contract — wind-up/impact/recovery) but
plainly: limbs snap linearly between poses with no exaggeration, no
overshoot, no secondary motion. This pass applies those principles on top
of the existing rig and timing system — still 100% procedural, no new art
pipeline, no hand-painted bitmaps.

**Scope boundary**: this changes *how poses interpolate and how many
frames exist*, not the costume/silhouette work from
`docs/CHARACTER_REDESIGN.md` (leave that alone) and not hitbox/hurtbox
*gameplay* data beyond what naturally follows from new frame counts
(hurtboxes stay auto-fit; hitbox active-frame windows should stay the same
relative fraction of each attack unless a technique below specifically
calls for a change).

## 1. Anticipation — exaggerate every wind-up
Before a strike lands, the body should visibly coil *against* the
direction of the attack first (a classic animation rule: motion reads
better when it has a small counter-movement before the main action).
- Kessa's kicks: add a visible weight-shift/coil of the hip and support
  leg before the kick extends — currently wind-up frames likely just hold
  a static ready pose; make the first wind-up frame lean *back/down*
  slightly more than the idle pose before frame 2 drives forward.
- Brom's Anvil Drop (heavy): the overhead wind-up should pull the arm back
  and *down* past vertical before it comes up — bigger, slower, more
  telegraphed anticipation fits his archetype (slow/high-reward) and
  doubles as a fairness read for the opponent.
- Target: every attack's first wind-up frame should look like a held
  spring, not a paused idle pose.

## 2. Squash & stretch
- **Impact**: on an attack's active/impact frame, stretch the striking
  limb slightly longer along its axis of motion (5-10%) for 1 frame — this
  is what makes a hit look like it's *reaching through* the target rather
  than just touching it.
- **Landing**: Brom's landing already has a squash concept per
  `docs/GAME_DESIGN.md` — confirm it's a real silhouette squash (wider,
  shorter stance for 1-2 frames) not just a VFX puff, and add a lighter
  version to Kessa's landing too (she's light/fast, so hers should be
  quick and small — 1 frame, barely-there).
- **Recovery overshoot**: after an attack's active frame, the limb should
  continue slightly *past* its extended position for one frame before
  pulling back to idle (follow-through), rather than reversing direction
  immediately. This single change usually reads as the biggest "this
  feels professionally animated" cue.

## 3. Smear frames on the fastest motion
For Kessa's Rising Spin (heavy) and Brom's Hook (light, surprisingly
quick for his size per his design) — on the single fastest in-between
frame, replace the normal pose with a smear: the striking limb drawn as
an elongated/arced silhouette sweeping between start and end position
(a classic trick for implying speed beyond what frame-rate alone can
show). Keep this to the 1-2 fastest attacks only — overusing smears on
slow/heavy moves looks wrong, it should read as "this one strike is
genuinely fast."

## 4. Secondary motion (lag)
Things attached to the body but not rigid should lag 1 frame behind the
main body motion, then catch up — this is what separates "rig" from
"character" as much as the costume redesign did:
- Kessa's ponytail/hair mass and jacket hem flare should trail behind her
  torso's motion, not move in lockstep with it.
- Brom's apron/chest-guard edge and any loose strap should have a frame
  of lag on fast direction changes (less pronounced than Kessa's — he's
  heavy, so his secondary motion should feel heavier/slower too, not
  bouncy).

## 5. Frame count targets (increase from current counts in `kessa.ts` /
`brom.ts`, keep total attack duration close to current — add frames by
subdividing existing phases, don't just make attacks slower)
- Light attacks: 4-5 → 6-7 frames (room for 1 anticipation + 1 overshoot
  frame beyond the current minimum).
- Heavy attacks: 6-7 → 8-10 frames.
- Specials: 7-9 → 10-13 frames (these are the showcase moves, they can
  support the most frames).
- Idle/walk: leave frame counts as-is — these are fine, focus budget on
  attacks where impact matters most.
- If a frame-count change shifts an attack's total duration noticeably,
  keep the *feel* (startup/active/recovery proportions) consistent with
  `docs/GAME_DESIGN.md`'s existing design rather than just padding evenly.

## 6. Hit-reaction weight differentiation
Confirm (and strengthen if needed) that a Light hit produces a small,
quick flinch and a Heavy/Special hit produces a real stagger — a bigger
pose break, a frame or two longer, maybe a slight stumble-step backward
on the heaviest hits. The hit-stop/freeze-frame system already does part
of this (per `docs/GAME_DESIGN.md`); this pass is about the *pose*
differentiation on top of that, not the freeze timing.

## Verification
- Re-generate `tests/output/attacks_kessa.png` and
  `tests/output/attacks_brom.png` (the per-frame hitbox contact sheets) —
  actually look at the new frame sequences and confirm: visible
  anticipation coil before each attack's active frame, visible overshoot
  after it, a smear frame on the two fastest attacks, hair/apron lag
  visible across a few consecutive frames.
- Re-run `npm run qa` — all existing timing-contract checks (wind-up →
  impact → recovery, hitbox-only-on-active-frames, lockout rules) must
  still pass. If a check's hard-coded frame index breaks because frame
  counts changed, update the check to reference the *phase* (windup/
  active/recovery) rather than a hard-coded frame number, so this doesn't
  re-break on the next frame-count tweak.
- Re-run the full screenshot pass (three aspect ratios) — more frames and
  slightly larger motion extremes (stretch, overshoot) must not push any
  silhouette into the HUD-safe-area or off the stage edges.
