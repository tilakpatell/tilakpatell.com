// The core worlds drawn from the game's levels (Naboo, Kamino, Geonosis):
// what the audit of 2026-12-06 put right in sites/core.js, held as rules.
// (Coruscant's are coruscant.test.js's; the levels' own facts are sites.test.js's.)
import { describe, expect, it } from 'vitest';
import { siteOf } from './index';

const within = (a, b, r) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= r;
const place = (site, id) => site.places.find((p) => p.id === id);
const lifeAt = (site, at) => site.life.filter((a) => !a.zone && a.at && within(a.at, at, 1));

describe('Geonosis on the game’s ground', () => {
  const site = siteOf('geonosis');

  it('stands Dooku’s hangar with its back to the mesa and its pad out on the plain', () => {
    const p = place(site, 'hangar');
    const hangar = p.things.find((t) => t.kind === 'geohangar');
    // (the game's ground here: the mesa's face west of x 305, the plain east of 310;
    // docs/superpowers/evidence/sw-audit-core has the heights)
    const FACE = 308;
    const ahead = [Math.sin(hangar.yaw), Math.cos(hangar.yaw)];
    expect(ahead[0]).toBeGreaterThan(0.9); // (its mouth looks east, off the mesa)
    // its mouth (5 m behind its middle, props/core.js's geohangar) at the foot of the face
    expect(Math.abs(hangar.at[0] - ahead[0] * 5 - FACE)).toBeLessThan(2);
    // its pad, 16 m across and 12 m before its middle, all on the plain
    const pad = [hangar.at[0] + ahead[0] * 12, hangar.at[1] + ahead[1] * 12];
    expect(pad[0] - 16).toBeGreaterThan(FACE);
    // the sailer on the pad, and the built mesa (the flight's) behind the mouth
    expect(within(p.things.find((t) => t.kind === 'solarsailer').at, pad, 6)).toBe(true);
    const mesa = p.things.find((t) => t.kind === 'geohive');
    expect(mesa.game).toBe(true);
    expect(mesa.at[0]).toBeLessThan(hangar.at[0] - 20);
    // (and the flat stays the flight's: the game's ground stands as the game cut it)
    expect(p.flat.game).toBe(true);
  });

  it('says which floor the people under the game’s rock stand on', () => {
    // (with no `level` a person is stood on the highest thing over their
    // spot: the canyon's rim, an arch, 15 to 66 m over the ground here)
    for (const at of [[-20, 10], [54, -42], [11, -322]]) {
      const rows = lifeAt(site, at);
      expect(rows.length, `${at}`).toBeGreaterThan(0);
      for (const a of rows) expect(a.level, a.name).toBeTypeOf('number');
    }
  });
});

describe('Kamino’s pads, joined', () => {
  const site = siteOf('kamino');
  const bridges = site.things_all.filter((t) => t.kind === 'skybridge' && !t.game);
  const deckY = (t) => t.y + 0.3;
  const ends = (t) => {
    const h = t.opts.len / 2;
    return [-1, 1].map((s) => [t.at[0] + Math.sin(t.yaw) * h * s, t.at[1] + Math.cos(t.yaw) * h * s]);
  };
  const pad = (at) => site.floors.find((f) => within([f.x, f.z], at, 0.5));

  it('walks from the landing pad up to the parade ground in steps a walker takes, and on to Jango’s platform', () => {
    // (the level's fit leaves the game's walkways out at every tier: these are the only way)
    const landing = pad([0, 0]);
    const parade = pad([231, 167]);
    const jango = pad([230, 300]);
    const up = bridges.filter((t) => Math.abs(t.yaw - bridges[0].yaw) < 1e-9).sort((a, b) => a.y - b.y);
    expect(up.length).toBeGreaterThan(1);
    // each flight's start over the last one's end, and no rise over a step (walker.js's WALK.step, 0.55 m)
    let y = landing.y;
    const start = [landing.x, landing.z];
    let at = start;
    for (const t of up) {
      const [a, b] = ends(t);
      expect(within(a, at, at === start ? landing.r : 1), `a flight from ${a.map(Math.round)}`).toBe(true);
      expect(deckY(t) - y).toBeLessThanOrEqual(0.55);
      y = deckY(t);
      at = b;
    }
    expect(Math.hypot(at[0] - parade.x, at[1] - parade.z)).toBeLessThan(parade.r);
    expect(parade.y - y).toBeLessThanOrEqual(0.55);
    // and the level bridge from the parade pad's south edge to Jango's north edge
    const on = bridges.find((t) => !up.includes(t));
    const [a, b] = ends(on);
    expect(Math.hypot(a[0] - parade.x, a[1] - parade.z)).toBeLessThan(parade.r);
    expect(Math.hypot(b[0] - jango.x, b[1] - jango.z)).toBeLessThan(jango.r);
    expect(Math.abs(deckY(on) - parade.y)).toBeLessThan(0.55);
  });

  it('stands the people of the platforms on a pad’s deck', () => {
    for (const a of site.life.filter((q) => ['Boba Fett', 'Jango Fett', 'Kaminoan'].includes(q.name)))
      expect(site.floors.some((f) => within(a.at, [f.x, f.z], f.r - (a.roam ?? 0) - (a.spread ?? 0))), a.name).toBe(true);
    const q = site.quests.find((x) => x.id === 'jango');
    for (const st of q.steps) if (st.at) expect(within(st.at, [230, 300], 27)).toBe(true);
  });
});
