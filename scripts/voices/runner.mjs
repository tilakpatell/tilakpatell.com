// Voice lines from anywhere: a GitHub issue labelled `voices` (or the voices
// workflow's "Run workflow" form, which opens one) is made on the desktop's
// GPU: every line the site says that has no recording yet (and any asked
// for in the issue), as a pull request with the recordings, and the issue
// says so. The body, all optional:
//
//   only: rick, morty          (just these speakers; else everyone with a voice)
//   grab: all | malfoy, faramir (build missing references via design.py / grab.py first)
//   refresh: han, luke         (rebuild references + voice banks with grab.py --refresh)
//   force: true | han, luke    (remake lines even when already recorded)
//   takes: 8                   (override takes per line)
//   rick: Wubba lubba dub dub.  (a line to make ahead of the code that will say it: one a line, who: text)
//   morty: Aw geez, Rick.
//
// A cloud session that adds lines to the site opens one of these once its
// code is on main (or lists the lines in the body to have them ready first).
// Who has a voice: scripts/voices/README.md; a speaker without one is
// reported back, not made.
//
//   node scripts/voices/runner.mjs --issue N | --sweep | --watch [60] | --pending | --enqueue
//
// (scripts/desktop/jobs.mjs has what those do; .github/workflows/voices.yml runs them.)
// Jobs are made in their own checkout beside the repository (<repo>-voices,
// VOICES_RUNNER_ROOT for another) on a branch voices/<name> from origin/main.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli } from '../desktop/jobs.mjs';
import { LOCAL, deps, fresh, git, localDir, mainRepo, normaliseForm, pullRequest, push, sh, slug, tee, workspace } from '../desktop/lib.mjs';

export const LABEL = 'voices';
export const RUNNING = 'voices:running';
export const FAILED = 'voices:failed';
// the Python with the TTS engines (scripts/voices/README.md's venv)
export const PYTHON = process.env.VOICES_PYTHON ?? join(homedir(), '.venvs', 'voices', 'Scripts', 'python.exe');

// Where the references and takes cache live: %LOCALAPPDATA%\voices (or the
// Claude app's boxed copy via localDir), or the main checkout's scripts/voices/
// where common.py writes them when run by hand.
export function voicesStore({ base = LOCAL, repo } = {}) {
  const probe = join('refs', 'rick.wav');
  const local = localDir('voices', base, probe);
  if (existsSync(join(local, probe))) return local;
  let main = repo ?? null;
  if (main === null) {
    try {
      main = mainRepo();
    } catch {
      main = null;
    }
  }
  for (const dir of main ? [join(main, 'scripts', 'voices'), join(`${main}-voices`, 'scripts', 'voices')] : []) {
    if (existsSync(join(dir, probe))) return dir;
  }
  return local;
}

const VOICES = voicesStore();
export const STORE = { refs: process.env.VOICES_REFS ?? join(VOICES, 'refs'), cache: process.env.VOICES_CACHE ?? join(VOICES, 'cache') };

const csv = (v) =>
  String(v ?? '')
    .split(/[,\s]+/)
    .map((s) => s.toLowerCase())
    .filter(Boolean);

// An issue → a job: which speakers (all by default), optional reference/remake
// directives (grab, refresh, force, takes) and any lines asked for ahead.
export function parseIssue({ number, title, body = '' }) {
  const name = slug(String(title).replace(/^\s*(voices?|audio|lines)\s*[:-]\s*/i, '')) || `voices-${number}`;
  let only = null;
  let grab = null;
  let refresh = null;
  let force = null;
  let takes = null;
  const lines = [];
  for (const raw of normaliseForm(body ?? '').split(/\r?\n/)) {
    const m = raw.match(/^\s*[-*]?\s*\*{0,2}([a-z][a-z0-9-]*)\*{0,2}\s*:\s*(.+?)\s*$/i);
    if (!m) continue;
    const [, key, value] = m;
    const k = key.toLowerCase();
    if (k === 'only') only = csv(value);
    else if (k === 'grab') grab = /^all$/i.test(value.trim()) ? 'all' : csv(value);
    else if (k === 'refresh') refresh = csv(value);
    else if (k === 'force') force = /^(true|yes|1|all)$/i.test(value.trim()) ? true : /^(false|no|0)$/i.test(value.trim()) ? false : csv(value);
    else if (k === 'takes' && /^\d+$/.test(value.trim())) takes = Number(value.trim());
    else if (['what', 'note', 'notes', 'lines', 'name', 'why'].includes(k)) continue;
    else lines.push({ who: k, text: value });
  }
  return {
    number,
    name,
    only,
    lines,
    ...(grab ? { grab } : {}),
    ...(refresh?.length ? { refresh } : {}),
    ...(force ? { force } : {}),
    ...(takes ? { takes } : {}),
  };
}

// The workflow form's inputs (or ask.mjs's) → the issue that asks for them.
// `lines` is "who: text" entries, one a line or set apart by " | ".
export function request({ name, only, grab, refresh, force, takes, lines } = {}) {
  const title = `voices: ${String(name ?? '').trim() || 'unmade lines'}`;
  const said = String(lines ?? '')
    .split(/\r?\n|\s+\|\s+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bad = said.filter((l) => !/^[a-z][a-z0-9-]*\s*:\s*\S/i.test(l));
  if (bad.length) throw new Error(`a line is "who: text": ${bad.map((l) => `"${l}"`).join(', ')}`);
  const body =
    [
      only && `only: ${only}`,
      grab && `grab: ${grab}`,
      refresh && `refresh: ${refresh}`,
      force && `force: ${force}`,
      takes && `takes: ${takes}`,
      ...said,
    ]
      .filter(Boolean)
      .join('\n') || 'Every line the site says that has no recording yet.';
  return { title, body };
}

// What generate.py reported: lines made, the doubtful ones, and speakers it had no voice for.
export function summarise(log, asked = []) {
  const made = log.match(/Done: (\d+) lines?(?:, (\d+) doubtful)?/);
  const noVoice = [...log.matchAll(/^([a-z0-9-]+): no reference yet/gim)].map((m) => m[1].toLowerCase());
  const missing = [...new Set([...noVoice, ...asked.map((l) => l.who).filter((who) => noVoice.includes(who))])];
  return { made: made ? Number(made[1]) : 0, doubtful: made?.[2] ? Number(made[2]) : 0, noVoice: missing };
}

function loadSources(root) {
  const dir = join(root, 'scripts', 'voices');
  const cfgs = existsSync(join(dir, 'sources.json')) ? JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8')) : {};
  const sub = join(dir, 'sources');
  if (existsSync(sub)) {
    for (const f of readdirSync(sub).filter((n) => n.endsWith('.json')).sort()) {
      for (const [who, cfg] of Object.entries(JSON.parse(readFileSync(join(sub, f), 'utf8')))) {
        if (!(who in cfgs)) cfgs[who] = cfg;
      }
    }
  }
  return cfgs;
}

export async function make(job, root, { log = console.log } = {}) {
  const branch = `voices/${job.name}`;
  const tags = [
    job.only ? job.only.join(', ') : 'everyone',
    job.grab && `grab=${Array.isArray(job.grab) ? job.grab.join(',') : job.grab}`,
    job.refresh?.length && `refresh=${job.refresh.join(',')}`,
    job.force && `force=${Array.isArray(job.force) ? job.force.join(',') : 'all'}`,
    job.takes && `takes=${job.takes}`,
    job.lines.length && `${job.lines.length} line(s) asked for`,
  ].filter(Boolean);
  log(`#${job.number} ${job.name}: ${tags.join(', ')}`);
  if (!existsSync(PYTHON)) throw new Error(`no ${PYTHON}: the voices venv (scripts/voices/README.md)`);
  if (!job.grab && !job.refresh && !existsSync(join(STORE.refs, 'rick.wav'))) {
    throw new Error(`no references at ${STORE.refs} (copy scripts/voices/refs there, pass grab: all, or set VOICES_REFS)`);
  }
  fresh(root, branch);
  deps(root, log);
  const pyEnv = { ...process.env, PYTHONIOENCODING: 'utf-8', VOICES_REFS: STORE.refs, VOICES_CACHE: STORE.cache };
  const extra = join(root, 'scripts', 'voices', 'cache', `issue-${job.number}.json`);
  mkdirSync(dirname(extra), { recursive: true });
  writeFileSync(extra, JSON.stringify(job.lines));
  const exported = sh(process.execPath, [join(root, 'scripts', 'voices', 'export-lines.mjs'), '--extra', extra], { cwd: root });
  log(exported.split('\n').at(-1));

  const linesFile = join(root, 'scripts', 'voices', 'lines.json');
  const allLines = existsSync(linesFile) ? JSON.parse(readFileSync(linesFile, 'utf8')) : [];
  const cfgs = loadSources(root);

  // Build missing references (design.py for designed voices, grab.py + bank.py for cloned voices)
  if (job.grab) {
    const scope = job.grab === 'all' ? (job.only ?? [...new Set(allLines.map((l) => l.who))]) : job.grab;
    const missingRefs = [...new Set(scope)].filter((w) => w in cfgs && !existsSync(join(STORE.refs, `${w}.wav`)));
    const toDesign = missingRefs.filter((w) => Boolean(cfgs[w]?.design));
    const toGrab = missingRefs.filter((w) => !cfgs[w]?.design);
    if (toDesign.length) {
      log(`Designing ${toDesign.length} missing reference(s): ${toDesign.join(', ')}`);
      await tee(PYTHON, [join(root, 'scripts', 'voices', 'design.py'), '--only', toDesign.join(',')], { cwd: root, env: pyEnv, timeoutMs: 90 * 60000 });
    }
    if (toGrab.length) {
      log(`Grabbing ${toGrab.length} missing reference(s): ${toGrab.join(', ')}`);
      await tee(PYTHON, [join(root, 'scripts', 'voices', 'grab.py'), '--only', toGrab.join(',')], { cwd: root, env: pyEnv, timeoutMs: 240 * 60000 });
      await tee(PYTHON, [join(root, 'scripts', 'voices', 'bank.py'), '--only', toGrab.join(',')], { cwd: root, env: pyEnv, timeoutMs: 45 * 60000 });
    }
  }

  // Refresh existing noisy references + rebuild their emotional banks
  if (job.refresh?.length) {
    const toDesign = job.refresh.filter((w) => Boolean(cfgs[w]?.design));
    const toGrab = job.refresh.filter((w) => w in cfgs && !cfgs[w]?.design);
    if (toDesign.length) {
      log(`Refreshing ${toDesign.length} designed reference(s): ${toDesign.join(', ')}`);
      await tee(PYTHON, [join(root, 'scripts', 'voices', 'design.py'), '--refresh', '--only', toDesign.join(',')], { cwd: root, env: pyEnv, timeoutMs: 60 * 60000 });
    }
    if (toGrab.length) {
      log(`Refreshing ${toGrab.length} cloned reference(s) and banks: ${toGrab.join(', ')}`);
      await tee(PYTHON, [join(root, 'scripts', 'voices', 'grab.py'), '--refresh', '--only', toGrab.join(',')], { cwd: root, env: pyEnv, timeoutMs: 240 * 60000 });
      await tee(PYTHON, [join(root, 'scripts', 'voices', 'bank.py'), '--only', toGrab.join(',')], { cwd: root, env: pyEnv, timeoutMs: 60 * 60000 });
    }
  }

  const genArgs = [join(root, 'scripts', 'voices', 'generate.py')];
  const onlyList = job.only ?? (Array.isArray(job.force) ? job.force : null);
  if (onlyList?.length) genArgs.push('--only', onlyList.join(','));
  if (job.force) genArgs.push('--force');
  if (job.takes) genArgs.push('--takes', String(job.takes));

  const { out: made } = await tee(PYTHON, genArgs, {
    cwd: root,
    env: pyEnv,
    timeoutMs: (Number(process.env.VOICES_JOB_MINUTES) || 330) * 60000,
  });
  const s = summarise(made, job.lines);

  let auditLine = '';
  if (process.env.VOICES_JUDGE !== 'fake') {
    const tidied = sh(process.execPath, [join(root, 'scripts', 'voices', 'tidy.mjs')], { cwd: root });
    log(tidied);
    try {
      const audited = sh(process.execPath, [join(root, 'scripts', 'voices', 'audit.mjs'), '--jobs', '4'], { cwd: root });
      auditLine = audited.split('\n')[0] ?? '';
      log(audited);
    } catch (e) {
      log(`(audit skipped: ${String(e.message ?? e).split('\n')[0]})`);
    }
  }

  const manifest = JSON.parse(readFileSync(join(root, 'public', 'audio', 'voiced', 'manifest.json'), 'utf8'));
  const total = Object.keys(manifest.lines ?? {}).length;
  git(root, 'add', 'public/audio/voiced');
  for (const extraPath of ['scripts/voices/remake.json', 'scripts/ai-e2e/assets/allow-voiceless.json', 'scripts/ai-e2e/assets/allow-orphans.json']) {
    if (existsSync(join(root, extraPath))) git(root, 'add', extraPath);
  }
  const changed = git(root, 'status', '--porcelain', 'public/audio/voiced').split('\n').filter(Boolean).length;
  if (!changed) return { nothing: `Nothing to make: every line ${onlyList ? `of ${onlyList.join(', ')} ` : ''}already has a recording (${total} in the manifest).${s.noVoice.length ? `\n\nNo voice yet for: ${s.noVoice.join(', ')}.` : ''}` };
  git(
    root,
    '-c',
    'core.safecrlf=false',
    'commit',
    '-q',
    '-m',
    `Voice lines from issue #${job.number}: ${s.made} made\n\n${changed} files; manifest at ${total} lines.\nDocs: none, generated voice recordings and manifest from desktop voices job.\n\nCo-Authored-By: voices runner <noreply@tilakpatell.com>`,
  );
  await push(root, branch);
  const report = `${s.made} line(s) made${s.doubtful ? `, ${s.doubtful} doubtful (cache/takes/report.md on the desktop)` : ''}; the manifest now has ${total} lines.${auditLine ? `\n\nAudit: ${auditLine}.` : ''}${s.noVoice.length ? `\n\nNo voice yet for: ${s.noVoice.join(', ')} (a reference is needed first: scripts/voices/README.md).` : ''}`;
  const pr = pullRequest(root, {
    branch,
    title: `Voice lines: ${job.name} (${s.made} made)`,
    body: `## What changed\nFrom issue #${job.number}.\n\n${report}\n\nMade on the desktop by the voices runner (scripts/voices/runner.mjs): each speaker’s cloned voice, best of several takes, judged.\n\n## Verification\n- Exported site lines, generated and judged takes on the desktop GPU, updated manifest and asset allow-lists.\n\n## Docs\nnone — generated voice recordings, manifest and asset allow-list updates only.\n\n## Risk\nAudio assets under \`public/audio/voiced/\` and manifest/allow-list JSON only; no runtime code changed.`,
  });
  return { pr, report };
}

export const pipeline = {
  name: 'voices',
  label: LABEL,
  vram: Number(process.env.VOICES_VRAM_MIB) || 10000,
  parse: parseIssue,
  make,
  request,
  keys: [],
  help: 'The body is optional: `only: rick, morty`, `grab: all`, `refresh: han, luke`, `force: true`, `takes: 8` and lines to make ahead as `who: text`. See scripts/voices/README.md.',
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await cli(pipeline, process.argv.slice(2), { root: () => workspace('voices', process.env.VOICES_RUNNER_ROOT) });
}
