import fs from 'node:fs';
const specs = JSON.parse(fs.readFileSync('bucketspecs.json', 'utf8'));
const R = JSON.parse(fs.readFileSync('all/results.json', 'utf8'));
const rows = [];
for (const s of specs) {
  const r = R[s.name]; if (!r) continue;
  const h = await fetch(s.url, { headers: { Range: 'bytes=0-19' } }).then((x) => x.arrayBuffer()).then((b) => Buffer.from(b));
  const jl = h.readUInt32LE(12);
  const j = JSON.parse(Buffer.from(await fetch(s.url, { headers: { Range: `bytes=20-${19 + jl}` } }).then((x) => x.arrayBuffer())).toString());
  let tris = 0; for (const n of j.nodes.filter((n) => n.mesh !== undefined)) for (const p of j.meshes[n.mesh].primitives) tris += (p.indices !== undefined ? j.accessors[p.indices].count : j.accessors[p.attributes.POSITION].count) / 3;
  const slots = new Set(); for (const m of j.materials ?? []) { const p = m.pbrMetallicRoughness ?? {}; if (p.baseColorTexture) slots.add('color'); if (p.metallicRoughnessTexture) slots.add('mr'); if (m.normalTexture) slots.add('normal'); if (m.occlusionTexture) slots.add('ao'); if (m.emissiveTexture) slots.add('emissive'); }
  const bones = (j.skins?.[0]?.joints ?? []).map((i) => j.nodes[i].name);
  const f = []; let score = 0;
  for (const [k, v] of Object.entries(r.seams)) if (v[0] > 3 && v[0] < 179) { f.push(`${k} does not loop (${v[0]}° at ${v[1]})`); score += 2; }
  if (!slots.has('normal')) { f.push('no normal map'); score += 3; }
  if (!r.seams.walk && !r.notes.length) {}
  if (r.notes.length) f.push(...r.notes);
  rows.push({ name: s.name, file: s.url.replace(/^https:\/\/[^/]+\/[^/]+\//, ''), play: ['game-vader', 'game-luke', 'game-han', 'game-chewie', 'game-officer'].includes(s.name) ? s.name.slice(5) : null, tris: Math.round(tris), layers: [...slots].join(', ') + ' (1,024 px; 2,048 in .ultra)', joints: bones.length, fingers: bones.some((b) => /Index/.test(b)), clips: Object.keys(r.seams).join(', '), height: r.height, faults: f, score });
}
rows.sort((a, b) => (b.play ? 1 : 0) - (a.play ? 1 : 0) || b.score - a.score);
fs.writeFileSync('bucketrank.json', JSON.stringify(rows, null, 1));
console.log(rows.length); for (const r of rows.filter((r) => r.faults.length)) console.log(r.name, r.tris, r.faults.join('; '));
