// A stand-in for the desktop's llama.cpp server, for the worker's tests
// (qwen-loop.test.mjs, qwen-work.test.mjs): /v1/models, /slots and a
// streamed /v1/chat/completions that plays a script of replies, one a call,
// as llama-server streams them (content deltas, tool calls in pieces, usage
// last). It keeps every request it was sent.

import { createServer } from 'node:http';

export const MODEL_ID = 'qwen3.8-flash-next-abliterated';

// A reply in the script: { content?, calls?: [{ name, args }], inline?: true, finish? }
function* chunks(reply, model) {
  const base = { id: 'x', object: 'chat.completion.chunk', model };
  const text = reply.inline ? `${reply.content ?? ''}${(reply.calls ?? []).map((c) => `<tool_call>\n${JSON.stringify({ name: c.name, arguments: c.args })}\n</tool_call>`).join('')}` : reply.content ?? '';
  for (let i = 0; i < text.length; i += 7) yield { ...base, choices: [{ index: 0, delta: { content: text.slice(i, i + 7) } }] };
  if (!reply.inline)
    for (const [index, c] of (reply.calls ?? []).entries()) {
      const args = typeof c.args === 'string' ? c.args : JSON.stringify(c.args);
      const mid = Math.ceil(args.length / 2);
      yield { ...base, choices: [{ index: 0, delta: { tool_calls: [{ index, id: `call_${index}`, type: 'function', function: { name: c.name, arguments: args.slice(0, mid) } }] } }] };
      yield { ...base, choices: [{ index: 0, delta: { tool_calls: [{ index, function: { arguments: args.slice(mid) } }] } }] };
    }
  yield { ...base, choices: [{ index: 0, delta: {}, finish_reason: reply.finish ?? (reply.calls?.length && !reply.inline ? 'tool_calls' : 'stop') }] };
  yield { ...base, choices: [], usage: { prompt_tokens: 1000, completion_tokens: 50, total_tokens: 1050 } };
}

export const FAKE_KEY = ['fake', 'for', 'tests', 'only'].join('-');

export function fakeServer(script, { key = FAKE_KEY, model = MODEL_ID, busy = [] } = {}) {
  const requests = [];
  let at = 0;
  const server = createServer((req, res) => {
    if (req.url === '/health') return res.writeHead(200, { 'content-type': 'application/json' }).end('{"status":"ok"}'); // as llama-server's: no key
    if (key && req.headers.authorization !== `Bearer ${key}`) {
      res.writeHead(401).end('{"error":"bad key"}');
      return;
    }
    if (req.url === '/v1/models') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: [{ id: model }] }));
    if (req.url === '/slots') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify([0, 1, 2, 3].map((id) => ({ id, is_processing: busy.includes(id) }))));
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const json = JSON.parse(body || '{}');
      requests.push(json);
      const reply = script[Math.min(at++, script.length - 1)];
      if (reply.status) return res.writeHead(reply.status).end('{"error":"busy"}');
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const c of chunks(reply, model)) res.write(`data: ${JSON.stringify(c)}\n\n`);
      res.end('data: [DONE]\n\n');
    });
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      done({ base, key, model, requests, close: () => new Promise((r) => server.close(r)) });
    }),
  );
}
