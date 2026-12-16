// A Qwen worker: the model on the owner's desktop thinks, the tools run here in one worktree.
//   QK=<key> node qworker.mjs <name> <worktree> <task.md>
// Files beside this script, per worker: <name>.log (what it did), <name>.inbox (lines I add; read between turns),
// <name>.done (its last word). The tools run with an empty environment, so no key reaches the model.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [name, tree, taskFile] = process.argv.slice(2);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const B = '' + (process.env.QWEN_BASE ?? '') + '';
const K = process.env.QK;
const LOG = path.join(HERE, `${name}.log`), INBOX = path.join(HERE, `${name}.inbox`), DONE = path.join(HERE, `${name}.done`);
const log = (s) => fs.appendFileSync(LOG, `${new Date().toISOString().slice(11, 19)} ${s}\n`);
const CAP = 7000;
const cap = (s) => (s.length > CAP ? `${s.slice(0, CAP)}\n[cut: ${s.length - CAP} more characters; narrow the request]` : s);
const inside = (p) => {
  const full = path.resolve(tree, p);
  if (full !== tree && !full.startsWith(tree + path.sep)) throw new Error('outside the worktree');
  return full;
};
const ENV = { PATH: process.env.PATH, HOME: '/tmp/qhome', CI: '1', NODE_OPTIONS: '' };
const sh = (cmd, ms = 240000) => {
  if (/\bgit\s+(push|remote|config)\b|--no-verify|\bcurl\b|\bwget\b|\brm\s+-rf\s+[/~]/.test(cmd)) return 'refused: not allowed here';
  const r = spawnSync('bash', ['-c', cmd], { cwd: tree, env: ENV, timeout: ms, encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  return `exit ${r.status ?? r.signal}\n${out.length > CAP ? `[first ${CAP / 2} and last ${CAP / 2} characters]\n${out.slice(0, CAP / 2)}\n...\n${out.slice(-CAP / 2)}` : out}`;
};
const TOOLS = {
  read: { d: 'Read a file, optionally lines from..to (1-based).', p: { path: 'string', from: 'integer', to: 'integer' }, req: ['path'],
    f: ({ path: p, from, to }) => { const l = fs.readFileSync(inside(p), 'utf8').split('\n'); const a = (from ?? 1) - 1, b = to ?? l.length; return cap(l.slice(a, b).map((x, i) => `${a + i + 1}\t${x}`).join('\n')); } },
  grep: { d: 'Search file contents with a regular expression (ripgrep). path is a file or folder.', p: { pattern: 'string', path: 'string' }, req: ['pattern'],
    f: ({ pattern, path: p = '.' }) => { const r = spawnSync('grep', ['-rnE', '--exclude-dir=node_modules', '--exclude-dir=.git', '--exclude-dir=dist', '-m', '40', pattern, p], { cwd: tree, encoding: 'utf8', maxBuffer: 1 << 26 }); return cap(r.stdout || 'no match'); } },
  list: { d: 'List a folder.', p: { path: 'string' }, req: ['path'], f: ({ path: p }) => cap(fs.readdirSync(inside(p), { withFileTypes: true }).map((e) => e.name + (e.isDirectory() ? '/' : '')).join('\n')) },
  write: { d: 'Create or overwrite a whole file.', p: { path: 'string', content: 'string' }, req: ['path', 'content'],
    f: ({ path: p, content }) => { fs.mkdirSync(path.dirname(inside(p)), { recursive: true }); fs.writeFileSync(inside(p), content); return `wrote ${content.length} characters`; } },
  replace: { d: 'Replace one exact piece of text in a file. old must occur exactly once.', p: { path: 'string', old: 'string', new: 'string' }, req: ['path', 'old', 'new'],
    f: ({ path: p, old, new: nw }) => { const s = fs.readFileSync(inside(p), 'utf8'); const n = s.split(old).length - 1; if (n !== 1) return `old occurs ${n} times; it must occur once (read the file again and copy it exactly)`; fs.writeFileSync(inside(p), s.replace(old, () => nw)); return 'replaced'; } },
  sh: { d: 'Run a shell command in the worktree (tests, lint, git diff, git status). No network, no push.', p: { cmd: 'string' }, req: ['cmd'], f: ({ cmd }) => sh(cmd) },
  done: { d: 'Finish: say what you changed, which commands you ran and their results, and anything left.', p: { summary: 'string' }, req: ['summary'], f: ({ summary }) => { fs.writeFileSync(DONE, summary); return 'ok'; } },
};
const tools = Object.entries(TOOLS).map(([n, t]) => ({ type: 'function', function: { name: n, description: t.d, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(t.p).map(([k, v]) => [k, { type: v }])), required: t.req } } }));

const SYS = `You are a careful programmer working alone in one git worktree of a JavaScript project (React, three.js, node:test). You act only through the tools. Rules: read before you change; change as little as the task needs; never invent an API, look it up with grep and read; after a change run the test or lint the task names and read its output; never claim a result you did not see in a tool's output. If you are stuck after three tries on the same error, call done and say exactly where. When the task is complete and its checks pass, call done.`;
const msgs = [{ role: 'system', content: SYS }, { role: 'user', content: fs.readFileSync(taskFile, 'utf8') }];

async function turn() {
  const r = await fetch(`${B}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${K}` },
    body: JSON.stringify({ model: 'qwen3.8-flash-next-abliterated', stream: true, max_tokens: 6000, temperature: 0.3, messages: msgs, tools }) });
  if (!r.ok) throw new Error(`server ${r.status} ${(await r.text()).slice(0, 200)}`);
  let content = '', buf = '', n = 0; const calls = []; const dec = new TextDecoder(); const t0 = Date.now();
  for await (const c of r.body) {
    buf += dec.decode(c, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!l.startsWith('data:') || l.includes('[DONE]')) continue;
      let d; try { d = JSON.parse(l.slice(5)).choices?.[0]?.delta; } catch { continue; }
      if (!d) continue;
      n++;
      if (d.content) content += d.content;
      for (const tc of d.tool_calls ?? []) {
        const k = tc.index ?? 0;
        calls[k] ??= { id: tc.id ?? `c${Date.now()}${k}`, type: 'function', function: { name: '', arguments: '' } };
        if (tc.id) calls[k].id = tc.id;
        if (tc.function?.name) calls[k].function.name += tc.function.name;
        if (tc.function?.arguments) calls[k].function.arguments += tc.function.arguments;
      }
    }
  }
  log(`turn: ${n} chunks in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  return { content, calls: calls.filter(Boolean) };
}

const trim = () => { // keep the conversation inside the model's window: old tool output goes first
  let size = msgs.reduce((a, m) => a + (m.content?.length ?? 0) + JSON.stringify(m.tool_calls ?? '').length, 0);
  for (let i = 2; size > 120000 && i < msgs.length - 8; i++) {
    const m = msgs[i];
    if (m.role === 'tool' && m.content.length > 200) { size -= m.content.length - 40; m.content = '[old output dropped; run it again if you need it]'; }
  }
};

fs.rmSync(DONE, { force: true });
log(`start ${name} in ${tree}`);
let idle = 0;
for (let step = 0; step < 120; step++) {
  if (fs.existsSync(INBOX)) { const note = fs.readFileSync(INBOX, 'utf8').trim(); fs.rmSync(INBOX); if (note) { msgs.push({ role: 'user', content: `From the reviewer: ${note}` }); log(`inbox: ${note.slice(0, 200)}`); } }
  trim();
  let res;
  try { res = await turn(); } catch (e) { log(`error: ${e.message}`); await new Promise((r) => setTimeout(r, 20000)); if (++idle > 6) break; continue; }
  idle = 0;
  msgs.push({ role: 'assistant', content: res.content || null, ...(res.calls.length ? { tool_calls: res.calls } : {}) });
  if (res.content) log(`says: ${res.content.slice(0, 400).replace(/\n/g, ' ')}`);
  if (!res.calls.length) { msgs.push({ role: 'user', content: 'Use a tool. If the task is complete and checked, call done.' }); continue; }
  let finished = false;
  for (const c of res.calls) {
    let out;
    try { const a = JSON.parse(c.function.arguments || '{}'); const t = TOOLS[c.function.name]; out = t ? t.f(a) : `no tool ${c.function.name}`; log(`${c.function.name} ${JSON.stringify(a).slice(0, 160)} -> ${String(out).slice(0, 120).replace(/\n/g, ' ')}`); if (c.function.name === 'done') finished = true; }
    catch (e) { out = `error: ${e.message}`; log(`${c.function.name} failed: ${e.message.slice(0, 200)}`); }
    msgs.push({ role: 'tool', tool_call_id: c.id, content: String(out) });
  }
  if (finished) break;
}
log(fs.existsSync(DONE) ? 'finished' : 'stopped without done');
fs.writeFileSync(path.join(HERE, `${name}.diff`), spawnSync('git', ['diff', 'HEAD'], { cwd: tree, encoding: 'utf8', maxBuffer: 1 << 28 }).stdout);
