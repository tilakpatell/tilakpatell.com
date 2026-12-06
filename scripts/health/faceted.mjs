// Faceted: what the house style retires (docs/decisions/2026-12-06-the-house-style.md).
// A material set to flat shading, and a polyhedron at its coarsest (an
// icosahedron, dodecahedron, octahedron or tetrahedron with no steps of
// detail), are the two marks of a stand-in in code: a lump of twenty
// faces in one colour where a rock, a bush or a crystal should be. Each
// is a site; lower is better, and the ratchet keeps it down.
//
// A site that is faceted because the thing is (a cut gem, a folded sheet of
// paper, a crystal’s planes, the low tier’s cheaper rock) says so with a
// `faceted: <why>` comment on its line or the line above, and isn’t
// counted. The tributes to period hardware draw as their hardware did, and
// their folders are left out.
//
//   sites(text) → [{ line, what }]: the faceted sites in a file’s text
import { metric } from './context.mjs';
import { isTest } from './graph.mjs';

// the tributes, drawn as their hardware drew: the Game Boy’s dither, the N64’s
// vertex colours, the block game
export const EXEMPT = ['src/components/dotmatrix/', 'src/components/mario64/', 'src/components/minecraft/'];

const FLAT = /flatShading\s*[:=]\s*true\b/;
const POLY = /\b(Icosahedron|Dodecahedron|Octahedron|Tetrahedron)Geometry\s*\(/g;
const NOTE = /faceted:/;

// the arguments of a call whose ( is at `from`, split at its own commas
function args(text, from) {
  let depth = 0;
  let cur = '';
  const out = [];
  for (let i = from; i < text.length; i += 1) {
    const c = text[i];
    if (c === '(' || c === '[' || c === '{') {
      depth += 1;
      if (depth === 1) continue;
    } else if (c === ')' || c === ']' || c === '}') {
      depth -= 1;
      if (depth === 0) {
        if (cur.trim()) out.push(cur.trim());
        return out;
      }
    } else if (c === ',' && depth === 1) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  return out;
}

export function sites(text) {
  const lines = text.split('\n');
  const out = [];
  const noted = (i) => NOTE.test(lines[i]) || (i > 0 && NOTE.test(lines[i - 1]));
  lines.forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '');
    if (/^\s*(\*|\/\*)/.test(line)) return;
    if (FLAT.test(code) && !noted(i)) out.push({ line: i + 1, what: 'flat shading' });
    for (const m of code.matchAll(POLY)) {
      const a = args(code, m.index + m[0].length - 1);
      // no detail, or a detail of nought
      if ((a.length < 2 || a[1] === '0') && !noted(i)) out.push({ line: i + 1, what: `${m[1].toLowerCase()} of no detail` });
    }
  });
  return out;
}

const exempt = (rel) => EXEMPT.some((e) => rel.startsWith(e));

export default async function faceted(ctx) {
  const detail = [];
  let total = 0;
  for (const p of ctx.src) {
    const rel = ctx.rel(p);
    if (isTest(p) || exempt(rel)) continue;
    const found = sites(await ctx.read(p));
    if (!found.length) continue;
    total += found.length;
    detail.push({ file: rel, n: found.length, lines: found.map((f) => f.line) });
  }
  return metric({ id: 'faceted', label: 'faceted stand-ins: flat shading and polyhedra of no detail', unit: 'sites', value: total, detail });
}
