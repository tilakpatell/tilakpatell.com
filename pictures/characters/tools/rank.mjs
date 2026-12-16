import fs from 'node:fs';
const scan = Object.fromEntries(JSON.parse(fs.readFileSync('scan.json', 'utf8')).map((o) => [o.file, o]));
const specs = JSON.parse(fs.readFileSync('all.json', 'utf8'));
const R = JSON.parse(fs.readFileSync('all/results.json', 'utf8'));
const PLAY = { 'meshy-rick': 'Rick', 'meshy-morty': 'Morty', 'albuquerque-walt': 'Walt', 'albuquerque-jesse': 'Jesse' };
const rows = [];
for (const s of specs) {
  const r = R[s.name]; const o = scan[s.file]; if (!r || !o) continue;
  const f = []; let score = 0;
  const L = o.layers; const col = L.color ?? 0;
  if (!col) { f.push('no colour map'); score += 6; }
  else if (col < 1024) { f.push(`colour map ${col}px (soft)`); score += 3; } else if (col < 2048) { f.push(`colour map ${col}px`); score += 1; }
  if (!L.normal) { f.push('no normal map'); score += 3; }
  if (!L.mr) { f.push('no roughness/metal map'); score += 2; }
  if (o.joints <= 30 && !o.fingers && /Hand/.test(JSON.stringify(scan[s.file]))) {}
  if (!o.fingers && r.handSpan !== undefined) { f.push('no finger bones'); score += 1; }
  const hasClips = s.clips.length || o.clips;
  if (!hasClips) { f.push('no clips in the file (moved by a shared library, or stands still)'); score += 1; }
  if (r.notes.includes('no idle: bind pose') && hasClips) { f.push('no idle clip'); score += 1; }
  if (r.handY !== undefined && r.handSpan / Math.max(r.height, 0.1) > 0.75 && r.handY > 0.7) { f.push('T-pose at rest'); score += 2; }
  for (const [k, v] of Object.entries(r.seams)) if (v[0] > 3 && v[0] < 179) { f.push(`${k} does not loop (${v[0]}° at ${v[1]})`); score += 2; }
  if (r.height < 0.3 || r.height > 4 && !/cybertron|creature|cromulon|dragon/i.test(s.name)) { f.push(`height ${r.height} m: scale suspect`); score += 1; }
  if (o.tris < 8000) { f.push(`${o.tris} triangles (thin)`); score += 2; }
  rows.push({ name: s.name, file: s.file, play: PLAY[s.name] ?? null, tris: o.tris, layers: Object.entries(L).map(([k, v]) => `${k} ${v}`).join(', ') || 'none', joints: o.joints, fingers: o.fingers, clips: [...s.clips.map((c) => s.alias[c]), ...o.clipNames].slice(0, 8).join(', ') + (o.clips > 8 ? ` …(${o.clips})` : ''), height: r.height, faults: f, score, mb: +(o.bytes / 1e6).toFixed(1) });
}
rows.sort((a, b) => (b.play ? 1 : 0) - (a.play ? 1 : 0) || b.score - a.score);
fs.writeFileSync('rank.json', JSON.stringify(rows, null, 1));
const n = rows.length; const cnt = (re) => rows.filter((r) => r.faults.some((x) => re.test(x))).length;
console.log(n, 'no normal', cnt(/no normal/), 'no mr', cnt(/roughness/), 'soft', cnt(/soft/), 'no fingers', cnt(/finger/), 'tpose', cnt(/T-pose/), 'loop', cnt(/loop/), 'thin', cnt(/thin/));
for (const r of rows.slice(0, 30)) console.log(r.score, r.name, r.tris, r.layers, '|', r.faults.join('; '));
