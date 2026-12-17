import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stemOf, namedIn, unnamed, KEPT, ROOT_DIR, SOURCES } from './station-files.mjs';

describe('stemOf', () => {
  const files = ['a/m-engine.glb', 'a/m-enginehq.glb', 'a/m-enginelo.glb', 'b/handheldhq.lo.glb', 'b/handheld.glb', 'c/halo.glb'];
  it('reads a cut (hq, lo, hq.lo) as its model, where the model is there', () => {
    expect(stemOf('a/m-enginehq.glb', files)).toBe('a/m-engine');
    expect(stemOf('a/m-enginelo.glb', files)).toBe('a/m-engine');
    expect(stemOf('b/handheldhq.lo.glb', files)).toBe('b/handheld');
  });
  it('keeps a name that only ends like a cut', () => {
    expect(stemOf('c/halo.glb', files)).toBe('c/halo');
  });
});

describe('namedIn', () => {
  it('pairs every URL prefix a station builds with every name it says', () => {
    const named = namedIn([
      "export const homeUrl = (piece, tier) => `/models/universe/home/${piece}${CUTS[tier] ?? ''}.glb`;",
      "ctx.model('experience/m-radar', { h: 3.1 }); prop('case', 'hall');",
      "const own = (name, tier) => `/models/universe/home/contact/${name}${CUT[tier] ?? ''}.glb`; placed('desk', 'listen');",
      "export const kitUrl = (tier) => `/models/universe/home/terminal/kit${tier === 'low' ? 'lo' : ''}.glb`;",
      "ctx.model(`experience/${pl.piece}`); const T = { plinths: [{ piece: 'instrument' }] };",
      "const OWN = '/models/universe/home/folk'; const own = (id) => row(`${OWN}/${id}.glb`, { walk: `${OWN}/${id}-walk.glb` }); x: own('brakk');",
    ]);
    for (const s of ['experience/m-radar', 'experience/instrument', 'case', 'contact/desk', 'terminal/kit', 'folk/brakk', 'folk/brakk-walk']) expect(named.has(s), s).toBe(true);
    expect(named.has('experience/engine')).toBe(false);
    expect(named.has('folk/brakk-idle')).toBe(false);
  });
});

describe('unnamed', () => {
  it('names the files no loader names, but those kept, and the kept ones a loader now names', () => {
    const r = unnamed(['a/x', 'a/y', 'home/z'], new Set(['a/x', 'home/z']), [{ match: 'home/', why: 'w' }, { match: 'a/q', why: 'w' }]);
    expect(r.unnamed).toEqual(['a/y']);
    expect(r.keptButNamed).toEqual(['home/z']);
    expect(r.keptButGone).toEqual(['a/q']);
  });
});

// the repository itself: every model under the stations' folder is named by a station's loader, or kept by name
describe('the stations’ models', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
  const files = walk(join(root, ROOT_DIR)).filter((f) => f.endsWith('.glb')).map((f) => relative(join(root, ROOT_DIR), f));
  const stems = [...new Set(files.map((f) => stemOf(f, files)))];
  const sources = SOURCES.flatMap((s) => (s.endsWith('/') ? walk(join(root, s)).filter((f) => /\.jsx?$/.test(f) && !/\.test\./.test(f)) : [join(root, s)])).map((f) => readFileSync(f, 'utf8'));
  const r = unnamed(stems, namedIn(sources), KEPT);
  it('has no model that no station’s loader names (draw it, or take it out of the repository)', () => {
    expect(r.unnamed).toEqual([]);
  });
  it('keeps no model a loader on main now names (take it off KEPT: the list only shrinks)', () => {
    expect(r.keptButNamed).toEqual([]);
  });
  it('keeps nothing that is no longer there', () => {
    expect(r.keptButGone).toEqual([]);
  });
});
