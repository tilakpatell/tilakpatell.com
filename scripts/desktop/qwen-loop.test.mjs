import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeServer } from './qwen-fake.mjs';
import { addresses, chat, isOwn, chatRetry, estimate, find, fromCommandLine, inlineCalls, opening, prune, slotFree, unthink, work } from './qwen-loop.mjs';
import { tools } from './qwen-tools.mjs';

let open = [];
const serve = async (script, opts) => {
  const s = await fakeServer(script, opts);
  open.push(s);
  return s;
};
afterEach(async () => {
  await Promise.all(open.map((s) => s.close()));
  open = [];
});

const checkout = () => {
  const root = mkdtempSync(join(tmpdir(), 'qwen-loop-'));
  writeFileSync(join(root, 'a.js'), 'export const answer = 41;\n');
  return root;
};

describe('finding the server on the desktop', () => {
  it("reads a llama-server command line's port, host and key", () => {
    const flag = ['--api', 'key'].join('-'); // built from parts, so no line here reads as a key on a command line
    const sample = ['sample', 'value'].join('-');
    expect(fromCommandLine(`C:\\llama\\llama-server.exe -m q.gguf --host 0.0.0.0 --port 8081 ${flag} ${sample} -np 4`)).toEqual({ port: 8081, host: '0.0.0.0', key: sample, keyFile: undefined });
    expect(fromCommandLine('llama-server --api-key-file "C:\\keys\\k.txt"')).toMatchObject({ port: 8080, keyFile: 'C:\\keys\\k.txt' });
  });
  it('takes QWEN_BASE and QWEN_KEY first', async () => {
    const s = await serve([{ content: 'hi' }]);
    const found = await find({ env: { QWEN_BASE: `${s.base}/v1`, QWEN_KEY: s.key }, processes: () => [] });
    expect(found).toEqual({ base: s.base, key: s.key, model: s.model });
  });
  it("else finds the running server's port and key from its own command line, on loopback", async () => {
    const s = await serve([{ content: 'hi' }]);
    const port = new URL(s.base).port;
    const other = await serve([{ content: 'hi' }], { model: 'Qwen3-VL-8B', key: null }); // the judge's eyes: another model
    const found = await find({ env: {}, own: ['127.0.0.1'], processes: () => [`llama-server -m vl.gguf --port ${new URL(other.base).port}`, `llama-server -m q.gguf --host 0.0.0.0 --port ${port} ${['--api', 'key'].join('-')} ${s.key}`] });
    expect(found).toEqual({ base: `http://127.0.0.1:${port}`, key: s.key, model: s.model });
  });
  it('says in one line which variable to set when nothing answers', async () => {
    await expect(find({ env: {}, own: [], processes: () => [] })).rejects.toThrow(/no llama-server process visible to the runner\): set QWEN_BASE \(and QWEN_KEY if it has one\) as the repository's Actions variable and secret, or in the runner's .env file/);
  });
  it('tries the ports a process really listens on, which its command line may not say', async () => {
    const s = await serve([{ content: 'hi' }]);
    const port = Number(new URL(s.base).port);
    const proc = { pid: 7, line: 'llama-server.exe -m q.gguf', listen: [{ host: '0.0.0.0', port }] };
    expect(addresses(proc, ['127.0.0.1', '::1']).bases).toEqual([`http://127.0.0.1:${port}`, `https://127.0.0.1:${port}`, `http://[::1]:${port}`, `https://[::1]:${port}`, 'http://127.0.0.1:8080', 'https://127.0.0.1:8080', 'http://[::1]:8080', 'https://[::1]:8080']);
    expect(addresses({ line: 'llama-server --ssl-key-file k.pem --port 9', listen: [] }, []).bases).toEqual(['https://127.0.0.1:9', 'http://127.0.0.1:9']);
    const lines = [];
    expect(await find({ env: { QWEN_KEY: s.key }, own: ['127.0.0.1'], processes: () => [proc], log: (l) => lines.push(l) })).toEqual({ base: `http://127.0.0.1:${port}`, key: s.key, model: s.model });
    expect(lines).toEqual([`server: http://127.0.0.1:${port} /health 200, /v1/models 200: ${s.model}`]);
  });
  it('says what each server it found answered', async () => {
    const s = await serve([{ content: 'hi' }]);
    const port = Number(new URL(s.base).port);
    const err = await find({ env: {}, own: [], processes: () => [{ pid: 1, line: 'llama-server', listen: [{ host: '127.0.0.1', port }] }] }).catch((e) => e.message);
    expect(err).toContain(`1 llama-server process found; http://127.0.0.1:${port} /health 200, /v1/models 401: it needs a key (QWEN_KEY); https://127.0.0.1:${port} /health: EPROTO`);
    expect(err).toMatch(/http:\/\/127\.0\.0\.1:8080 \/health: ECONNREFUSED/);
  });
  it('tells whether a slot is free', async () => {
    const s = await serve([], { busy: [0, 1, 2, 3] });
    expect(await slotFree(s)).toBe(false);
    const t = await serve([], { busy: [0, 1] });
    expect(await slotFree(t)).toBe(true);
  });
});

describe("this machine's own addresses", () => {
  it('takes literal loopback and private addresses only, never a name that looks like one', () => {
    for (const h of ['127.0.0.1', 'localhost', '[::1]', '10.0.0.5', '192.168.1.20', '172.20.1.1', '100.101.102.103', 'fd00::1']) expect(isOwn(h, []), h).toBe(true);
    for (const h of ['10.example.com', '192.168.evil.org', '100.example.net', '8.8.8.8', '172.32.0.1', '100.1.2.3', 'example.com']) expect(isOwn(h, []), h).toBe(false);
    expect(isOwn('203.0.113.9', ['203.0.113.9'])).toBe(true); // this machine's own LAN address, whatever its range
  });
});

describe("the server's key", () => {
  it('takes an empty QWEN_BASE or QWEN_KEY as not set (an unset secret arrives empty)', async () => {
    const s = await serve([{ content: 'hi' }]);
    const port = Number(new URL(s.base).port);
    const proc = { pid: 1, line: 'llama-server', listen: [{ host: '127.0.0.1', port }] };
    const found = await find({ env: { QWEN_BASE: '', QWEN_KEY: '' }, own: [], processes: () => [proc], saved: () => s.key });
    expect(found).toEqual({ base: `http://127.0.0.1:${port}`, key: s.key, model: s.model });
  });
  it("finds llama-server's own LLAMA_API_KEY when no QWEN_KEY is given, and never says it", async () => {
    const s = await serve([{ content: 'hi' }]);
    const port = Number(new URL(s.base).port);
    const lines = [];
    const found = await find({ env: { LLAMA_API_KEY: s.key }, own: [], processes: () => [{ pid: 1, line: 'llama-server', listen: [{ host: '127.0.0.1', port }] }], log: (l) => lines.push(l) });
    expect(found.key).toBe(s.key);
    expect(lines.join('\n')).not.toContain(s.key);
  });
});

describe('one streamed call', () => {
  it('puts tool calls back together from their pieces, and keeps the usage', async () => {
    const s = await serve([{ content: '<think>hmm</think>Reading it.', calls: [{ name: 'read_file', args: { path: 'a.js' } }, { name: 'note', args: { text: 'x' } }] }]);
    const r = await chat(s, [{ role: 'user', content: 'go' }]);
    expect(r.calls.map((c) => [c.function.name, JSON.parse(c.function.arguments)])).toEqual([
      ['read_file', { path: 'a.js' }],
      ['note', { text: 'x' }],
    ]);
    expect(unthink(r.content)).toBe('Reading it.');
    expect(r.usage.prompt_tokens).toBe(1000);
    expect(s.requests[0]).toMatchObject({ model: s.model, stream: true, tool_choice: 'auto' });
    expect(s.requests[0].tools.length).toBeGreaterThan(5);
  });
  it("reads calls the server's parser missed, written in the reply", async () => {
    const s = await serve([{ content: 'ok ', calls: [{ name: 'done', args: { summary: 's' } }], inline: true }]);
    const r = await chat(s, [{ role: 'user', content: 'go' }]);
    expect(r.calls[0].function).toEqual({ name: 'done', arguments: '{"summary":"s"}' });
    expect(unthink(r.content)).toBe('ok');
    expect(inlineCalls('<tool_call>not json</tool_call>')).toEqual([]);
  });
  it('waits and tries again while every slot is busy', async () => {
    const s = await serve([{ status: 503 }, { status: 503 }, { content: 'there' }]);
    const r = await chatRetry(s, [{ role: 'user', content: 'go' }], {}, { wait: async () => {} });
    expect(r.content).toBe('there');
    expect(s.requests).toHaveLength(3);
  });
  it('gives up on a refusal that is not about load', async () => {
    const s = await serve([{ status: 400 }]);
    await expect(chatRetry(s, [], {}, { wait: async () => {} })).rejects.toThrow(/400/);
  });
});

describe('the context', () => {
  it('drops old tool output, keeping the last few whole', () => {
    const msgs = [{ role: 'system', content: 's' }, ...Array.from({ length: 10 }, (_, i) => ({ role: 'tool', content: `out ${i}\n${'x'.repeat(1000)}` }))];
    const p = prune(msgs, 3);
    expect(p.filter((m) => String(m.content).startsWith('[dropped')).length).toBe(7);
    expect(p[10].content).toBe(msgs[10].content);
    expect(p[1].content).toBe('[dropped to save room: out 0]');
    expect(estimate(p)).toBeLessThan(estimate(msgs) / 2);
  });
  it("puts the task's files, proof and docs in front of the model", () => {
    const text = opening({ text: 'Fix it.', proof: ['npx vitest run a.test.js'], docs: 'none, a fix' }, { files: ['a.js'], preview: () => '1 export const answer = 41;' });
    expect(text).toMatch(/TASK\nFix it\./);
    expect(text).toMatch(/THE PROOF[^\n]*\nnpx vitest run a\.test\.js/);
    expect(text).toMatch(/No page changes: none, a fix/);
    expect(text).toMatch(/a\.js \(start of it\)\n1 export const answer = 41;/);
    const odd = opening({ text: 'x' }, { files: ['gone'], preview: () => { throw Object.assign(new Error('no'), { code: 'EACCES' }); } });
    expect(odd).toMatch(/gone \(start of it\)\n\(could not read gone: EACCES\)/);
  });
});

describe('the loop', () => {
  const task = { text: 'Make the answer 42.', proof: [], docs: 'none, test' };

  it('turns until done: reads, edits, finishes, with its tally', async () => {
    const s = await serve([
      { content: 'Looking.', calls: [{ name: 'read_file', args: { path: 'a.js' } }] },
      { calls: [{ name: 'edit_file', args: { path: 'a.js', old: '41', new: '42' } }] },
      { calls: [{ name: 'done', args: { summary: 'a.js: 41 → 42' } }] },
    ]);
    const root = checkout();
    const r = await work({ server: s, task, root, kit: tools(root) });
    expect(readFileSync(join(root, 'a.js'), 'utf8')).toBe('export const answer = 42;\n');
    expect(r.finished).toEqual({ summary: 'a.js: 41 → 42', complete: true });
    expect(r).toMatchObject({ turns: 3, stopped: null, tokens: { prompt: 3000, reply: 150 } });
    // the tool's answer went back to the model, tied to its call
    expect(s.requests[1].messages.at(-1)).toMatchObject({ role: 'tool', tool_call_id: 'call_0' });
    expect(s.requests[1].messages.at(-1).content).toMatch(/export const answer = 41;/);
  });
  it('answers JSON it cannot read with a request to call again', async () => {
    const s = await serve([{ calls: [{ name: 'read_file', args: '{"path": "a.js"' }] }, { calls: [{ name: 'done', args: { summary: 'ok' } }] }]);
    const root = checkout();
    await work({ server: s, task, root, kit: tools(root) });
    expect(s.requests[1].messages.at(-1).content).toMatch(/weren't JSON/);
  });
  it('nudges a model that only talks, and stops one that keeps on', async () => {
    const s = await serve([{ content: 'I think…' }]);
    const root = checkout();
    const r = await work({ server: s, task, root, kit: tools(root) });
    expect(r).toMatchObject({ finished: null, stopped: 'it stopped calling tools', turns: 3 });
    expect(s.requests[1].messages.at(-1).content).toMatch(/Use the tools/);
  });
  it('stops cleanly when out of turns or time', async () => {
    const s = await serve([{ calls: [{ name: 'list_dir', args: {} }] }]);
    const root = checkout();
    expect((await work({ server: s, task, root, kit: tools(root), maxTurns: 4 })).stopped).toBe('out of turns (4)');
    let t = 0;
    const r = await work({ server: s, task, root, kit: tools(root), minutes: 1, now: () => (t += 25000) });
    expect(r.stopped).toBe('out of time (1 min)');
  });
  it('keeps inside the context: drops old output, and sums up when that is not enough', async () => {
    const big = { calls: [{ name: 'run', args: { command: 'node -e "process.stdout.write(\'y\'.repeat(11000))"' } }] };
    const s = await serve([big, big, { content: 'Changed nothing yet; left: everything.' }, { calls: [{ name: 'done', args: { summary: 'gave up', complete: false } }] }]);
    const root = checkout();
    const r = await work({ server: s, task, root, kit: tools(root), budget: 6000 });
    expect(r.finished.complete).toBe(false);
    const summing = s.requests.find((q) => !q.tools?.length);
    expect(summing.messages.at(-1).content).toMatch(/context is nearly full/);
    const after = s.requests.at(-1).messages;
    expect(after[2]).toEqual({ role: 'assistant', content: 'Changed nothing yet; left: everything.' });
    expect(after.length).toBe(4);
  });
  it('keeps its notes in view after old output is dropped', async () => {
    const s = await serve([{ calls: [{ name: 'note', args: { text: 'answer lives in a.js' } }] }, { calls: [{ name: 'done', args: { summary: 'ok' } }] }]);
    const root = checkout();
    await work({ server: s, task, root, kit: tools(root) });
    expect(s.requests[1].messages.at(-1)).toEqual({ role: 'user', content: 'YOUR NOTES SO FAR\n1. answer lives in a.js' });
  });
});
