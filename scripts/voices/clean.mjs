// Saves what can be saved of the made lines audit.mjs finds wrong, and lists the rest to be made
// again: `node scripts/voices/clean.mjs --audit audit.json [--dry-run]` (audit.json from
// `node scripts/voices/audit.mjs --json audit.json`). Each file with a problem gets `plan`'s ffmpeg
// chain (pure, tested): its level brought to the median, a slow start or a long tail trimmed, a
// click at an edge faded, noise under the voice taken down; it is written back as generate.py
// writes a line (mono mp3 at 96 kb/s, 48 kHz) and measured again. A line whose start or end was cut
// mid-word (a fade stops the click; the sound is gone), or whose noise is still there, goes on
// scripts/voices/remake.json, which the next voices job makes again with new takes (generate.py).

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

const KEEP_LEAD = 0.12; // s of quiet kept before the speech (generate.py's LEAD)
const KEEP_TAIL = 0.25; // and after it (generate.py's TAIL)
const MOST_GAIN = 12; // dB: a line further off than this is made again, not turned up

// The ffmpeg filters that save a line, from its audit row and the median speech level, and
// whether it is to be made again all the same.
export function plan(row, median) {
  const p = new Set(row.problems ?? []);
  const filters = [];
  let remake = false;
  let start = 0;
  let end = row.seconds;
  if (p.has('slow-start')) start = Math.max(0, row.lead - KEEP_LEAD);
  if (p.has('long-tail')) end = Math.min(row.seconds, row.seconds - row.tail + KEEP_TAIL);
  if (start > 0 || end < row.seconds) filters.push(`atrim=start=${start.toFixed(3)}:end=${end.toFixed(3)}`, 'asetpts=PTS-STARTPTS');
  if (p.has('noise')) filters.push(`afftdn=nr=12:nf=${Math.max(-80, Math.min(-20, Math.round(row.floor)))}`);
  if (p.has('quiet') || p.has('loud')) {
    const gain = median - row.level;
    if (Math.abs(gain) > MOST_GAIN) remake = true;
    else filters.push(`volume=${gain.toFixed(1)}dB`);
  }
  const length = end - start;
  if (p.has('cut-start')) {
    filters.push('afade=t=in:st=0:d=0.008');
    remake = true;
  }
  if (p.has('cut-end')) {
    filters.push(`afade=t=out:st=${Math.max(0, length - 0.03).toFixed(3)}:d=0.03`);
    remake = true;
  }
  if (p.has('clipping') || p.has('rushed') || p.has('dragged')) remake = true;
  if (filters.length) filters.push('alimiter=limit=0.84:level=false'); // (no new peak over -1.5 dB, as generate.py's loudnorm)
  return { filters, remake };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--audit');
  const dry = args.includes('--dry-run');
  if (i < 0) throw new Error('usage: node scripts/voices/clean.mjs --audit audit.json [--dry-run]');
  const { median, rows } = JSON.parse(readFileSync(args[i + 1], 'utf8'));
  const out = join(root, 'public', 'audio', 'voiced');
  const remakeFile = join(here, 'remake.json');
  const remake = new Set(existsSync(remakeFile) ? JSON.parse(readFileSync(remakeFile, 'utf8')).ids : []);
  let cleaned = 0;
  for (const row of rows) {
    if (!row.problems?.length) continue;
    const { filters, remake: again } = plan(row, median);
    if (again) remake.add(row.file.split('/').pop().replace(/\.mp3$/, ''));
    if (!filters.length || dry) continue;
    const file = join(out, row.file);
    const tmp = `${file}.tmp.mp3`;
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-af', filters.join(','), '-ac', '1', '-ar', '48000', '-b:a', '96k', tmp]);
    if (r.status) throw new Error(`ffmpeg on ${row.file}: ${r.stderr}`);
    renameSync(tmp, file);
    cleaned += 1;
  }
  const ids = [...remake].sort();
  if (!dry) writeFileSync(remakeFile, `${JSON.stringify({ ids }, null, 0)}\n`);
  console.log(`${cleaned} lines cleaned${dry ? ' (dry run: none written)' : ''}; ${ids.length} on the remake list`);
}
