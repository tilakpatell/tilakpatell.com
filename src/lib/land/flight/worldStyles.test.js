import { describe, expect, it } from 'vitest';
import { lookup } from '../../../astra/expedition.js';
import { coloursOf } from './astraSpec.js';
import { NAMED_ASTRA, namedRow } from './namedAstra.js';
import { namedAstraSpecOf, namedWorldOf } from './namedSpec.js';
import { WORLDS } from './planetTables.js';
import { ROLES, RULES_MOST, STYLES, checkRules, rayOf, styleOf } from './worldStyles.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hue = (hex) => {
  const [r, g, b] = rgb(hex);
  const h = (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;
  return (h + 360) % 360;
};
const apart = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const order = (v) => [0, 1, 2].sort((a, b) => v[b] - v[a]).join('');
const styled = NAMED_ASTRA.filter((r) => r.style);

describe('the Rick and Morty style', () => {
  it('has a look for every world that names it, and names no world the table has not', () => {
    const looks = Object.keys(STYLES['rick-and-morty'].looks).sort();
    expect(styled.map((r) => r.id).sort()).toEqual(looks);
    expect(looks).toHaveLength(10);
    for (const r of styled) expect(STYLES[r.style], r.id).toBeTruthy();
    // (Star Wars takes none: its planets are photoreal, as the films are)
    for (const r of NAMED_ASTRA.filter((x) => !x.style)) expect(styleOf(r, lookup(r.base)), r.id).toBeNull();
  });

  it('is set on Astra’s inputs alone: the mineral colour, the air’s scattering, haze, cloud and the ground’s rule table', () => {
    for (const r of styled) {
      const s = styleOf(r, lookup(r.base));
      for (const key of Object.keys(s.astra)) expect(['tint', 'ray', 'cloud', 'world'], `${r.id}: ${key}`).toContain(key);
      expect(Object.keys(s).sort()).toEqual(['astra', 'materials', 'site']);
    }
  });

  it('makes the sky the show’s colour through the air: the band the zenith is strongest in is the band scattered most', () => {
    expect(order(rayOf('#e7b02f'))).toBe('012'); // amber: red, then green, then blue
    expect(order(rayOf('#94d5ee'))).toBe('210'); // Earth's blue
    const ray = rayOf('#e7b02f', 0.3);
    expect(Math.max(...ray)).toBeCloseTo(0.3, 6);
    // (no band scatters nothing: none under a twelfth of the strongest)
    expect(Math.min(...ray)).toBeGreaterThanOrEqual(0.3 / 12 - 1e-6);
    let n = 0;
    for (const r of styled) {
      const l = STYLES[r.style].looks[r.id];
      const o = namedWorldOf(r);
      if (!l.zenith || !o.air) continue;
      n++;
      expect(order(o.ray), r.id).toBe(order(rgb(l.zenith)));
      // (and it keeps its base's strength: how much the air scatters is the world's)
      expect(Math.max(...o.ray), r.id).toBeCloseTo(Math.max(...lookup(r.base).ray), 3);
      // (the site's own sky colour for the world follows, within a sixth of the wheel of the show's)
      expect(apart(hue(coloursOf(o).sky.high), hue(l.zenith)), `${r.id}: its sky`).toBeLessThan(60);
    }
    expect(n).toBeGreaterThanOrEqual(7);
  });

  it('never takes the air’s colour from a picture at dusk', () => {
    for (const r of styled) {
      const l = STYLES[r.style].looks[r.id];
      if (!l.dusk || l.zenith) continue;
      expect(styleOf(r, lookup(r.base)).astra.ray, r.id).toBeUndefined();
      expect(namedWorldOf(r).ray, r.id).toEqual(lookup(r.base).ray);
    }
    expect(STYLES['rick-and-morty'].looks.purge.dusk).toBeTruthy();
  });

  it('makes the ground the show’s mineral colour, and the row’s own word the last', () => {
    for (const r of styled) {
      const l = STYLES[r.style].looks[r.id];
      const o = namedWorldOf(r);
      if (l.ground) expect(o.tint, r.id).toBe(r.astra.tint ?? parseInt(l.ground.slice(1), 16));
      if (l.haze !== null) expect(o.world.haze, r.id).toBe(l.haze);
      if (l.cloud !== null) expect(o.cloud, r.id).toBe(l.cloud);
      // (what the style does not say is the base's still)
      expect(o.seed).toBe(lookup(r.base).seed);
      expect(o.world.jet).toBe(lookup(r.base).world.jet);
    }
    expect(namedWorldOf(namedRow('gazorpazorp')).tint).toBe(0xdc9030);
  });

  it('lays the ground by a table Astra’s cover takes: its roles, sixteen rules at most, the last holding everywhere', () => {
    let n = 0;
    for (const r of styled) {
      const m = namedWorldOf(r).materials;
      if (!m) continue;
      n++;
      expect(checkRules(m.rules), r.id).toEqual([]);
      expect(m.rules.length).toBeLessThanOrEqual(RULES_MOST);
      for (const rule of m.rules) expect(ROLES).toContain(rule.layer);
      // (the default scans, tinted to the world's mineral: the style brings no flat textures of its own)
      expect(m.layers).toEqual([]);
    }
    // (three: Pluto, Gear World and the Purge Planet; Gazorpazorp is layered by cause as Astra's deserts are, 2026-12-16)
    expect(n).toBeGreaterThanOrEqual(3);
    expect(checkRules([{ layer: 'sand', slope: [0, 0.2] }])).toEqual(['the last rule must hold everywhere (a layer and nothing else)']);
    expect(checkRules([{ layer: 'lava' }])[0]).toMatch(/not one of Astra's roles/);
    expect(checkRules([{ layer: 'rock', region: 'dunesea' }, { layer: 'sand' }])[0]).toMatch(/reads "region"/);
  });

  it('reaches the flight’s spec: the show’s rock and cloud colour for the site’s things, every place kept', () => {
    const w = WORLDS.find((x) => x.id === 'gazorpazorp');
    const spec = namedAstraSpecOf(w, { force: true });
    expect(spec.style).toBe('rick-and-morty');
    expect(spec.palette.rock).toBe('#bd5c27');
    expect(spec.palette.high).toBe('#dc9030');
    expect(spec.astra.tint).toBe(0xdc9030);
    expect(spec.sky.haze).toBe(0.8);
    expect(spec.pois.map((p) => p.id)).toEqual(w.pois.map((p) => p.id));
    const cronenberg = namedAstraSpecOf(WORLDS.find((x) => x.id === 'cronenberg'), { force: true });
    expect(cronenberg.sky.cloudColour).toBe('#e5fdfe');
  });
});
