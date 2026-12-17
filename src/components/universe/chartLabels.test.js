import { SOLAR_BODIES } from './solarSystem';
import { describe, expect, it } from 'vitest';
import { LEADS, SIDES, boxAt, placeLabels } from './chartLabels';
import { CHART_VIEWS, DESTINATIONS, chartAt, onChart } from './nav';
import { NEIGHBOURHOODS, NEIGHBOURHOOD_OF } from './neighbourhoods';

// a name's width, near enough the chart's 11 px type
const measure = (t) => t.length * 6.3 + 10;
const H = 18;
const box = (it, p) => ({ x0: it.x + p.dx, y0: it.y + p.dy, x1: it.x + p.dx + p.w, y1: it.y + p.dy + p.h });
const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const inside = (b, size) => [b.x0, b.x1].every((x) => [b.y0, b.y1].every((y) => Math.hypot(x - size / 2, y - size / 2) <= size / 2));

// the places on a chart as NavMap.jsx lays them out: worlds, then stations, then wonders
const RANK = { world: 0, station: 1, wonder: 2 };
function chartItems(viewId, size) {
  const view = CHART_VIEWS[viewId];
  return DESTINATIONS.filter((d) => d.kind !== 'system' && d.sector === view.sector && !(viewId === 'all' && d.kind === 'station'))
    .map((d) => {
      const [u, v] = chartAt(d.at[0], d.at[2], view);
      return { id: d.id, x: u * size, y: v * size, text: d.name, kind: d.kind };
    })
    .filter((it) => onChart([it.x / size, it.y / size]))
    .sort((a, b) => RANK[a.kind] - RANK[b.kind]);
}

describe('boxAt', () => {
  it('puts a name on its side of the dot, clear of it', () => {
    const [w, h, r, g] = [40, 18, 6, 3];
    for (const side of SIDES) {
      const [dx, dy] = boxAt(side, w, h, r, g);
      const b = { x0: dx, y0: dy, x1: dx + w, y1: dy + h };
      const near = Math.hypot(Math.max(b.x0, Math.min(0, b.x1)), Math.max(b.y0, Math.min(0, b.y1)));
      expect(near, side).toBeGreaterThanOrEqual(r - 1e-9);
    }
    expect(boxAt('right', w, h, r, g)).toEqual([9, -9]);
    expect(boxAt('left', w, h, r, g)).toEqual([-49, -9]);
  });
});

describe('placeLabels', () => {
  it('puts a name to the right of its dot when nothing’s in the way', () => {
    const p = placeLabels([{ id: 'a', x: 200, y: 200, text: 'Earth' }], { size: 400, measure, height: H }).get('a');
    expect(p).toMatchObject({ side: 'right', off: false });
  });

  it('turns a name near the circle’s edge inward, never clipped', () => {
    const p = placeLabels([{ id: 'a', x: 380, y: 200, text: 'The Caribbean' }], { size: 400, measure, height: H }).get('a');
    expect(p.side).toBe('left');
    expect(inside(box({ x: 380, y: 200 }, p), 400)).toBe(true);
  });

  it('moves the second of two names that would sit on each other', () => {
    const items = [
      { id: 'a', x: 200, y: 200, text: 'Dimension C-137' },
      { id: 'b', x: 204, y: 203, text: 'The Portal' },
    ];
    const at = placeLabels(items, { size: 400, measure, height: H });
    expect(at.get('a').off).toBe(false);
    expect(at.get('b').off).toBe(false);
    expect(overlaps(box(items[0], at.get('a')), box(items[1], at.get('b')))).toBe(false);
  });

  it('keeps every name off the chart’s own buttons', () => {
    const block = { x0: 150, y0: 190, x1: 400, y1: 210 };
    const p = placeLabels([{ id: 'a', x: 140, y: 200, text: 'Music room' }], { size: 400, measure, height: H, obstacles: [block] }).get('a');
    expect(p.off).toBe(false);
    expect(overlaps(box({ x: 140, y: 200 }, p), block)).toBe(false);
  });

  it('leaves a name off when no side is clear, with a spot inside the circle for its hover', () => {
    // a dot boxed in by neighbours on every side
    const ring = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, x: 200 + Math.cos((i / 12) * Math.PI * 2) * 14, y: 200 + Math.sin((i / 12) * Math.PI * 2) * 14, text: 'x' }));
    const at = placeLabels([...ring, { id: 'a', x: 200, y: 200, text: 'Boxed in' }], { size: 400, measure, height: H });
    const p = at.get('a');
    expect(p.off).toBe(true);
    expect(inside(box({ x: 200, y: 200 }, p), 400)).toBe(true);
  });

  it('never places a name filtered out, and its dot still pushes the others aside', () => {
    const items = [
      { id: 'a', x: 200, y: 200, text: 'Shown' },
      { id: 'b', x: 245, y: 200, text: 'Filtered', label: false },
    ];
    const at = placeLabels(items, { size: 400, measure, height: H });
    expect(at.get('b').off).toBe(true);
    expect(at.get('a').side).not.toBe('right'); // (right would cover b's dot)
  });

  for (const [view, size] of [['all', 760], ['all', 366], ['home', 760]]) {
    it(`on the ${view} chart at ${size} px: no two names meet, none covers a dot, none is clipped`, () => {
      const items = chartItems(view, size);
      const at = placeLabels(items, { size, measure, height: H });
      const shown = items.filter((it) => !at.get(it.id).off);
      const boxes = shown.map((it) => box(it, at.get(it.id)));
      for (let i = 0; i < boxes.length; i++) {
        expect(inside(boxes[i], size), shown[i].id).toBe(true);
        for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i], boxes[j]), `${shown[i].id} on ${shown[j].id}`).toBe(false);
        for (const o of items) if (o !== shown[i]) expect(Math.hypot(o.x - Math.max(boxes[i].x0, Math.min(o.x, boxes[i].x1)), o.y - Math.max(boxes[i].y0, Math.min(o.y, boxes[i].y1))) >= 6, `${shown[i].id} on ${o.id}’s dot`).toBe(true);
      }
    });
  }

  it('names every place round the Core on the universe chart at a desktop’s size, and some of every neighbourhood', () => {
    // (a neighbourhood's places bunch up that far out: the rest are named on
    // hover, and the chart zooms in on them, chart/)
    const items = chartItems('all', 760);
    const at = placeLabels(items, { size: 760, measure, height: H });
    const off = new Set(items.filter((it) => at.get(it.id).off).map((it) => it.id));
    // (every hand-made place is named; the Sun's own planets may give way and be named on hover: the chart is top-down,
    // and the ecliptic's tilt onto the map, 60.2° about its z, draws the outer ones in toward the Core's names)
    const solar = new Set(SOLAR_BODIES.map((b) => b.id));
    expect([...off].filter((id) => !NEIGHBOURHOOD_OF[id] && id !== 'rmportal' && !solar.has(id))).toEqual([]);
    for (const n of NEIGHBOURHOODS) expect([...Object.keys(n.members), ...Object.keys(n.landmarks)].some((id) => !off.has(id)), n.id).toBe(true);
  });
});

describe('a name set off on a leader', () => {
  const frame = { x0: 0, y0: 0, x1: 600, y1: 600 };
  // a place walled in: a dot at each side a name could stand on
  const ring = SIDES.map((side, i) => {
    const a = (i / SIDES.length) * Math.PI * 2;
    return { id: `wall${i}`, x: 300 + Math.cos(a) * 26, y: 300 + Math.sin(a) * 26, text: 'x', label: false };
  });
  const mid = { id: 'mid', x: 300, y: 300, text: 'The Middle' };
  const opts = { size: 600, measure, height: H, box: frame };
  it('is left off with no side free, unless it may be led', () => {
    expect(placeLabels([mid, ...ring], opts).get('mid').off).toBe(true);
    const led = placeLabels([{ ...mid, lead: true }, ...ring], opts).get('mid');
    expect(led).toMatchObject({ side: 'lead', off: false });
    // (its box is clear of every dot, and its leader runs from its own dot's edge out to it)
    const b = box(mid, led);
    for (const o of ring) expect(Math.hypot(o.x - Math.max(b.x0, Math.min(o.x, b.x1)), o.y - Math.max(b.y0, Math.min(o.y, b.y1))), o.id).toBeGreaterThanOrEqual(6);
    expect(Math.hypot(led.lead.x0, led.lead.y0)).toBeCloseTo(7, 6);
    expect(LEADS.map((d) => d + 6).some((d) => Math.abs(Math.hypot(led.lead.x1, led.lead.y1) - d) < 1e-6)).toBe(true);
  });
  it('takes a side beside its dot first, where one is free', () => {
    expect(placeLabels([{ ...mid, lead: true }], opts).get('mid')).toMatchObject({ side: 'right', off: false });
    expect(placeLabels([{ ...mid, lead: true }], opts).get('mid').lead).toBeUndefined();
  });
  it('goes the way out of the crowd, not into it', () => {
    // (a crowd to its left and all round its near sides: its name is led off to the right)
    const crowd = [...ring, ...[0, 1, 2, 3, 4].map((i) => ({ id: `c${i}`, x: 220 - i * 14, y: 260 + i * 20, text: 'x', label: false }))];
    const led = placeLabels([{ ...mid, lead: true }, ...crowd], opts).get('mid');
    expect(led.side).toBe('lead');
    expect(led.lead.x1).toBeGreaterThan(0);
  });
  it('lies over no name already down, crosses none with its leader, and stays on the frame', () => {
    const before = { id: 'before', x: 300, y: 240, text: 'A long name already down' };
    const out = placeLabels([before, { ...mid, lead: true }, ...ring], opts);
    const a = box(before, out.get('before'));
    const led = out.get('mid');
    expect(led.side).toBe('lead');
    expect(overlaps(a, box(mid, led))).toBe(false);
    for (const k of [0.25, 0.5, 0.75]) {
      const [x, y] = [mid.x + led.lead.x0 + (led.lead.x1 - led.lead.x0) * k, mid.y + led.lead.y0 + (led.lead.y1 - led.lead.y0) * k];
      expect(x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1).toBe(false);
    }
    const corner = { ...mid, x: 30, y: 30, lead: true };
    const walls = ring.map((o) => ({ ...o, x: o.x - 270, y: o.y - 270 }));
    const c = placeLabels([corner, ...walls], opts).get('mid');
    if (!c.off) {
      const b = box(corner, c);
      expect(b.x0 >= 0 && b.y0 >= 0 && b.x1 <= 600 && b.y1 <= 600).toBe(true);
    }
  });
  it('is left off when no distance tried has room', () => {
    expect(placeLabels([{ ...mid, lead: true }, ...ring], { ...opts, leads: [] }).get('mid').off).toBe(true);
  });
  it('stands a name off by its reach, where it stands for more than its dot, and keeps others out of its dot alone', () => {
    const wide = placeLabels([{ id: 'cap', x: 300, y: 300, text: 'A CAPTION', r: 0, reach: 80, sides: ['up'] }], opts).get('cap');
    expect(wide).toMatchObject({ side: 'up', off: false });
    expect(wide.dy + H).toBeLessThanOrEqual(-80);
    // (a name inside what it stands for is not kept out of it)
    const inner = placeLabels([{ id: 'cap', x: 300, y: 300, text: 'A CAPTION', r: 0, reach: 80, sides: ['up'] }, { id: 'in', x: 320, y: 290, text: 'Inside' }], opts).get('in');
    expect(inner.off).toBe(false);
  });
});

