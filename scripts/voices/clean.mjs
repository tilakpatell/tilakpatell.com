// Saves what can be saved of the made lines audit.mjs finds wrong, and lists the rest to be made
// again: `node scripts/voices/clean.mjs --audit audit.json [--dry-run]` (audit.json from
// `node scripts/voices/audit.mjs --json audit.json`). Each file with a problem gets `plan`'s ffmpeg
// chain (pure, tested): its level brought to the median, a slow start or a long tail trimmed, a
// click at an edge faded (noise is listed, not touched); it is written back as generate.py
// writes a line (mono mp3 at 96 kb/s, 48 kHz) and measured again. A line whose start or end was cut
// mid-word (a fade stops the click; the sound is gone), or too far off in level, goes on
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
const PEAK = -1.5; // dBFS: the highest peak a line has (generate.py's loudnorm)
const SQUASH = 3; // dB: the most a peak is pressed down by the limiter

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
  // (noise is left as it is: afftdn took the pauses down 2 dB in the median over 765 lines, so what
  // the audit hears there is mostly breath and the room's tail cloned from the reference, which a new
  // take would clone again; a cleaner reference is grab.py's, judged by ear)
  if (p.has('quiet') || p.has('loud')) {
    const want = median - row.level;
    // up only as far as its peaks allow, with 3 dB into the limiter at most (more squashes it)
    const gain = want > 0 ? Math.min(want, PEAK - row.peak + SQUASH) : want;
    if (Math.abs(want) > MOST_GAIN || want - gain > SQUASH) remake = true;
    if (Math.abs(want) <= MOST_GAIN) filters.push(`volume=${gain.toFixed(1)}dB`);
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
    // at its own rate, as generate.py wrote it: 48 kHz at 96 kb/s, or 24 kHz at 64 kb/s
    const rate = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', file]).stdout.toString().trim();
    const high = Number(rate) >= 44100;
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-af', filters.join(','), '-ac', '1', '-ar', high ? '48000' : '24000', '-b:a', high ? '96k' : '64k', tmp]);
    if (r.status) throw new Error(`ffmpeg on ${row.file}: ${r.stderr}`);
    renameSync(tmp, file);
    cleaned += 1;
  }
  const ids = [...remake].sort();
  if (!dry) writeFileSync(remakeFile, `${JSON.stringify({ ids }, null, 0)}\n`);
  console.log(`${cleaned} lines cleaned${dry ? ' (dry run: none written)' : ''}; ${ids.length} on the remake list`);
}
