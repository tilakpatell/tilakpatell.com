import { describe, expect, it } from 'vitest';
import { CHART_VIEWS, DESTINATIONS, destinationById } from '../nav';
import { MOONS } from '../universes';
import { ARRIVAL_VIEW, arrivalPark } from '../arrival/parks';
import { cover } from '../flight';
import { HOME_RADIUS, SECTORS, SUN } from '../layout';
import { levelOf } from './projection';
import { FAN, HAND_MARKS, fanMarks, OPEN, isLive, liveMarks, markById, navOpen, shipView, openView, presetOf, presetView, REGION_OF } from './marks';
import { STAGE } from './stage';
import { NEIGHBOURHOODS } from '../neighbourhoods';
import { CHART_WORDS, EVENT } from '../words';
import { chartRow, generatedMarks, mergeMarks } from './generated';
import { canonicalPlace } from '../places/ids';
import { groupOf } from './groups';

const places = DESTINATIONS.filter((d) => d.kind !== 'system');

describe('the chart’s marks', () => {
  it('has one for every place on the nav map but the galaxy’s systems, as nav.js has it', () => {
    for (const d of places) expect(markById(d.id), d.id).toMatchObject({ name: d.name, at: d.at, color: d.color, pickable: true });
    expect(HAND_MARKS.filter((m) => m.pickable)).toHaveLength(places.length);
  });
  it('knows the moons, the stations and the wonders’ shapes, and its own three', () => {
    for (const m of MOONS) expect(markById(m.id).kind).toBe('moon');
    expect(markById('experience')).toMatchObject({ kind: 'station', levels: ['system'] });
    expect(['veil', 'maw', 'ember', 'rmportal', 'aurelia'].map((id) => markById(id).shape)).toEqual(['cloud', 'hole', 'star', 'portal', 'dot']);
    // (a part of space's name is at every level: whether it's on the chart is its group's to say, groups.js)
    const every = ['system', 'neighbourhood', 'universe'];
    expect(markById('chart:home')).toMatchObject({ name: CHART_VIEWS.home.name, pickable: false, levels: every, sub: '6 stations', group: 'chart:core' });
    expect(markById('chart:curve')).toBeNull(); // (the Curve is a universe of its own, /curve)
    expect(markById('chart:core')).toMatchObject({ name: 'The Core', at: [0, 0, 0], group: null });
    expect(['experience', 'maw', 'marvel', 'citadel', 'rmportal'].map((id) => markById(id).group)).toEqual(['chart:home', 'chart:core', 'chart:heroes', null, 'chart:rift']);
    for (const m of MOONS) expect(markById(m.id).levels).toEqual(['system']);
    for (const id of ['citadel', 'curvesun', 'rmportal-back']) expect(markById(id).levels).toEqual(['system']);
    expect(markById('rmportal').levels).toContain('neighbourhood');
    expect(markById('home').kind).toBe('station');
  });
  it('makes the live marks from where(): pilots and far fights, level with the ship', () => {
    const now = { ship: { x: 0, y: 250, z: 0 }, pilots: [{ id: 'a1', name: 'Ace', x: 10, z: 20 }], farFights: [{ id: 'f1', x: 500, z: -500, label: 'Fighting near Ember' }, { id: 'bad', x: NaN, z: 0, label: 'x' }] };
    expect(liveMarks(now)).toEqual([
      expect.objectContaining({ id: 'pilot:a1', kind: 'pilot', name: '', at: [10, 250, 20], pickable: false }),
      expect.objectContaining({ id: 'fight:f1', kind: 'fight', name: 'Fighting near Ember', at: [500, 250, -500] }),
    ]);
    expect(liveMarks(null)).toEqual([]);
  });
  it('fans the galaxy’s systems round the gate’s dot close in, each its own star, where their trips still go to the gate', () => {
    const gate = DESTINATIONS.find((d) => d.id === 'starwars');
    const systems = DESTINATIONS.filter((d) => d.kind === 'system' && d.via === 'starwars');
    expect(fanMarks().map((m) => m.id)).toEqual(systems.map((d) => d.id));
    const keys = new Set();
    for (const m of fanMarks()) {
      expect(Math.hypot(m.at[0] - gate.at[0], m.at[2] - gate.at[2])).toBeCloseTo(gate.reach * FAN.ring, 6);
      expect(m.at[1]).toBe(gate.at[1]);
      expect(m).toMatchObject({ kind: 'system', shape: 'star', pickable: true, levels: ['system'], group: groupOf('starwars'), fan: 'starwars' });
      keys.add(m.at.map((v) => v.toFixed(3)).join());
    }
    expect(keys.size).toBe(fanMarks().length);
    // (where they're drawn only: a destination's own place is the gate's still; and not the mini-map's)
    for (const d of systems) expect(d.at).toEqual(gate.at);
    expect(HAND_MARKS.some((m) => m.id.startsWith('sys:'))).toBe(false);
  });
  it('lays the ring round the gate where it is now, as its world takes it round (worldsNow.js moves its place in place)', () => {
    const gate = DESTINATIONS.find((d) => d.id === 'starwars');
    const was = [...gate.at];
    const before = fanMarks()[0].at;
    try {
      gate.at[0] += 500;
      gate.at[2] -= 300;
      const after = fanMarks()[0].at;
      expect(after[0] - before[0]).toBeCloseTo(500, 6);
      expect(after[2] - before[2]).toBeCloseTo(-300, 6);
    } finally {
      gate.at.splice(0, 3, ...was);
    }
  });
  it('makes a live, unnamed mark of each hunter after you, close in only', () => {
    const marks = liveMarks({ ship: { x: 0, y: 0, z: 0 }, hunters: [{ id: 7, x: 30, y: 5, z: -40, faction: 'pirates' }, { id: 7, x: 1, y: 0, z: 1 }, { id: 9, x: NaN, z: 0 }] });
    expect(marks).toEqual([expect.objectContaining({ id: 'hunter:7', kind: 'hunter', name: '', at: [30, 5, -40], shape: 'hunter', pickable: false, levels: ['system', 'neighbourhood'] })]);
    expect(isLive(marks[0])).toBe(true);
  });
  it('names every neighbourhood, and zooms in on it when its name is picked', () => {
    for (const n of NEIGHBOURHOODS) {
      expect(markById(`chart:${n.id}`)).toMatchObject({ name: n.name, at: n.centre, pickable: false });
      expect(REGION_OF[`chart:${n.id}`]).toBe(n.id);
      expect(presetView(n.id, null)).toMatchObject({ focus: n.centre, follow: false });
      expect(levelOf(presetView(n.id, null).range)).toBe('neighbourhood');
    }
  });
  it('opens on the ship, or the universe without one, and says which part it’s looking at', () => {
    expect(openView(null)).toMatchObject({ focus: [0, 0, 0], range: CHART_VIEWS.all.r, follow: false });
    const [x, y, z] = markById('marvel').at;
    const open = openView({ x, y, z });
    expect(open).toMatchObject({ focus: [x, y, z], range: CHART_VIEWS.all.r, follow: true }); // (wide enough for every neighbourhood)
    expect(presetOf(open)).toBe('all');
    const home = presetView('home', { x: 5, y: 77, z: 5 });
    expect(home).toMatchObject({ focus: [0, 77, 0], range: CHART_VIEWS.home.r, follow: false });
    expect([presetOf(home), levelOf(home.range)]).toEqual(['home', 'system']);
  });
  it('opens at home on the Sun and provides one selectable Sun and a separate station view', () => {
    const home = { x: 1300, y: 300, z: 450 };
    const v = navOpen(home);
    expect(v).toEqual(presetView('solar', null));
    expect(presetOf(v)).toBe('solar');
    expect(v).toMatchObject({ focus: SUN.at, follow: false, range: CHART_VIEWS.solar.r });
    expect(markById('sun')).toMatchObject({ at: SUN.at, pickable: true, shape: 'sun' });
    expect(HAND_MARKS.filter((m) => m.shape === 'sun')).toHaveLength(1);
    expect(presetView('home', home)).toMatchObject({ focus: [0, 300, 0], range: CHART_VIEWS.home.r });
    expect(navOpen({ ...home, y: 1e6 })).toMatchObject({ follow: true });
    expect(navOpen({ ...home, x: 1e6 })).toMatchObject({ follow: true });
  });
  it('opens on the Sun from both ends of the arrival range on portrait tablets', () => {
    for (const [w, h] of [[768, 1024], [820, 1180]]) {
      const view = { w, h, rect: cover({ w, h, top: 56, sheet: 260 }) };
      for (const near of ARRIVAL_VIEW.near) {
        const { ship } = arrivalPark({ near, view });
        expect(presetOf(navOpen(ship))).toBe('solar');
        expect(shipView(ship).range).toBeLessThanOrEqual(OPEN.far);
      }
    }
  });
  it('centres the local view close in on the ship and widens it with distance to the nearest place', () => {
    const [x, y, z] = markById('home').at;
    const at = shipView({ x, y, z });
    // (at a station's middle, wide enough for its own reach: OPEN.near till the home stations grew to their true size,
    // 2026-12-17, a little over it now)
    expect(at).toMatchObject({ focus: [x, y, z], follow: true, lens: 'camera' });
    expect(at.range).toBeCloseTo(Math.max(OPEN.near, markById('home').reach * OPEN.room + OPEN.pad), 9);
    expect(levelOf(at.range)).toBe('system');
    // (out past the home system: wide enough for its nearest station to be on the stage, the ship still followed)
    const past = HOME_RADIUS + 520; // (1,200 till the home system grew with its stations, 2026-12-17)
    const out = shipView({ x: 0, y: 0, z: past });
    const gap = Math.min(...HAND_MARKS.filter((m) => m.pickable).map((m) => Math.hypot(m.at[0], m.at[2] - past) - (m.reach ?? 0)));
    expect(out.range).toBeGreaterThan(gap * 1.1); // (the nearest place inside the stage, not on its edge)
    expect(out.range).toBeLessThan(OPEN.far);
    expect(out.follow).toBe(true);
    // (beside a world: wide enough for the world's middle, so it's a globe on the stage and not a wall across it)
    const world = HAND_MARKS.find((m) => m.pickable && m.kind === 'world' && m.reach > 150);
    const beside = shipView({ x: world.at[0] + world.reach + 40, y: world.at[1], z: world.at[2] });
    expect(beside.range).toBeGreaterThan((world.reach + 40) * 1.1);
    expect(beside.range).toBeLessThan(OPEN.far);
    // (and never wider than OPEN.far, however far the nearest hand-made place is)
    expect(navOpen({ x: 9e6, y: 0, z: 9e6 }).range).toBe(OPEN.far);
    const o = SECTORS.rickmorty.origin;
    expect(navOpen({ x: o[0] + 900, y: 0, z: o[2] }).range).toBeLessThanOrEqual(OPEN.far);
  });
  it('opens home on the Sun before a ship is picked and keeps a wider view from a distant world', () => {
    expect(navOpen(null)).toEqual(presetView('solar', null));
    expect(navOpen(null, 'travel')).toEqual(navOpen(null));
    expect(STAGE.open).toBe(2.2);
    expect(navOpen(null, 'middleearth')).toMatchObject({ focus: [0, 0, 0], range: CHART_VIEWS.all.r * STAGE.open, follow: false });
  });
});

describe('what moves, in 3D', () => {
  const ship = { x: 0, y: 250, z: 0 };
  // (what moves, as liveMarks hands it: after it come the generated planets round the ship,
  // places/genMarks.test.js's, which stay put)
  const moving = (now) => liveMarks(now).filter((m) => m.kind !== 'world');
  const ALL = ['system', 'neighbourhood', 'universe'];
  it('stands pilots and far fights at their own heights, and shows pilots at every level', () => {
    const m = moving({ ship, pilots: [{ id: 'a', x: 10, y: 3000, z: 20 }, { id: 'b', x: 1, z: 2 }], farFights: [{ id: 'f', x: 5, y: -800, z: 5, label: 'Fighting near Okonkwo' }] });
    expect(m.map((x) => [x.id, x.at])).toEqual([['pilot:a', [10, 3000, 20]], ['pilot:b', [1, 250, 2]], ['fight:f', [5, -800, 5]]]);
    expect(m[0].levels).toEqual(ALL);
    expect(m[2].levels).toEqual(['system', 'neighbourhood']);
  });
  it('draws traffic close in and unnamed, and events going on by their names', () => {
    const m = moving({ ship, traffic: [{ id: 7, kind: 'freighter', x: 40, y: 260, z: -40 }], events: [{ id: 'flare:1', kind: 'flare', name: EVENT.name.flare, x: 900, y: 0, z: 0, big: true }, { id: 'distress:2', kind: 'distress', name: EVENT.name.distress, x: 1, y: 2, z: 3, big: false }] });
    expect(m.find((x) => x.id === 'traffic:7')).toMatchObject({ kind: 'traffic', shape: 'traffic', name: '', at: [40, 260, -40], priority: 10, color: '#9fd8ff', levels: ['system'], pickable: false });
    expect(m.find((x) => x.id === 'event:flare:1')).toMatchObject({ kind: 'event', shape: 'event', name: EVENT.name.flare, at: [900, 0, 0], color: '#ffb347', levels: ['system', 'neighbourhood'], pickable: false, priority: 48 });
    expect(m.find((x) => x.id === 'event:distress:2').priority).toBe(36);
    expect(moving({ ship, events: [{ id: 'x:1', x: 1, y: 0, z: 1, name: 7 }] })[0].name).toBe('');
  });
  it('names an event of every kind the director has', () => {
    const events = Object.entries(EVENT.name).map(([kind, name], i) => ({ id: `${kind}:${i}`, kind, name, x: i, y: 0, z: 0, big: false }));
    expect(moving({ ship, events }).map((m) => m.name)).toEqual(Object.values(EVENT.name));
  });
  it('marks the way back: a place travel takes you to, or a point that is only a mark', () => {
    expect(moving({ ship, cameFrom: { id: 'e:40,-3:w12', name: 'Wormhole', at: [4.8e6, 0, -3.6e5], key: 'E:40,-3' } })[0]).toMatchObject({ id: 'E:40,-3:w12', kind: 'came', shape: 'portal', name: CHART_WORDS.cameFrom, at: [4.8e6, 0, -3.6e5], priority: 75, color: '#9fd8ff', pickable: true, levels: ALL });
    expect(moving({ ship, cameFrom: { id: 'wormhole:3', name: 'A wormhole', at: [1, 2, 3], key: 'E:0,0' } })[0]).toMatchObject({ id: 'came:wormhole:3', pickable: false });
  });
  it('comes in the order pilots, far fights, traffic, events, the way back', () => {
    const m = moving({ ship, cameFrom: { id: 'wormhole:3', at: [1, 2, 3] }, events: [{ id: 'e:1', x: 1, y: 0, z: 1 }], traffic: [{ id: 1, x: 1, y: 0, z: 1 }], farFights: [{ id: 'f', x: 1, z: 1 }], pilots: [{ id: 'p', x: 1, z: 1 }] });
    expect(m.map((x) => x.kind)).toEqual(['pilot', 'fight', 'traffic', 'event', 'came']);
  });
  it('hands the nav map every live mark, named only where its chart lists one', () => {
    const now = { ship, cameFrom: { id: 'E:40,-3:w12', at: [1, 2, 3] }, events: [{ id: 'e:1', name: 'x', x: 1, y: 0, z: 1 }], traffic: [{ id: 1, x: 1, y: 0, z: 1 }], farFights: [{ id: 'f', x: 1, z: 1, label: 'Fighting near Ember' }], pilots: [{ id: 'p', x: 1, z: 1 }] };
    const m = moving(now);
    expect(m.map((x) => x.kind)).toEqual(['pilot', 'fight', 'traffic', 'event', 'came']);
    // (NavChart.jsx lists a far fight's, an event's and the way back's name; a pilot and a ship of the traffic have none)
    expect(m.filter((x) => x.name).map((x) => x.kind)).toEqual(['fight', 'event', 'came']);
  });
  // (NavChart.jsx hides a generated place under the core's marks only, never under what moves)
  it('tells every live mark, the way back too, from the core and the generated places', () => {
    const now = { ship, cameFrom: { id: 'E:40,-3:w12', at: [1, 2, 3] }, events: [{ id: 'e:1', name: 'x', x: 1, y: 0, z: 1 }], traffic: [{ id: 1, x: 1, y: 0, z: 1 }], farFights: [{ id: 'f', x: 1, z: 1 }], pilots: [{ id: 'p', x: 1, z: 1 }] };
    const point = moving({ ship, cameFrom: { id: 'wormhole:3', at: [1, 2, 3] } });
    expect([...moving(now), ...point].filter((m) => !isLive(m))).toEqual([]);
    const rows = ['system', 'station', 'planet', 'moon', 'thing'].map((place, i) => chartRow({ id: `E:1,0:${i}`, place, kind: place === 'system' ? 'star' : place, name: 'Okonkwo', type: 'x', at: [1, 2, 3], color: '#fff', reach: 80, cube: [1, 0, 0] }));
    expect([...HAND_MARKS, ...generatedMarks(rows)].filter(isLive)).toEqual([]);
    // (nor are the planets round the ship that liveMarks hands after what moves; and the Expanse's few names are areaMarks.js's: no mark here is a region's)
    const still = liveMarks({ ship, generated: [{ id: 'E:1,0:0:0', name: 'Ost', at: [1, 2, 3], color: '#88aa66', tags: [] }] });
    expect(still.map((m) => m.kind)).toEqual(['world']);
    expect(still.filter(isLive)).toEqual([]);
  });
  it('reads a where() from before any of this, or a broken one, as nothing new', () => {
    expect(moving({ ship, traffic: 'x', events: [null, { id: 'e', x: NaN, y: 0, z: 0 }], cameFrom: { id: 'x', at: [NaN, 0, 0] } })).toEqual([]);
    expect(moving({ ship: null, pilots: [{ id: 'c', x: 1, y: Infinity, z: 1 }] })[0].at).toEqual([1, 0, 1]);
    expect(moving({ ship, events: [{ id: 'e', x: 1, y: 'high', z: 1 }] })[0].at).toEqual([1, 250, 1]);
  });
  it('leaves out an entry with no id, a second with the same id, and a way back with no place in space', () => {
    const m = moving({ ship, pilots: [{ x: 1, z: 1 }, { id: 'p', x: 1, z: 1 }, { id: 'p', x: 2, z: 2 }], traffic: [{ id: null, x: 1, y: 0, z: 1 }, { id: 3, x: 1, y: 0, z: 1 }, { id: 3, x: 9, y: 0, z: 9 }], events: [{ id: 'e:1', x: 1, y: 0, z: 1 }, { id: 'e:1', x: 5, y: 0, z: 5 }] });
    expect(m.map((x) => [x.id, x.at[0]])).toEqual([['pilot:p', 1], ['traffic:3', 1], ['event:e:1', 1]]);
    for (const cameFrom of [{ at: [1, 2, 3] }, { id: 'wormhole:1', at: [1, 2] }, { id: 'wormhole:1' }, { id: 'wormhole:1', at: 'here' }]) expect(moving({ ship, cameFrom })).toEqual([]);
  });
  it('puts nothing on the chart you can’t go to: everything you can pick, travel takes', () => {
    const rows = [chartRow({ id: 'E:1,0:3', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [1, 2, 3], color: '#fff', reach: 80, cube: [1, 0, 0] })];
    const now = { ship, pilots: [{ id: 'p', x: 1, z: 1 }], farFights: [{ id: 'f', x: 2, z: 2 }], traffic: [{ id: 1, x: 3, y: 0, z: 3 }], events: [{ id: 'flare:1', name: 'x', x: 4, y: 0, z: 4 }], cameFrom: { id: 'E:40,-3:w12', at: [5, 0, 5] } };
    const marks = mergeMarks(HAND_MARKS, liveMarks({ ...now, generated: [{ id: 'E:1,0:3:0', name: 'Ost', at: [1, 2, 3], color: '#88aa66', tags: [] }] }), generatedMarks(rows)); // (the nav map's order, Task 10)
    for (const m of marks.filter((x) => x.pickable)) expect(Boolean(destinationById(m.id)) || canonicalPlace(m.id) === m.id, m.id).toBe(true);
    expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length);
  });
  // (cargo/richFields.js's rows, the scene's: a rich field scanned, with ore left)
  it('marks a rich field where() hands as a pickable wonder in an ore’s gold, its name as the scene made it', () => {
    const ore = [{ id: 'E:2,0,1:w12', name: 'Ost Belt · rich', type: 'Asteroid field', at: [1, 2, 3] }];
    const row = chartRow({ id: 'E:2,0,1:w12', place: 'thing', kind: 'wonder', name: 'Ost Belt', type: 'Asteroid field', at: [1, 2, 3], color: '#ffffff', reach: 40, cube: [2, 0, 1] });
    const marks = mergeMarks(HAND_MARKS, liveMarks({ ship, ore }), generatedMarks([row]));
    const ost = marks.filter((m) => m.id === 'E:2,0,1:w12');
    expect(ost).toHaveLength(1);
    expect(ost[0]).toMatchObject({ kind: 'wonder', name: 'Ost Belt · rich', type: 'Asteroid field', color: '#e8b04a', levels: ['system', 'neighbourhood'], pickable: true, generated: true, named: true });
    expect(ost.filter(isLive)).toEqual([]);
    for (const bad of [{ id: 'nowhere', at: [1, 2, 3] }, { id: 'E:2,0,1:w13', at: [1, NaN, 3] }, null]) expect(liveMarks({ ship, ore: [bad] })).toEqual([]);
    expect(liveMarks({ ship, ore: 'x' })).toEqual([]);
  });
  // (NavMap.jsx's order: where()'s planets before the scene's chart's, each in the generator's own spelling)
  it('makes a planet both where() and the scene’s chart have one mark, where()’s', () => {
    const id = 'E:2,0,1:0:0';
    const row = chartRow({ id: 'e:2,0,1:0:0', place: 'planet', kind: 'world', name: 'Ost', type: 'Rocky world', at: [1, 2, 3], color: '#ffffff', reach: 40, cube: [2, 1, 0] });
    const marks = mergeMarks(HAND_MARKS, liveMarks({ ship, generated: [{ id, name: 'Ost', at: [1, 2, 3], color: '#88aa66', tags: ['rare'] }] }), generatedMarks([row]));
    const ost = marks.filter((m) => m.id === id);
    expect(ost).toHaveLength(1);
    expect(ost[0]).toMatchObject({ kind: 'world', levels: ['system', 'neighbourhood'], color: '#88aa66', tags: ['rare'] });
  });
});
