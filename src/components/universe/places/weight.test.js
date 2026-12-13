import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FROM, SIDE_EFFECT, resolve, uncomment } from '../../../../scripts/health/graph.mjs';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// every file a source reaches by static imports, so loads with it whichever chunk it lands in (import() is another chunk, later)
async function reach(entry) {
  const seen = new Set([ROOT + entry]);
  for (const f of seen) {
    const text = uncomment(readFileSync(f, 'utf8'));
    for (const m of [...text.matchAll(FROM), ...text.matchAll(SIDE_EFFECT)]) for (const to of await resolve(m[2], f)) if (/\.jsx?$/.test(to)) seen.add(to);
  }
  return [...seen].map((f) => f.slice(ROOT.length).replaceAll('\\', '/'));
}
// the packages a source reaches by static imports ('three' for 'three/examples/…', '@scope/name' whole)
async function packages(entry) {
  const out = new Set();
  for (const f of await reach(entry)) {
    const text = uncomment(readFileSync(ROOT + f, 'utf8'));
    for (const m of [...text.matchAll(FROM), ...text.matchAll(SIDE_EFFECT)]) {
      const spec = m[2];
      if (spec.startsWith('.') || spec.startsWith('/')) continue;
      out.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
    }
  }
  return [...out];
}
const GENERATOR = /^src\/components\/expanse\/gen\/(space|sector|systems|things|stations|tables|names|keepOuts|grid|job|catalogue|gargantuans|finder|companions)\.js$|^src\/components\/expanse\/gen\/extras\/[^/]+\.js$|^src\/components\/universe\/places\/(resolve|cards)\.js$|^src\/components\/universe\/things\/(cards|rules)\.js$|^src\/components\/universe\/gargantuans\/rules\.js$|^src\/components\/universe\/charted\/(pick|sceneChart)\.js$/;

// (nav.js itself, which ⌘K fetches as it opens; the home page's lower half, which reaches nav.js
// through lane 6a's mini-map; and the nav map, which takes light rows from the scene's chart)
const LOADS_NAV = ['src/components/universe/nav.js', 'src/components/interests/Interests.jsx', 'src/components/universe/NavMap.jsx'];
// ⌘K, fetched ahead on a bigger screen's every page, takes the map's places and the party's games
// as it opens (import()), so neither they nor what they bring (the crews, the games' rules) come with it
it('⌘K reaches neither the map’s places nor the party’s games by its static imports', async () => {
  const got = await reach('src/components/CommandPalette.jsx');
  expect(got).not.toContain('src/components/universe/nav.js');
  expect(got).not.toContain('src/components/universe/online/expansions/registry.js');
  expect(got.filter((f) => GENERATOR.test(f))).toEqual([]);
});
describe('the generator stays off every page that loads nav.js', () => {
  it.each(LOADS_NAV)('%s reaches none of it', async (entry) => {
    expect((await reach(entry)).filter((f) => GENERATOR.test(f))).toEqual([]);
  });
  it.each(LOADS_NAV)('%s loads nav.js, so the check above means something', async (entry) => {
    expect(await reach(entry)).toContain('src/components/universe/nav.js');
  });
  // (with park.js on its imports ⌘K grew by 2.14 kB gzipped, past the 2 kB
  // these pages may grow by: so the caller's lookup brings the park)
  it('leaves the park to the lookup nav.js is handed', async () => {
    expect(await reach('src/components/universe/nav.js')).not.toContain('src/components/universe/places/park.js');
  });
});

// (the universe's page loads with the site's root: it shows a generated place's card the scene
// found, and never resolves one itself. It reaches the generator's space.js already, through
// online/rosterWhere.js, so this names the resolver and the cards, not GENERATOR)
describe('the universe’s page', () => {
  it('reaches neither the resolver nor the cards', async () => {
    const files = await reach('src/pages/Universe.jsx');
    expect(files.filter((f) => /places\/(resolve|cards)\.js$/.test(f))).toEqual([]);
  });
});

describe('the arrival’s pure half reaches no three.js and no React', () => {
  // (lane 4c: each runs in Node, and its test runs before its drawing half)
  it.each([
    'src/components/expanse/gen/arrivalGiant.js',
    'src/components/universe/arrival/parks.js',
    'src/components/universe/arrival/where.js',
    'src/components/universe/arrival/start.js',
  ])('%s', async (entry) => {
    expect((await packages(entry)).filter((p) => p === 'three' || p === 'react' || p.startsWith('react-'))).toEqual([]);
  });
  it('would see three.js where a file reaches it', async () => {
    // (the drawn Expanse's near layer: so the walk above can fail)
    expect(await packages('src/components/expanse/scene/near.js')).toContain('three');
  });
});

describe('the saved position reaches no generator, so the pages that read it load none', () => {
  // (lane 4c: the flat map and the nav map's Home read where the ship was left. Not lane 3's it.each above,
  // which also holds that each entry reaches nav.js: where.js doesn't)
  it.each([
    'src/components/universe/arrival/where.js',
    'src/components/universe/FlatMap.jsx',
  ])('%s reaches none of it', async (entry) => {
    expect((await reach(entry)).filter((f) => GENERATOR.test(f))).toEqual([]);
  });
});
