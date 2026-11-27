// Produced-audio slots (docs/REQUIRED_AUDIO.md). None of these files exist yet.
// When a file is dropped into assets/audio/ at exactly this path, SoundEngine loads it at boot
// and the game uses it automatically (no code changes). Until then the synthesized stand-ins
// in patches.ts play instead, and music/crowd simply stay silent.
export interface AudioFileDef {
  path: string;            // relative to assets/ (served as the web root)
  loopStart?: number;      // seconds — loops only
  loopEnd?: number;        // seconds — loops only
}

export const AUDIO_FILES = {
  music_scrapyard_docks: { path: 'audio/music/scrapyard_docks_loop.ogg', loopStart: 0, loopEnd: 64 },
  music_victory: { path: 'audio/music/victory_fanfare.ogg' },
  crowd_ambience: { path: 'audio/ambience/dock_crowd_loop.ogg', loopStart: 0, loopEnd: 30 },
  voice_kessa_effort: { path: 'audio/voice/kessa_effort.ogg' },
  voice_kessa_hurt: { path: 'audio/voice/kessa_hurt.ogg' },
  voice_kessa_ko: { path: 'audio/voice/kessa_ko.ogg' },
  voice_brom_effort: { path: 'audio/voice/brom_effort.ogg' },
  voice_brom_hurt: { path: 'audio/voice/brom_hurt.ogg' },
  voice_brom_ko: { path: 'audio/voice/brom_ko.ogg' },
} satisfies Record<string, AudioFileDef>;

export type AudioFileKey = keyof typeof AUDIO_FILES;
