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
//   turns: 80  minutes: 50  effort: low         (optional: limits, and the model's reasoning effort, low/medium/high)
//   task:
//   What to change, in as many lines as it takes.
//
// Two more kinds of task, by `mode:`
//
//   mode: answer     a question about the desktop or the code (the GPU's state, a file only it has):
//                    the model looks with the same tools, changes nothing, and the answer is the issue's comment
//   mode: picture    pictures and numbers on the real GPU, with no model at all: the job runs
//                    scripts/desktop/proof-run.mjs (the desktop proofs' runner) with
//                    "ref: <branch>" and "picture: <its arguments>", keeps result.json and the pictures
//                    as the run's artifact, and comments the result (and on "pr: N", that lane's pull request)
//
//   node scripts/desktop/qwen-work.mjs --issue N | --sweep | --auto | --pending | --enqueue    (jobs.mjs)
//   node scripts/desktop/qwen-work.mjs --local NAME --task "…" --files a,b --proof "…" --docs "none, …" [--no-pr]
//       the same job by hand on the desktop, without an issue (--no-pr: leave the branch, push nothing)
//
// The loop does the bookkeeping, never the model: the branch qwen/NAME from
// origin/main, the commit (with the task's Docs line), the proof's run and
// its result, the push, the draft pull request (labelled qwen) and its tally.

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli } from './jobs.mjs';
import { deps, fresh, gh, git, push, quietly, runUrl, slug, summary, workspace } from './lib.mjs';
import { find, slotFree, work } from './qwen-loop.mjs';
import { auditText, cap, redact, shell, tools } from './qwen-tools.mjs';

export const LABEL = 'qwen';
const FIELD = /^\s*[-*]?\s*\*{0,2}(files|proof|docs|rules|turns|minutes|effort|mode|ref|picture|pr)\*{0,2}\s*:\s*(.*?)\s*$/i;
const SPLIT = /\s{2,}(?=(?:turns|minutes|effort)\s*:)/i;
export const MODES = ['code', 'answer', 'picture'];

// An issue → a job, or null when its title names nothing. A job that can't
// be done says why in `error`.
export function parseIssue({ number, title, body = '' }) {
  const name = slug(title);
  if (!name) return null;
  const job = { number, name, title: String(title).trim(), mode: 'code', files: [], proof: [], rules: [], docs: null, turns: 80, minutes: 50, effort: 'low' };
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
      else if (key === 'turns' || key === 'minutes') job[key] = Number(v);
      else if (key === 'mode' || key === 'effort') job[key] = v.toLowerCase();
      else job[key] = v.replace(/^#/, '');
    }
  }
  job.text = text.join('\n').trim();
  const errors = [];
  if (!MODES.includes(job.mode)) errors.push(`mode: "${job.mode}" isn't code, answer or picture`);
  if (!['low', 'medium', 'high'].includes(job.effort)) errors.push(`effort: "${job.effort}" isn't low, medium or high`);
  if (job.mode === 'picture') {
    if (!job.ref) errors.push('ref: the branch to take the pictures of');
    if (!job.picture) errors.push('picture: the arguments for proof-run.mjs, e.g. "--proof sheet --routes /universe --levels ultra,low"');
  } else if (!job.text) errors.push(`task: say what to ${job.mode === 'answer' ? 'find out' : 'change'} (after a line "task:")`);
  if (job.mode === 'code' && !job.proof.length) errors.push('proof: name the command that proves it, e.g. "proof: npx vitest run src/lib/a.test.js"');
  if (job.mode === 'code' && !job.docs) errors.push('docs: "none, <why>", or the page the change updates');
  if (job.pr && !/^\d+$/.test(job.pr)) errors.push('pr: a pull request number');
  if (!(job.turns >= 5 && job.turns <= 200)) errors.push('turns: a number from 5 to 200');
  if (!(job.minutes >= 5 && job.minutes <= 150)) errors.push('minutes: a number from 5 to 150');
  if (job.files.some((f) => f.includes('..'))) errors.push('files: paths inside the repository');
  if (errors.length) job.error = errors.join('; ');
  return job;
}

// The workflow form's inputs (or ask.mjs's) → the issue that asks for them.
export function request({ name, task, files, proof, docs, rules, turns, minutes, effort, mode, ref, picture, pr } = {}) {
  const title = slug(name);
  if (!title) throw new Error('name: say what to call the task (a-z, 0-9, dashes: the branch is qwen/NAME)');
  const many = (v) => String(v ?? '').split(/\n|\s+\|\s+/).map((s) => s.trim()).filter(Boolean);
  const lines = [mode && mode !== 'code' && `mode: ${mode}`, ref && `ref: ${ref}`, picture && `picture: ${picture}`, pr && `pr: ${String(pr).replace(/^#/, '')}`, files && `files: ${String(files).split(/[,\s]+/).filter(Boolean).join(', ')}`, ...many(proof).map((p) => `proof: ${p}`), docs && `docs: ${docs}`, ...many(rules).map((r) => `rules: ${r}`)];
  const limits = [turns && `turns: ${turns}`, minutes && `minutes: ${minutes}`, effort && `effort: ${effort}`].filter(Boolean).join('  ');
  const body = [...lines.filter(Boolean), limits, '', ...(task ? ['task:', String(task).trim()] : [])].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  const check = parseIssue({ number: 0, title, body });
  if (check?.error) throw new Error(check.error);
  return { title, body };
}

// The first lines of a file the task names, for the model's first look.
// A folder shows its first entries, a binary file one line: a task may name either.
export const preview = (root) => (f) => {
  const abs = join(root, f);
  if (!existsSync(abs)) return `(${f} does not exist yet)`;
  const st = statSync(abs);
  if (st.isDirectory()) {
    const names = readdirSync(abs, { withFileTypes: true }).map((e) => `${e.name}${e.isDirectory() ? '/' : ''}`).sort();
    return `(a folder: ${names.length} entries${names.length > 60 ? ', the first 60' : ''}; list_dir for more)\n${names.slice(0, 60).join('\n')}`;
  }
  const buf = readFileSync(abs);
  if (buf.subarray(0, 8000).includes(0)) return `(a binary file, ${st.size} bytes)`;
  const lines = buf.toString('utf8').split(/\r?\n/);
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

// The draft pull request's body, in the order a reviewer reads it: the
// task as given, what the worker says it did, the diff, the proof's output,
// the command log, the tally.
export function prBody(job, result, proof, { files, lint, diff = '', audit = '', run = runUrl() } = {}) {
  const f = result.finished;
  const ok = proof.every((p) => p.ok);
  const docs = /^none\b/i.test(job.docs) ? `Docs: ${job.docs.replace(/^none\b\s*,?\s*/i, 'none, ')}` : job.docs;
  const check = (p) => `- ${p.ok ? 'pass' : `**fail** (exit ${p.code})`}: \`${p.command}\`${p.ok ? '' : `\n\n  \`\`\`\n${p.tail.replace(/^/gm, '  ')}\n  \`\`\``}`;
  return `> **Written by the desktop's worker, not reviewed.** A Claude session reviews every line and runs the checks before this is marked ready. ${job.number ? `Task: #${job.number}.` : ''}${run ? ` [The run](${run}) keeps the whole conversation.` : ''}

## What changed

The task, as given:

${cap(job.text, 3000).replace(/^/gm, '> ')}

What the worker says it did: ${f ? cap(f.summary, 3000) : `it did not finish (${result.stopped}); this is what it had.`}${f && !f.complete ? '\n\n**The worker says the task is not finished.**' : ''}

Files: ${files.length ? files.map((x) => `\`${x}\``).join(', ') : 'none'}

\`\`\`diff
${cap(diff, 15000)}
\`\`\`

## Why

${job.number ? `Filed as #${job.number}` : 'Filed by hand on the desktop'}; the reason is the task's.

## Checks

The task's proof, run by the job after the worker stopped: **${ok ? 'passed' : 'FAILED'}**

${proof.map(check).join('\n')}
${lint ? check(lint) : ''}

Tally: ${result.turns} turns, ${result.tokens.prompt.toLocaleString('en')} prompt and ${result.tokens.reply.toLocaleString('en')} reply tokens, ${mins(result.seconds)}${result.stopped ? `; stopped: ${result.stopped}` : ''}.

<details><summary>Every command it ran and file it wrote, on the desktop</summary>

\`\`\`
${cap(audit || '(none)', 8000)}
\`\`\`

</details>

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

// One job, done: the branch from origin/main, the loop, the proof, the
// commit, the push, the draft pull request. → { pr, report } | { nothing }
export async function make(job, root, { log = console.log, publish = true, server: given, run = shell } = {}) {
  if (job.mode === 'picture') return picture(job, root, { log, publish, run });
  const branch = `qwen/${job.name}`;
  log(`#${job.number} ${job.name} (${job.mode}): ${job.text.split('\n')[0].slice(0, 120)}`);
  fresh(root, job.mode === 'code' ? branch : undefined);
  deps(root, log);
  const server = given ?? (await find({ log }));
  const secrets = [server.key, process.env.GH_TOKEN, process.env.GITHUB_TOKEN].filter(Boolean);
  log(`the server answers with ${server.model}; ${job.turns} turns, ${job.minutes} min, effort ${job.effort}`);
  const kit = tools(root, { secrets, log });
  const rules = [...job.rules.map((r) => `- ${r}`), ...(job.mode === 'answer' ? ["- This task is a question: find the answer with the tools, change no file in the checkout, and give the answer in done's summary, with the commands and numbers it rests on."] : [])].join('\n');
  const result = await work({ server, task: job, root, kit, files: job.files, preview: preview(root), maxTurns: job.turns, minutes: job.minutes, rules, effort: job.effort, log });
  keep('transcript.json', result.transcript, secrets);
  const audit = auditText(kit.state.log);
  keep('commands.log', audit, secrets);
  const tally = `${result.turns} turns, ${result.tokens.prompt + result.tokens.reply} tokens, ${mins(result.seconds)}`;
  if (job.mode === 'answer') {
    fresh(root);
    if (!result.finished) throw new Error(`the worker found no answer (${result.stopped}) (${tally})`);
    return { nothing: redact(`**The desktop's worker answers** (unreviewed; ${tally}):\n\n${cap(result.finished.summary, 6000)}\n\n<details><summary>What it ran</summary>\n\n\`\`\`\n${cap(audit || '(nothing)', 6000)}\n\`\`\`\n\n</details>`, secrets) };
  }
  const files = changedFiles(root);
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
  const diff = git(root, 'diff', '--cached');
  const [subject, body, docs] = commitMessage(job, result);
  git(root, 'commit', '-q', '-m', subject, '-m', body, '-m', docs);
  const title = `${job.name}: ${(result.finished?.summary ?? job.text).split('\n')[0].slice(0, 80)} (desktop worker, unreviewed)`;
  const text = redact(prBody(job, result, proof, { files, lint, diff, audit }), secrets);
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

// The arguments a picture task passes to proof-run.mjs, split as a shell would (quotes kept together).
export const argsOf = (line) => [...String(line ?? '').matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);

// A picture task: no model. proof-run.mjs (the desktop proofs' runner)
// checks the ref out, serves it and shoots it on this GPU; the job keeps
// what it wrote and says what it found. The look is the lane's to judge.
export async function picture(job, root, { log = console.log, publish = true, run = shell } = {}) {
  fresh(root);
  const script = join(root, 'scripts', 'desktop', 'proof-run.mjs');
  if (!existsSync(script)) throw new Error('scripts/desktop/proof-run.mjs is not on main yet: picture tasks wait for the desktop proofs (#2720)');
  const out = process.env.RUNNER_TEMP ? join(process.env.RUNNER_TEMP, 'qwen-artifacts', 'pictures') : join(root, 'lab', 'qwen-pictures', job.name);
  mkdirSync(out, { recursive: true });
  const q = (a) => `'${String(a).replace(/'/g, "''")}'`;
  const command = ['node', q(script), '--ref', q(job.ref), '--out', q(out), ...argsOf(job.picture).map(q)].join(' ');
  log(`#${job.number} ${job.name}: pictures of ${job.ref} (${job.picture})`);
  const r = await run(process.platform === 'win32' ? `& ${command}` : command, { cwd: root, timeoutS: Math.min(150, job.minutes) * 60 });
  const file = join(out, 'result.json');
  if (!existsSync(file)) throw new Error(`proof-run.mjs wrote no result.json (exit ${r.code}):\n${cap(r.out.trim().split(/\r?\n/).slice(-30).join('\n'), 3000)}`);
  const res = JSON.parse(readFileSync(file, 'utf8'));
  const report = pictureReport(job, res, runUrl());
  if (publish && job.pr) quietly(() => gh('pr', 'comment', job.pr, '--body', report), `comment on #${job.pr}`);
  return { nothing: report };
}

// What a picture task found, in words: pass or fail, the GPU, and the mechanical checks.
export function pictureReport(job, res, run) {
  const vram = res.vram ? Object.entries(res.vram).map(([k, v]) => `${k} ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('; ') : 'not reported';
  return [
    `**Pictures of \`${job.ref}\` on the desktop's GPU: ${res.pass ? 'pass' : 'FAIL'}**${res.why ? ` (${res.why})` : ''}`,
    '',
    `- GPU: ${res.gpu ?? 'not reported'}${res.driver ? `, driver ${res.driver}` : ''}`,
    `- renderers: ${[res.renderers ?? res.renderer ?? []].flat().join('; ') || 'not reported'}`,
    `- context lost: ${res.contextLost ? '**yes**' : 'no'}; blank pictures: ${res.blank?.length ? `**${res.blank.join(', ')}**` : 'none'}`,
    `- VRAM: ${vram}`,
    `- ${res.measurement ?? 'not a performance measurement'}`,
    '',
    `Asked: \`${job.picture}\`. ${run ? `The pictures and result.json are [the run](${run})'s artifact.` : ''} The worker takes the pictures and checks the mechanics; the lane judges the look.`,
  ].join('\n');
}

// The pipeline, as jobs.mjs reads it.
export const pipeline = {
  name: 'qwen',
  label: LABEL,
  vram: 0, // the server holds its own memory; what it lacks is a free slot (busy)
  gpuWait: 30,
  keys: ['files', 'proof', 'docs', 'rules', 'turns', 'minutes', 'task'],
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
  help: 'The body: "files: a, b", one "proof: <command>" a line, "docs: none, <why>" (or the page it updates), then a line "task:" and the task in words; or "mode: answer" and a task; or "mode: picture", "ref:" and "picture:" (scripts/desktop/qwen-work.mjs).',
  hint: (e) => (/QWEN_BASE/.test(e.message) ? 'The server was not found on the desktop: is llama-server running? ' : /no change/.test(e.message) ? 'Make the task smaller or name the files and lines it is about. ' : ''),
};

// --local NAME --task … : one job by hand, on the desktop, without an issue.
export async function local(argv) {
  const val = (f) => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : undefined);
  const all = (f) => argv.flatMap((a, i) => (a === f ? [argv[i + 1]] : []));
  const { title, body } = request({ name: val('--local'), task: val('--task'), files: val('--files'), proof: all('--proof').join('\n'), docs: val('--docs'), rules: all('--rules').join('\n'), turns: val('--turns'), minutes: val('--minutes'), effort: val('--effort'), mode: val('--mode'), ref: val('--ref'), picture: val('--picture') });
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
