import { describe, expect, it } from 'vitest';
import { CHART, FRAMES, createView, levelOf, unproject } from './projection';
import { fitRange, labelSize, miniView, placeMarks, placeShip, reveal, ringOn, sectorGrid } from './place';

const ALL = ['system', 'neighbourhood', 'universe'];
const M = (id, at, more = {}) => ({ id, kind: 'world', name: id.toUpperCase(), at, priority: 50, color: '#fff', levels: ALL, ...more });
const marks = [M('near', [2000, 0, 0]), M('station', [300, 0, 0], { kind: 'station', levels: ['system'] }), M('far', [900000, 0, 0]), M('high', [0, 3000, 4000])];
const view = createView({ range: 120000 });

describe('placing marks', () => {
  it('shows what the level shows and the range holds', () => {
    const ids = placeMarks(view, marks, FRAMES.nav).map((p) => p.id);
    expect(ids).toEqual(['near', 'high']);
  });
  it('keeps the picked place on, pinned to the rim and named', () => {
    const placed = placeMarks(view, marks, FRAMES.nav, { keep: ['far', 'station'] });
    const far = placed.find((p) => p.id === 'far');
    expect(far.edge).toBe(true);
    expect(far.side).not.toBeNull();
    expect(Math.hypot(far.x - 500, far.y - 500)).toBeLessThanOrEqual(470);
    expect(placed.some((p) => p.id === 'station')).toBe(true);
  });
  it('stands a place above the ship on a stem going up the frame', () => {
    const high = placeMarks(view, marks, FRAMES.nav).find((p) => p.id === 'high');
    expect(high.footY - high.y).toBeGreaterThan(0);
  });
  it('thins names by priority', () => {
    const pile = Array.from({ length: 8 }, (_, i) => M(`p${i}`, [5000 + i, 0, 0], { priority: i }));
    const placed = placeMarks(view, pile, FRAMES.nav);
    expect(placed.find((p) => p.id === 'p7').side).not.toBeNull();
    expect(placed.some((p) => p.side === null)).toBe(true);
  });
  // (a world or a station drawn its own size: its name stands off its rim, not off a dot at its middle)
  it('stands a name clear of a body drawn big, by the radius the chart gives', () => {
    const one = [M('big', [2000, 0, 0])];
    const [dot] = placeMarks(view, one, FRAMES.nav);
    const [body] = placeMarks(view, one, FRAMES.nav, { radius: () => 60 });
    expect(body.side).not.toBeNull();
    expect(Math.hypot(body.dx, body.dy)).toBeGreaterThan(Math.hypot(dot.dx, dot.dy) + 40);
  });
  it('points the ship’s nose the right way, turned with the chart, and keeps it on the frame', () => {
    expect(placeShip(view, { x: 0, y: 0, z: 0, heading: 0 }, FRAMES.nav).angle).toBeCloseTo(-90);
    expect(placeShip(view, { x: 0, y: 0, z: 0, heading: -Math.PI / 2 }, FRAMES.nav).angle).toBeCloseTo(0);
    expect(placeShip(createView({ range: 120000, yaw: Math.PI / 2 }), { x: 0, y: 0, z: 0, heading: 0 }, FRAMES.nav).angle).toBeCloseTo(0);
    const far = placeShip(view, { x: 1e12, y: 5e9, z: 0, heading: 1 }, FRAMES.nav);
    expect(far.edge).toBe(true);
    expect(Number.isFinite(far.angle)).toBe(true);
  });
  it('reveals a place: a station brings the system level and the focus to it', () => {
    const away = createView({ focus: [40000, 0, 0], range: 120000, follow: true });
    const shown = reveal(away, marks[1]);
    expect(levelOf(shown.range)).toBe('system');
    expect(shown).toMatchObject({ focus: [300, 0, 0], follow: false });
    expect(reveal(away, M('n', [41000, 0, 0]))).toBe(away);
    expect(reveal({ ...away, solar: true }, marks[1]).solar).toBe(false);
  });
  it('fits the mini-map’s range round what it shows, at its old tilt', () => {
    expect(fitRange([0, 0, 0], marks.slice(0, 2))).toBeCloseTo(2100);
    expect(miniView(marks.slice(0, 2))).toMatchObject({ focus: [0, 0, 0], pitch: CHART.miniPitch, follow: false });
  });
  it('outlines the sectors round the focus, and rings a centre', () => {
    const grid = sectorGrid(createView({ range: 400000 }), 1);
    expect(grid).toHaveLength(9);
    expect(grid.map((g) => g.key)).toEqual(expect.arrayContaining(['E:0,0', 'E:1,-1', 'E:-1,1']));
    const corner = Math.max(...grid.find((g) => g.key === 'E:0,0').points.map(([u, v]) => Math.hypot(u, v)));
    expect(corner).toBeCloseTo(((60000 * Math.SQRT2) / 400000) ** 0.375, 9);
    for (const [u, v] of ringOn(createView({ range: 100000 }), [0, 0, 0], 5000)) expect(Math.hypot(u, v)).toBeCloseTo(0.05 ** 0.375, 9);
  });
  it('never takes a place off for its height: a station far below the ship stays on the home system’s chart, on its stem', () => {
    const v = createView({ focus: [0, 2000, 0], range: 600 });
    const st = placeMarks(v, [M('station', [300, 0, 0], { kind: 'station', levels: ['system'] })], FRAMES.nav)[0];
    expect(st).toBeDefined();
    expect(Math.hypot(st.x - 500, st.y - 500)).toBeLessThanOrEqual(470);
    expect(st.y).toBeGreaterThan(st.footY);
  });
  // (the nav map's ship has a ring 30 px out from its middle, and its hull reaches further at the system
  // level: a name keeps clear of as much of it as the chart says, 14 px each way where it says nothing)
  it('keeps a name clear of the ship by the box the chart gives it', () => {
    const v = createView({ range: 5000 });
    const at = (x, y) => unproject(v, [(x - 500) / 470, (y - 500) / 470]);
    const side = (avoid) => placeMarks(v, [M('beside', at(520, 526), { levels: ['system'] })], FRAMES.nav, { avoid }).find((p) => p.id === 'beside').side;
    expect(side([{ x: 500, y: 500 }])).toBe('right'); // (14 px each way: clear of the name's right)
    expect(side([{ x: 500, y: 500, r: 30 }])).not.toBe('right');
    expect(side([{ x: 500, y: 500, r: 30 }])).not.toBeNull();
  });
});

// (the map point the nav frame draws at those pixels, and two boxes overlapping)
const drawnAt = (x, y) => unproject(view, [(x - 500) / 470, (y - 500) / 470]);
const meet = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('marks that give way to the rest', () => {
  const yields = (m) => m.generated === true;
  // three generated marks round a place, on the boxes of its first three sides (right, left, upright)
  const round = (x, y, i) => [[x + 70, y], [x - 70, y], [x + 30, y - 20]].map(([u, v], k) => M(`g${i}${k}`, drawnAt(u, v), { name: `G${i}${k}`, priority: -10, generated: true }));
  const rest = [M('a', drawnAt(600, 500), { name: 'Alderaan Station' }), M('b', drawnAt(400, 420), { name: 'Bespin Cloud City', priority: 40 })];
  const crowd = [...round(600, 500, 0), ...round(400, 420, 1)];
  const sides = (placed) => placed.filter((p) => !yields(p.mark)).map((p) => [p.id, p.side]);
  it('names the rest side for side as if the yielding marks weren’t there', () => {
    const alone = sides(placeMarks(view, rest, FRAMES.nav));
    expect(alone.every(([, side]) => side !== null)).toBe(true);
    expect(sides(placeMarks(view, [...rest, ...crowd], FRAMES.nav))).not.toEqual(alone); // (in one pass the crowd's dots take a side the rest had)
    expect(sides(placeMarks(view, [...rest, ...crowd], FRAMES.nav, { yields }))).toEqual(alone);
  });
  it('puts the yielding names clear of the rest’s, and marks a yielding dot under one of theirs', () => {
    const both = placeMarks(view, [...rest, ...crowd], FRAMES.nav, { yields });
    expect(both.some((p) => yields(p.mark) && p.under)).toBe(true);
    expect(both.filter((p) => !yields(p.mark)).every((p) => p.under === false)).toBe(true);
    const h = labelSize('', 11)[1];
    const box = (p) => ({ x0: p.x + p.dx, y0: p.y + p.dy, x1: p.x + p.dx + labelSize(p.mark.name, 11)[0], y1: p.y + p.dy + h });
    const named = both.filter((p) => p.side);
    for (const g of named.filter((p) => yields(p.mark))) for (const r of named.filter((p) => !yields(p.mark))) expect(meet(box(g), box(r)), `${g.id} ${r.id}`).toBe(false);
  });
  it('never lets the pick give way, and is as it was without it', () => {
    const picked = placeMarks(view, [...rest, ...crowd], FRAMES.nav, { yields, keep: ['g00'] }).find((p) => p.id === 'g00');
    expect(picked.under).toBe(false);
    expect(picked.side).not.toBeNull();
    expect(placeMarks(view, marks, FRAMES.nav).every((p) => p.under === false)).toBe(true);
  });
  // (an li under the rest is hidden till a hover from the list: a name laid out for it would take room unseen)
  it('lays out no name for a yielding mark under the rest’s, but keeps it a side for a hover', () => {
    const hidden = M('gu', drawnAt(600, 500), { name: 'Under', priority: 0, generated: true });
    const seen = M('gv', drawnAt(520, 500), { name: 'Vis', priority: -10, generated: true });
    const placed = placeMarks(view, [rest[0], hidden, seen], FRAMES.nav, { yields });
    const [u, v] = ['gu', 'gv'].map((id) => placed.find((p) => p.id === id));
    expect([u.under, u.side, v.under, v.side]).toEqual([true, null, false, 'right']);
    expect(u.dx).not.toBe(0);
  });
  // (what moves, a ship of the traffic or a fight, is no place: the nav map hides a yielding one under the
  // core's dots and the rest's names only, and its name still keeps off every dot and the rest's names)
  it('puts a yielding mark under only the dots of the rest `over` names, and keeps its name off the others', () => {
    const ship = M('t', drawnAt(600, 500), { kind: 'traffic', name: '', priority: 10 });
    const fight = M('f', drawnAt(560, 470), { kind: 'fight', name: 'Fighting near Kestrel', priority: 35 });
    const dock = M('gd', drawnAt(603, 500), { name: 'Kestrel', priority: -10, generated: true });
    const over = (m) => !['traffic', 'fight'].includes(m.kind);
    const find = (list, id, more) => placeMarks(view, list, FRAMES.nav, { yields, ...more }).find((p) => p.id === id);
    expect(find([ship, fight, dock], 'gd', {}).under).toBe(true); // (without it, under every one of the rest)
    const all = placeMarks(view, [ship, fight, dock], FRAMES.nav, { yields, over });
    const [t, f, d] = ['t', 'f', 'gd'].map((id) => all.find((p) => p.id === id));
    expect([d.under, d.side === null]).toEqual([false, false]);
    const h = labelSize('', 11)[1];
    const box = (p) => ({ x0: p.x + p.dx, y0: p.y + p.dy, x1: p.x + p.dx + labelSize(p.mark.name, 11)[0], y1: p.y + p.dy + h });
    expect(meet(box(d), { x0: t.x - 8, y0: t.y - 8, x1: t.x + 8, y1: t.y + 8 })).toBe(false);
    expect(f.side).not.toBeNull();
    expect(meet(box(d), box(f))).toBe(false);
    expect(find([rest[0], ship, M('gu', drawnAt(600, 500), { name: 'Under', generated: true })], 'gu', { over }).under).toBe(true); // (and under the core, as before)
  });
  // (a live mark's name is read like any other: a generated dot on a far fight's name is under it, as on the
  // core's; only the dots of what moves are left to `over`, so a convoy docking or a pilot passing hides none)
  it('puts a yielding dot under a live mark’s name, and never on the dot of what moves with no name', () => {
    const over = (m) => !['traffic', 'pilot', 'fight'].includes(m.kind);
    const fight = M('f', drawnAt(560, 470), { kind: 'fight', name: 'Fighting near Nianu', priority: 35 });
    const f = placeMarks(view, [fight], FRAMES.nav, { yields, over })[0];
    expect(f.side).not.toBeNull();
    const [w, h] = [labelSize(fight.name, 11)[0], labelSize('', 11)[1]];
    const onName = M('gn', drawnAt(f.x + f.dx + w / 2, f.y + f.dy + h / 2), { name: 'Nianu', priority: -10, generated: true });
    const placed = placeMarks(view, [fight, onName], FRAMES.nav, { yields, over });
    expect(placed.find((p) => p.id === 'f').side).toBe(f.side);
    expect(placed.find((p) => p.id === 'gn')).toMatchObject({ under: true, side: null });
    for (const kind of ['traffic', 'pilot']) {
      const ship = M('s', drawnAt(600, 500), { kind, name: '', priority: 10 });
      const g = placeMarks(view, [ship, M('gs', drawnAt(603, 500), { name: 'Kestrel', priority: -10, generated: true })], FRAMES.nav, { yields, over }).find((p) => p.id === 'gs');
      expect([g.under, g.side === null], kind).toEqual([false, false]);
    }
  });
  // (the nav map thins names: one it leaves unnamed is no name to hide a yielding dot under, and keeps no
  // name off its light; its light is still drawn, so a yielding dot on it is under it)
  it('names no quiet mark, hides nothing under its name, and a yielding dot on its light is under it', () => {
    const a = rest[0];
    const onName = M('gn', drawnAt(600 + 9 + labelSize(a.name, 11)[0] - 10, 500), { name: 'Nianu', priority: -10, generated: true });
    const onDot = M('gd', drawnAt(602, 500), { name: 'Kestrel', priority: -10, generated: true });
    const near = M('n', drawnAt(560, 500), { name: 'Neighbour', priority: 1 });
    const find = (list, id, more) => placeMarks(view, list, FRAMES.nav, { yields, ...more }).find((p) => p.id === id);
    expect(find([a, onName], 'gn').under).toBe(true);
    expect(find([a, onName], 'a', { quiet: ['a'] }).side).toBeNull();
    expect(find([a, onName], 'gn', { quiet: new Set(['a']) })).toMatchObject({ under: false, side: 'right' });
    expect(find([a, onDot], 'gd', { quiet: ['a'] }).under).toBe(true);
    expect(find([near, a], 'n').side).not.toBe('right'); // (a's dot is in the way)
    expect(find([near, a], 'n', { quiet: ['a'] }).side).toBe('right');
  });
  // (`cover` says whose names hide a yielding dot, as `over` says whose dots do: a name it leaves out hides
  // none, and the yielding name still keeps clear of it)
  it('puts a yielding dot under only the names `cover` allows', () => {
    const a = rest[0];
    const onName = M('gn', drawnAt(600 + 9 + labelSize(a.name, 11)[0] - 30, 510), { name: 'Nianu', priority: -10, generated: true });
    expect(placeMarks(view, [a, onName], FRAMES.nav, { yields }).find((q) => q.id === 'gn').under).toBe(true);
    const placed = placeMarks(view, [a, onName], FRAMES.nav, { yields, cover: (m) => m.id !== 'a' });
    const [p, g] = ['a', 'gn'].map((id) => placed.find((q) => q.id === id));
    expect([p.side, g.under]).toEqual(['right', false]);
    expect(g.side).not.toBeNull();
    const h = labelSize('', 11)[1];
    const box = (q) => ({ x0: q.x + q.dx, y0: q.y + q.dy, x1: q.x + q.dx + labelSize(q.mark.name, 11)[0], y1: q.y + q.dy + h });
    expect(meet(box(g), box(p))).toBe(false);
  });
  it('draws a pinned mark past the range at the rim, named at its own priority, never over the pick', () => {
    const way = M('way', [5e6, 0, 0], { priority: 75 });
    expect(placeMarks(view, [way], FRAMES.nav)).toEqual([]);
    const [far] = placeMarks(view, [way], FRAMES.nav, { pin: ['way'] });
    expect(far.edge).toBe(true);
    expect(Math.hypot(far.x - 500, far.y - 500)).toBeLessThanOrEqual(470);
    const both = placeMarks(view, [way, M('pick', [5e6, 0, 200], { priority: 10 })], FRAMES.nav, { pin: ['way'], keep: ['pick'] });
    expect(both.find((p) => p.id === 'pick').side).not.toBeNull();
  });
});

// (the names by groups: docs/decisions/2026-12-05-the-nav-map-names-by-groups.md)
describe('placing names by their class', () => {
  const frame = { w: 1000, h: 800, cx: 500, cy: 450, r: 400, shape: 'box', pad: 16, box: { x0: 0, y0: 0, x1: 1000, y1: 800 } };
  const near = createView({ range: 4000 });
  const measure = (t) => t.length * 7 + 10;
  const one = [M('one', [0, 0, 0])];
  const box = (p, w) => ({ x0: p.x + p.dx, x1: p.x + p.dx + w });
  it('sets a name as wide as `width` says, not as its letters measure', () => {
    const left = { sides: ['left'], measure, height: 18 };
    const narrow = placeMarks(near, one, frame, left)[0];
    const wide = placeMarks(near, one, frame, { ...left, width: () => 200 })[0];
    expect(narrow.dx).toBeCloseTo(-(measure('ONE') + 9), 0);
    expect(wide.dx).toBeLessThan(-200);
    expect(box(wide, 200).x1).toBeLessThanOrEqual(wide.x);
  });
  it('tries the side a name had last first, so it stays where it was', () => {
    expect(placeMarks(near, one, frame, { measure, height: 18 })[0].side).toBe('right');
    expect(placeMarks(near, one, frame, { measure, height: 18, prefer: new Map([['one', 'down']]) })[0].side).toBe('down');
    // (a side that isn't one of the chart's is no preference: a name that was on a leader finds its own way)
    expect(placeMarks(near, one, frame, { measure, height: 18, prefer: new Map([['one', 'lead']]) })[0].side).toBe('right');
  });
  it('keeps a name to its own sides, where it has them: a caption over or under', () => {
    const p = placeMarks(near, one, frame, { measure, height: 18, sidesFor: () => ['up', 'down'], prefer: new Map([['one', 'left']]) })[0];
    expect(p.side).toBe('up');
  });
  it('stands a name off by its reach, and keeps the names inside it', () => {
    const marks = [M('cap', [0, 0, 0], { priority: 90 }), M('in', [300, 0, 0])];
    const placed = placeMarks(near, marks, frame, { measure, height: 18, sidesFor: (m) => (m.id === 'cap' ? ['up'] : null), radius: (p) => (p.id === 'cap' ? 0 : 6), reach: (p) => (p.id === 'cap' ? 120 : null) });
    const cap = placed.find((p) => p.id === 'cap');
    expect(cap.dy + 18).toBeLessThanOrEqual(-120);
    expect(placed.find((p) => p.id === 'in').side).not.toBeNull();
  });
  it('sets a name with no side free off on a leader, where it may be, and says so', () => {
    // (a chart whose names stand to the right, and a place with another's light there)
    const marks = [M('mid', [0, 0, 0], { priority: 90, name: 'The Middle Of It' }), M('wall', [100, 0, 0], { priority: 10, name: '' })];
    const off = placeMarks(near, marks, frame, { measure, height: 18, sides: ['right'] }).find((p) => p.id === 'mid');
    expect(off).toMatchObject({ side: null, lead: null });
    const led = placeMarks(near, marks, frame, { measure, height: 18, sides: ['right'], lead: (m) => m.id === 'mid' }).find((p) => p.id === 'mid');
    expect(led.side).toBe('lead');
    expect(Math.hypot(led.lead.x1, led.lead.y1)).toBeGreaterThan(Math.hypot(led.lead.x0, led.lead.y0));
  });
});

