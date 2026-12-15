#!/usr/bin/env node
// Renders the ships' designed engine layers (scripts/audio/engineDesigns.mjs) to
// public/audio/engines/: each a WAV in a temporary folder, encoded to mp3 by
// ffmpeg. Nothing is fetched and nothing recorded is read: the files are the
// designs' numbers, the same on every run.
//
//   node scripts/ship-sounds.mjs            every sound
//   node scripts/ship-sounds.mjs fighter-body …    only those
//   node scripts/ship-sounds.mjs --list     their names, seconds and level

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESIGNS } from './audio/engineDesigns.mjs';
import { RATE, peakOf, rms, wav } from './audio/synth.mjs';

const OUT = fileURLToPath(new URL('../public/audio/engines/', import.meta.url));
const args = process.argv.slice(2);
const list = args.includes('--list');
const names = args.filter((a) => !a.startsWith('--'));
const todo = Object.entries(DESIGNS).filter(([name]) => !names.length || names.includes(name));

const tmp = mkdtempSync(join(tmpdir(), 'ship-sounds-'));
mkdirSync(OUT, { recursive: true });
try {
  for (const [name, design] of todo) {
    const channels = design.make();
    const seconds = (channels[0].length / RATE).toFixed(2);
    const line = `${name.padEnd(16)} ${seconds} s  peak ${peakOf(channels[0]).toFixed(2)}  rms ${rms(channels[0]).toFixed(3)}`;
    if (!list) {
      const file = join(tmp, `${name}.wav`);
      writeFileSync(file, wav(channels));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '96k', join(OUT, `${name}.mp3`)]);
    }
    console.log(line);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
