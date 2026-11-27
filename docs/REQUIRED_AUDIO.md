# Required audio — what needs real production

This is the audio counterpart of `assets/REQUIRED_ASSETS.md`. Audio falls into two buckets
(see `docs/AUDIO_DIRECTION.md`):

1. **Synthesized now, in code**, from oscillators, noise, filters and envelopes
   (`src/audio/patches.ts`). This covers hit impacts, footsteps and landings, whiffs, UI
   blips, the ROUND / FIGHT! / K.O. / victory stingers, and the exertion and hurt "grunts".
   Chip-synth SFX is period-authentic for this genre, so these are a legitimate end state,
   **except** the grunts, which are stylized stand-ins for real voice acting.
2. **Needs real production later** (everything below). None of these files exist yet. The
   code already looks for each one at boot: drop a file at the exact path below and it's
   used automatically, with no code changes. Until then the game uses the synthesized
   stand-in, or plays nothing (music, crowd).

Slots are declared in `src/audio/audioManifest.ts`. Paths are relative to `assets/`.

## Global format (all files)

- **Container/codec:** Ogg Vorbis (`.ogg`), quality ~6. A matching `.m4a` (AAC) can be
  added later for older iOS. The loader decodes whatever the browser can play.
- **Sample rate:** 48 kHz. **Channels:** stereo for music and crowd, mono for voice.
- **Loudness:**
  - Music around −16 LUFS integrated; voice lines normalized to about −14 LUFS short-term.
  - Crowd around −24 LUFS. It must sit well under the fighters.
  - True peak ≤ −1 dBTP. The engine adds bus gains (`BUS_GAIN` in `SoundEngine.ts`) and a
    gentle master limiter, so don't pre-compress heavily.
- **No samples from existing games or sound-alike libraries.** Original material only,
  same rule as the art.

## 1. Stage music loop: "Scrapyard Docks at Dusk"

| Field | Spec |
|---|---|
| File | `audio/music/scrapyard_docks_loop.ogg` |
| Length | 64.000 s (32 bars at 120 BPM, 4/4). If the length changes, update `loopEnd` in the manifest. |
| Loop | Seamless. `loopStart = 0`, `loopEnd = 64`. The last bar must flow into the first with no click, reverb tail cut or level jump. Render the reverb tail into bar 1 (wrap-around) rather than past the end. |
| Mood | Moody, mid-tempo (110–125 BPM), industrial but melodic. Dusk-orange warmth over cold machinery: metallic percussion (struck pipe, chain, clanky hats), a driving bass line, and a lead melody that suits a 16-bit-era fighter without imitating any specific game's theme. |
| Mix | Leave room around 2–5 kHz for hit SFX. No sub-bass below 40 Hz. |
| Hook | Starts with the first ROUND banner (`FightScene.startMusic()`, music bus). |

## 2. Victory fanfare (optional replacement for the synth stinger)

| Field | Spec |
|---|---|
| File | `audio/music/victory_fanfare.ogg` |
| Length | 2.5–4 s, not looped, ending on a clean decay. |
| Mood | Short, bright and triumphant. Should work for either fighter. |
| Hook | Played on match end instead of the synthesized `stinger_victory` when present. |

## 3. Character voice lines

Each slot holds one line now. Variants (`_2`, `_3`) can be added later with a small manifest
change. Mono, dry (no reverb), trimmed tight (≤ 10 ms of silence before the transient).
Lines must read as these characters (`docs/GAME_DESIGN.md`):

| File | Character | Line type | Length | Direction |
|---|---|---|---|---|
| `audio/voice/kessa_effort.ogg` | Kessa | attack effort (Heavy/Special) | 0.15–0.4 s | cocky, energetic, sharp exhale or short "hah!" / "yah!", bright and quick |
| `audio/voice/kessa_hurt.ogg` | Kessa | taking a heavy hit | 0.15–0.35 s | clipped, surprised, more annoyed than hurt |
| `audio/voice/kessa_ko.ogg` | Kessa | knocked out | 0.6–1.2 s | falling-away cry; still defiant |
| `audio/voice/brom_effort.ogg` | Brom | attack effort (Heavy/Special) | 0.2–0.45 s | stoic, economical, low closed-mouth grunt, barely voiced |
| `audio/voice/brom_hurt.ogg` | Brom | taking a heavy hit | 0.2–0.4 s | low exhale through teeth; he doesn't cry out |
| `audio/voice/brom_ko.ogg` | Brom | knocked out | 0.8–1.5 s | heavy, long exhale as he topples; no words |

**Hooks** (`FightScene.voice()`):
- The effort line plays on Heavy/Special attack start.
- The hurt line plays when taking a Heavy/Special hit that doesn't KO.
- The KO line plays on the KO hit.
- When a file is missing, the synthesized stand-ins play instead (`grunt_kessa`, `grunt_brom`,
  `hurt_kessa`, `hurt_brom`). For KO there is no synth line; the K.O. stinger covers it.
- **The synth grunts are placeholders.** They're deliberately stylized buzz plus breath noise
  and make no attempt at speech.

## 4. Crowd ambience loop

| Field | Spec |
|---|---|
| File | `audio/ambience/dock_crowd_loop.ogg` |
| Length | 30.000 s, seamless loop (`loopStart = 0`, `loopEnd = 30`). |
| Content | Low, textured murmur of a dockside crowd: distant chatter, occasional muffled cheers, dock creaks and water lap. No intelligible words, no sharp transients that could be mistaken for hits. |
| Mix | Must stay under the fighters and hits at all times. It plays on the foley bus (gain 0.2), the quietest bus. |
| Hook | Starts with the stage music (`FightScene.startMusic()`). |

## Synthesized-now inventory (for reference; no production needed)

| Name | Trigger |
|---|---|
| `hit_light_kessa` / `hit_heavy_kessa` / `hit_special_kessa` | Kessa's Light / Heavy / Special connects (Special layers in an electric crackle) |
| `hit_light_brom` / `hit_heavy_brom` / `hit_special_brom` | Brom's Light / Heavy / Special connects (Special layers in a detuned metal clang) |
| `step_kessa` / `step_brom` | alternating walk footsteps (very quiet, foley bus) |
| `land_kessa` / `land_brom` | jump landing (Brom's is lower and heavier) |
| `whiff` | an attack's active window ends without connecting (quieter than any hit) |
| `grunt_kessa` / `grunt_brom` | Heavy/Special attack start (**voice stand-in**) |
| `hurt_kessa` / `hurt_brom` | taking a Heavy/Special hit (**voice stand-in**) |
| `ui_press` / `ui_confirm` / `ui_pip` | touch attack button / unmute or rematch confirm / round-win pip |
| `stinger_round` / `stinger_fight` / `stinger_ko` / `stinger_victory` | ROUND banner / FIGHT! banner / K.O. / match end |
