import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NavChart from './NavChart';
import { CHART, FRAMES, createView, levelOf, project, toFrame, unproject, zoomBy } from './projection';
import { ZOOM_STEP } from './input';
import { HAND_MARKS, liveMarks, markById, openView } from './marks';
import { placeMarks } from './place';
import { chartRow, generatedMarks, mergeMarks } from './generated';
import { spawn } from '../ship';

const view = createView({ range: 120000 });
const li = (html, id) => html.match(new RegExp(`<li[^>]*data-id="${id}"[^>]*>`))?.[0] ?? '';
const at = (html, id) => {
  const m = /left:([-\d.e]+)%;top:([-\d.e]+)%/.exec(li(html, id));
  return m && [Number(m[1]), Number(m[2])];
};
const tags = (html, cls) => html.match(new RegExp(`<[a-z]+[^>]*class="${cls}"[^>]*>`, 'g')) ?? [];
const draw = (props) => renderToStaticMarkup(<NavChart view={view} marks={HAND_MARKS} {...props} />);

describe('the nav map’s chart', () => {
  it('puts each place where the projection says', () => {
    // (wide enough for the neighbourhoods, out in the Expanse: neighbourhoods.js)
    const wide = createView({ range: 500000 });
    const html = draw({ view: wide });
    for (const id of ['marvel', 'aurelia', 'veil']) {
      const p = project(wide, markById(id).at);
      const { x, y } = toFrame(FRAMES.nav, [p.u, p.v]);
      expect(at(html, id)[0]).toBeCloseTo((x / 1000) * 100, 6);
      expect(at(html, id)[1]).toBeCloseTo((y / 1000) * 100, 6);
    }
  });
  it('always draws the ship: in the middle, or pinned to the rim when it is far', () => {
    expect(tags(draw({ ship: { x: 0, y: 0, z: 0, heading: 0 } }), 'navmap-ship')[0]).toContain('translate(500 500)');
    expect(tags(draw({ ship: { x: 9e6, y: 2e5, z: 0, heading: 0 } }), 'navmap-ship')[0]).toContain('data-edge');
  });
  it('draws no ship and no readout with no ship', () => {
    const html = draw({ ship: null, readout: null });
    expect(html).not.toContain('navmap-ship');
    expect(html).not.toContain('navmap-readout');
  });
  it('stands places on stems up and down', () => {
    const marks = [{ id: 'up', kind: 'world', name: 'Up', at: [3000, 2500, 0], priority: 1, color: '#fff', levels: ['neighbourhood'], pickable: true }, { id: 'down', kind: 'world', name: 'Down', at: [-3000, -2500, 0], priority: 1, color: '#fff', levels: ['neighbourhood'], pickable: true }];
    const stems = tags(renderToStaticMarkup(<NavChart view={view} marks={marks} />), 'navmap-stem');
    expect(stems.some((t) => t.includes('data-dir="up"'))).toBe(true);
    expect(stems.some((t) => t.includes('data-dir="down"'))).toBe(true);
  });
  it('hides colliding names but never the picked one’s, and shows the readout', () => {
    const pile = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, kind: 'world', name: `Place ${i}`, at: [5000 + i, 0, 0], priority: 10 - i, color: '#fff', levels: ['neighbourhood'], pickable: true }));
    const html = renderToStaticMarkup(<NavChart view={view} marks={pile} pick="p5" readout="Sector 2, 0, 0 · 3,800 ship-lengths above the disc" />);
    expect(li(html, 'p5')).not.toContain('data-quiet');
    expect(pile.some((m) => li(html, m.id).includes('data-quiet'))).toBe(true);
    expect(html).toContain('Sector 2, 0, 0 · 3,800 ship-lengths above the disc');
  });
});

// (lane 4b's where() sends the events going on and the way back: the chart
// draws them, so the nav map hands it every live mark, and no name it lays
// out goes unshown)
describe('the live marks the nav map hands it', () => {
  const ship = { x: 0, y: 0, z: 0, heading: 0 };
  const potter = createView({ focus: [...markById('potter').at], range: 120000, follow: false });
  const [px, , pz] = markById('potter').at;
  const now = {
    ship,
    pilots: [{ id: 'a', x: px + 3000, y: 400, z: pz - 2000 }],
    farFights: [{ id: 'f1', x: px - 9000, y: -300, z: pz + 6000, label: 'Fighting near Potter' }],
    traffic: [{ id: 1, kind: 'freighter', x: px + 500, y: 0, z: pz + 500 }],
    events: [{ id: 'flare:1', kind: 'flare', name: 'Solar flare', x: -275188, y: 100, z: 125812, big: true }],
    cameFrom: { id: 'e:40,-3:w12', name: 'Wormhole', at: [-276000, 0, 127000], key: 'E:40,-3' },
  };
  const point = liveMarks({ ship, cameFrom: { id: 'wormhole:3', at: [px + 8000, 0, pz - 8000] } });
  it('lists every name it lays out: the core’s, a far fight, an event going on and both ways back', () => {
    const marks = [...HAND_MARKS, ...liveMarks(now), ...point];
    const html = draw({ view: potter, marks });
    const pin = marks.filter((m) => m.kind === 'came').map((m) => m.id);
    const placed = placeMarks(potter, marks, FRAMES.nav, { keep: ['chart:home'], pin });
    const named = placed.filter((p) => p.mark.name);
    expect(named.map((p) => p.mark.kind)).toEqual(expect.arrayContaining(['fight', 'event', 'came']));
    for (const p of named) expect(li(html, p.id), p.id).not.toBe('');
    expect(placed.filter((p) => !p.mark.name).map((p) => p.mark.kind)).toEqual(expect.arrayContaining(['pilot']));
  });
});

describe('what moves, drawn, and the core over the generated places', () => {
  const ship = { x: 0, y: 0, z: 0 };
  const close = createView({ range: 5000 });
  const RIM = 47 * 0.97; // (toFrame pins a mark at 0.97 of the circle's 470 of 1000: 45.59 % from the middle)
  it('draws traffic as dots close in, with no name and no button', () => {
    const marks = liveMarks({ ship, traffic: [{ id: 1, kind: 'freighter', x: 300, y: 0, z: 0 }] });
    expect(tags(renderToStaticMarkup(<NavChart view={close} marks={marks} />), 'navmap-traffic')).toHaveLength(1);
    expect(renderToStaticMarkup(<NavChart view={close} marks={marks} />)).not.toContain('data-id="traffic:1"');
    expect(tags(renderToStaticMarkup(<NavChart view={view} marks={marks} />), 'navmap-traffic')).toHaveLength(0);
  });
  it('names an event going on, but it is no place to pick', () => {
    const html = renderToStaticMarkup(<NavChart view={view} marks={liveMarks({ ship, events: [{ id: 'flare:1', kind: 'flare', name: 'Solar flare', x: 3000, y: 0, z: 0, big: true }] })} />);
    expect(li(html, 'event:flare:1')).toContain('data-kind="event"');
    expect(html).toMatch(/data-id="event:flare:1"[^>]*><span class="navmap-place navmap-eventname"><span class="navmap-name"[^>]*>Solar flare/);
    expect(tags(html, 'navmap-event')).toHaveLength(1);
  });
  it('makes the way back a button when it is a place, and only a mark when it isn’t', () => {
    const place = renderToStaticMarkup(<NavChart view={view} marks={liveMarks({ ship, cameFrom: { id: 'E:1,0:w12', at: [9000, 0, 0] } })} />);
    expect(place).toMatch(/data-id="E:1,0:w12"[^>]*><button type="button" class="navmap-place"/);
    const point = renderToStaticMarkup(<NavChart view={view} marks={liveMarks({ ship, cameFrom: { id: 'wormhole:3', at: [9000, 0, 0] } })} />);
    expect(point).toMatch(/data-id="came:wormhole:3"[^>]*><span class="navmap-place navmap-eventname"/);
  });
  // (a wormhole throws you 30 to 80 sectors: past the chart's widest range)
  it('pins the way back to the rim after a throw, and the pick keeps its name beside it', () => {
    for (const range of [CHART.range.open, CHART.range.max]) {
      const html = renderToStaticMarkup(<NavChart view={createView({ range })} marks={[...HAND_MARKS, ...liveMarks({ ship, cameFrom: { id: 'E:40,-3:w12', at: [5e6, 0, -3.6e5] } })]} pick="marvel" />);
      const [x, y] = at(html, 'E:40,-3:w12');
      expect(Math.hypot(x - 50, y - 50), String(range)).toBeCloseTo(RIM, 0);
      expect(li(html, 'marvel')).toContain('data-pick');
      expect(li(html, 'marvel')).not.toContain('data-quiet');
    }
  });
  // (done item 7: past the widest range, the nearest places you know are pinned to the rim, as the way back is)
  it('pins a place you know past the widest range to the rim, and the pick keeps its name', () => {
    const known = chartRow({ id: 'E:40,-3:0', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [4.8e6, 0, -3.6e5], color: '#ffd27a', reach: 80, cube: [40, 0, -3] }, { how: 'visited' });
    const wide = createView({ range: CHART.range.max });
    expect(renderToStaticMarkup(<NavChart view={wide} marks={generatedMarks([known])} />)).not.toContain('data-id="E:40,-3:0"');
    const html = renderToStaticMarkup(<NavChart view={wide} marks={[...HAND_MARKS, ...generatedMarks([known], { pinned: true })]} pick="marvel" />);
    const [x, y] = at(html, 'E:40,-3:0');
    expect(Math.hypot(x - 50, y - 50)).toBeCloseTo(RIM, 0);
    expect(li(html, 'marvel')).toContain('data-pick');
  });
  it('draws a generated system as the hand-made stars are: a glyph, a place to pick, and its type said', () => {
    const marks = generatedMarks([chartRow({ id: 'E:1,0:3', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [20000, 0, 0], color: '#ffd27a', reach: 80, cube: [1, 0, 0] })]);
    const html = renderToStaticMarkup(<NavChart view={view} marks={marks} />);
    expect(li(html, 'E:1,0:3')).toContain('data-kind="star"');
    expect(html).toContain('aria-label="Okonkwo, Yellow star system"');
    expect(tags(html, 'navmap-system')).toHaveLength(1);
  });
  // (hidden under the core's till the list lights it: its button comes with the light, not before)
  it('gives a generated place under a hand-made one its button only when the list lights it', () => {
    const [x, y, z] = markById('marvel').at;
    const marks = mergeMarks(HAND_MARKS, generatedMarks([chartRow({ id: 'E:0,0:7', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [x + 50, y, z], color: '#ffd27a', reach: 80, cube: [0, 0, 0] }, { how: 'named' })]));
    const there = createView({ focus: [x, y, z], range: 120000 });
    const html = renderToStaticMarkup(<NavChart view={there} marks={marks} />);
    expect(li(html, 'E:0,0:7')).toContain('data-under');
    expect(html).toMatch(/data-id="E:0,0:7"[^>]*><\/li>/);
    const lit = renderToStaticMarkup(<NavChart view={there} marks={marks} hover="E:0,0:7" />);
    expect(li(lit, 'E:0,0:7')).toContain('data-hover');
    expect(lit).toMatch(/data-id="E:0,0:7"[^>]*><button type="button" class="navmap-place"[^>]*aria-label="Okonkwo, Yellow star system"/);
  });
  // (only the core's dots hide one: traffic flies between a system's ports, the stations first, and a pilot
  // is drawn at every level, so a convoy docking, a pilot passing, a fight, an event or the way back on a
  // generated place leaves it named, with its button)
  it('hides a generated place under the core’s dots only, never under the dots of what moves', () => {
    const row = (id, place, kind, at, how) => chartRow({ id, place, kind, name: 'Kestrel', type: 'Station', at, color: '#cfe8ff', reach: 20, cube: [0, 0, 0] }, { how });
    const dock = generatedMarks([row('E:0,0:9', 'station', 'station', [3000, 0, 0])]);
    const over = [
      { traffic: [{ id: 1, kind: 'freighter', x: 3036, y: 0, z: 0 }] },
      { pilots: [{ id: 'a', x: 3000, y: 0, z: 20 }] },
      { farFights: [{ id: 'f', x: 3010, y: 0, z: 0, label: 'Fighting near Kestrel' }] },
      { events: [{ id: 'flare:1', kind: 'flare', name: 'Solar flare', x: 3000, y: 0, z: 10, big: true }] },
      { cameFrom: { id: 'wormhole:3', at: [3020, 0, 0] } },
    ];
    const free = (html, id, what) => {
      expect(li(html, id), what).not.toContain('data-under');
      expect(li(html, id), what).not.toContain('data-quiet');
      expect(html, what).toMatch(new RegExp(`data-id="${id}"[^>]*><button type="button" class="navmap-place"[^>]*aria-label="Kestrel, Station"`));
    };
    free(renderToStaticMarkup(<NavChart view={close} marks={dock} />), 'E:0,0:9', 'alone');
    for (const more of over) free(renderToStaticMarkup(<NavChart view={close} marks={mergeMarks(liveMarks({ ship, ...more }), dock)} />), 'E:0,0:9', Object.keys(more)[0]);
    // (a pilot in a system you know, out at the universe's level)
    const wide = createView({ range: CHART.range.max });
    const known = generatedMarks([row('E:4,0:2', 'system', 'star', [400000, 0, 0], 'visited')]);
    free(renderToStaticMarkup(<NavChart view={wide} marks={mergeMarks(liveMarks({ ship, pilots: [{ id: 'b', x: 400000, y: 0, z: 0 }] }), known)} />), 'E:4,0:2', 'pilot, far out');
  });
  // (a far fight's name is a name like the core's: a generated system's dot on it is under it, never drawn on
  // the words; what moves with no name, a convoy or a pilot, still hides none)
  it('hides a generated place under a far fight’s name, never under a convoy’s or a pilot’s dot', () => {
    const fight = liveMarks({ ship, farFights: [{ id: 'f', x: 300, y: 0, z: 0, label: 'Fighting near Nianu' }] });
    const alone = renderToStaticMarkup(<NavChart view={close} marks={fight} />);
    expect(li(alone, fight[0].id)).toContain('data-side="right"');
    const f = toFrame(FRAMES.nav, [project(close, fight[0].at).u, project(close, fight[0].at).v]);
    const w = 'Fighting near Nianu'.length * 6.3 + 10; // (NavChart's measure with no canvas)
    const onName = unproject(close, [(f.x + 9 + w / 2 - 500) / 470, (f.y - 500) / 470]); // (its name's middle: right of the dot, 6 and 3 off)
    const sys = generatedMarks([chartRow({ id: 'E:0,0:5', place: 'system', kind: 'star', name: 'Nianu', type: 'Yellow star system', at: onName, color: '#ffd27a', reach: 80, cube: [0, 0, 0] })]);
    const html = renderToStaticMarkup(<NavChart view={close} marks={mergeMarks(fight, sys)} />);
    expect(li(html, fight[0].id)).toContain('data-side="right"');
    expect(li(html, 'E:0,0:5')).toContain('data-under');
    const dot = (more) => generatedMarks([chartRow({ id: 'E:0,0:6', place: 'station', kind: 'station', name: 'Kestrel', type: 'Station', at: [3000, 0, 0], color: '#cfe8ff', reach: 20, cube: [0, 0, 0] })]).concat(liveMarks({ ship, ...more }));
    for (const more of [{ traffic: [{ id: 1, kind: 'freighter', x: 3000, y: 0, z: 5 }] }, { pilots: [{ id: 'a', x: 3005, y: 0, z: 0 }] }]) expect(li(renderToStaticMarkup(<NavChart view={close} marks={dot(more)} />), 'E:0,0:6'), Object.keys(more)[0]).not.toContain('data-under');
  });
  // (spec F's failure "the hand-made core buried under generated clutter": at home the map opens on the
  // universe level, where the places you know crowd the core, and two presses of + bring the neighbourhood,
  // where every system round home does)
  it('keeps every name the core shows round home, on its side, with 120 generated places crowding it', () => {
    const home = spawn(null);
    const open = openView(home);
    const near = zoomBy(zoomBy(open, ZOOM_STEP), ZOOM_STEP);
    const sys = (i, at, how) => chartRow({ id: `E:0,0:${i}`, place: 'system', kind: 'star', name: `Star ${i}`, type: 'Yellow star system', at, color: '#ffd27a', reach: 80, cube: [0, 0, 0] }, { how });
    const handy = HAND_MARKS.filter((m) => m.pickable);
    for (const [v, how, least] of [[open, 'named', 10], [near, null, 5]]) {
      const beside = handy.flatMap((m, i) => [[600, 0], [-600, 0], [0, 600]].map(([dx, dz], k) => sys(i * 3 + k, [m.at[0] + dx, m.at[1], m.at[2] + dz], how)));
      const ring = Array.from({ length: 120 }, (_, i) => sys(500 + i, [home.x + 30000 * Math.cos(i), home.y, home.z + 30000 * Math.sin(i)], how));
      const rows = [...beside, ...ring].slice(0, 120);
      const paint = (marks) => renderToStaticMarkup(<NavChart view={v} marks={marks} ship={home} />);
      const alone = paint(HAND_MARKS);
      const crowded = paint(mergeMarks(HAND_MARKS, generatedMarks(rows)));
      const side = (html, id) => li(html, id).match(/data-side="(\w+)"/)?.[1];
      const named = handy.filter((m) => li(alone, m.id) && !li(alone, m.id).includes('data-quiet'));
      expect(named.length, levelOf(v.range)).toBeGreaterThanOrEqual(least);
      for (const m of named) {
        expect(li(crowded, m.id), m.id).not.toContain('data-quiet');
        expect(side(crowded, m.id), m.id).toBe(side(alone, m.id));
      }
      expect(crowded).toContain('data-under');
      expect(tags(crowded, 'navmap-system').length).toBeGreaterThan(10);
    }
  });
});
