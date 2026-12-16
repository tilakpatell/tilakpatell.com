import fs from 'node:fs'; import path from 'node:path';
import { stat } from './glbstat.mjs';
const ROOT = '/home/user/tilakpatell.com/public';
const out = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith('.glb') && !/\.(lo|lod1|far|hq|ultra)\.glb$/.test(f)) { try { const s = stat(fs.readFileSync(f)); if (s.skins.length && s.tris > 0) out.push({ file: f.slice(ROOT.length), tris: s.tris, mats: s.mats, layers: s.layers, joints: s.skins[0], clips: s.clips.length, clipNames: s.clips.slice(0, 12), bytes: s.bytes, fingers: s.bones.some((b) => /Index|index/.test(b)) }); } catch (e) {} } } };
walk(ROOT);
fs.writeFileSync('/tmp/claude-0/s/213840790994/scratchpad/census/scan.json', JSON.stringify(out, null, 1));
const byDir = {}; for (const o of out) { const d = path.dirname(o.file); byDir[d] = (byDir[d] ?? 0) + 1; }
console.log(out.length, byDir);
