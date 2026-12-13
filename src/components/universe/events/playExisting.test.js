import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { UNIVERSE, fullSector, rowAt } from '../../expanse/shared/gen';
import { BUDGET } from '../budget';
import { SIDES } from '../sides';
import { SUPERNOVA_SITES } from '../supernova';
import { STARS as DEEP_STARS, nearestStar } from '../deep';
import { LIGHTS, STARS as LIT_STARS } from '../lighting';
import { EVENTS } from '../director';
import { EVENT } from '../words';
import { trafficHere } from './life';
import { EXISTING, createExistingPlay } from './playExisting';
import { systemAt, zonesAround } from './zones';

// fakes for every collaborator today's `happen` (scene.js) called, each
// answering what that code needs
const ship = (o = {}) => ({ x: 400, y: 0, z: 300, heading: 0, pitch: 0, speed: 0, ...o });
const roleOf = (side, role) => Object.entries(side.factions).filter(([, f]) => f.role === role).map(([id]) => id);

function fakes(o = {}) {
  const state = { clock: 10, heat: 0.4, ship: ship(), crash: null, static: 0, flare: 0, shake: 0, note: null, saw: new Set() };
  let hunts = 0;
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(3000, 20, 2000); // (well off the home sun: an eclipse needs it to look small)
  group.add(camera);
  const escortShip = new THREE.Object3D();
  group.add(escortShip);
  const run = { ship: escortShip, kill: vi.fn(() => [1, 2, 3]), arrived: false };
  const f = {
    state,
    run,
    group,
    camera,
    hunters: { pack: vi.fn(() => [new THREE.Vector3(1, 2, 3)]), active: false, count: 0, wire: vi.fn(() => []) },
    traffic: { distress: vi.fn(() => ({ position: new THREE.Vector3(20, 3, -80) })), convoy: vi.fn(), escort: vi.fn(() => run) },
    pieces: { portals: vi.fn(), roadblock: vi.fn(), destroyer: vi.fn(() => ({ hangar: [0, 0, 0] })), comet: vi.fn(), flare: vi.fn(() => ({ arrives: 4 })), rift: vi.fn(() => true), riftAt: null, destroyerHere: false },
    leviathans: { pass: vi.fn(() => 'purrgil'), busy: false },
    meteors: { storm: vi.fn(() => true), count: 0 },
    mines: { lay: vi.fn(() => true), count: 0 },
    novae: { explode: vi.fn() },
    fleet: { loaded: vi.fn(() => true), want: vi.fn() },
    emit: vi.fn(),
    hurt: vi.fn(),
    deed: vi.fn(),
    burn: vi.fn(),
    onRemover: vi.fn(() => true),
    onDestroyer: vi.fn(),
    remover: null,
    side: SIDES.starwars,
    travelling: false,
    lit: null,
    stars: null, // (the Expanse's, lighting's with the generated ones: lighting's alone when null)
    places: null,
    ...o,
  };
  f.hunted = vi.fn(() => {
    hunts += 1;
  });
  f.play = createExistingPlay({
    group: f.group,
    hunters: f.hunters,
    traffic: f.traffic,
    pieces: f.pieces,
    leviathans: f.leviathans,
    meteors: f.meteors,
    mines: f.mines,
    novae: f.novae,
    fleet: f.fleet,
    camera: f.camera,
    burn: f.burn,
    small: true,
    reduced: false,
    state: () => f.state,
    side: () => f.side,
    emit: f.emit,
    hurt: f.hurt,
    deed: f.deed,
    wall: () => 100,
    travelling: () => f.travelling,
    leadOf: () => 42,
    hunts: () => hunts,
    hunted: f.hunted,
    litKey: () => f.lit,
    onRemover: f.onRemover,
    onDestroyer: f.onDestroyer,
    remover: () => f.remover,
    places: f.places,
    stars: () => f.stars,
  });
  // the scene's run of the queue (adventure): what's due, now
  f.runLater = (clock) => {
    f.state.clock = clock;
    for (const l of [...f.play.later]) {
      if (clock < l.at) continue;
      f.play.later.splice(f.play.later.indexOf(l), 1);
      l.run();
    }
  };
  return f;
}

const emitted = (f) => f.emit.mock.calls.map(([e]) => e);

afterEach(() => vi.restoreAllMocks());

describe('the existing events, played as the scene played them', () => {
  it('plays the director’s seventeen', () => {
    const { play } = fakes();
    expect(play.kinds).toEqual(EXISTING);
    expect(EXISTING).toEqual(Object.keys(EVENTS).slice(0, 17));
  });

  it('sends a hunt, the first one small, and ahead to interdict you on the way somewhere', () => {
    const f = fakes();
    const s = ship();
    expect(f.play.start('hunt', s)).toBe(true);
    const [faction, at, opts] = f.hunters.pack.mock.calls[0];
    expect(roleOf(SIDES.starwars, 'hunt')).toContain(faction);
    expect(at).toBe(s);
    expect(opts).toEqual({ heat: 0.4, first: true });
    expect(f.hunted).toHaveBeenCalledTimes(1);
    f.travelling = true;
    expect(f.play.start('hunt', s)).toBe(true);
    expect(f.hunters.pack.mock.calls[1][2]).toEqual({ ahead: true, interdict: true, lead: 42, heat: 0.4, first: false });
    expect(f.hunted).toHaveBeenCalledTimes(2);
  });

  it('counts each hunt, council and roadblock, and nothing else', () => {
    const f = fakes({ side: SIDES.rickmorty });
    for (const id of ['council', 'convoy', 'comet', 'meteors']) f.play.start(id, ship());
    f.side = SIDES.breakingbad;
    f.play.start('roadblock', ship());
    expect(f.hunted).toHaveBeenCalledTimes(2);
  });

  it('plays for the side it’s given, or the scene’s own', () => {
    const f = fakes();
    f.play.start('council', ship(), { side: SIDES.rickmorty });
    expect(f.hunters.pack.mock.calls[0][0]).toBe('council');
    f.play.start('hunt', ship(), { side: SIDES.breakingbad });
    expect(roleOf(SIDES.breakingbad, 'hunt')).toContain(f.hunters.pack.mock.calls[1][0]);
    f.play.start('hunt', ship());
    expect(roleOf(SIDES.starwars, 'hunt')).toContain(f.hunters.pack.mock.calls[2][0]);
    f.side = SIDES.rickmorty;
    f.play.start('council', ship());
    expect(f.hunters.pack.mock.calls[3][0]).toBe('council');
  });

  it('plays nothing with no side', () => {
    const f = fakes({ side: null });
    for (const id of EXISTING) expect(f.play.start(id, ship()), id).toBe(false);
    expect(f.hunters.pack).not.toHaveBeenCalled();
    expect(f.emit).not.toHaveBeenCalled();
    expect(f.play.running()).toEqual([]);
  });

  it('opens the Council’s portals where its pack comes in', () => {
    const f = fakes({ side: SIDES.rickmorty });
    expect(f.play.start('council', ship())).toBe(true);
    expect(f.pieces.portals).toHaveBeenCalledWith(f.hunters.pack.mock.results[0].value);
  });

  it('drops the DEA in ahead across your bows, with a helicopter over them', () => {
    const f = fakes({ side: SIDES.breakingbad });
    const s = ship();
    expect(f.play.start('roadblock', s)).toBe(true);
    const [faction, , opts] = f.hunters.pack.mock.calls[0];
    expect(faction).toBe('dea');
    expect(opts).toMatchObject({ ahead: true, interdict: true, lead: 0, heat: 0.4, first: true });
    expect(typeof opts.ace).toBe('boolean');
    expect(f.pieces.roadblock).toHaveBeenCalledWith(s, 0);
    expect(emitted(f)).toEqual([{ type: 'event', id: 'roadblock' }]);
    f.travelling = true;
    f.play.start('roadblock', s);
    expect(f.pieces.roadblock).toHaveBeenLastCalledWith(s, 42);
  });

  it('jumps a capital ship in, and its fight begins only when it came', () => {
    const f = fakes();
    expect(f.play.start('destroyer', ship())).toBe(true);
    expect(f.pieces.destroyer.mock.calls[0][1]).toBe(SIDES.starwars.capitalShip);
    expect(f.onDestroyer).toHaveBeenCalledWith({});
    expect(emitted(f)).toEqual([{ type: 'event', id: 'destroyer' }]);
    f.travelling = true;
    f.play.start('destroyer', ship());
    expect(f.onDestroyer).toHaveBeenLastCalledWith({ ahead: true, interdict: true, lead: 42 });
    const g = fakes();
    g.pieces.destroyer.mockReturnValue(null);
    expect(g.play.start('destroyer', ship())).toBe(false);
    expect(g.onDestroyer).not.toHaveBeenCalled();
    expect(g.emit).not.toHaveBeenCalled();
  });

  it('hands the Planet Remover to the scene, and says whether it came', () => {
    const f = fakes({ side: SIDES.rickmorty });
    const s = ship();
    expect(f.play.start('remover', s)).toBe(true);
    expect(f.onRemover).toHaveBeenCalledWith(s);
    f.onRemover.mockReturnValue(false);
    expect(f.play.start('remover', s)).toBe(false);
  });

  it('sends the side’s pirates after a ship in distress, two of them', () => {
    const f = fakes();
    const s = ship();
    expect(f.play.start('distress', s)).toBe(true);
    expect(f.traffic.distress).toHaveBeenCalledWith(s, SIDES.starwars, expect.any(Object));
    const prey = f.traffic.distress.mock.results[0].value;
    expect(f.hunters.pack).toHaveBeenCalledWith(SIDES.starwars.distress.pirates, s, { prey, at: prey.position, size: 2, ace: false });
    expect(f.play.running().find((r) => r.kind === 'distress').at).toEqual(prey.position.toArray());
    expect(emitted(f)).toEqual([{ type: 'event', id: 'distress' }]);
    const g = fakes();
    g.traffic.distress.mockReturnValue(null);
    expect(g.play.start('distress', s)).toBe(false);
    expect(g.hunters.pack).not.toHaveBeenCalled();
    expect(g.emit).not.toHaveBeenCalled();
  });

  it('sends a convoy by, and a comet across, saying so five seconds on', () => {
    const f = fakes();
    const s = ship();
    expect(f.play.start('convoy', s)).toBe(true);
    expect(f.traffic.convoy).toHaveBeenCalledWith(s, SIDES.starwars);
    expect(f.play.start('comet', s)).toBe(true);
    expect(f.pieces.comet).toHaveBeenCalledWith(s);
    expect(f.play.later.map((l) => l.at)).toEqual([15]);
    f.runLater(14.9);
    expect(f.emit).not.toHaveBeenCalled();
    f.runLater(15);
    expect(emitted(f)).toEqual([{ type: 'event', id: 'comet' }]);
    expect(f.play.later).toEqual([]);
  });

  it('blows a star at one of the two nearest sites past 1,100', () => {
    const f = fakes();
    const s = ship({ x: 0, y: 0, z: 0 });
    const near = SUPERNOVA_SITES.map((at) => ({ at, d: Math.hypot(...at) })).filter((o) => o.d > 1100).sort((a, b) => a.d - b.d).slice(0, 2).map((o) => o.at);
    for (let i = 0; i < 6; i++) expect(f.play.start('supernova', s)).toBe(true);
    for (const [site, o] of f.novae.explode.mock.calls) {
      expect(near).toContain(site);
      expect(['#9fc6ff', '#ffd9a0', '#ffffff']).toContain(o.color);
    }
    expect(f.play.later.every((l) => l.at === 12.2)).toBe(true);
    f.runLater(12.2);
    expect(emitted(f).every((e) => e.type === 'event' && e.id === 'supernova')).toBe(true);
  });

  it('flares the nearest star, and its shock reaches the ship when it says', () => {
    const f = fakes();
    const s = ship();
    expect(f.play.start('flare', s)).toBe(true);
    expect(f.pieces.flare).toHaveBeenCalledWith(nearestStar(s.x, s.y, s.z).star, s);
    expect(emitted(f)).toEqual([{ type: 'event', id: 'flare' }]);
    expect(f.play.later.map((l) => l.at)).toEqual([14]);
    f.runLater(14);
    expect(f.hurt).toHaveBeenCalledWith(15);
    expect(f.state).toMatchObject({ static: 4, flare: 2.2, shake: 0.8 });
    const g = fakes();
    g.pieces.flare.mockReturnValue(null);
    expect(g.play.start('flare', s)).toBe(false);
    expect(g.play.later).toEqual([]);
    // (gone, or crashed, by the time it arrives: no hurt)
    const h = fakes();
    h.play.start('flare', s);
    h.state.ship = null;
    h.runLater(20);
    expect(h.hurt).not.toHaveBeenCalled();
  });

  it('opens a rift ahead, and says to fly into it', () => {
    const f = fakes();
    expect(f.play.start('rift', ship())).toBe(true);
    expect(emitted(f)).toEqual([{ type: 'event', id: 'rift' }]);
    expect(f.state.note).toEqual({ text: 'A rift has opened ahead: fly into it', until: 105 });
    const g = fakes();
    g.pieces.rift.mockReturnValue(false);
    expect(g.play.start('rift', ship())).toBe(false);
    expect(g.emit).not.toHaveBeenCalled();
  });

  it('passes the side’s leviathans by, said three seconds on', () => {
    const f = fakes();
    const s = ship();
    expect(f.play.start('leviathan', s)).toBe(true);
    expect(f.leviathans.pass).toHaveBeenCalledWith(s, SIDES.starwars);
    f.runLater(13);
    expect(emitted(f)).toEqual([{ type: 'event', id: 'leviathan', sub: 'purrgil' }]);
    const g = fakes();
    g.leviathans.pass.mockReturnValue(null);
    expect(g.play.start('leviathan', s)).toBe(false);
    expect(g.play.later).toEqual([]);
  });

  it('sends meteors and lays mines where there’s room, and says so', () => {
    const f = fakes();
    expect(f.play.start('meteors', ship())).toBe(true);
    expect(f.play.start('minefield', ship())).toBe(true);
    expect(emitted(f)).toEqual([{ type: 'event', id: 'meteors' }, { type: 'event', id: 'minefield' }]);
    const g = fakes();
    g.meteors.storm.mockReturnValue(false);
    g.mines.lay.mockReturnValue(false);
    expect(g.play.start('meteors', ship())).toBe(false);
    expect(g.play.start('minefield', ship())).toBe(false);
    expect(g.emit).not.toHaveBeenCalled();
  });

  it('crosses a moon over the sun that lights you, one at a time', () => {
    const f = fakes({ lit: { id: 'sun' } });
    expect(f.play.start('eclipse', ship())).toBe(true);
    const e = f.play.eclipse;
    expect(e.star).toBe(LIT_STARS.find((st) => st.id === 'sun'));
    expect(e.t0).toBe(10);
    const moon = f.group.getObjectByName('eclipse moon');
    expect(moon.visible).toBe(true);
    expect(moon.scale.x).toBeCloseTo(e.plan.r);
    expect(emitted(f)).toEqual([{ type: 'event', id: 'eclipse' }]);
    expect(f.play.start('eclipse', ship())).toBe(false);
    // (no sun lighting you, or one that isn't a star: nothing)
    expect(fakes().play.start('eclipse', ship())).toBe(false);
    expect(fakes({ lit: { id: 'nowhere' } }).play.start('eclipse', ship())).toBe(false);
  });

  it('steps the eclipse’s moon across, hiding the sun by how much it covers, then lets it go', () => {
    const f = fakes({ lit: { id: 'sun' } });
    f.play.start('eclipse', ship());
    const e = f.play.eclipse;
    expect(f.play.update(0.05, 0, f.state.ship)).toBe(true);
    expect(f.play.eclipseSolid.r).toBe(e.plan.r);
    expect(f.play.eclipseSolid.at).toEqual(f.group.getObjectByName('eclipse moon').position.toArray());
    f.state.clock = 10 + e.plan.time / 2;
    f.play.update(0.05, 0, f.state.ship);
    expect(f.play.eclipseK).toBeGreaterThan(0);
    f.state.clock = 10 + e.plan.time + 0.1;
    expect(f.play.update(0.05, 0, f.state.ship)).toBe(true); // (the frame it ends still moves)
    expect(f.play.eclipse).toBe(null);
    expect(f.play.eclipseK).toBe(0);
    expect(f.play.eclipseSolid.r).toBe(0);
    expect(f.group.getObjectByName('eclipse moon').visible).toBe(false);
    expect(f.play.update(0.05, 0, f.state.ship)).toBe(false);
  });

  it('sees an ordinary ship off to the next place, and Rick’s universe goes by portal', () => {
    const f = fakes();
    expect(f.play.start('escort', ship())).toBe(true);
    const [path, speed, side] = f.traffic.escort.mock.calls[0];
    expect(path).toHaveLength(3);
    expect(speed).toBeGreaterThan(0);
    expect(side).toBe(SIDES.starwars);
    expect(f.play.escort).toMatchObject({ run: f.run, t0: 10, sent: 0, hull: 1, side: SIDES.starwars });
    expect(typeof f.play.escort.to).toBe('string');
    expect(f.pieces.portals).not.toHaveBeenCalled();
    expect(emitted(f)).toEqual([{ type: 'event', id: 'escort' }]);
    expect(f.play.start('escort', ship())).toBe(false);
    const g = fakes({ side: SIDES.rickmorty });
    g.play.start('escort', ship());
    expect(g.pieces.portals).toHaveBeenCalledTimes(1);
    const h = fakes();
    h.traffic.escort.mockReturnValue(null);
    expect(h.play.start('escort', ship())).toBe(false);
    expect(h.play.escort).toBe(null);
    expect(fakes({ traffic: null }).play.start('escort', ship())).toBe(false);
  });

  it('sends the escort’s pirates when the plan says, wears its hull, and says how it ends', () => {
    const f = fakes();
    f.play.start('escort', ship());
    const e = f.play.escort;
    f.state.clock = 10 + e.plan.pirates[1].at;
    f.play.update(0.05, 0, f.state.ship);
    expect(f.hunters.pack).toHaveBeenCalledTimes(2);
    expect(f.hunters.pack).toHaveBeenCalledWith(SIDES.starwars.distress.pirates, f.state.ship, { prey: f.run.ship, size: 2, ace: false });
    expect(emitted(f).filter((x) => x.id === 'escortPirates')).toHaveLength(1);
    // (three pirates on it: its hull wears down, then it's lost)
    f.hunters.wire.mockReturnValue([0, 0, 0].map(() => [0, 0, 0, 0, 0]));
    f.play.update(10, 0, f.state.ship);
    expect(e.hull).toBeCloseTo(1 - 3 * 0.012 * 10);
    f.play.update(100, 0, f.state.ship);
    expect(f.run.kill).toHaveBeenCalled();
    expect(f.burn).toHaveBeenCalledWith([1, 2, 3], 1.4);
    expect(emitted(f).at(-1)).toEqual({ type: 'event', id: 'escortLost' });
    expect(f.play.escort).toBe(null);
    // (there: a deed, and the crew's thanks)
    const g = fakes();
    g.play.start('escort', ship());
    g.run.arrived = true;
    g.run.ship.removeFromParent();
    g.play.update(0.05, 0, g.state.ship);
    expect(g.deed).toHaveBeenCalledWith('rescued');
    expect(emitted(g).at(-1)).toEqual({ type: 'event', id: 'escorted' });
    expect(g.play.escort).toBe(null);
  });

  it('sends one bounty hunter, Vader standing in till Slave I is here', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const f = fakes();
    f.fleet.loaded.mockReturnValue(false);
    expect(f.play.start('bounty', ship())).toBe(true);
    expect(f.fleet.want).toHaveBeenCalledWith(['slave1']);
    expect(f.hunters.pack.mock.calls[0][0]).toBe('empire');
    expect(f.hunters.pack.mock.calls[0][2]).toEqual({ size: 1, ace: true, interdict: undefined });
    f.fleet.loaded.mockReturnValue(true);
    f.travelling = true;
    f.play.start('bounty', ship());
    expect(f.hunters.pack.mock.calls[1][0]).toBe('fett');
    expect(f.hunters.pack.mock.calls[1][2]).toEqual({ size: 1, ace: false, interdict: true });
    const none = { ...SIDES.starwars, factions: {} };
    expect(fakes({ side: none }).play.start('bounty', ship())).toBe(false);
  });

  it('knows nothing it doesn’t play', () => {
    const f = fakes();
    expect(f.play.start('wormhole', ship())).toBe(false);
    expect(f.play.running()).toEqual([]);
  });
});

describe('what’s going on', () => {
  it('registers a hunt and holds it while the hunters are on you, and says how many it has', () => {
    const f = fakes();
    const s = ship();
    expect(f.play.count).toBe(0);
    f.play.start('hunt', s);
    f.hunters.active = true;
    expect(f.play.running()).toEqual([{ id: 'hunt:1', kind: 'hunt', name: EVENT.name.hunt, at: [400, 0, 300], big: true, from: [400, 0, 300], t0: 10 }]);
    expect(f.play.count).toBe(1);
    f.play.update(0.05, 0, s);
    expect(f.play.running()).toHaveLength(1);
    f.hunters.active = false;
    f.play.update(0.05, 0, s);
    expect(f.play.running()).toEqual([]);
    expect(f.play.count).toBe(0);
  });

  it('registers nothing it couldn’t start', () => {
    const f = fakes();
    f.pieces.rift.mockReturnValue(false);
    f.play.start('rift', ship());
    expect(f.play.running()).toEqual([]);
  });

  it('lets each go when its own collaborator says it’s over', () => {
    const f = fakes({ side: SIDES.rickmorty, lit: { id: 'sun' } });
    const s = ship();
    f.hunters.count = 2;
    f.pieces.destroyerHere = true;
    f.meteors.count = 4;
    f.mines.count = 9;
    f.leviathans.busy = true;
    f.pieces.riftAt = new THREE.Vector3(5, 6, 7);
    f.remover = { phase: 'charging' };
    for (const id of ['distress', 'destroyer', 'meteors', 'minefield', 'leviathan', 'rift', 'remover', 'escort', 'eclipse']) expect(f.play.start(id, s), id).toBe(true);
    f.play.update(0.05, 0, s);
    expect(f.play.running().map((r) => r.kind)).toEqual(['distress', 'destroyer', 'meteors', 'minefield', 'leviathan', 'rift', 'remover', 'escort', 'eclipse']);
    expect(f.play.running().find((r) => r.kind === 'rift').at).toEqual([5, 6, 7]);
    const gone = [
      ['distress', () => (f.hunters.count = 0)],
      ['destroyer', () => (f.pieces.destroyerHere = false)],
      ['meteors', () => (f.meteors.count = 0)],
      ['minefield', () => (f.mines.count = 0)],
      ['leviathan', () => (f.leviathans.busy = false)],
      ['rift', () => (f.pieces.riftAt = null)],
      ['remover', () => (f.remover = null)],
      ['escort', () => f.play.dropEscort()],
      ['eclipse', () => f.play.dropEclipse()],
    ];
    for (const [kind, end] of gone) {
      expect(f.play.running().some((r) => r.kind === kind), kind).toBe(true);
      end();
      f.play.update(0.05, 0, s);
      expect(f.play.running().some((r) => r.kind === kind), kind).toBe(false);
    }
  });

  it('lets a sight go after the most it lasts, and anything after half as long again', () => {
    const f = fakes();
    const s = ship();
    f.play.start('convoy', s);
    f.play.start('hunt', s);
    f.hunters.active = true;
    f.state.clock = 10 + EVENTS.convoy.lasts[1];
    f.play.update(0.05, 0, s);
    expect(f.play.running().map((r) => r.kind)).toEqual(['convoy', 'hunt']);
    f.state.clock += 0.1;
    f.play.update(0.05, 0, s);
    expect(f.play.running().map((r) => r.kind)).toEqual(['hunt']);
    f.state.clock = 10 + EVENTS.hunt.lasts[1] * 1.5 + 0.1;
    f.play.update(0.05, 0, s);
    expect(f.play.running()).toEqual([]);
  });

  it('places the flare at its star and the supernova at its site', () => {
    const f = fakes();
    const s = ship({ x: 0, y: 0, z: 0 });
    f.play.start('flare', s);
    f.play.start('supernova', s);
    const [flare, nova] = f.play.running();
    expect(flare.at).toEqual(nearestStar(0, 0, 0).star.at);
    expect(nova.at).toBe(f.novae.explode.mock.calls[0][0]);
    expect(nova).toMatchObject({ id: 'supernova:2', name: EVENT.name.supernova, big: false, from: [0, 0, 0] });
  });

  it('keeps the frames coming and holds the director while the escort or the eclipse is on', () => {
    const f = fakes({ lit: { id: 'sun' } });
    const s = ship();
    expect(f.play.update(0.05, 0, s)).toBe(false);
    expect(f.play.busy).toBe(false);
    f.play.start('escort', s);
    expect(f.play.busy).toBe(true);
    expect(f.play.update(0.05, 0, s)).toBe(true);
    f.play.dropEscort();
    expect(f.play.busy).toBe(false);
    f.play.start('eclipse', s);
    expect(f.play.busy).toBe(true);
    expect(f.play.update(0.05, 0, null)).toBe(true);
    // (a hunt is the hunters' busy, not this one's)
    f.play.dropEclipse();
    f.play.start('hunt', s);
    expect(f.play.busy).toBe(false);
  });

  it('lets everything go at a clear, the queue left as it is', () => {
    const f = fakes({ lit: { id: 'sun' } });
    const s = ship();
    f.hunters.active = true;
    for (const id of ['escort', 'eclipse', 'hunt', 'comet']) f.play.start(id, s);
    f.play.clear();
    expect(f.play.escort).toBe(null);
    expect(f.play.eclipse).toBe(null);
    expect(f.group.getObjectByName('eclipse moon').visible).toBe(false);
    expect(f.play.running()).toEqual([]);
    expect(f.play.busy).toBe(false);
    expect(f.play.later).toHaveLength(1);
  });

  it('frees the eclipse’s moon when it’s done with', () => {
    const f = fakes({ lit: { id: 'sun' } });
    f.play.start('eclipse', ship());
    const moon = f.group.getObjectByName('eclipse moon');
    const geometry = vi.spyOn(moon.geometry, 'dispose');
    const material = vi.spyOn(moon.material, 'dispose');
    f.play.dispose();
    expect(geometry).toHaveBeenCalled();
    expect(material).toHaveBeenCalled();
    expect(() => fakes().play.dispose()).not.toThrow();
  });
});

describe('letting go of one', () => {
  it('drops the escort or the eclipse by its id, and anything else only from the list', () => {
    const f = fakes({ lit: { id: 'sun' } });
    const s = ship();
    f.hunters.active = true;
    for (const id of ['escort', 'eclipse', 'hunt']) f.play.start(id, s);
    const [escort, eclipse, hunt] = f.play.running();
    f.play.drop(escort.id);
    expect(f.play.escort).toBe(null);
    expect(f.play.eclipse).not.toBe(null);
    expect(f.play.running().map((r) => r.kind)).toEqual(['eclipse', 'hunt']);
    f.play.drop(eclipse.id);
    expect(f.play.eclipse).toBe(null);
    expect(f.play.eclipseK).toBe(0);
    expect(f.group.getObjectByName('eclipse moon').visible).toBe(false);
    f.play.drop(hunt.id);
    expect(f.play.running()).toEqual([]);
    expect(f.hunters.active).toBe(true); // (the hunters are the scene's to clear)
    expect(() => f.play.drop('nothing:9')).not.toThrow();
    expect(f.play.busy).toBe(false);
  });
});

// Out in the generated universe: the sector E:1,0, the zones round the ship
// there and the traffic its nearest system keeps, as the scene's events hand
// them to a player in `ctx`
describe('out there', () => {
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let sec = null;
  let sys = null; // a system of E:1,0 with a station and planets
  beforeAll(() => {
    sec = fullSector(UNIVERSE, 1, 0, 0);
    sys = sec.systems.find((x) => (x.planets?.length ?? 0) >= 2 && sec.stations.some((st) => st.system === x.id));
  }, 120000);
  const ctxAt = (p, o = {}) => {
    const core = o.core ?? false;
    const zones = core ? [] : zonesAround(new Map([[sec.id, sec]]), p, { t: 0, rowAt });
    const life = trafficHere({ zones, at: p, core, holder: null, crew: 'xwing', budget: BUDGET.high, t: 0 });
    return { side: SIDES.starwars, here: { system: systemAt(zones, p), holder: null, core }, zones, solids: [{ id: 'rock', at: [1, 2, 3], r: 4 }], force: true, rand: Math.random, budget: BUDGET.high, at: null, life, ...o };
  };
  const shipAt = (p, o = {}) => ship({ x: p[0], y: p[1], z: p[2], ...o });
  const edge = () => [sys.at[0] + sys.reach, sys.at[1], sys.at[2]];

  it('flares the star of the generated system you’re in, and nothing 30,000 from every star', () => {
    const f = fakes();
    const p = [sys.at[0] + sys.reach * 0.5, sys.at[1], sys.at[2]];
    expect(f.play.start('flare', shipAt(p), ctxAt(p))).toBe(true);
    expect(f.pieces.flare.mock.calls[0][0]).toMatchObject({ id: sys.id, at: sys.at, r: sys.star.size, color: sys.star.color });
    expect(f.play.running()[0].at).toEqual(sys.at);
    // (40,000 over the highest star of the sector, far from the map's own)
    const top = sec.systems.reduce((a, b) => (b.at[1] > a.at[1] ? b : a));
    const q = [top.at[0], top.at[1] + 40000, top.at[2]];
    expect(Math.min(...[...sec.systems, ...DEEP_STARS].map((x) => len(x.at, q)))).toBeGreaterThan(30000);
    const g = fakes();
    expect(g.play.start('flare', shipAt(q), ctxAt(q))).toBe(false);
    expect(g.pieces.flare).not.toHaveBeenCalled();
    expect(g.emit).not.toHaveBeenCalled();
    expect(g.play.later).toEqual([]);
  });

  it('crosses a moon over a generated sun that lights you, never over a neighbourhood’s glow', () => {
    const sun = { id: sys.id, at: sys.at, r: sys.star.size, colour: sys.star.color, strength: 1.4, reach: sys.reach * 3 };
    const f = fakes({ lit: { id: sys.id }, stars: [...LIGHTS, sun] });
    expect(f.play.start('eclipse', ship())).toBe(true);
    expect(f.play.eclipse.star).toBe(sun);
    const glow = LIGHTS.find((l) => l.glow);
    expect(glow).toBeTruthy();
    expect(fakes({ lit: { id: glow.id }, stars: [...LIGHTS, sun] }).play.start('eclipse', ship())).toBe(false);
  });

  it('blows a generated star 6,000 to 40,000 off when no site of the map’s is within 40,000', () => {
    const p = [sys.at[0] + sys.reach + 500, sys.at[1], sys.at[2]];
    expect(Math.min(...SUPERNOVA_SITES.map((a) => len(a, p)))).toBeGreaterThan(40000);
    const f = fakes();
    for (let i = 0; i < 6; i++) expect(f.play.start('supernova', shipAt(p), ctxAt(p))).toBe(true);
    const stars = sec.systems.map((x) => x.at);
    for (const [site] of f.novae.explode.mock.calls) {
      expect(stars).toContainEqual(site);
      expect(len(site, p)).toBeGreaterThanOrEqual(6000);
      expect(len(site, p)).toBeLessThanOrEqual(40000);
    }
    expect(f.play.running().map((r) => r.at)).toEqual(f.novae.explode.mock.calls.map(([site]) => site));
    // (at home, one of the map's two nearest sites, as ever)
    const g = fakes();
    const home = SUPERNOVA_SITES.map((at) => ({ at, d: Math.hypot(...at) })).filter((o) => o.d > 1100).sort((a, b) => a.d - b.d).slice(0, 2).map((o) => o.at);
    for (let i = 0; i < 4; i++) g.play.start('supernova', ship({ x: 0, y: 0, z: 0 }), ctxAt([0, 0, 0], { core: true }));
    for (const [site] of g.novae.explode.mock.calls) expect(home).toContain(site);
  });

  it('throws you through a rift to a system round you you haven’t seen, parked there; in the core, the map’s own way', () => {
    const p = [sys.at[0] + 100, sys.at[1], sys.at[2]];
    const ctx = ctxAt(p);
    const others = ctx.zones.filter((z) => z.what === 'system' && z.id !== sys.id).map((z) => z.id);
    expect(others.length).toBeGreaterThanOrEqual(2);
    const park = { x: 1, y: 2, z: 3, heading: 0.5 };
    const places = { park: vi.fn(() => park) };
    const f = fakes({ places });
    for (const id of others.slice(1)) f.state.saw.add(id); // (been to every one round but the first)
    const s = shipAt(p);
    expect(f.play.riftExit(s, ctx)).toEqual({ park, exit: others[0] });
    expect(places.park).toHaveBeenCalledWith(others[0], [s.x, s.z]);
    expect(f.state.saw.has(others[0])).toBe(true);
    // (been to them all: any of them, never the one you're in)
    for (let i = 0; i < 5; i++) expect(others).toContain(f.play.riftExit(s, ctx).exit);
    // (none of them has a park to give yet: the map's way)
    places.park.mockReturnValue(null);
    expect(f.play.riftExit(s, ctx)).toBeNull();
    places.park.mockReturnValue(park);
    expect(f.play.riftExit(ship({ x: 0, y: 0, z: 0 }), ctxAt([0, 0, 0], { core: true }))).toBeNull();
    expect(f.play.riftExit(s, null)).toBeNull();
    expect(fakes().play.riftExit(s, ctx)).toBeNull(); // (no places: nowhere to park)
  });

  it('sees the escort off to a port of the system round you, and sends none with no system near', () => {
    const p = edge();
    const ctx = ctxAt(p);
    expect(ctx.life.ports.length).toBeGreaterThan(0);
    const f = fakes();
    expect(f.play.start('escort', shipAt(p, { heading: Math.PI / 2 }), ctx)).toBe(true);
    expect(ctx.life.ports.map((x) => x.id)).toContain(f.play.escort.to);
    const g = fakes();
    expect(g.play.start('escort', shipAt(p), { ...ctx, life: null })).toBe(false);
    expect(g.traffic.escort).not.toHaveBeenCalled();
    expect(g.play.running()).toEqual([]);
  });

  it('sends the convoy between the system’s ports, clear of the frame’s solids, registered where its lead is', () => {
    const p = edge();
    const ctx = ctxAt(p);
    const f = fakes();
    f.traffic.convoyAt = vi.fn(() => [7, 8, 9]);
    const s = shipAt(p);
    expect(f.play.start('convoy', s, ctx)).toBe(true);
    expect(f.traffic.convoy).toHaveBeenCalledWith(s, SIDES.starwars, { ports: ctx.life.ports, solids: ctx.solids });
    expect(f.play.running()).toMatchObject([{ kind: 'convoy', at: [7, 8, 9], from: [s.x, s.y, s.z] }]);
    // (no way past at all: nothing, and nothing registered)
    const g = fakes();
    g.traffic.convoy.mockReturnValue(false);
    expect(g.play.start('convoy', s, ctx)).toBe(false);
    expect(g.play.running()).toEqual([]);
    // (no traffic at all, with reduced motion: nothing to fly, so nothing registered either)
    const h = fakes({ traffic: null });
    expect(h.play.start('convoy', s, ctx)).toBe(false);
    expect(h.play.start('convoy', s)).toBe(false);
    expect(h.play.running()).toEqual([]);
  });

  it('lays the meteors, the mines and the leviathans’ way clear of the frame’s solids, and sends the bounty as ever', () => {
    const p = edge();
    const ctx = ctxAt(p);
    const f = fakes();
    const s = shipAt(p);
    for (const id of ['meteors', 'minefield', 'leviathan', 'bounty']) expect(f.play.start(id, s, ctx), id).toBe(true);
    expect(f.meteors.storm).toHaveBeenCalledWith(s, ctx.rand, ctx.solids);
    expect(f.mines.lay).toHaveBeenCalledWith(s, ctx.rand, ctx.solids);
    expect(f.leviathans.pass).toHaveBeenCalledWith(s, SIDES.starwars, ctx.rand, ctx.solids);
    expect(f.hunters.pack).toHaveBeenCalledTimes(1);
  });
});
