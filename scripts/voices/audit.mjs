// Listens to every made line in public/audio/voiced/ (or the files named) and says what is
// wrong with each: `node scripts/voices/audit.mjs [--json out.json] [--jobs 4] [who/id.mp3 …]`.
// Each file is decoded by ffmpeg to 16 kHz mono and measured here (`measure`, pure and tested):
// its speech level against the rest, its peak and clipped samples, the quiet at each end, a start
// or end cut mid-word, its noise floor and its length for its words. `problems` turns a file's
// figures into the names the voices lane fixes them by (docs/superpowers/evidence/voice-lines/).

import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
export const RATE = 16000;
const FRAME = RATE / 50; // 20 ms

const db = (x) => (x > 0 ? 20 * Math.log10(x) : -120);

// The figures of one line's samples (Float32Array, -1…1, at RATE).
export function measure(s) {
  const n = s.length;
  const frames = [];
  for (let i = 0; i + FRAME <= n; i += FRAME) {
    let e = 0;
    for (let j = i; j < i + FRAME; j++) e += s[j] * s[j];
    frames.push(Math.sqrt(e / FRAME));
  }
  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(s[i]);
    if (a > peak) peak = a;
    if (a >= 0.999) clipped += 1;
  }
  const loudest = frames.reduce((m, f) => Math.max(m, f), 0);
  const gate = loudest * 0.1; // speech: frames within 20 dB of the loudest
  const speech = frames.filter((f) => f >= gate && f > 1e-4);
  const level = speech.length ? db(Math.sqrt(speech.reduce((a, f) => a + f * f, 0) / speech.length)) : -120;
  // the noise floor: the median of the pauses (frames 20 dB or more under the loudest), when
  // there are 100 ms of them; a line trimmed tight to its speech has none, and no floor to tell
  const pauses = frames.filter((f) => f < gate).sort((a, b) => a - b);
  const floor = pauses.length >= 5 ? db(pauses[Math.floor(pauses.length / 2)]) : null;
  const first = frames.findIndex((f) => f >= gate);
  let last = -1;
  for (let i = frames.length - 1; i >= 0; i--) if (frames[i] >= gate) { last = i; break; }
  const lead = first < 0 ? 0 : first * 0.02;
  const tail = last < 0 ? 0 : (frames.length - 1 - last) * 0.02;
  // a start or an end cut mid-sound: the outermost 20 ms already within 12 dB of the speech
  const edge = loudest * 0.25;
  return {
    seconds: n / RATE,
    level: Math.round(level * 10) / 10,
    peak: Math.round(db(peak) * 10) / 10,
    clipped,
    floor: floor === null ? null : Math.round(floor * 10) / 10,
    lead: Math.round(lead * 100) / 100,
    tail: Math.round(tail * 100) / 100,
    cutStart: frames.length > 0 && frames[0] >= edge,
    cutEnd: frames.length > 0 && frames[frames.length - 1] >= edge,
  };
}

// What's wrong with a line, by its figures, against the median level of all of them.
export const LIMITS = { levelOff: 6, clipped: 4, lead: 0.6, tail: 1.0, floor: -40, perWord: 1.2, perWordShort: 0.12 };
export function problems(m, median, words = 0) {
  const out = [];
  if (Math.abs(m.level - median) > LIMITS.levelOff) out.push(m.level > median ? 'loud' : 'quiet');
  if (m.clipped > LIMITS.clipped) out.push('clipping');
  if (m.cutStart) out.push('cut-start');
  if (m.cutEnd) out.push('cut-end');
  if (m.lead > LIMITS.lead) out.push('slow-start');
  if (m.tail > LIMITS.tail) out.push('long-tail');
  if (m.floor !== null && m.floor > LIMITS.floor) out.push('noise'); // hiss or room in the pauses, 40 dB under full scale or less (the worst tenth)
  if (words > 0) {
    const per = (m.seconds - m.lead - m.tail) / words;
    if (per > LIMITS.perWord) out.push('dragged'); // a take that rambles, hums or repeats
    if (per < LIMITS.perWordShort) out.push('rushed'); // words missing
  }
  return out;
}

export const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

function decode(file) {
  return new Promise((ok, fail) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-']);
    const parts = [];
    p.stdout.on('data', (b) => parts.push(b));
    p.on('error', fail);
    p.on('close', (code) => {
      if (code) return fail(new Error(`ffmpeg ${code} on ${file}`));
      const b = Buffer.concat(parts);
      ok(new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)));
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const i = args.indexOf(`--${k}`);
    if (i < 0) return d;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
  };
  const jsonOut = opt('json', null);
  const jobs = Number(opt('jobs', 4));
  const out = join(root, 'public', 'audio', 'voiced');
  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8')).lines;
  // the words of each line, where lines.json is here (npm run voices:lines makes it)
  let words = {};
  try {
    for (const l of JSON.parse(readFileSync(join(here, 'lines.json'), 'utf8'))) words[l.id] = (l.text.match(/[\p{L}\p{N}’']+/gu) ?? []).length;
  } catch {
    words = {};
  }
  const files = args.length ? args : Object.values(manifest);
  const rows = [];
  let next = 0;
  const work = async () => {
    while (next < files.length) {
      const f = files[next++];
      try {
        rows.push({ file: f, ...measure(await decode(join(out, f))) });
      } catch (e) {
        rows.push({ file: f, error: String(e.message) });
      }
      if (rows.length % 250 === 0) process.stderr.write(`${rows.length}/${files.length}\n`);
    }
  };
  await Promise.all(Array.from({ length: jobs }, work));
  const mid = median(rows.filter((r) => !r.error).map((r) => r.level));
  for (const r of rows) if (!r.error) r.problems = problems(r, mid, words[r.file.split('/').pop().replace('.mp3', '')] ?? 0);
  rows.sort((a, b) => a.file.localeCompare(b.file));
  const count = {};
  for (const r of rows) for (const p of r.problems ?? ['error']) count[p] = (count[p] ?? 0) + 1;
  const bad = rows.filter((r) => r.error || r.problems.length);
  console.log(`${rows.length} lines, median speech level ${mid} dBFS; ${bad.length} with a problem`);
  for (const [k, v] of Object.entries(count).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(12)} ${v}`);
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ median: mid, rows }, null, 0));
}
