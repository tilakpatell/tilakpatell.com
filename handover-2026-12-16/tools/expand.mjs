// A generation request, expanded by Qwen: {look, items: {name: facts}} → {name: {prompt, texture}}.
//   QK=<key> node expand.mjs requests/<file>.json   writes requests/<file>.out.json
// The facts are the reference; Qwen may add how a real one is built, never change a shape, part or colour.
import fs from 'node:fs';
const B = '' + (process.env.QWEN_BASE ?? '') + '', K = process.env.QK;
const file = process.argv[2];
const { look, items } = JSON.parse(fs.readFileSync(file, 'utf8'));
const names = Object.keys(items);
const lanes = [names.filter((_, i) => i % 2 === 0), names.filter((_, i) => i % 2 === 1)].filter((l) => l.length);
const sys = 'You write prompts for a text-to-3D generator. Output ONLY one JSON object, no prose, no code fence.';
const ask = async (list, gi) => {
  const t0 = Date.now();
  const user = `${look}\n\nFor each object below write an entry keyed by its name with two fields.\n"prompt": 90 to 130 words, one object alone. Keep EVERY shape, part, count, size and colour given in the facts, in the facts' own words where you can; you may only add how such a thing is really made (wall thickness, seams, fasteners, moulding marks, cable strain reliefs). Never add a part, a label, a logo or a colour the facts do not give. Do not mention any show, character or brand. End with "No base, no ground, no background."\n"texture": 30 to 50 words on its surface materials, colours and wear, ending with "Physically based materials, no lighting or shadow painted into the colour."\n\n${list.map((n) => `${n}: ${items[n]}`).join('\n\n')}`;
  const r = await fetch(`${B}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${K}` },
    body: JSON.stringify({ model: 'qwen3.8-flash-next-abliterated', stream: true, chat_template_kwargs: { enable_thinking: false }, max_tokens: 400 * list.length + 300, temperature: 0.3, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] }) });
  let out = '', buf = '', n = 0; const dec = new TextDecoder();
  for await (const c of r.body) {
    buf += dec.decode(c, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (l.startsWith('data:') && !l.includes('[DONE]')) { try { const d = JSON.parse(l.slice(5)).choices[0].delta; if (d.content) { out += d.content; n++; } } catch {} }
    }
  }
  const s = (Date.now() - t0) / 1000;
  console.log(`lane ${gi}: ${r.status}, ${n} tokens in ${s.toFixed(0)}s (${(n / s).toFixed(1)}/s)`);
  return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
};
const all = {};
for (const r of await Promise.allSettled(lanes.map(ask))) r.status === 'fulfilled' ? Object.assign(all, r.value) : console.log('FAILED', String(r.reason).slice(0, 200));
const missing = names.filter((n) => !all[n]?.prompt || !all[n]?.texture);
fs.writeFileSync(file.replace(/\.json$/, '.out.json'), JSON.stringify(all, null, 1));
console.log(`${Object.keys(all).length} of ${names.length} written${missing.length ? `; missing ${missing.join(', ')}` : ''}`);
