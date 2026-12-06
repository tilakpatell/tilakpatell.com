import { onSite } from '../../../../../scripts/lib/asset-manifest.mjs';
import PUBLISHED from '../../../../data/galaxyAssets.json';
import { describe, expect, it } from 'vitest';
import { siteOf, withDistrict } from '.';
import { SITES } from './ice';
import { CREW, filesOf } from '../crewList';
import { SURFACE_MODELS, modelUrlFor } from '../catalog';
import { WALKERS } from '../walkers';
import { RIDES } from '../rides';
import { ASSAULTS } from '../missions/assaults';
import { STAND_INS } from '../cast';
import { dressOf } from '../ground/troops';

// (in public/, or published to the bucket)
const onDisk = (url) => onSite(url, { publicDir: new URL('../../../../../public', import.meta.url).pathname, manifest: PUBLISHED });
const filesFor = (kind) => (CREW[kind] ? filesOf(CREW[kind]) : SURFACE_MODELS[kind] ? [modelUrlFor(kind, 'high')] : []);
const hoth = siteOf('hoth');

describe('Hoth, every one of them a model', () => {
  it('takes models only, and dresses the war in snow kit', () => {
    expect(hoth.cast).toBe('models');
    expect(hoth.uniforms).toEqual({ stormtrooper: 'snowtrooper', rebel: 'hothtrooper' });
  });

  it('every kind that lives on Hoth, inside and out, in its war and its battle, has a model on disk', () => {
    const kinds = new Set([
      ...hoth.life.map((a) => a.kind),
      ...hoth.rides.map((r) => RIDES[r.kind]?.figure).filter(Boolean),
      ...[ASSAULTS.hoth.sides.attack, ASSAULTS.hoth.sides.defend].flatMap((s) => s.kinds.map(([k]) => k)),
      ...['stormtrooper', 'rebel', 'mercenary', 'clone', 'battledroid', 'probe'].map((k) => dressOf(k, hoth.uniforms)),
    ]);
    for (const kind of kinds) {
      if (WALKERS[kind]) continue;
      const files = filesFor(kind);
      expect(files.length, `${kind} has no model`).toBeGreaterThan(0);
      for (const f of files) expect(onDisk(f), `${kind}: ${f}`).toBe(true);
    }
  });

  it('no built people stand in the props: Luke hangs in the cave as a model, and goes with the saber', () => {
    const luke = hoth.life.find((a) => a.id === 'hungluke');
    expect(luke).toMatchObject({ kind: 'luke', still: true });
    expect(luke.hang).toBeGreaterThan(3);
    const step = hoth.quests.find((q) => q.id === 'luke').steps.find((s) => s.id === 'saber');
    expect(step.end).toContainEqual({ hide: 'hungluke' });
    expect(hoth.things_all.some((t) => t.kind === 'atatfar')).toBe(false);
    const flights = hoth.things_all.filter((t) => t.kind === 'speederflight');
    expect(flights.length).toBeGreaterThan(0);
    for (const t of flights) expect(t.opts.built).toBe(false);
  });

  it('every stand-in Hoth may need is a model', () => {
    for (const kind of new Set(hoth.life.map((a) => a.kind))) if (STAND_INS[kind]) expect(filesFor(STAND_INS[kind]).length, kind).toBeGreaterThan(0);
  });
  it('everyone walks inside the world’s edge (past it an actor can’t take a step)', () => {
    for (const a of hoth.life.filter((a) => a.path && !a.zone)) for (const [x, z] of a.path) expect(Math.hypot(x, z), `${a.kind} at ${x}, ${z}`).toBeLessThan(hoth.reach - 5);
  });
});

const near = (a, b, r) => Math.hypot(a[0] - b[0], a[1] - b[1]) < r;

describe('Hoth on the game’s level', () => {
  const hoth = SITES.hoth;
  const door = hoth.zones.find((z) => z.id === 'echo').door.at;

  it('goes into Echo Base through the game’s west mouth', () => {
    expect(hoth.level).toBe('hoth');
    expect(near(door, [-20, -35], 10)).toBe(true);
  });

  it('has the base’s people about that mouth, not where the built base stood', () => {
    const officer = hoth.life.find((a) => a.id === 'officer');
    expect(near(officer.at, door, 60)).toBe(true);
    for (const a of hoth.life.filter((x) => /Echo Base crew|Astromech/.test(x.name ?? ''))) expect(near(a.at, door, 60), a.name).toBe(true);
  });
});

// What the site adds to the game's Hoth, and what it leaves to the game
// (the audit of 2026-12-06: docs/superpowers/evidence/sw-audit-desert-ice/README.md)
describe('Hoth, the site’s things on the game’s ground', () => {
  const site = siteOf('hoth');
  const drawn = (id) => site.places.find((p) => p.id === id).things.filter((t) => !t.game);
  const at = (a, b, r) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= r;
  const quest = (id) => site.quests.find((q) => q.id === id);

  it('lands on a pad no wider than the knoll before the mouth', () => {
    const pad = site.ground.flats.find((f) => f.at === site.land.at || (f.at[0] === site.land.at[0] && f.at[1] === site.land.at[1]));
    expect(pad.r + pad.edge).toBeLessThanOrEqual(16);
  });

  it('stands no second base, ion cannon, generator or trench line beside the game’s', () => {
    expect(drawn('echobase')).toEqual([]);
    expect(drawn('shieldgen')).toEqual([]);
    expect(drawn('trenches')).toEqual([]);
    // (the cannon's shot, with no shell and nothing solid, and its control)
    expect(drawn('ioncannon').map((t) => t.kind).sort()).toEqual(['hothconsole', 'ioncannon']);
    const shot = drawn('ioncannon').find((t) => t.kind === 'ioncannon');
    expect(shot).toMatchObject({ solid: false, opts: { shell: false } });
  });

  it('levels no ground under the game’s own landmarks', () => {
    for (const id of ['echobase', 'ioncannon', 'shieldgen', 'trenches']) {
      const p = site.places.find((q) => q.id === id);
      expect(site.ground.flats.find((f) => f.at[0] === p.at[0] && f.at[1] === p.at[1]), id).toMatchObject({ game: true });
    }
  });

  it('loads the transport on its pad and fires the cannon from its control', () => {
    const pad = site.ground.flats[0];
    const gr75 = site.things_all.find((t) => t.kind === 'gr75');
    expect(at(gr75.at, pad.at, 1)).toBe(true);
    const [cargo, run, fire] = quest('transport').steps;
    expect(site.things_all.some((t) => t.kind === 'crates' && at(t.at, cargo.at, 1))).toBe(true);
    for (const x of [cargo.at, site.life.find((a) => a.id === 'loadmaster').at]) expect(at(x, pad.at, pad.r - 4)).toBe(true);
    const control = site.things_all.find((t) => t.kind === 'hothconsole');
    expect(at(fire.at, control.at, fire.r)).toBe(true);
    expect(at(run.at, control.at, run.r)).toBe(true);
    // (a run a visitor can make in the time: under half of it at a run, 7.4 m/s)
    expect(Math.hypot(run.at[0] - cargo.at[0], run.at[1] - cargo.at[1]) / 7.4).toBeLessThan(run.time / 2);
  });

  it('marks the patrol’s way out and the way to the shelter, the first marker the quest’s', () => {
    const lamps = site.things_all.filter((t) => t.kind === 'lamp' && t.opts?.light === '#ff8a5a');
    expect(lamps).toHaveLength(10);
    const [, first, cave, , shelter] = quest('luke').steps;
    expect(lamps.some((l) => at(l.at, first.at, 1))).toBe(true);
    // (no two markers further apart than you can see one from the last, and the ends near the cave and the shelter)
    const way = [site.land.at, ...lamps.slice(0, 5).map((l) => l.at), cave.at, ...lamps.slice(5).map((l) => l.at), shelter.at];
    for (let i = 1; i < way.length; i++) expect(Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]), `marker ${i}`).toBeLessThan(180);
    for (const l of lamps) expect(Math.hypot(...l.at)).toBeLessThan(site.reach - 20);
  });

  it('stands the trench line in the trenches place, and the Empire by its fallen walker', () => {
    const trench = site.places.find((p) => p.id === 'trenches');
    const line = site.life.filter((a) => a.kind === 'hothtrooper' && a.still && at(a.at, trench.at, trench.r));
    expect(line).toHaveLength(5);
    const walker = site.places.find((p) => p.id === 'walker');
    expect(at(site.life.find((a) => a.kind === 'vader').at, walker.at, walker.r)).toBe(true);
  });
});

describe('Hoth’s other maps', () => {
  it('keep none of the main map’s places, things, people, rides or quests', () => {
    const site = siteOf('hoth');
    for (const d of site.districts) {
      const there = withDistrict(site, d.id);
      for (const row of ['places', 'things', 'things_all', 'scatter', 'rides', 'wants', 'quests']) expect(there[row], `${d.id}: ${row}`).toEqual([]);
      for (const a of there.life) expect(site.life, `${d.id}: ${a.name}`).not.toContain(a);
    }
  });
});
