import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LANDABLE, airTop } from '../entry';
import { SHIP, headingTo, spawn } from '../ship';
import { createSceneLanding } from './sceneLanding';

const MAP = { width: 4, height: 2, rgba: new Uint8Array(32), relief: null };

// the entry show, as reentry.js's is handed: a real group to place, and each update kept
// (copied: the show's vectors are the landing's, reused frame to frame)
const fakeShow = () => {
  const group = new THREE.Group();
  const show = { group, updates: [], start: vi.fn(), stop: vi.fn(), dispose: vi.fn(() => group.removeFromParent()) };
  show.update = vi.fn((dt, o) => show.updates.push({ dt, ship: o.ship.clone(), dir: o.dir.clone(), up: o.up.clone(), size: o.size, cam: { pos: o.cam.pos.clone(), look: o.cam.look.clone(), up: o.cam.up.clone() }, fx: { ...o.fx }, t: o.t }));
  return show;
};

// a build that makes a body as buildBody would hand it back: a group, a radius and a dispose
// (`freed`, its own dispose, kept aside: the landing wraps the one it hands back)
const fakeBuild = () =>
  vi.fn((look, opts) => {
    const freed = vi.fn();
    return { look, opts, group: new THREE.Group(), radius: opts.r, dispose: freed, freed };
  });
// a link (the face the scene is handed) whose every map is the one given
const fakeLink = (map = Promise.resolve(MAP)) => ({ orbit: vi.fn(() => ({ map, glow: false })), release: vi.fn(), dispose: vi.fn() });
const later = () => {
  let settle;
  const promise = new Promise((resolve, reject) => (settle = { resolve, reject }));
  return { promise, ...settle };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

const planetOf = { id: 'E:1,0:3:0', row: { id: 'E:1,0:3:0', type: 'rock' }, system: { id: 'E:1,0:3' } };
const moonOf = { id: 'E:1,0:3:0:m0', row: { id: 'E:1,0:3:0:m0' }, system: planetOf.system, planet: planetOf.row };

const deps = (o = {}) => {
  const state = { ship: { ...spawn(null), x: 0, y: 0, z: 0 } };
  return {
    state,
    map: new THREE.Group(),
    workers: null,
    tier: 'mid',
    small: false,
    reduced: false,
    ship: () => state.ship,
    setShip: (s) => (state.ship = s),
    busy: () => false,
    dropAuto: vi.fn(),
    invalidate: vi.fn(),
    link: fakeLink(),
    makeShow: () => fakeShow(),
    ...o,
  };
};

describe('the scene’s landings: generated planets in their orbit maps', () => {
  it('dresses a generated planet and a moon in their orbit maps, and nothing else', () => {
    const d = deps();
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    expect(build).toHaveBeenCalledTimes(1);
    expect(d.link.orbit).toHaveBeenCalledWith(planetOf);
    expect(build.mock.calls[0][0]).toBe('moon-dust');
    expect(build.mock.calls[0][1]).toEqual({ r: 30, of: planetOf, orbit: d.link.orbit.mock.results[0].value });
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    expect(build.mock.calls[1][1].orbit).toBe(d.link.orbit.mock.results[1].value);
    expect(build.mock.calls[1][1].small).toBe(true);
    // (a body with no context, a fandom planet's or a hand-named look's: no orbit asked for)
    landing.dress('hoth', { r: 4, small: true }, build);
    expect(d.link.orbit).toHaveBeenCalledTimes(2);
    expect(build.mock.calls[2][1]).toEqual({ r: 4, small: true });
    // (a giant, which the link gives no map: built as it was)
    d.link.orbit.mockReturnValueOnce(null);
    landing.dress('yavin', { r: 60, of: { ...planetOf, id: 'E:1,0:3:1' } }, build);
    expect('orbit' in build.mock.calls[3][1]).toBe(false);
    // (and with no flight to lend one, none at all, the body still kept)
    const bare = createSceneLanding(deps({ link: null }));
    const b2 = fakeBuild();
    const body = bare.dress('moon-dust', { r: 30, of: planetOf }, b2);
    expect(b2.mock.calls[0][1]).toEqual({ r: 30, of: planetOf });
    expect(bare.bodies()).toEqual([{ id: planetOf.id, of: planetOf, body }]);
  });

  it('builds with the build it is handed', () => {
    const landing = createSceneLanding(deps());
    const one = fakeBuild();
    const two = fakeBuild();
    const a = landing.dress('moon-dust', { r: 30, of: planetOf }, one);
    const b = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, two);
    expect(one).toHaveBeenCalledTimes(1);
    expect(two).toHaveBeenCalledTimes(1);
    expect(a.opts.r).toBe(30);
    expect(b.opts.r).toBe(6);
    // (it wraps its caller's build, so the universe never imports the galaxy's bodies here)
    const source = readFileSync(new URL('./sceneLanding.js', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from\s+['"][^'"]*galaxy\//);
  });

  it('keeps a registry of what it built, and lets go on dispose', () => {
    const landing = createSceneLanding(deps());
    const build = fakeBuild();
    const p = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    const m = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    landing.dress('hoth', { r: 4 }, build); // (no context: not kept)
    expect(landing.bodies()).toEqual([
      { id: planetOf.id, of: planetOf, body: p },
      { id: moonOf.id, of: moonOf, body: m },
    ]);
    p.dispose();
    expect(p.freed).toHaveBeenCalledTimes(1);
    expect(landing.bodies().map((e) => e.id)).toEqual([moonOf.id]);
    // (a body built again under the same id, the old one let go after: the new one stays)
    const again = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    m.dispose();
    expect(landing.bodies()).toEqual([{ id: moonOf.id, of: moonOf, body: again }]);
  });

  it('lets everything go when the scene does', () => {
    const d = deps();
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    landing.dispose();
    expect(d.link.dispose).toHaveBeenCalledTimes(1);
    expect(landing.bodies()).toEqual([]);
    landing.dispose(); // (twice is harmless)
    expect(d.link.dispose).toHaveBeenCalledTimes(1);
    expect(() => createSceneLanding(deps({ link: null })).dispose()).not.toThrow();
  });

  it('says how many maps are still baking', async () => {
    const one = later();
    const two = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: two.promise, glow: true });
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    expect(landing.pending()).toBe(2);
    expect(landing.debug.pending()).toBe(2);
    one.resolve(MAP);
    await tick();
    expect(landing.pending()).toBe(1);
    two.reject(new Error('the worker went')); // (a bake that fails settles too)
    await tick();
    expect(landing.pending()).toBe(0);
    // (a map already in hand, or none, is never pending)
    d.link.orbit.mockReturnValueOnce({ map: MAP, glow: false }).mockReturnValueOnce({ map: null, glow: false });
    landing.dress('moon-dust', { r: 30, of: { ...planetOf, id: 'E:1,0:3:2' } }, build);
    landing.dress('moon-dust', { r: 30, of: { ...planetOf, id: 'E:1,0:3:3' } }, build);
    expect(landing.pending()).toBe(0);
  });

  it('says when every map in is worn whole, for a measure to wait on', async () => {
    const one = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: Promise.resolve(null), glow: false });
    const landing = createSceneLanding(d);
    let k = 0; // (how far the map is in: the body's orbitIn, buildBody's)
    const build = vi.fn((look, opts) => ({ group: new THREE.Group(), dispose: vi.fn(), orbitIn: () => (opts.of.id === planetOf.id ? k : 0) }));
    const body = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build); // (its map never comes: it stays procedural)
    expect(landing.debug.settled()).toBe(false); // (still baking)
    one.resolve(MAP);
    await tick();
    expect(landing.pending()).toBe(0);
    expect(landing.debug.settled()).toBe(false); // (in, but fading)
    k = 0.5;
    expect(landing.debug.settled()).toBe(false);
    k = 1;
    expect(landing.debug.settled()).toBe(true);
    body.dispose();
    k = 0;
    expect(landing.debug.settled()).toBe(true); // (a body gone is waited on no more)
    expect(createSceneLanding(deps({ link: null })).debug.settled()).toBe(true);
  });

  it('asks for a frame when a map comes in, and says while one is fading in', async () => {
    const one = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: Promise.resolve(null), glow: false });
    const landing = createSceneLanding(d);
    let k = 0; // (how far the planet's map is in: its orbitIn)
    const build = vi.fn((look, opts) => ({ group: new THREE.Group(), dispose: vi.fn(), orbitIn: () => (opts.of.id === planetOf.id ? k : 0) }));
    const body = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build); // (its map never comes: no frame for it)
    expect(landing.fading()).toBe(false); // (still baking: nothing to draw yet)
    await tick();
    expect(d.invalidate).not.toHaveBeenCalled();
    // (at rest the scene draws only when asked: a map that comes in asks, so its fade begins)
    one.resolve(MAP);
    await tick();
    expect(d.invalidate).toHaveBeenCalledTimes(1);
    // (in, its fade not begun: the frame it asked for begins it, and a map that never takes
    // can't keep the scene drawing)
    expect(landing.fading()).toBe(false);
    k = 0.03;
    expect(landing.fading()).toBe(true);
    k = 0.5;
    expect(landing.fading()).toBe(true);
    k = 1;
    expect(landing.fading()).toBe(false);
    k = 0.5;
    body.dispose();
    expect(landing.fading()).toBe(false); // (a body gone is drawn for no more)
    expect(createSceneLanding(deps({ link: null })).fading()).toBe(false);
  });

  it('lets a map still baking go when its body goes, and only then', async () => {
    const one = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: Promise.resolve(MAP), glow: false });
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    const p = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    const m = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    await tick(); // (the moon's map in)
    m.dispose();
    expect(d.link.release).not.toHaveBeenCalled(); // (its map came: nothing to let go)
    p.dispose();
    expect(d.link.release).toHaveBeenCalledTimes(1);
    expect(d.link.release).toHaveBeenCalledWith(planetOf);
    expect(p.freed).toHaveBeenCalledTimes(1);
    p.dispose(); // (twice lets go once)
    expect(d.link.release).toHaveBeenCalledTimes(1);
    one.resolve(null); // (the pool settles a cancelled ask with null)
    await tick();
    expect(landing.pending()).toBe(0);
    // (a body with no context asks for no map, so has none to let go)
    landing.dress('hoth', { r: 4 }, build).dispose();
    expect(d.link.release).toHaveBeenCalledTimes(1);
    // (and once the scene has gone, its link has let everything go already)
    const gone = fakeLink(later().promise);
    const late = createSceneLanding(deps({ link: gone }));
    const b = late.dress('moon-dust', { r: 30, of: planetOf }, build);
    late.dispose();
    b.dispose();
    expect(gone.release).not.toHaveBeenCalled();
  });

  it('asks for a finer map when the body does, draws when it comes, and lets it go if the body goes first', async () => {
    const fine = later();
    const d = deps();
    const asks = vi.fn(() => fine.promise);
    d.link.orbit.mockReturnValue({ map: Promise.resolve(MAP), fine: asks, glow: false });
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    const b = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    await tick();
    const drawn = d.invalidate.mock.calls.length;
    expect(asks).not.toHaveBeenCalled(); // (asked by the body, not the landing)
    b.opts.orbit.fine();
    expect(asks).toHaveBeenCalledTimes(1);
    fine.resolve(MAP);
    await tick();
    expect(d.invalidate.mock.calls.length).toBe(drawn + 1);
    b.dispose();
    expect(d.link.release).not.toHaveBeenCalled(); // (both in: nothing to let go)
    const slow = later();
    d.link.orbit.mockReturnValue({ map: Promise.resolve(MAP), fine: () => slow.promise, glow: false });
    const c = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    await tick();
    c.opts.orbit.fine();
    c.dispose();
    expect(d.link.release).toHaveBeenCalledWith(planetOf, { fine: true });
    expect(d.link.release).toHaveBeenCalledTimes(1);
    // (a tier with one map hands no ask on)
    d.link.orbit.mockReturnValue({ map: Promise.resolve(MAP), fine: null, glow: false });
    expect(landing.dress('moon-dust', { r: 30, of: planetOf }, build).opts.orbit.fine).toBeNull();
  });

  it('releases a 4K map independently of the earlier refinement', async () => {
    const ultra = later();
    const d = deps();
    d.link.orbit.mockReturnValue({ map: Promise.resolve(MAP), fine: () => Promise.resolve(MAP), ultra: () => ultra.promise });
    const landing = createSceneLanding(d);
    const body = landing.dress('moon-dust', { r: 30, of: planetOf }, fakeBuild());
    await body.opts.orbit.fine();
    body.opts.orbit.ultra();
    body.dispose();
    expect(d.link.release).toHaveBeenCalledExactlyOnceWith(planetOf, { ultra: true });
    ultra.resolve(null);
    await tick();
  });

  it('still puts the ship outside a fandom planet’s air for a script', () => {
    const p = LANDABLE.find((o) => o.id === 'marvel');
    expect(p).toBeTruthy();
    const d = deps();
    const landing = createSceneLanding(d);
    expect(landing.debug.diveAt('marvel')).toBe(true);
    const s = d.state.ship;
    expect(Math.hypot(s.x - p.at[0], s.z - p.at[2])).toBeCloseTo(airTop(p) + 0.6, 9);
    expect(s.y).toBe(p.at[1]);
    expect(s.heading).toBeCloseTo(headingTo(p.at[0] - s.x, p.at[2] - s.z), 9);
    expect(s.speed).toBe(SHIP.cruise);
    expect([s.pitch, s.bank, s.vy, s.lift]).toEqual([0, 0, 0, 0]);
    expect(d.dropAuto).toHaveBeenCalledTimes(1);
    expect(d.invalidate).toHaveBeenCalledTimes(1);
    // (from the way it's told, at the speed it's told)
    expect(landing.debug.diveAt('marvel', 2, [0, 0, -3])).toBe(true);
    expect(d.state.ship.z).toBeCloseTo(p.at[2] - (airTop(p) + 0.6), 9);
    expect(d.state.ship.speed).toBe(2);
    // (not while it's busy: on foot, or crashing; not a planet with no air; not with no ship)
    const held = d.state.ship;
    const busy = createSceneLanding({ ...d, busy: () => true });
    expect(busy.debug.diveAt('marvel')).toBe(false);
    expect(landing.debug.diveAt('nowhere')).toBe(false);
    expect(d.state.ship).toBe(held);
    d.state.ship = null;
    expect(landing.debug.diveAt('marvel')).toBe(false);
  });
});

// (the dive into a generated planet, its air, hand-off and turn-backs: ./sceneLanding.dive.test.js)

// The repository's root, for ESLint's own config.
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// The flight's marker, built so this file carries no mark of its own (the
// island's check would take a marked row here for one of the flight's).
const MARK = new RegExp(`//\\s*${['planet', 'flight'].join(' ')}\\b`);

describe('the scene’s landings with the flight gone', () => {
  it(
    'lints clean once the rows the flight’s remover drops are gone',
    async () => {
      const path = fileURLToPath(new URL('./sceneLanding.js', import.meta.url));
      const left = readFileSync(path, 'utf8')
        .split('\n')
        .filter((line) => !MARK.test(line))
        .join('\n');
      // (its import of the face and the one line that makes the link: nothing else names it)
      expect(left).not.toMatch(/createFlightLink/);
      const [result] = await new ESLint({ cwd: ROOT }).lintText(left, { filePath: path });
      expect(result.messages.map((m) => `${m.line}:${m.column} ${m.message}`)).toEqual([]);
    },
    60000,
  );
});

// The scene's wiring, read from its source as other scene wiring is pinned: the landing
// dresses what the expanse builds, keeps the scene drawing while a map fades in, and lets
// its link go once the expanse has let its bodies go.
describe('the scene’s landings in the scene', () => {
  const scene = readFileSync(new URL('../scene.js', import.meta.url), 'utf8');
  const between = (from, to) => {
    const a = scene.indexOf(from);
    expect(a, from).toBeGreaterThanOrEqual(0);
    return scene.slice(a, scene.indexOf(to, a));
  };

  it('hands the expanse its dress', () => {
    expect(between('createExpanse(map, {', '\n  });')).toMatch(/\bdress: \(look, o, build\) => landing\.dress\(look, o, build\)/);
  });

  it('lets the landing go after the expanse, in the scene’s dispose', () => {
    const dispose = between('\n    dispose() {\n      disposed = true;', '\n    },\n');
    expect(dispose.match(/\blanding\.dispose\(\);/g)).toHaveLength(1);
    expect(dispose.match(/\bexpanse\.dispose\(\);/g)).toHaveLength(1);
    expect(dispose.indexOf('landing.dispose();')).toBeGreaterThan(dispose.indexOf('expanse.dispose();'));
  });

  it('hands the landing the air, and forgets what it said where the scene goes in', () => {
    const fly = between('\n  const fly = (dt, t) => {', '\n  };\n');
    expect(fly).toMatch(/\n {4}if \(!outsized\(\) && !state\.jump && !state\.auto && landing\.air\(state\.ship\)\) return true;(?: \/\/[^\n]*)?\n/);
    // (the fandom planets' rule moved whole into the landing, its said-once flags with it)
    expect(scene).not.toMatch(/entering\(state\.ship, LANDABLE\)/);
    expect(scene).not.toMatch(/\bhotSaid\b|\bremovedSaid\b/);
    expect(scene.match(/\blanding\.forget\(\);/g)).toHaveLength(2);
  });

  it('rides a generated dive, the space it dives into drawn under it', () => {
    const render = between('\n  function render(ms, now) {', '\n  }\n');
    expect(render).toMatch(/\n {4}if \(state\.dive\?\.generated\) moving = landing\.ride\(dt, t\);\n {4}else if \(flying\(\) && !state\.dive && !props\.frozen\) moving = /);
    expect(render).toMatch(/if \(flying\(\) && \(!state\.dive \|\| state\.dive\.generated\) && !onFoot\(\)\) follow\(dt\);/);
    expect(render).toMatch(/\n {4}if \(state\.dive && !state\.dive\.generated\) \{/);
    expect(render).toMatch(/hidden: onFoot\(\) \|\| Boolean\(state\.dive && !state\.dive\.generated\) \|\|/);
    expect(render).toMatch(/\n {4}if \(state\.dive\) return state\.dive\.generated \|\| now - state\.dive\.start < DIVE_MS;/);
  });

  // Lane 4b's rule: code that moves the ship away at once lets go of every event beside
  // the hunters, so nothing registered outlives the space the dive left.
  it('lets go of what’s going on as a dive begins, beside the hunters', () => {
    const begin = between('begin: (id) => {', '},');
    expect(begin).toMatch(/\bhunters\?\.clear\(\); events\.clear\(\);/);
  });

  it('says whether it’s diving, for a script', () => {
    expect(scene).toMatch(/\n {4}window\.__universe = \(\) => \(\{\n {6}diving: landing\.diving\(\), t: state\.spaceT,/);
  });

  // (a plunge ends in the scene's own crash, begun where the ship is; never one on top of another)
  it('hands the landing the scene’s crash, and the way into a world with its cloud', () => {
    const made = scene.split('\n').find((line) => line.includes('= createSceneLanding({'));
    expect(made).toMatch(/[{,] crash: \(e\) => \{ if \(!state\.crash\) startCrash\(\{ type: 'crash', \.\.\.e \}\); \},/);
    expect(made).toMatch(/[{,] flyInto: \(id, colour, outcome\) => flyInto\(id, colour, outcome\),/);
    // (the show readied whole, its cloud's picture sent with its shaders: the first dive's deck
    // was held back a frame or more by the frame guard, waiting for it)
    expect(made).toMatch(/[{,] prepare: \(o\) => sendAndWarm\(o\),/);
    // (the air's rumble is the scene's shake, never with reduced motion)
    expect(made).toMatch(/[{,] rumble: \(k\) => \{ if \(!reduced\) state\.shake = Math\.max\(state\.shake, k\); \},/);
    const flyInto = between('\n  const flyInto = (id, colour = null, outcome = \'smooth\') => {', '\n  };\n');
    const measured = flyInto.indexOf('const entrySpeed = flightVelocity(state.ship, travelVelocity);');
    expect(measured).toBeGreaterThan(-1);
    expect(measured).toBeLessThan(flyInto.indexOf('state.ship = { ...state.ship, speed: 0'));
    expect(flyInto).toContain('props.onOpen(to, { colour, entrySpeed, outcome });');
  });

  // (flown in, the page's way in follows the landing's dive: its camera's plunge never starts over it)
  it('leaves the page’s dive alone while the landing’s is on its way down', () => {
    const dive = between('\n    dive(id) {', '\n    },\n');
    expect(dive).toMatch(/if \(reduced \|\| !planetOf\[id\] \|\| !state\.pose \|\| landing\.diving\(\)\) return 0;/);
  });

  // (a generated body's crash: down into a giant's clouds in its colour, the wave over them; a
  // crater over anything else's own surface; and back out from where it is, past its air)
  it('crashes into a generated body as into one of the site’s own', () => {
    const start = between('\n  const startCrash = (e) => {', '\n  };\n');
    expect(start).toMatch(/const gen = landing\.crashOf\(e\.id\);/);
    expect(start).toMatch(/\?\? e\.ball\);/);
    expect(start).toMatch(/\(gen\?\.giant \? 'giant' : null\)/);
    expect(start).toMatch(/surface: planetOf\[e\.id\]\?\.surface \?\? gen\?\.surface \?\? null,/);
    const crashing = between('\n  const crashing = (dt) => {', '\n  };\n');
    expect(crashing).toMatch(/crashFx\.hit\(\{ point: hitAt, normal: c\.normal, body: c\.surface \?\? null, radius: c\.radius, sun: c\.sun, colour: c\.colour, gas: c\.kind === 'giant', flavour: c\.ship \? null : c\.flavour \}\);/);
    expect(crashing).toMatch(/SOLIDS\.find\(\(o\) => o\.id === c\.id\) \?\? \(c\.gen \? landing\.ball\(c\.id\) : null\) \?\? c\.solid \?\? \{ at: SUN\.at, r: SUN\.r \}/);
    expect(crashing).toMatch(/const edge = c\.sun \? hotEdge\(solid\.r\) : solid\.r;/);
    expect(crashing).toMatch(/const r = c\.gen \? Math\.max\(edge \+ 12, airTop\(solid\) \+ ENTRY\.clear\) : edge \+ 12;/);
  });

  // (the camera through a crash: pulled back to watch and brought back behind the ship, each from
  // rest and to rest, not set off at full speed: easeOut's start was a whip-pan)
  it('eases the camera through a crash from rest, never whipping round', () => {
    const start = between('\n  const startCrash = (e) => {', '\n  };\n');
    expect(start).toMatch(/if \(state\.cam\) state\.cam = \{ \.\.\.state\.cam, target: state\.cam\.target\.clone\(\)\.add\(state\.crash\.drawn\)\.sub\(camShip\) \};\n {6}retarget\(CRASH_CAM\.out, gently\);/);
    // (the view it starts from is the one last drawn, moved on with the ship since: camShip is where it framed the ship)
    expect(scene).toMatch(/state\.cam = view;\n {6}if \(state\.ship\) camShip\.set\(state\.ship\.x, state\.ship\.y, state\.ship\.z\);/);
    const crashing = between('\n  const crashing = (dt) => {', '\n  };\n');
    expect(crashing).toMatch(/retarget\(CRASH_CAM\.back, gently\);/);
    expect(scene).toMatch(/const gently = \(k\) => k \* k \* \(3 - 2 \* k\);/);
    expect(scene).toMatch(/else view = blendView\(state\.blend\.from, to, \(state\.blend\.ease \?\? easeOut\)\(k\)\);/);
  });

  it('lets the lens’s widening at speed go over a crash’s first moments, not in a frame', () => {
    const start = between('\n  const startCrash = (e) => {', '\n  };\n');
    expect(start).toMatch(/lens: speedFeel\.look\.fov,/);
    expect(start.indexOf('lens: speedFeel.look.fov')).toBeLessThan(start.indexOf('speedFeel.reset()'));
    const shot = between('\n  const startDestroyed = (by = null, rammed = false) => {', '\n  };\n');
    expect(shot).toMatch(/lens: speedFeel\.look\.fov,/);
    expect(scene).toMatch(/const letGo = state\.crash\?\.lens \? state\.crash\.lens \* \(1 - gently\(clamp01\(\(state\.crash\.age \* 1000\) \/ CRASH_CAM\.lens\)\)\) : 0;/);
    // (the speed's lens, the rig's lensOf on speedFeel's look: flightRig.test.js holds that it starts from look.fov)
    expect(scene).toMatch(/lensOf\(\{ look: speedFeel\.look, [^}]*\}\) \+ letGo \+/);
  });

  it('goes on into a crash from where the ship was drawn, not from where the step put it on the surface', () => {
    const start = between('\n  const startCrash = (e) => {', '\n  };\n');
    expect(start).toMatch(/drawn: state\.model \? state\.model\.group\.position\.clone\(\) : from\.clone\(\),/);
    const crashing = between('\n  const crashing = (dt) => {', '\n  };\n');
    expect(crashing).toMatch(/m\.group\.position\.lerpVectors\(c\.drawn \?\? c\.from, c\.from, 1 - \(1 - k\) \* \(1 - k\)\)\.addScaledVector\(c\.into, depth\)\.add\(crashMoved\(c\)\);/);
  });

  // (a generated body goes on round its star while a crash plays: the ship going in, the impact and
  // the camera watching go with it, or the planet slid out of the frame and the fire hung in space)
  it('keeps a crash on the body it hit as the body goes round', () => {
    const start = between('\n  const startCrash = (e) => {', '\n  };\n');
    expect(start).toMatch(/if \(surf\) state\.crash\.spot = surf\.worldToLocal\(map\.localToWorld\(state\.crash\.point\.clone\(\)\)\);/);
    expect(scene).toMatch(/return map\.worldToLocal\(c\.surface\.localToWorld\(crashShift\.copy\(c\.spot\)\)\)\.sub\(c\.point\);/);
    const crashing = between('\n  const crashing = (dt) => {', '\n  };\n');
    expect(crashing).toMatch(/const hitAt = crashMoved\(c\)\.clone\(\)\.add\(c\.point\);/);
    const view = between('\n  const crashView = () => {', '\n  };\n');
    expect(view).toMatch(/const at = crashAt\.copy\(crashMoved\(c\)\)\.add\(c\.point\);/);
    expect(scene).toMatch(/return state\.crash\.swallow \|\| state\.crash\.shot \? viewOfPose\(crashPose\(\)\) : crashView\(\);/);
  });

  it('carries the ship with the body it comes back beside from then, not by the whole crash at once', () => {
    const crashing = between('\n  const crashing = (dt) => {', '\n  };\n');
    const put = crashing.indexOf('state.ship = { ...state.ship, x: at.x');
    expect(put).toBeGreaterThan(0);
    expect(crashing.indexOf('state.carryT = state.spaceT;', put)).toBeGreaterThan(put);
    const back = crashing.slice(crashing.indexOf('    if (c.back) {'));
    expect(back).toMatch(/if \(!state\.held\) \(state\.ship = places\.carry\(state\.ship, state\.carryT \?\? state\.spaceT, state\.spaceT\)\), \(state\.carryT = state\.spaceT\);\n {6}const s = state\.ship;/);
  });

  it('draws on while a map fades in', () => {
    const render = between('\n  function render(ms, now) {', '\n  }\n');
    const answer = render.slice(render.lastIndexOf('\n    return '));
    expect(answer).toMatch(/\|\| landing\.fading\(\);$/);
  });
});
