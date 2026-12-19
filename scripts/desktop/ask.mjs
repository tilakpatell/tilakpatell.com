// Ask the desktop for a 3D model, voice lines or a clip from words, from any machine with gh
// signed in (a cloud session, a laptop): the request is checked here, then
// opened as an issue with the pipeline's label, which starts the workflow
// on the desktop (or waits for it). Prints the issue and how to follow it.
//
//   node scripts/desktop/ask.mjs gen3d NAME --what "a TIE fighter" --image URL [--image URL2 …] [--prompt "…"] [--faces 30000] [--options "tex: 2048  seed: 7"] [--note "why"]
//   node scripts/desktop/ask.mjs voices [NAME] [--only rick,morty] [--line "rick: Wubba lubba dub dub."]… [--note "why"]
//   node scripts/desktop/ask.mjs motion NAME --prompt "a two-handed overhead sword strike, stepping forward" [--seconds 3] [--seed 42] [--options "model: lite  with: sword.a"] [--note "why"]
//   node scripts/desktop/ask.mjs qwen NAME --task "what to change" --files "a.js,a.test.js" --proof "npx vitest run a.test.js" [--proof …] --docs "none, why" [--rules "…"] [--turns 80] [--minutes 50]
//     (the desktop's worker: a draft pull request a Claude session reviews; scripts/desktop/qwen-work.mjs)
//   add --dry-run to see the issue without opening it
//   --from FILE         the task (qwen) or the prompt, read from a file
//   --batch FILE        several asks at once: a JSON array (or JSON lines) of { name, task, files, proof, docs, … }, one issue each
//   --wait [MINUTES]    follow the issue until it is done (default 120 min) and print its last word: the pull request, the answer, or the failure
//
// Then: node scripts/desktop/status.mjs (or the issue, which says when it's
// started, made, or failed and why).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gh, issue, repoName, sleep } from './lib.mjs';

async function pipelineFor(name) {
  if (name === 'gen3d') return (await import('../gen3d/runner.mjs')).pipeline;
  if (name === 'voices') return (await import('../voices/runner.mjs')).pipeline;
  if (name === 'motion') return (await import('../motion/runner.mjs')).pipeline;
  if (name === 'qwen') return (await import('./qwen-work.mjs')).pipeline;
  throw new Error(`no pipeline "${name}": gen3d, voices, motion or qwen`);
}

// argv after the pipeline's name → the request's inputs (repeated flags collected)
export function inputs(kind, argv) {
  const out = {};
  const many = { image: [], line: [], proof: [], rules: [] };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const m = argv[i].match(/^--([a-z-]+)$/);
    if (!m) {
      rest.push(argv[i]);
      continue;
    }
    const key = m[1];
    if (key === 'dry-run') {
      out.dryRun = true;
      continue;
    }
    if (key === 'wait') {
      out.wait = /^\d+$/.test(argv[i + 1] ?? '') ? Number(argv[++i]) : 120;
      continue;
    }
    const value = argv[++i];
    if (value === undefined) throw new Error(`--${key} needs a value`);
    if (key in many) many[key].push(value);
    else out[key] = value;
  }
  if (rest[0]) out.name = rest[0];
  if (many.image.length) out.image = many.image.join(', ');
  if (many.line.length) out.lines = many.line.join('\n');
  if (many.proof.length) out.proof = many.proof.join('\n');
  if (many.rules.length) out.rules = many.rules.join('\n');
  if (out.from) {
    out[kind === 'qwen' ? 'task' : 'prompt'] = readFileSync(out.from, 'utf8').trim();
    delete out.from;
  }
  if (kind === 'voices') {
    for (const k of ['only', 'grab', 'refresh']) if (out[k]) out[k] = out[k].split(/[,\s]+/).filter(Boolean).join(', ');
  }
  return out;
}

// A batch file → one inputs object a request (JSON array, or JSON lines); a list field may be an array.
export function batch(text) {
  const t = String(text).trim();
  const list = t.startsWith('[') ? JSON.parse(t) : t.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
  return list.map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? (k === 'files' ? v.join(', ') : v.join('\n')) : v])));
}

// How an issue ended, from its labels and its last comment. → null while it isn't over
export function ending(i, comments, label) {
  const last = comments.at(-1)?.body ?? '';
  if (i.labels.includes(`${label}:failed`)) return { ok: false, text: last };
  if (i.state === 'closed') return { ok: true, text: last };
  return null;
}

// Follows an issue until it ends or `minutes` pass, saying each new comment. → its ending
export async function follow(number, label, { minutes = 120, every = 60, log = console.log } = {}) {
  const deadline = Date.now() + minutes * 60000;
  let seen = 0;
  for (;;) {
    const i = issue(number);
    const comments = JSON.parse(gh('api', `repos/${repoName()}/issues/${number}/comments?per_page=100`));
    for (const c of comments.slice(seen)) log(`#${number}: ${c.body.split('\n')[0].slice(0, 200)}`);
    seen = comments.length;
    const end = ending(i, comments, label);
    if (end) return end;
    if (Date.now() > deadline) return { ok: null, text: `still going after ${minutes} min: node scripts/desktop/status.mjs` };
    await sleep(every * 1000);
  }
}

export async function ask(kind, argv, given0) {
  const p = await pipelineFor(kind);
  const { dryRun, note, wait, ...given } = given0 ?? inputs(kind, argv);
  delete given.batch; // the file the batch came from, not a field of the request
  const { title, body } = p.request(given);
  const full = `${body}${note ? `\n\n${note}` : ''}`;
  if (dryRun) return { title, body: full };
  // through REST, not `gh issue create`: a cloud session's gh has no GraphQL
  const url = gh('api', `repos/${repoName()}/issues`, '-f', `title=${title}`, '-f', `body=${full}`, '-f', `labels[]=${p.label}`, '-q', '.html_url');
  return { title, body: full, url, number: Number(url.match(/(\d+)\s*$/)?.[1]), label: p.label, wait };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [kind, ...argv] = process.argv.slice(2);
  if (!kind || kind === '--help') {
    console.log('usage:\n  node scripts/desktop/ask.mjs gen3d NAME --what "…" (--image URL | --prompt "…") [--faces N] [--options "tex: 2048  seed: 7"] [--note "…"] [--dry-run]\n  node scripts/desktop/ask.mjs voices [NAME] [--only rick,morty] [--line "who: text"]… [--dry-run]\n  node scripts/desktop/ask.mjs motion NAME --prompt "…" [--seconds 3] [--seed 42] [--options "model: lite  with: sword.a"] [--note "…"] [--dry-run]\n  node scripts/desktop/ask.mjs qwen NAME --task "…" --files "a,b" --proof "npx vitest run x.test.js" [--proof …] --docs "none, why" [--rules "…"] [--turns 80] [--minutes 50] [--effort low|medium|high] [--dry-run] [--wait]\n  node scripts/desktop/ask.mjs qwen NAME --mode answer --task "a question about the desktop" [--wait]\n  node scripts/desktop/ask.mjs qwen NAME --mode picture --ref BRANCH --picture "--proof sheet --routes /universe" [--pr N] [--wait]\n  node scripts/desktop/ask.mjs qwen --batch tasks.json [--wait]      (--from FILE: the task from a file)');
    process.exit(kind ? 0 : 1);
  }
  try {
    const flags = inputs(kind, argv);
    const many = flags.batch ? batch(readFileSync(flags.batch, 'utf8')).map((o) => ({ ...o, dryRun: flags.dryRun, wait: flags.wait })) : [flags];
    const asked = [];
    for (const given of many) {
      const r = await ask(kind, argv, given);
      asked.push(r);
      if (!r.url) console.log(`${r.title}\n---\n${r.body}\n---\n(dry run: nothing opened)`);
      else console.log(`${r.url}${many.length > 1 ? '' : "\nThe desktop takes it when it's on; the issue says when it starts, and links the pull request when it's made.\nFollow: node scripts/desktop/status.mjs"}`);
    }
    for (const r of asked.filter((x) => x.url && x.wait)) {
      const end = await follow(r.number, r.label, { minutes: r.wait });
      console.log(`#${r.number} ${end.ok === true ? 'done' : end.ok === false ? 'FAILED' : 'not done yet'}:\n${end.text}`);
      if (end.ok === false) process.exitCode = 1;
    }
  } catch (e) {
    console.error(`Not asked: ${e.message}`);
    process.exit(1);
  }
}
