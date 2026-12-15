// The desktop's worker: a task in words, from anywhere, done on the owner's
// desktop by the model its llama.cpp server runs (scripts/desktop/qwen-loop.mjs,
// with the tools in qwen-tools.mjs), and answered with a DRAFT pull request
// that a Claude session reviews before it is marked ready. One more job of
// the desktop's family (scripts/desktop/jobs.mjs): an issue labelled `qwen`
// is the request, `.github/workflows/qwen.yml` runs it on the
// `[self-hosted, gpu]` runner. The title is a short name; the body:
//
//   files: src/lib/a.js, src/lib/a.test.js      (what it may touch; their starts are shown to it)
//   proof: npx vitest run src/lib/a.test.js     (one a line, as many as needed: the job runs each after the model)
//   docs: none, a lint fix changes no behaviour (or the page it updates: docs/architecture/x.md)
//   rules: a line the model must keep           (optional, as many as needed)
//   turns: 80  minutes: 50                      (optional limits)
//   task:
//   What to change, in as many lines as it takes.
//
// A picture task is not the model's: its body is a `picture:` line, the
// proof's own words (scripts/desktop/proof.mjs's, without the ref's
// workflow), and an optional `pr:` line, the lane's pull request to comment
// on. The job runs scripts/desktop/proof-run.mjs on the 5090 (no model, no
// branch, no commit), keeps its result.json and pictures in the run's
// artifact, and comments what it found on the issue and that pull request:
//
//   picture: sheet --ref claude/x --routes /universe,/galaxy/yavin/surface --levels ultra,low
//   picture: script --ref claude/x --script exhaust-shots --args "falcon VIEWS=chase,side"
//   pr: 2717
//
//   node scripts/desktop/qwen-work.mjs --issue N | --sweep | --auto | --pending | --enqueue    (jobs.mjs)
//   node scripts/desktop/qwen-work.mjs --local NAME --task "…" --files a,b --proof "…" --docs "none, …" [--no-pr]
//       the same job by hand on the desktop, without an issue (--no-pr: leave the branch, push nothing)
//
// The loop does the bookkeeping, never the model: the branch qwen/NAME from
// origin/main, the commit (with the task's Docs line), the proof's run and
// its result, the push, the draft pull request (labelled qwen) and its tally.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli } from './jobs.mjs';
import { deps, fresh, gh, git, push, quietly, runUrl, slug, summary, workspace } from './lib.mjs';
import { find, slotFree, work } from './qwen-loop.mjs';
import { cap, redact, shell, tools } from './qwen-tools.mjs';

export const LABEL = 'qwen';
const FIELD = /^\s*[-*]?\s*\*{0,2}(files|proof|docs|rules|turns|minutes|picture|pr)\*{0,2}\s*:\s*(.*?)\s*$/i;

// A picture line → the proof's options (proof-run.mjs's prove()), or throws.
// Its words as on proof.mjs's command line: the proof, then --name value
// pairs, a value with spaces in double quotes.
export const PICTURE_OPTIONS = ['ref', 'script', 'serve', 'routes', 'levels', 'size', 'seconds', 'budget-ms', 'args'];
export function pictureOf(line) {
  const words = [...String(line ?? '').matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  const [proof, ...rest] = words;
  if (!['sheet', 'frames', 'script'].includes(proof)) throw new Error(`picture: start with the proof, sheet, frames or script (not "${proof ?? ''}")`);
  const o = { proof };
  for (let i = 0; i < rest.length; i += 2) {
    const k = rest[i].replace(/^--/, '');
    if (!rest[i].startsWith('--') || !PICTURE_OPTIONS.includes(k) || rest[i + 1] == null) throw new Error(`picture: "${rest[i]}" is not one of --${PICTURE_OPTIONS.join(', --')} with a value`);
    o[k.replace('-', '_')] = rest[i + 1];
  }
  if (!o.ref) throw new Error('picture: --ref <branch> (the branch to draw, pushed)');
  return o;
}
const SPLIT = /\s{2,}(?=(?:turns|minutes)\s*:)/i;

// An issue → a job, or null when its title names nothing. A job that can't
// be done says why in `error`.
export function parseIssue({ number, title, body = '' }) {
  const name = slug(title);
  if (!name) return null;
  const job = { number, name, title: String(title).trim(), files: [], proof: [], rules: [], docs: null, turns: 80, minutes: 50 };
  const text = [];
  let inTask = false;
  for (const raw of String(body ?? '').replace(/\r\n/g, '\n').split('\n')) {
    if (/^\s*_Queued from the Actions tab/.test(raw)) continue;
    const t = raw.match(/^\s*\*{0,2}task\*{0,2}\s*:\s*(.*)$/i);
    if (!inTask && t) {
      inTask = true;
      if (t[1]) text.push(t[1]);
      continue;
    }
    const parts = inTask ? [] : raw.split(SPLIT).map((p) => p.match(FIELD)).filter(Boolean);
    if (!parts.length) {
      text.push(raw);
      continue;
    }
    for (const [, k, v] of parts) {
      const key = k.toLowerCase();
      if (key === 'files') job.files.push(...v.split(/[,\s]+/).filter(Boolean));
      else if (key === 'proof' || key === 'rules') v && job[key].push(v.replace(/^`|`$/g, ''));
      else if (key === 'docs') job.docs = v;
      else if (key === 'picture') job.pictureLine = v.replace(/^`|`$/g, '');
      else if (key === 'pr') job.pr = Number(String(v).replace(/^#/, '')) || null;
      else job[key] = Number(v);
    }
  }
  job.text = text.join('\n').trim();
  const errors = [];
  if (job.pictureLine != null) {
    // (a picture task: the proof's words are the whole task; no model, no proof command, no page)
    try {
      job.picture = pictureOf(job.pictureLine);
    } catch (e) {
      errors.push(e.message);
    }
    if (job.pr === null) errors.push('pr: the number of the lane’s pull request');
    if (errors.length) job.error = errors.join('; ');
    return job;
  }
  if (!job.text) errors.push('task: say what to change (after a line "task:")');
  if (!job.proof.length) errors.push('proof: name the command that proves it, e.g. "proof: npx vitest run src/lib/a.test.js"');
  if (!job.docs) errors.push('docs: "none, <why>", or the page the change updates');
  if (!(job.turns >= 5 && job.turns <= 200)) errors.push('turns: a number from 5 to 200');
  if (!(job.minutes >= 5 && job.minutes <= 150)) errors.push('minutes: a number from 5 to 150');
  if (job.files.some((f) => f.includes('..'))) errors.push('files: paths inside the repository');
  if (errors.length) job.error = errors.join('; ');
  return job;
}

// The workflow form's inputs (or ask.mjs's) → the issue that asks for them.
export function request({ name, task, files, proof, docs, rules, turns, minutes, picture: pic, pr } = {}) {
  const title = slug(name);
  if (!title) throw new Error('name: say what to call the task (a-z, 0-9, dashes: the branch is qwen/NAME)');
  if (pic) {
    const body = [`picture: ${String(pic).trim()}`, pr && `pr: ${String(pr).replace(/^#/, '')}`].filter(Boolean).join('\n');
    const check = parseIssue({ number: 0, title, body });
    if (check?.error) throw new Error(check.error);
    return { title, body };
  }
  const many = (v) => String(v ?? '').split(/\n|\s+\|\s+/).map((s) => s.trim()).filter(Boolean);
  const lines = [files && `files: ${String(files).split(/[,\s]+/).filter(Boolean).join(', ')}`, ...many(proof).map((p) => `proof: ${p}`), docs && `docs: ${docs}`, ...many(rules).map((r) => `rules: ${r}`)];
  const limits = [turns && `turns: ${turns}`, minutes && `minutes: ${minutes}`].filter(Boolean).join('  ');
  const body = [...lines.filter(Boolean), limits, '', 'task:', String(task ?? '').trim()].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  const check = parseIssue({ number: 0, title, body });
  if (check?.error) throw new Error(check.error);
  return { title, body };
}

// The first lines of a file the task names, for the model's first look.
export const preview = (root) => (f) => {
  const abs = join(root, f);
  if (!existsSync(abs)) return `(${f} does not exist yet)`;
  const lines = readFileSync(abs, 'utf8').split(/\r?\n/);
  return lines.slice(0, 150).map((l, i) => `${String(i + 1).padStart(5)}  ${l}`).join('\n') + (lines.length > 150 ? `\n(${lines.length} lines in all)` : '');
};

// The proof, run by the job after the model is done. → [{ command, ok, code, tail }]
export async function prove(root, commands, run = shell) {
  const out = [];
  for (const command of commands) {
    const r = await run(command, { cwd: root, timeoutS: 20 * 60 });
    out.push({ command, ok: r.code === 0, code: r.code, tail: cap(r.out.trim().split(/\r?\n/).slice(-25).join('\n'), 3000) });
  }
  return out;
}

const mins = (s) => (s < 90 ? `${s} s` : `${Math.round(s / 60)} min`);

// The commit's message: the change, the task, the Docs line. No model is named.
export function commitMessage(job, result) {
  const first = (result.finished?.summary ?? '').split('\n').find((l) => l.trim()) ?? '';
  const subject = `${job.name}: ${first || job.text.split('\n')[0]}`.slice(0, 100);
  const docs = /^none\b/i.test(job.docs) ? `Docs: ${job.docs.replace(/^none\b\s*,?\s*/i, 'none, ')}` : `Docs: ${job.docs}`;
  return [subject, `Made by the desktop's worker from #${job.number || 'a local task'}; not reviewed yet.\n\n${cap(job.text, 1500)}`, docs];
}

// The draft pull request's body: what it is, the task, the proof, the tally.
export function prBody(job, result, proof, { files, lint, run = runUrl() } = {}) {
  const f = result.finished;
  const ok = proof.every((p) => p.ok);
  const docs = /^none\b/i.test(job.docs) ? `Docs: ${job.docs.replace(/^none\b\s*,?\s*/i, 'none, ')}` : job.docs;
  return `> **Written by the desktop's worker, not reviewed.** A Claude session reviews every line and runs the checks before this is marked ready. ${job.number ? `Task: #${job.number}.` : ''}${run ? ` [The run](${run}).` : ''}

## What changed

${f ? cap(f.summary, 4000) : `The worker did not finish (${result.stopped}); this is what it had.`}${f && !f.complete ? '\n\n**The worker says the task is not finished.**' : ''}

Files: ${files.length ? files.map((x) => `\`${x}\``).join(', ') : 'none'}

## Why

The task, as asked:

${cap(job.text, 3000).replace(/^/gm, '> ')}

## Checks

The task's proof, run by the job after the worker stopped: **${ok ? 'passed' : 'FAILED'}**

${proof.map((p) => `- ${p.ok ? 'pass' : `**fail** (exit ${p.code})`}: \`${p.command}\`${p.ok ? '' : `\n\n  \`\`\`\n${p.tail.replace(/^/gm, '  ')}\n  \`\`\``}`).join('\n')}
${lint ? `- ${lint.ok ? 'pass' : `**fail** (exit ${lint.code})`}: \`${lint.command}\`${lint.ok ? '' : `\n\n  \`\`\`\n${lint.tail.replace(/^/gm, '  ')}\n  \`\`\``}` : ''}

Tally: ${result.turns} turns, ${result.tokens.prompt.toLocaleString('en')} prompt and ${result.tokens.reply.toLocaleString('en')} reply tokens, ${mins(result.seconds)}${result.stopped ? `; stopped: ${result.stopped}` : ''}.

The five checks in CLAUDE.md have not run; the reviewer runs them.

## Docs

${docs}`;
}

// The files the change touched, from git (inside the checkout).
export const changedFiles = (root) =>
  git(root, 'status', '--porcelain', '-uall')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''));

// Where what's worth reading afterwards goes (the workflow uploads it).
function keep(name, data, secrets) {
  const dir = process.env.RUNNER_TEMP ? join(process.env.RUNNER_TEMP, 'qwen-artifacts') : null;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), redact(typeof data === 'string' ? data : JSON.stringify(data, null, 2), secrets));
}

// A picture result → what the issue and the lane's pull request are told.
export function pictureReport(r, run = runUrl()) {
  const p = r.plan ?? {};
  const rows = (r.rows ?? []).map((x) => `| ${x.route} | ${x.level} | ${x.drawn ? x.drawn.join('×') : ''} | ${x.landed ?? ''} | ${x.frameTimes ? `${x.frameTimes.median} / ${x.frameTimes.p95} / ${x.frameTimes.worst}` : ''} | ${x.error ?? (x.blank ? 'blank' : 'ok')} |`);
  return [
    `**Desktop proof: ${r.pass ? 'pass' : 'FAIL'}** · ${p.proof ?? ''}${p.script ? ` \`${p.script.name}\`` : ''} on \`${p.ref ?? ''}\` at \`${String(r.commit ?? '').slice(0, 9)}\``,
    r.pass ? '' : `\nWhy: ${(r.why ?? []).join('; ')}`,
    '',
    `- renderer: ${[...new Set((r.renderers ?? []).map((x) => x.renderer))].join('; ') || 'none'}`,
    `- GPU: ${r.gpu ? `${r.gpu.name}, driver ${r.gpu.driver}` : 'unknown'}; browser ${r.browser ?? '?'}`,
    `- measurement: ${r.measurement ?? '?'}; context lost: ${r.contextLost ?? 0}`,
    rows.length ? `\n| route | level | drawn | landed | median / p95 / worst ms | |\n| --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}` : '',
    r.pictures?.length ? `\nPictures: ${r.pictures.map((x) => `\`${x.file}\`${x.blank ? ' (blank)' : ''}`).join(', ')}` : '',
    '',
    `The pictures and result.json: ${run ? `the run's artifact (${run}), folder \`proof/\`` : 'the run\'s artifact, folder `proof/`'}. The lane judges its own picture.`,
    '',
    '---',
    "_Made by the desktop's proof (scripts/desktop/proof-run.mjs), no model_",
  ]
    .filter((l) => l !== null)
    .join('\n');
}

// A picture task: the proof on the desktop's GPU, its result commented on
// the lane's pull request. Red when the proof is. → { pr, report }
export async function picture(job, { log = console.log, prove: run, comment = (pr, text) => gh('pr', 'comment', String(pr), '--body', text) } = {}) {
  const proveIt = run ?? (await import('./proof-run.mjs')).prove;
  const out = join(process.env.RUNNER_TEMP ?? tmpdir(), 'qwen-artifacts', 'proof');
  log(`#${job.number} ${job.name}: a picture, ${job.pictureLine}`);
  const r = await proveIt({ ...job.picture, out, log });
  const text = pictureReport(r);
  if (job.pr) quietly(() => comment(job.pr, text), 'pr comment');
  summary(`- ${job.name}: desktop proof ${r.pass ? 'pass' : 'FAIL'}${job.pr ? ` (commented on #${job.pr})` : ''}`);
  if (!r.pass) throw new Error(`the desktop proof failed: ${(r.why ?? []).join('; ')}`);
  return { pr: job.pr ? `the proof's result, on #${job.pr}` : 'the proof’s result (below)', report: text };
}

// One job, done: the branch from origin/main, the loop, the proof, the
// commit, the push, the draft pull request. → { pr, report } | { nothing }
// A picture task goes to picture() instead: no model, no branch.
export async function make(job, root, { log = console.log, publish = true, server: given } = {}) {
  if (job.picture) return picture(job, { log });
  const branch = `qwen/${job.name}`;
  log(`#${job.number} ${job.name}: ${job.text.split('\n')[0].slice(0, 120)}`);
  fresh(root, branch);
  deps(root, log);
  const server = given ?? (await find());
  const secrets = [server.key, process.env.GH_TOKEN, process.env.GITHUB_TOKEN].filter(Boolean);
  log(`the server answers with ${server.model}; ${job.turns} turns, ${job.minutes} min`);
  const kit = tools(root, { secrets, log });
  const result = await work({ server, task: job, root, kit, files: job.files, preview: preview(root), maxTurns: job.turns, minutes: job.minutes, rules: job.rules.map((r) => `- ${r}`).join('\n'), log });
  keep('transcript.json', result.transcript, secrets);
  const files = changedFiles(root);
  const tally = `${result.turns} turns, ${result.tokens.prompt + result.tokens.reply} tokens, ${mins(result.seconds)}`;
  log(`stopped after ${tally}${result.stopped ? ` (${result.stopped})` : ''}; ${files.length} file(s) changed`);
  if (!files.length) {
    if (result.finished?.complete) return { nothing: `The desktop's worker changed nothing: ${cap(result.finished.summary, 1500)}\n\n(${tally})` };
    throw new Error(`the worker made no change (${result.stopped ?? 'it gave up'}): ${cap(result.finished?.summary ?? '', 1500)} (${tally})`);
  }
  const proof = await prove(root, job.proof);
  const js = files.filter((f) => /\.(m?js|jsx)$/.test(f) && existsSync(join(root, f)));
  const lint = js.length ? (await prove(root, [`npx eslint ${js.join(' ')}`]))[0] : null;
  keep('proof.json', { proof, lint }, secrets);
  git(root, 'add', '-A');
  const [subject, body, docs] = commitMessage(job, result);
  git(root, 'commit', '-q', '-m', subject, '-m', body, '-m', docs);
  const title = `${job.name}: ${(result.finished?.summary ?? job.text).split('\n')[0].slice(0, 80)} (desktop worker, unreviewed)`;
  const text = redact(prBody(job, result, proof, { files, lint }), secrets);
  if (!publish) return { pr: `(not published: branch ${branch} in ${root})`, report: text };
  await push(root, branch);
  const open = JSON.parse(gh('pr', 'list', '--head', branch, '--state', 'open', '--json', 'url', '--limit', '1'));
  let pr;
  if (open.length) {
    pr = open[0].url;
    quietly(() => gh('pr', 'edit', pr, '--title', title, '--body', text), 'pr edit');
  } else pr = gh('pr', 'create', '--draft', '--base', 'main', '--head', branch, '--title', title, '--body', text, '--label', LABEL);
  const ok = proof.every((p) => p.ok);
  summary(`- ${job.name}: ${pr} (proof ${ok ? 'passed' : 'failed'}; ${tally})`);
  return { pr, report: `Proof ${ok ? 'passed' : '**failed**'}; ${tally}${result.stopped ? `; stopped: ${result.stopped}` : ''}. A draft: a Claude session reviews it before it is marked ready.` };
}

// The pipeline, as jobs.mjs reads it.
export const pipeline = {
  name: 'qwen',
  label: LABEL,
  vram: 0, // the server holds its own memory; what it lacks is a free slot (busy)
  gpuWait: 30,
  keys: ['files', 'proof', 'docs', 'rules', 'turns', 'minutes', 'task', 'picture', 'pr'],
  parse: parseIssue,
  make,
  request,
  // a slot of the server's four free, else the job waits like its neighbours do for the GPU
  async busy() {
    const server = await find().catch(() => null);
    if (!server) return null; // make() says what's wrong
    for (let i = 0; i < 30; i++) {
      if ((await slotFree(server)) !== false) return null;
      await new Promise((r) => setTimeout(r, 60000));
    }
    return 'every slot of the server has been busy for 30 min';
  },
  help: 'The body: "files: a, b", one "proof: <command>" a line, "docs: none, <why>" (or the page it updates), then a line "task:" and the task in words; or, for pictures, "picture: sheet --ref <branch> --routes /a,/b" and "pr: <number>" (scripts/desktop/qwen-work.mjs).',
  hint: (e) => (/QWEN_BASE/.test(e.message) ? 'The server was not found on the desktop: is llama-server running? ' : /no change/.test(e.message) ? 'Make the task smaller or name the files and lines it is about. ' : ''),
};

// --local NAME --task … : one job by hand, on the desktop, without an issue.
export async function local(argv) {
  const val = (f) => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : undefined);
  const all = (f) => argv.flatMap((a, i) => (a === f ? [argv[i + 1]] : []));
  const { title, body } = request({ name: val('--local'), task: val('--task'), files: val('--files'), proof: all('--proof').join('\n'), docs: val('--docs'), rules: all('--rules').join('\n'), turns: val('--turns'), minutes: val('--minutes') });
  const job = parseIssue({ number: 0, title, body });
  const root = workspace('qwen', process.env.QWEN_RUNNER_ROOT);
  const made = await make(job, root, { log: (m) => console.log(`${new Date().toLocaleTimeString()} ${m}`), publish: !argv.includes('--no-pr') });
  console.log(made.pr ?? made.nothing);
  if (made.report) console.log(made.report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${made.pr ?? made.nothing}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  if (argv.includes('--local')) {
    local(argv).catch((e) => {
      console.error(`Not done: ${e.message}`);
      process.exit(1);
    });
  } else {
    cli(pipeline, argv, { root: () => workspace('qwen', process.env.QWEN_RUNNER_ROOT) }).catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
  }
}
