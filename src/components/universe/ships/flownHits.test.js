import { afterEach, describe, expect, it } from 'vitest';
import { HULLS, MAP_METRE } from '../../../data/hulls';
import { release } from '../../../lib/capital/flown';
import { effectsOf } from '../../../lib/capital/systems';
import { SHIELDED, TAKEN, mountsOf } from '../../../runtime/imperial/capital/damageRules';
import { BOLTS } from '../../../runtime/imperial/capital/battle';
import { createWatch } from '../../../runtime/imperial/capital/watch';
import { BOX, entryPoint, inHerFrame, lostOf, panelOf, shieldOf, strikeHer, wornOf } from './flownHits';

const pose = (o = {}) => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, ...o });
const km = 1000 * MAP_METRE; // (a kilometre in map units)
const close = (a, b, d = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d));

afterEach(() => release('destroyer'));

describe('a hit on the flown Destroyer on the map is the one ship’s', () => {
  it('her body’s box is her true size, in metres, bow −z', () => {
    const L = HULLS.destroyer.metres;
    expect(BOX[5] - BOX[2]).toBeCloseTo(L, 0);
    expect(BOX[3] - BOX[0]).toBeGreaterThan(0.5 * L);
    expect(BOX[3] - BOX[0]).toBeLessThan(0.7 * L);
  });

  it('turns a place on the map into her own frame, in metres', () => {
    // (her bow −z at heading 0: a kilometre ahead of her on the map is a kilometre off her bow)
    close(inHerFrame(pose(), [0, 0, -km]), [0, 0, -1000]);
    // (from where she is: a kilometre to starboard and five map units up)
    close(inHerFrame(pose({ x: 5, z: 5 }), [5 + km, 5, 5]), [1000, 5 / MAP_METRE, 0]);
    // (turned a quarter left, her bow on −x)
    close(inHerFrame(pose({ heading: Math.PI / 2 }), [-km, 0, 0]), [0, 0, -1000]);
  });

  it('a shot comes in where its line from its source meets her hull', () => {
    close(entryPoint([0, 0, -5000], BOX), [0, 0, BOX[2]]);
    close(entryPoint([5000, 0, 0], BOX), [BOX[3], 0, 0]);
    close(entryPoint([0, 5000, 0], BOX), [0, BOX[4], 0]);
    // (a source inside her box: the hit is where it is)
    close(entryPoint([10, 20, 30], BOX), [10, 20, 30]);
  });

  it('from astern it reaches her engines, through her shields while they stand', () => {
    const watch = createWatch();
    const before = watch.ship().systems;
    const r = strikeHer(watch.holder, { pose: pose(), from: [0, 0, 6 * km] });
    expect(r.system).toBe('engines');
    expect(r.shield).toBe(true);
    expect(r.broke).toBe(false);
    const dealt = BOLTS.heavy.damage * TAKEN;
    expect(before.shields.health - watch.ship().systems.shields.health).toBeCloseTo(dealt * SHIELDED, 9);
    expect(before.engines.health - watch.ship().systems.engines.health).toBeCloseTo(dealt * (1 - SHIELDED), 9);
    expect(r.section).toBe('section-aft');
    expect(watch.holder.sectionHealth.health('section-aft')).toBe(1);
  });

  it('the same ship the bridge reads: once shields fall, unshielded hits wear her hull sections toward her end', () => {
    const watch = createWatch();
    for (let i = 0; i < 400 && effectsOf(watch.ship().systems).shields; i++) strikeHer(watch.holder, { pose: pose(), from: [0, 0, 6 * km] });
    expect(effectsOf(watch.ship().systems).shields).toBe(false);
    expect(shieldOf(watch.holder)).toBe(0);
    expect(lostOf(watch.holder)).toBe(false);
    const engines = watch.ship().systems.engines.health;
    const r = strikeHer(watch.holder, { pose: pose(), from: [0, 0, 6 * km] });
    expect(r.shield).toBe(false);
    expect(engines - watch.ship().systems.engines.health).toBeCloseTo(BOLTS.heavy.damage * TAKEN, 9);
    expect(watch.holder.sectionHealth.health('section-aft')).toBeCloseTo(0.96, 9);
    // 24 more hits astern break section-aft; she still lives until a second section breaks
    let brokeAft = false;
    for (let i = 0; i < 24; i++) brokeAft ||= strikeHer(watch.holder, { pose: pose(), from: [0, 0, 6 * km] }).broke;
    expect(brokeAft).toBe(true);
    expect(lostOf(watch.holder)).toBe(false);
    for (let i = 0; i < 25; i++) strikeHer(watch.holder, { pose: pose(), from: [0, 0, -6 * km] });
    expect(lostOf(watch.holder)).toBe(true);
  });

  it('missile, ram and rock hit kinds deal heavier capital damage than a fighter’s bolt', () => {
    for (const kind of ['missile', 'ram', 'rock']) {
      release('destroyer');
      const watch = createWatch();
      const before = watch.ship().systems.shields.health;
      strikeHer(watch.holder, { pose: pose(), from: [0, 0, 6 * km], kind });
      const lost = before - watch.ship().systems.shields.health;
      expect(lost, kind).toBeCloseTo(BOLTS[kind].damage * TAKEN * SHIELDED, 9);
      expect(lost, kind).toBeGreaterThan(BOLTS.fighter.damage * TAKEN * SHIELDED * 4);
    }
  });

  it('wornOf scales her map speed and push with her engines’ thrust, and cuts boost when engines are out', () => {
    const watch = createWatch();
    expect(wornOf(watch.holder).speed).toBe(1);
    expect(wornOf(watch.holder).boost).toBe(true);
    watch.holder.hurt('engines', 50);
    const half = wornOf(watch.holder);
    expect(half.speed).toBeCloseTo(effectsOf(watch.ship().systems).thrust, 9);
    expect(half.speed).toBeLessThan(1);
    expect(half.turn).toBe(1);
    watch.holder.hurt('engines', 50);
    const out = wornOf(watch.holder);
    expect(out.speed).toBe(0);
    expect(out.boost).toBe(false);
  });

  it('an ion bolt harms her shields alone', () => {
    const watch = createWatch();
    const engines = watch.ship().systems.engines.health;
    const r = strikeHer(watch.holder, { pose: pose(), from: [0, 0, 6 * km], kind: 'ion' });
    expect(r.system).toBe('shields');
    expect(watch.ship().systems.engines.health).toBe(engines);
  });

  it('from ahead it falls in her fore section; from above, on a system of her topside', () => {
    const watch = createWatch();
    expect(strikeHer(watch.holder, { pose: pose(), from: [0, 0, -6 * km] }).section).toBe('section-fore');
    const above = strikeHer(watch.holder, { pose: pose(), from: [0, 6 * km, 0.2 * km] });
    expect(above.at[1]).toBeCloseTo(BOX[4], 6);
    expect(mountsOf(watch.ship())[above.system].at[1]).toBeGreaterThan(0);
  });

  it('turned with her: a shot from the map’s +x on a ship heading a quarter left comes from astern', () => {
    const watch = createWatch();
    expect(strikeHer(watch.holder, { pose: pose({ heading: Math.PI / 2 }), from: [6 * km, 0, 0] }).system).toBe('engines');
  });

  it('her panel reads her systems under the shared names: whole at first, her engines falling as she is hit astern', () => {
    const watch = createWatch();
    expect(panelOf(watch.holder)).toEqual({ engines: 1, wings: 1, guns: 1, shields: 1 });
    for (let i = 0; i < 40; i++) strikeHer(watch.holder, { pose: pose(), from: [0, 0, 6 * km] });
    const lamps = panelOf(watch.holder);
    expect(lamps.engines).toBeLessThan(1);
    expect(lamps.wings).toBe(lamps.engines);
    expect(lamps.shields).toBeLessThan(1);
    expect(lamps.guns).toBe(1);
  });
});
