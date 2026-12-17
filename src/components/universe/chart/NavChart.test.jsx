import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NavChart from './NavChart';
import { CHART, levelOf, project, toFrame, unproject, zoomBy } from './projection';
import { ZOOM_STEP } from './input';
import { HAND_MARKS, fanMarks, liveMarks, markById, navOpen, shipView, openView } from './marks';
import { CAMERA } from './camera';
import { AREAS, areaMarks } from './areaMarks';
import { placeMarks } from './place';
import { groupStates } from './groups';
import { chartRow, generatedMarks, mergeMarks } from './generated';
import { generatedMarks as planetMarks } from '../places/genMarks';
import { spawn } from '../ship';
import { STAGE, lightAt, solarFrame, stageFrame, stageView } from './stage';
import { SHIP_SHAPES } from './shipShapes';
import { shipReach } from './clear';
import { shipLength } from './helm';

const frame = stageFrame({ w: 1220, h: 880 }, { top: 110, right: 340 });
const view = stageView({ range: 120000 });
const li = (html, id) => html.match(new RegExp(`<li[^>]*data-id="${id}"[^>]*>`))?.[0] ?? '';
const at = (html, id) => {
  const m = /left:([-\d.e]+)%;top:([-\d.e]+)%/.exec(li(html, id));
  return m && [Number(m[1]), Number(m[2])];
};
const tags = (html, cls) => html.match(new RegExp(`<[a-z]+[^>]*class="${cls}"[^>]*>`, 'g')) ?? [];
const draw = (props) => renderToStaticMarkup(<NavChart view={view} frame={frame} marks={HAND_MARKS} {...props} />);

describe('the nav map’s chart', () => {
  it('shows the Sun at the centre and all eight planets, clear of unrelated systems, on desktop and tablet', () => {
    const ship = spawn(null);
    const v = navOpen(ship);
    const star = generatedMarks([chartRow({ id: 'E:1,0:0', place: 'system', kind: 'star', name: 'Ledex', type: 'Yellow star system', at: v.focus, color: '#ffd27a', reach: 80, cube: [1, 0, 0] })]);
    for (const base of [frame, stageFrame({ w: 1024, h: 768 }, { top: 110, bottom: 75, right: 330 })]) {
      const f = solarFrame(base, v.pitch);
      const html = draw({ view: v, frame: f, marks: mergeMarks(HAND_MARKS, star), ship });
      expect(at(html, 'sun')).toEqual([(f.cx / f.w) * 100, (f.cy / f.h) * 100]);
      for (const id of ['sun', 'mercury', 'venus', 'travel', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) {
        expect(li(html, id), id).toContain('data-side=');
        expect(li(html, id)).not.toContain('data-quiet');
      }
      expect(html).not.toContain('Ledex');
      expect(li(html, 'chart:core')).toBe('');
      expect(li(html, 'chart:home')).toBe('');
      expect(li(html, 'maw')).toBe('');
    }
  });
  it('puts each place where the camera says, on the stage as it was measured', () => {
    // (wide enough for the neighbourhoods, out in the Expanse: neighbourhoods.js)
    const wide = stageView({ range: 500000 });
    const html = draw({ view: wide });
    for (const id of ['marvel', 'aurelia', 'veil']) {
      const p = project(wide, markById(id).at);
      const { x, y } = toFrame(frame, [p.u, p.v]);
      expect(at(html, id)[0]).toBeCloseTo((x / frame.w) * 100, 6);
      expect(at(html, id)[1]).toBeCloseTo((y / frame.h) * 100, 6);
    }
    expect(html).toContain(`viewBox="0 0 ${frame.w} ${frame.h}"`);
  });
  it('always draws the ship: at the focus, or pinned to the clear part’s edge when it is far', () => {
    expect(tags(draw({ ship: { x: 0, y: 0, z: 0, heading: 0 } }), 'navmap-ship')[0]).toContain(`translate(${frame.cx} ${+frame.cy.toFixed(2)})`);
    const far = tags(draw({ ship: { x: 9e6, y: 2e5, z: 0, heading: 0 } }), 'navmap-ship')[0];
    expect(far).toContain('data-edge');
    expect(far).toContain(`translate(${frame.box.x1 - frame.pad} `); // (held clear of the side panel)
  });
  // (the browser checks wait on a zoom by it, now that no range ring moves: scripts/lib/navmap-endless.mjs)
  it('says the range it shows on the stage', () => {
    expect(draw({})).toMatch(/class="navmap-chart"[^>]*data-range="120000"/);
    expect(draw({ view: stageView({ range: 3456.7 }) })).toMatch(/class="navmap-chart"[^>]*data-range="3457"/);
  });
  it('draws no ship and no readout with no ship', () => {
    const html = draw({ ship: null, readout: null });
    expect(html).not.toContain('navmap-ship');
    expect(html).not.toContain('navmap-readout');
  });
  it('stands places on stems up and down', () => {
    const marks = [{ id: 'up', kind: 'world', name: 'Up', at: [3000, 2500, 0], priority: 1, color: '#fff', levels: ['neighbourhood'], pickable: true }, { id: 'down', kind: 'world', name: 'Down', at: [-3000, -2500, 0], priority: 1, color: '#fff', levels: ['neighbourhood'], pickable: true }, { id: 'level', kind: 'world', name: 'Level', at: [0, 0, 3000], priority: 1, color: '#fff', levels: ['neighbourhood'], pickable: true }];
    const html = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={marks} />);
    expect(li(html, 'up')).toContain('data-stem="up"');
    expect(li(html, 'down')).toContain('data-stem="down"');
    expect(li(html, 'level')).not.toContain('data-stem');
  });
  it('hides colliding names but never the picked one’s, puts the sight on it, and shows the readout', () => {
    const pile = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, kind: 'world', name: `Place ${i}`, at: [5000 + i, 0, 0], priority: 10 - i, color: '#fff', levels: ['neighbourhood'], pickable: true }));
    const html = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={pile} pick="p5" readout="Sector 2, 0, 0 · 3,800 ship-lengths above the disc" />);
    expect(li(html, 'p5')).not.toContain('data-quiet');
    expect(pile.some((m) => li(html, m.id).includes('data-quiet'))).toBe(true);
    expect(tags(html, 'navmap-sight')).toHaveLength(1);
    expect(tags(draw({}), 'navmap-sight')).toHaveLength(0);
    expect(html).toContain('Sector 2, 0, 0 · 3,800 ship-lengths above the disc');
  });
  it('puts no name under what floats over the stage', () => {
    const cover = { x0: 0, y0: 0, x1: frame.w, y1: frame.h }; // (all of it covered: no name has a side to go)
    const marks = [{ id: 'a', kind: 'world', name: 'Somewhere', at: [9000, 0, 0], priority: 1, color: '#fff', levels: ['neighbourhood'], pickable: true }];
    expect(li(renderToStaticMarkup(<NavChart view={view} frame={frame} covers={[cover]} marks={marks} />), 'a')).toContain('data-quiet');
    expect(li(renderToStaticMarkup(<NavChart view={view} frame={frame} marks={marks} />), 'a')).not.toContain('data-quiet');
  });
  it('keeps the way home on the chart from anywhere: the Home system’s name, or the Core’s where that is one name', () => {
    // (far off, pulled out till the Core is one name: held at the stage's edge with an arrow the way it lies, the Home system's in it)
    const far = draw({ view: stageView({ focus: [9e7, 0, 0], range: 3000000 }) });
    expect(li(far, 'chart:core')).not.toBe('');
    expect(far).toMatch(/data-id="chart:core"[^>]*>.*?class="navmap-toward"/);
    expect(li(far, 'chart:home')).toBe('');
    // (far off at a closer zoom, where the Core would be its places: the Home system's own name at the edge)
    const off = draw({ view: stageView({ focus: [9e6, 0, 0], range: 120000 }) });
    expect(off).toMatch(/data-id="chart:home"[^>]*>.*?class="navmap-toward"/);
    expect(off).not.toContain('6 stations'); // (at the edge it's the way home, not a count)
    // (the Core open round it: the Home system's own name, and what's in it while it's closed)
    const core = draw({ view: stageView({ range: 20000 }) });
    expect(li(core, 'chart:home')).not.toContain('data-quiet');
    expect(core).toMatch(/Earth stations<small class="navmap-sub">6 stations<\/small>/);
    expect(li(core, 'chart:core')).toBe(''); // (open, the Core has no caption: the bar says the chart is in it)
    // (close in on the Home system it's a caption over its six stations, each named)
    const home = draw({ view: stageView({ range: 5600 }) }); // (900 till the home system's edge moved out with its ring, 2026-12-12; 1,250 till it moved out again with the stations grown, 2026-12-17)
    expect(li(home, 'chart:home')).toContain('data-caption');
    for (const id of ['home', 'experience', 'projects', 'resume', 'contact', 'terminal']) expect(li(home, id), id).not.toContain('data-quiet');
    // (and close in somewhere else, it's the way home at the edge again)
    expect(li(draw({ view: stageView({ focus: [60000, 0, 0], range: 2000 }) }), 'chart:home')).not.toBe('');
    // (driven a little way off it, the Home system still big enough to be open but off the stage: its name at the
    // edge and the way to it, not a caption over stations that aren't there)
    const near = draw({ view: stageView({ focus: [6230, 0, -4895], range: 5340 }) }); // ([1400, 0, -1100] at 1,200 till 2026-12-17)
    expect(li(near, 'chart:home')).not.toContain('data-quiet');
    expect(li(near, 'chart:home')).not.toContain('data-caption');
    expect(near).toMatch(/data-id="chart:home"[^>]*>.*?class="navmap-toward"/);
  });
  it('names a part of space or its places, never some of each: closed, its members are lights; open, every one is named', () => {
    const names = (html, ids) => ids.filter((id) => li(html, id) && !li(html, id).includes('data-quiet'));
    const stations = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
    const wonders = ['aurelia', 'glacia', 'maw', 'wanderer', 'graveyard', 'vault'];
    // (the Home system from a little way out: one name and what's in it, its six stations lights with no names)
    const out = draw({ view: stageView({ range: 12000 }) }); // (6,000 till the home system grew with its stations, 2026-12-17)
    expect(names(out, stations)).toEqual([]);
    // (lights with no names, or, once the home system is closed at the level past the system's, not listed at all:
    // since it grew with its stations, 2026-12-17, it closes only there)
    expect(stations.every((id) => !li(out, id) || li(out, id).includes('data-quiet'))).toBe(true);
    expect(li(out, 'chart:home')).not.toContain('data-quiet');
    // (the Core open: its wonders all named, on a side or set off on a leader)
    const core = draw({ view: stageView({ range: 60000 }) });
    expect(names(core, wonders)).toEqual(wonders);
    // (everything: the Core one name, each neighbourhood one name, no world's name among them)
    const all = draw({ view: stageView({ range: 437000 }) });
    expect(li(all, 'chart:core')).not.toContain('data-quiet');
    expect(all).toMatch(/The Core<small class="navmap-sub">6 stations, 6 wonders<\/small>/);
    expect(names(all, [...wonders, 'marvel', 'potter', 'travel', 'gaming'])).toEqual([]);
    for (const id of ['chart:heroes', 'chart:oldroads', 'chart:earthside', 'chart:arcade']) expect(li(all, id), id).not.toContain('data-quiet');
    // (a member picked is named all the same)
    expect(li(draw({ view: stageView({ range: 437000 }), pick: 'marvel' }), 'marvel')).not.toContain('data-quiet');
  });
  it('sets a name in its class: a part of space, a place of the portfolio’s, a generated place, an area', () => {
    const star = generatedMarks([chartRow({ id: 'E:1,0:0', place: 'system', kind: 'star', name: 'Ledex', type: 'Yellow star system', at: [-30000, 0, -45000], color: '#ffd27a', reach: 80, cube: [1, 0, 0] })]);
    const html = draw({ view: stageView({ range: 60000 }), marks: mergeMarks(HAND_MARKS, star) });
    expect(li(html, 'maw')).toContain('data-class="place"');
    expect(li(html, 'chart:home')).toContain('data-class="group"');
    expect(li(html, 'E:1,0:0')).toContain('data-class="gen"');
    const wide = draw({ view: stageView({ range: 3000000 }) });
    expect(areaMarks(stageView({ range: 3000000 })).some((a) => li(wide, a.id).includes('data-class="area"'))).toBe(true);
  });
  it('sets a crowded place’s name off on a leader, in its colour, rather than leave it off', () => {
    const world = (id, x, z) => ({ id, kind: 'world', name: `World ${id}`, at: [x, 0, z], priority: 60, color: '#abcdef', levels: ['neighbourhood'], pickable: true });
    // (seven in a tight ring, a few pixels apart: no room beside most of them)
    const ring = Array.from({ length: 7 }, (_, i) => world(`w${i}`, 8000 * Math.cos(i * 0.9), 8000 * Math.sin(i * 0.9)));
    const html = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={ring} />);
    const shown = ring.filter((m) => !li(html, m.id).includes('data-quiet'));
    expect(shown.length).toBe(7);
    expect(ring.some((m) => li(html, m.id).includes('data-side="lead"'))).toBe(true);
    expect(tags(html, 'navmap-leader').length).toBe(ring.filter((m) => li(html, m.id).includes('data-side="lead"')).length);
    expect(tags(html, 'navmap-leader')[0]).toContain('stroke:#abcdef');
  });
  it('only gives regions with a visible name a button when their marks overlap', () => {
    const home = markById('chart:home');
    const heroes = { ...markById('chart:heroes'), at: home.at };
    const html = draw({ marks: [home, heroes] });
    expect(html).toMatch(/data-id="chart:home"[^>]*><button type="button" class="navmap-place navmap-region-btn">/);
    expect(html).toMatch(/data-id="chart:heroes"[^>]*data-quiet="true"[^>]*><\/li>/);
  });
  it('has no rim: a place past the range is on the chart where it’s drawn, one off the stage isn’t', () => {
    const mark = (id, at) => ({ id, kind: 'world', name: id, at, priority: 1, color: '#fff', levels: ['neighbourhood'], pickable: true });
    const html = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={[mark('past', [0, 0, -200000]), mark('off', [900000, 0, 0]), mark('under', [0, 0, -800000])]} />);
    expect(li(html, 'past')).not.toBe(''); // (further than the range, up the plane: drawn)
    expect(li(html, 'off')).toBe(''); // (off the stage's side: not held at its edge)
    expect(li(html, 'under')).toBe(''); // (past the light's reach)
    // …unless it's the one picked, which the chart never lets go of
    expect(li(renderToStaticMarkup(<NavChart view={view} frame={frame} pick="off" marks={[mark('off', [900000, 0, 0])]} />), 'off')).not.toBe('');
  });
  it('thins the names where places crowd, a part of space’s name before its worlds’, and far off', () => {
    const world = (id, at, priority = 60) => ({ id, kind: 'world', name: id, at, priority, color: '#fff', levels: ['neighbourhood'], pickable: true });
    const region = { id: 'chart:somewhere', kind: 'region', name: 'Somewhere', at: [40000, 0, 0], priority: 80, color: '#fff', levels: ['neighbourhood'], pickable: false };
    const marks = [region, world('a', [41000, 0, 500]), world('b', [39500, 0, -800]), world('alone', [-60000, 0, 20000]), world('faint', [0, 0, -560000])];
    const html = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={marks} />);
    for (const id of ['a', 'b']) expect(li(html, id)).toContain('data-quiet'); // (their lights stay, their names wait for a hover)
    expect(li(html, 'alone')).not.toContain('data-quiet');
    // (far up the plane, out where its light is giving out, a place is a faint light, unnamed)
    expect(li(html, 'faint')).toContain('data-quiet');
    // a pick is named whatever is round it
    expect(li(renderToStaticMarkup(<NavChart view={view} frame={frame} marks={marks} pick="a" />), 'a')).not.toContain('data-quiet');
    // close in on them, they're apart, and all named
    const near = renderToStaticMarkup(<NavChart view={stageView({ focus: [40000, 0, 0], range: 3000 })} frame={frame} marks={marks.map((m) => ({ ...m, levels: ['system'] }))} />);
    for (const id of ['a', 'b']) expect(li(near, id)).not.toContain('data-quiet');
  });
  it('says its scale: a rule of a round length, as long on the page as that is at the focus', () => {
    const rule = (range) => {
      const html = draw({ view: stageView({ range }), readout: 'Sector 0, 0, 0' });
      const m = /class="navmap-rule" data-px="(\d+)"><i aria-hidden="true" style="width:(\d+)px"><\/i>([^<]+)</.exec(html);
      return m && { px: Number(m[1]), wide: Number(m[2]), words: m[3] };
    };
    expect(rule(1000000).words).toBe('2 sectors');
    expect(rule(120000).words).toBe('1/5 sector');
    expect(rule(400).words).toBe('500 ship-lengths');
    expect(rule(3000000).words).toBe('5 sectors');
    for (const range of [400, 9000, 120000, 3000000]) {
      const r = rule(range);
      expect(r.px).toBe(r.wide);
      expect(r.px).toBeGreaterThan(40);
      expect(r.px).toBeLessThanOrEqual(150);
    }
    expect(draw({})).not.toContain('navmap-rule'); // (no bar, no rule)
  });
  it('identifies the chart’s zoom level and focus independently of the ship', () => {
    const html = draw({ readout: 'Sector 0, 0, 0', focusName: 'The Ithira Reef' });
    expect(html).toContain('<strong>Neighbourhood</strong><span> · The Ithira Reef</span>');
    expect(html).toContain('Sector 0, 0, 0');
  });
});

describe('the Expanse on the chart', () => {
  const ship = { x: 13 * 120000, y: 0, z: 120000, heading: 0 };
  const far = (range, props) => renderToStaticMarkup(<NavChart view={stageView({ focus: [ship.x, 0, ship.z], range })} frame={frame} marks={mergeMarks(HAND_MARKS, liveMarks({ ship }))} ship={ship} {...props} />);
  const areas = (html) => html.match(/<li[^>]*data-kind="area"[^>]*>/g) ?? [];
  // (it goes on for ever: a name on every stretch of it was a page of titles, so only its major areas have one)
  it('names only its major areas: a few in sight however far the chart pulls out, none close in', () => {
    for (const range of [3000, 120000]) expect(areas(far(range)), range).toHaveLength(0);
    for (const range of [1e6, 6e6, CAMERA.reach]) {
      const html = far(range);
      const named = areas(html).filter((tag) => !tag.includes('data-quiet'));
      expect(areas(html).length, range).toBeGreaterThan(0);
      expect(named.length, range).toBeGreaterThan(0);
      expect(named.length, range).toBeLessThanOrEqual(AREAS.most ** 2);
      // (and each is one of areaMarks.js's, by its own name)
      const ids = new Set(areaMarks(stageView({ focus: [ship.x, 0, ship.z], range })).map((m) => m.id));
      for (const tag of areas(html)) expect(ids.has(/data-id="([^"]+)"/.exec(tag)[1]), tag).toBe(true);
    }
    expect(liveMarks({ ship })).toEqual([]); // (the marks round the ship name none: areaMarks.js is the only source)
  });
  it('makes a major area a way to browse its neighbourhood independently of spot picking', () => {
    expect(far(6e6, { ship: null, onArea: () => {} })).toContain('<button type="button" class="navmap-place navmap-region-btn navmap-area" title="Zoom into this region">');
    const plain = far(6e6);
    expect(plain).toContain('<span class="navmap-place navmap-region-btn navmap-area">');
    expect(far(6e6, { onSpot: () => {} })).not.toContain('<button type="button" class="navmap-place navmap-region-btn navmap-area"');
  });
  it('hides no place under a major area’s name: the stars you know stay on among them', () => {
    const v = stageView({ focus: [ship.x, 0, ship.z], range: 2e6 });
    const [area] = areaMarks(v);
    const here = stageView({ focus: area.at, range: 2e6 });
    const known = generatedMarks([chartRow({ id: 'E:40,-3:0', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [area.at[0] + 4000, 0, area.at[2]], color: '#ffd27a', reach: 80, cube: [40, 0, -3] }, { how: 'visited' })]);
    const html = renderToStaticMarkup(<NavChart view={here} frame={frame} marks={known} />);
    expect(li(html, area.id)).toContain('data-kind="area"');
    expect(li(html, 'E:40,-3:0')).not.toBe('');
    expect(li(html, 'E:40,-3:0')).not.toContain('data-under');
  });
  // (the open plane is what's picked instead: chart/spot.js, through NavMap.jsx's onSpot)
  it('offers its open plane as somewhere to go, when there’s a ship to send', () => {
    expect(tags(draw({ onSpot: () => {} }), 'navmap-chart')[0]).toContain('data-spot=""');
    expect(tags(draw({}), 'navmap-chart')[0]).not.toContain('data-spot');
  });
});

describe('the ship you fly, on the chart', () => {
  const ship = { x: 0, y: 0, z: 0, heading: 0 };
  it('is drawn as itself: the crew’s ship, or a plain fighter', () => {
    for (const kind of ['falcon', 'xwing', 'cruiser', 'rv']) {
      const html = draw({ ship, shipKind: kind });
      expect(tags(html, 'navmap-ship')[0]).toContain(`data-ship="${kind}"`);
      expect(html).toContain(`<path d="${SHIP_SHAPES[kind].hull}" class="navmap-ship-hull"`);
    }
    const plain = draw({ ship });
    expect(tags(plain, 'navmap-ship')[0]).toContain('data-ship="plain"');
    expect(plain).toContain(`<path d="${SHIP_SHAPES.plain.hull}" class="navmap-ship-hull"`);
  });
  it('lies on the plane with its nose the way it’s heading, turned with the chart', () => {
    const flat = Math.cos(view.pitch);
    const html = draw({ ship, shipKind: 'falcon' });
    expect(html).toContain(`<g transform="scale(1 ${+flat.toFixed(3)})">`); // (its ring flattened as the plane is)
    expect(html).toContain(`<g transform="scale(1 ${+Math.sqrt(flat).toFixed(3)})">`); // (the ship by half as much)
    // (its size is the map's: helm.js's shipLength, on an outline 46 long; this far out, a marker's)
    const k = +(shipLength(view.range, frame.r) / 46).toFixed(3);
    expect(html).toContain(`<g transform="rotate(-90) scale(${k})">`); // (heading 0 is −z: up the plane)
    expect(draw({ ship: { ...ship, heading: -Math.PI / 2 }, shipKind: 'falcon' })).toContain(`<g transform="rotate(0) scale(${k})">`);
    expect(draw({ ship, shipKind: 'falcon', view: stageView({ range: 120000, yaw: Math.PI / 2 }) })).toContain(`<g transform="rotate(0) scale(${k})">`);
    // looking straight down, it isn't flattened at all
    expect(draw({ ship, shipKind: 'falcon', view: stageView({ range: 120000, pitch: 0 }) })).toContain('<g transform="scale(1 1)">');
  });
  // (the ship you fly, as you've fitted it: ShipModel.jsx's canvas over the stage, where the map knows its fit)
  it('is the real ship in 3D where its fit is known: on a canvas of its own over its shadow, the outline gone', () => {
    const look = { kind: 'falcon', build: null, loadout: null };
    const close = stageView({ range: 400 });
    const html = draw({ ship, shipKind: 'falcon', shipLook: look, view: close });
    expect(tags(html, 'navmap-ship')[0]).toContain('data-model="3d"');
    expect(tags(html, 'navmap-ship-hull')).toHaveLength(0);
    expect(tags(html, 'navmap-ship-engine')).toHaveLength(0);
    expect(tags(html, 'navmap-ship-shadow')).toHaveLength(1);
    expect(tags(html, 'navmap-ship-halo')).toHaveLength(1);
    // (its box is square on the ship's middle, lifted a little off the plane: wider than the ship, for its turn)
    const long = shipLength(close.range, frame.r);
    const [l, t, w, h] = /class="navmap-ship3d"[^>]*style="left:([\d.]+)px;top:([\d.]+)px;width:(\d+)px;height:(\d+)px"/.exec(html).slice(1).map(Number);
    expect(w).toBe(h);
    expect(w).toBeGreaterThanOrEqual(long);
    expect(l + w / 2).toBeCloseTo(frame.cx, 1);
    expect(t + h / 2).toBeLessThan(frame.cy);
    expect(t + h / 2).toBeGreaterThan(frame.cy - long);
    // (with no fit, the flat outline as it was, and no canvas)
    expect(draw({ ship, shipKind: 'falcon', view: close })).not.toContain('navmap-ship3d');
  });
  it('is sized by the map’s scale: bigger as the chart closes in, a marker far out, never past what the stage has room for', () => {
    const long = (range) => {
      const html = draw({ ship, shipKind: 'falcon', shipLook: { kind: 'falcon', build: null, loadout: null }, view: stageView({ range }) });
      return Number(/class="navmap-ship3d"[^>]*width:(\d+)px/.exec(html)[1]);
    };
    expect(long(160)).toBeGreaterThan(long(320));
    expect(long(320)).toBeGreaterThan(long(1200));
    expect(long(4.8e7)).toBe(long(120000)); // (a marker's)
    expect(long(40)).toBeGreaterThan(long(120000) * 3);
    expect(long(1)).toBe(long(2)); // (and no bigger than the stage has room for)
  });
  it('says how it’s driven in the bar, and that it’s under way, with its wake behind it', () => {
    const still = draw({ ship, shipKind: 'falcon', readout: 'Sector 0, 0, 0', helmNote: 'W A S D to drive' });
    expect(still).toMatch(/<p class="navmap-readout navmap-helm">W A S D to drive<\/p>/);
    expect(tags(still, 'navmap-ship-wake')).toHaveLength(0);
    const under = draw({ ship, shipKind: 'falcon', readout: 'Sector 0, 0, 0', helmNote: 'W A S D to drive', driving: true });
    expect(under).toMatch(/<p class="navmap-readout navmap-helm" data-driving="true">[^<]+<\/p>/);
    expect(under).not.toContain('W A S D to drive');
    expect(tags(under, 'navmap-ship-wake')).toHaveLength(1);
    expect(tags(under, 'navmap-chart')[0]).toContain('data-driving="true"');
    // (and nothing of it with no ship to drive)
    expect(draw({ readout: 'Sector 0, 0, 0' })).not.toContain('navmap-helm');
  });
  it('has its ring and its engines’ glow', () => {
    const html = draw({ ship, shipKind: 'xwing' });
    expect(tags(html, 'navmap-ship-halo')).toHaveLength(1);
    expect(tags(html, 'navmap-ship-engine')).toHaveLength(SHIP_SHAPES.xwing.engines.length);
  });
  // (the merge's review: a planet 16 to 26 px right of a Falcon at a range of 5,000 had its name start inside
  // its 30 px ring, and its hull at the system level reaches further, 1.7 times its own: place.js kept names
  // 14 px off it)
  it('keeps the names round it off its ring and its hull', () => {
    const close = stageView({ range: 5000 });
    const atPx = (x, y) => unproject(close, [(x - frame.cx) / frame.r, (y - frame.cy) / frame.r]);
    const offs = [[20, 0], [-20, 40], [0, -52], [-50, -10]]; // (each 54 px or more from the rest: none thins another)
    const marks = planetMarks(offs.map(([dx, dy], i) => ({ id: `E:1,0:0:${i}`, name: `Planet ${i}`, at: atPx(frame.cx + dx, frame.cy + dy), color: '#88aa66', tags: [] })));
    const html = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={marks} ship={{ x: 0, y: 0, z: 0, heading: -Math.PI / 2 }} shipKind="falcon" />);
    const R = shipReach(shipLength(close.range, frame.r) / 46); // (the ship at this range: a marker, its ring the wider)
    expect(R).toBeGreaterThanOrEqual(30);
    const named = marks.filter((m) => /data-side="\w+"/.test(li(html, m.id)));
    expect(named.length).toBeGreaterThanOrEqual(2);
    for (const m of named) {
      const [l, t] = at(html, m.id);
      const [lx, ly] = /--lx:(-?[\d.]+)px;--ly:(-?[\d.]+)px/.exec(html.slice(html.indexOf(`data-id="${m.id}"`))).slice(1).map(Number);
      const x0 = (l / 100) * frame.w + lx;
      const y0 = (t / 100) * frame.h + ly;
      const meets = x0 < frame.cx + R && frame.cx - R < x0 + m.name.length * 6.3 + 10 && y0 < frame.cy + R && frame.cy - R < y0 + 18;
      expect(meets, `${m.name} at ${x0 - frame.cx}, ${y0 - frame.cy}`).toBe(false);
    }
  });
});

describe('generated planets in a crowd', () => {
  const planet = (n, at) => ({ id: `E:0,0:1:${n}`, kind: 'world', name: `Planet ${n}`, at, priority: 20 + n, color: '#8a6', levels: ['system', 'neighbourhood'], shape: 'dot', pickable: true, tags: [] });
  // (a system's worth, a few thousand units apart)
  const system = Array.from({ length: 8 }, (_, n) => planet(n, [30000 + Math.cos(n) * 2500, 0, 10000 + Math.sin(n) * 2500]));
  it('shows one from far out, where they would be a heap on one spot, and all of them close in', () => {
    const far = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={system} />);
    const drawn = system.filter((m) => li(far, m.id) !== '');
    expect(drawn.map((m) => m.id)).toEqual(['E:0,0:1:7']); // (the one that ranks first: named, with room round it)
    expect(li(far, 'E:0,0:1:7')).not.toContain('data-quiet');
    const near = renderToStaticMarkup(<NavChart view={stageView({ focus: [30000, 0, 10000], range: 3000 })} frame={frame} marks={system} />);
    for (const m of system) expect(li(near, m.id), m.id).not.toBe('');
  });
  it('never lets go of the one picked, crowd or no', () => {
    const html = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={system} pick="E:0,0:1:2" />);
    expect(li(html, 'E:0,0:1:2')).toContain('data-pick');
  });
});

describe('a generated planet’s traits under its name', () => {
  it('shows its tags’ glyphs, said in words, and nothing for a mark with none', () => {
    const mark = { id: 'E:9,0,0:0:1', kind: 'world', name: 'Ost', at: [40100, 0, 40100], priority: 30, color: '#88aa66', levels: ['system', 'neighbourhood'], shape: 'dot', pickable: true, tags: ['surveyed', 'ruins'] };
    // (out on its own: one in a crowd waits till the chart is closer)
    const near = stageView({ focus: [40000, 0, 40000], range: 3000 });
    const html = renderToStaticMarkup(<NavChart view={near} frame={frame} marks={[...HAND_MARKS, mark]} ship={{ x: 40000, y: 0, z: 40300, heading: 0 }} />);
    // (said in words in the button's own label, which a screen reader reads; the glyphs hidden from it)
    expect(html).toContain('aria-label="Ost, world, surveyed, ruins"');
    expect(html).toContain('class="navmap-tags" aria-hidden="true"');
    expect(html).toContain('✓⌂');
    expect(draw({})).not.toContain('navmap-tags');
  });
  // (where()'s mark is the one kept when the scene's chart has the planet too: NavMap.jsx's mergeMarks)
  it('says a planet round the ship by its type, the one kept over the chart’s', () => {
    const id = 'E:9,0,0:0:1';
    const ship = { x: 40000, y: 0, z: 40300, heading: 0 };
    const around = liveMarks({ ship, generated: [{ id, name: 'Ost', type: 'Rocky world', at: [40100, 0, 40100], color: '#88aa66', tags: ['rare'] }] });
    const charted = generatedMarks([chartRow({ id, place: 'planet', kind: 'world', name: 'Ost', type: 'Rocky world', at: [40100, 0, 40100], color: '#ffffff', reach: 40, cube: [9, 0, 0] })]);
    const html = renderToStaticMarkup(<NavChart view={stageView({ focus: [40000, 0, 40000], range: 3000 })} frame={frame} marks={mergeMarks(HAND_MARKS, around, charted)} ship={ship} />);
    expect(html).toContain('aria-label="Ost, Rocky world, a rare find"');
  });
  // (the glyphs are on the name's line: a name measured without them ran over its neighbour's, navmap-check's
  // "no two names meet by Ledex" found, Resere's on Thiale's)
  it('lays its name out with its glyphs, so nothing meets them', () => {
    const close = stageView({ range: 5000 });
    const atPx = (x, y) => unproject(close, [(x - frame.cx) / frame.r, (y - frame.cy) / frame.r]);
    const ost = (tags) => planetMarks([{ id: 'E:9,0:0:1', name: 'Ost', at: atPx(frame.cx, frame.cy), color: '#88aa66', tags }]);
    // (a pilot passing, where the glyphs end and the bare name doesn't reach: NavChart's measure with no canvas)
    const [px, , pz] = atPx(frame.cx + 52, frame.cy);
    const pilot = liveMarks({ ship: { x: 0, y: 0, z: 0 }, pilots: [{ id: 'a', x: px, y: 0, z: pz }] }).filter((m) => m.kind === 'pilot');
    const side = (tags) => li(renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[...pilot, ...ost(tags)]} />), 'E:9,0:0:1').match(/data-side="(\w+)"/)?.[1];
    expect(side([])).toBe('right');
    expect(side(['anomaly', 'rare', 'exotic'])).toMatch(/^(?!right$)\w+$/);
  });
});

describe('the live marks the nav map hands it', () => {
  const ship = { x: 0, y: 0, z: 0, heading: 0 };
  const potter = stageView({ focus: [...markById('potter').at], range: 120000, follow: false });
  const [px, , pz] = markById('potter').at;
  const now = {
    ship,
    pilots: [{ id: 'a', x: px + 3000, y: 400, z: pz - 2000 }],
    farFights: [{ id: 'f1', x: px - 9000, y: -300, z: pz + 6000, label: 'Fighting near Potter' }],
    traffic: [{ id: 1, kind: 'freighter', x: px + 500, y: 0, z: pz + 500 }],
    events: [{ id: 'flare:1', kind: 'flare', name: 'Solar flare', x: px + 4000, y: 100, z: pz + 3000, big: true }],
    cameFrom: { id: 'e:40,-3:w12', name: 'Wormhole', at: [px - 2000, 0, pz + 9000], key: 'E:40,-3' },
  };
  const point = liveMarks({ ship, cameFrom: { id: 'wormhole:3', at: [px + 8000, 0, pz - 8000] } });
  it('lists every name it lays out: the core’s, a far fight, an event going on and both ways back', () => {
    const marks = [...HAND_MARKS, ...liveMarks(now), ...point];
    const html = draw({ view: potter, marks });
    const pin = marks.filter((m) => m.kind === 'came').map((m) => m.id);
    const placed = placeMarks(potter, marks, frame, { keep: ['chart:home'], pin });
    const groups = groupStates(potter, frame);
    const named = placed.filter((p) => p.mark.name && groups.get(p.id)?.shown !== false && project(potter, p.mark.at).inside && !p.edge);
    expect(named.map((p) => p.mark.kind)).toEqual(expect.arrayContaining(['fight', 'event', 'came']));
    for (const p of named) expect(li(html, p.id), p.id).not.toBe('');
    expect(placed.filter((p) => !p.mark.name).map((p) => p.mark.kind)).toEqual(expect.arrayContaining(['pilot']));
  });
});

describe('what moves, drawn, and the core over the generated places', () => {
  const ship = { x: 0, y: 0, z: 0 };
  const close = stageView({ range: 5000 });
  // (held in the part of the stage the panels leave clear: on its edge, never under a panel)
  const onEdge = ([x, y]) => {
    const b = frame.box;
    const px = (x / 100) * frame.w;
    const py = (y / 100) * frame.h;
    return [b.x0 + frame.pad, b.x1 - frame.pad].some((e) => Math.abs(px - e) < 0.5) || [b.y0 + frame.pad, b.y1 - frame.pad].some((e) => Math.abs(py - e) < 0.5);
  };
  it('draws traffic as dots close in, with no name and no button', () => {
    const marks = liveMarks({ ship, traffic: [{ id: 1, kind: 'freighter', x: 300, y: 0, z: 0 }] });
    expect(tags(renderToStaticMarkup(<NavChart view={close} frame={frame} marks={marks} />), 'navmap-traffic')).toHaveLength(1);
    expect(renderToStaticMarkup(<NavChart view={close} frame={frame} marks={marks} />)).not.toContain('data-id="traffic:1"');
    expect(tags(renderToStaticMarkup(<NavChart view={view} frame={frame} marks={marks} />), 'navmap-traffic')).toHaveLength(0);
  });
  it('fans the galaxy’s systems round the gate close in, each a place to pick, and none of them from the neighbourhood out', () => {
    const gate = markById('starwars');
    const close = renderToStaticMarkup(<NavChart view={stageView({ focus: gate.at, range: 1600 })} frame={frame} marks={[...HAND_MARKS, ...fanMarks()]} />);
    const drawn = fanMarks().filter((m) => li(close, m.id));
    expect(drawn.length).toBe(fanMarks().length);
    expect(drawn.every((m) => li(close, m.id).includes('data-kind="system"'))).toBe(true);
    // (some named, crowding thins the rest to their lights; a light is still a place to pick)
    expect(drawn.filter((m) => !li(close, m.id).includes('data-quiet')).length).toBeGreaterThan(0);
    const far = renderToStaticMarkup(<NavChart view={stageView({ focus: gate.at, range: 30000 })} frame={frame} marks={[...HAND_MARKS, ...fanMarks()]} />);
    expect(levelOf(30000)).toBe('neighbourhood');
    expect(fanMarks().some((m) => li(far, m.id))).toBe(false);
  });
  it('draws the hunters after you as red chevrons close in, with no name and no button, and none from far out', () => {
    const marks = liveMarks({ ship, hunters: [{ id: 7, x: 300, y: 0, z: 0, faction: 'pirates' }, { id: 8, x: -400, y: 0, z: 200 }] });
    const near = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={marks} />);
    expect(tags(near, 'navmap-hunter')).toHaveLength(2);
    expect(near).not.toContain('data-id="hunter:7"');
    expect(tags(renderToStaticMarkup(<NavChart view={stageView({ range: 3e6 })} frame={frame} marks={marks} />), 'navmap-hunter')).toHaveLength(0);
  });
  it('names an event going on, but it is no place to pick', () => {
    const html = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={liveMarks({ ship, events: [{ id: 'flare:1', kind: 'flare', name: 'Solar flare', x: 3000, y: 0, z: 0, big: true }] })} />);
    expect(li(html, 'event:flare:1')).toContain('data-kind="event"');
    expect(html).toMatch(/data-id="event:flare:1"[^>]*><span class="navmap-place navmap-eventname"><span class="navmap-name"[^>]*>Solar flare/);
    expect(tags(html, 'navmap-event')).toHaveLength(1);
  });
  it('makes the way back a button when it is a place, and only a mark when it isn’t', () => {
    const place = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={liveMarks({ ship, cameFrom: { id: 'E:1,0:w12', at: [9000, 0, 0] } })} />);
    expect(place).toMatch(/data-id="E:1,0:w12"[^>]*><button type="button" class="navmap-place"/);
    const point = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={liveMarks({ ship, cameFrom: { id: 'wormhole:3', at: [9000, 0, 0] } })} />);
    expect(point).toMatch(/data-id="came:wormhole:3"[^>]*><span class="navmap-place navmap-eventname"/);
  });
  // (a wormhole throws you 30 to 80 sectors: off the stage at the open view and at 3,000,000, the mini-map's
  // widest; the nav map pulls out to 48,000,000, camera.js's reach, and there the throw is on the stage)
  it('pins the way back to the stage’s edge after a throw, and the pick keeps its name beside it', () => {
    const marks = [...HAND_MARKS, ...liveMarks({ ship, cameFrom: { id: 'E:40,-3:w12', at: [5e6, 0, -3.6e5] } })];
    for (const range of [CHART.range.open, CHART.range.max]) {
      const html = renderToStaticMarkup(<NavChart view={stageView({ range })} frame={frame} marks={marks} pick="marvel" />);
      expect(onEdge(at(html, 'E:40,-3:w12')), String(range)).toBe(true);
      expect(li(html, 'marvel')).toContain('data-pick');
      expect(li(html, 'marvel')).not.toContain('data-quiet');
    }
    const out = stageView({ range: CAMERA.reach });
    const p = project(out, [5e6, 0, -3.6e5]);
    const { x, y } = toFrame(frame, [p.u, p.v]);
    const html = renderToStaticMarkup(<NavChart view={out} frame={frame} marks={marks} pick="marvel" />);
    expect(p.inside).toBe(true);
    expect(onEdge(at(html, 'E:40,-3:w12'))).toBe(false);
    expect(at(html, 'E:40,-3:w12')[0]).toBeCloseTo((x / frame.w) * 100, 6);
    expect(at(html, 'E:40,-3:w12')[1]).toBeCloseTo((y / frame.h) * 100, 6);
  });
  // (done item 7: the nearest places you know past the scene's ask are pinned to the edge, as the way back is;
  // one 40 sectors out is off the stage at 3,000,000)
  it('pins a place you know past the scene’s ask to the stage’s edge, and the pick keeps its name', () => {
    const known = chartRow({ id: 'E:40,-3:0', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [4.8e6, 0, -3.6e5], color: '#ffd27a', reach: 80, cube: [40, 0, -3] }, { how: 'visited' });
    const wide = stageView({ range: CHART.range.max });
    expect(renderToStaticMarkup(<NavChart view={wide} frame={frame} marks={generatedMarks([known])} />)).not.toContain('data-id="E:40,-3:0"');
    const html = renderToStaticMarkup(<NavChart view={wide} frame={frame} marks={[...HAND_MARKS, ...generatedMarks([known], { pinned: true })]} pick="marvel" />);
    expect(onEdge(at(html, 'E:40,-3:0'))).toBe(true);
    expect(li(html, 'marvel')).toContain('data-pick');
  });
  // (its light is the stage's canvas's now, as every place's is: paint.js)
  it('draws a generated system as the hand-made stars are: a star, a place to pick, and its type said', () => {
    const marks = generatedMarks([chartRow({ id: 'E:1,0:3', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [20000, 0, 0], color: '#ffd27a', reach: 80, cube: [1, 0, 0] })]);
    const html = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={marks} />);
    expect(li(html, 'E:1,0:3')).toContain('data-kind="star"');
    expect(html).toContain('aria-label="Okonkwo, Yellow star system"');
  });
  // (hidden under the core's till the list lights it: its button comes with the light, not before)
  it('gives a generated place under a hand-made one its button only when the list lights it', () => {
    const [x, y, z] = markById('marvel').at;
    const marks = mergeMarks(HAND_MARKS, generatedMarks([chartRow({ id: 'E:0,0:7', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [x + 50, y, z], color: '#ffd27a', reach: 80, cube: [0, 0, 0] }, { how: 'named' })]));
    const there = stageView({ focus: [x, y, z], range: 120000 });
    const html = renderToStaticMarkup(<NavChart view={there} frame={frame} marks={marks} />);
    expect(li(html, 'E:0,0:7')).toContain('data-under');
    expect(html).toMatch(/data-id="E:0,0:7"[^>]*><\/li>/);
    const lit = renderToStaticMarkup(<NavChart view={there} frame={frame} marks={marks} hover="E:0,0:7" />);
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
    free(renderToStaticMarkup(<NavChart view={close} frame={frame} marks={dock} />), 'E:0,0:9', 'alone');
    for (const more of over) free(renderToStaticMarkup(<NavChart view={close} frame={frame} marks={mergeMarks(liveMarks({ ship, ...more }), dock)} />), 'E:0,0:9', Object.keys(more)[0]);
    // (a pilot in a system you know, out at the universe's level)
    const wide = stageView({ range: CHART.range.max });
    const known = generatedMarks([row('E:4,0:2', 'system', 'star', [400000, 0, 0], 'visited')]);
    const pilot = liveMarks({ ship, pilots: [{ id: 'b', x: 400000, y: 0, z: 0 }] });
    free(renderToStaticMarkup(<NavChart view={wide} frame={frame} marks={mergeMarks(pilot, known)} />), 'E:4,0:2', 'pilot, far out');
  });
  // (a far fight's name is a name like the core's: a generated system's light on it is under it, never drawn on
  // the words; what moves with no name, a convoy or a pilot, still hides none)
  it('hides a generated place under a far fight’s name, never under a convoy’s or a pilot’s dot', () => {
    const fight = liveMarks({ ship, farFights: [{ id: 'f', x: 300, y: 0, z: 0, label: 'Fighting near Nianu' }] });
    const alone = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={fight} />);
    expect(li(alone, fight[0].id)).toContain('data-side="right"');
    const f = toFrame(frame, [project(close, fight[0].at).u, project(close, fight[0].at).v]);
    const w = 'Fighting near Nianu'.length * 6.3 + 10; // (NavChart's measure with no canvas)
    const onName = unproject(close, [(f.x + 9 + w / 2 - frame.cx) / frame.r, (f.y - frame.cy) / frame.r]); // (its name's middle: right of the dot, 6 and 3 off)
    const sys = generatedMarks([chartRow({ id: 'E:0,0:5', place: 'system', kind: 'star', name: 'Nianu', type: 'Yellow star system', at: onName, color: '#ffd27a', reach: 80, cube: [0, 0, 0] })]);
    const html = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={mergeMarks(fight, sys)} />);
    expect(li(html, fight[0].id)).toContain('data-side="right"');
    expect(li(html, 'E:0,0:5')).toContain('data-under');
    const dot = (more) => generatedMarks([chartRow({ id: 'E:0,0:6', place: 'station', kind: 'station', name: 'Kestrel', type: 'Station', at: [3000, 0, 0], color: '#cfe8ff', reach: 20, cube: [0, 0, 0] })]).concat(liveMarks({ ship, ...more }));
    for (const more of [{ traffic: [{ id: 1, kind: 'freighter', x: 3000, y: 0, z: 5 }] }, { pilots: [{ id: 'a', x: 3005, y: 0, z: 0 }] }]) expect(li(renderToStaticMarkup(<NavChart view={close} frame={frame} marks={dot(more)} />), 'E:0,0:6'), Object.keys(more)[0]).not.toContain('data-under');
  });
  // (spec F's failure "the hand-made core buried under generated clutter": at home the map opens on the
  // universe level, 2.2 times wider than the hand-made places need (NavMap.jsx's open view, marks.js's
  // navOpen, since main's 3e884d67e: 961,893 round home, the far regions named), where the places you know
  // crowd the core, and four presses of + bring the neighbourhood, where every system round home does, known
  // or not. On the star chart a part of space's name stands for its worlds from far off, so the core's names
  // there are its neighbourhoods' as much as its places')
  it('keeps every name the core shows round home, on its side, with 120 generated places crowding it', () => {
    const home = spawn(null);
    // (the widest look, which the map opened on till it opened close in on the ship: everything, 2.2 times over)
    expect(levelOf(shipView(home).range)).toBe('system');
    const open = { ...openView(home), range: openView(home).range * STAGE.open };
    const near = [1, 2, 3, 4].reduce((v) => zoomBy(v, ZOOM_STEP), open);
    expect([levelOf(open.range), levelOf(near.range)]).toEqual(['universe', 'neighbourhood']);
    const sys = (i, at, how) => chartRow({ id: `E:0,0:${i}`, place: 'system', kind: 'star', name: `Star ${i}`, type: 'Yellow star system', at, color: '#ffd27a', reach: 80, cube: [0, 0, 0] }, { how });
    const handy = HAND_MARKS.filter((m) => m.name);
    // (`lit`: how many of the crowd are on the chart, neither under the core nor in a crowd of lights; at the
    // open view the places you know round home are all under the core's knot of lights and names)
    // (and fewer of them at the neighbourhood's zoom since the Core's five wonders are all named: 2026-12-05)
    for (const [v, how, least, lit] of [[open, 'named', 5, 0], [near, null, 8, 3], [near, 'named', 8, 3]]) {
      const beside = handy.flatMap((m, i) => [[600, 0], [-600, 0], [0, 600]].map(([dx, dz], k) => sys(i * 3 + k, [m.at[0] + dx, m.at[1], m.at[2] + dz], how)));
      const ring = Array.from({ length: 120 }, (_, i) => sys(500 + i, [home.x + 30000 * Math.cos(i), home.y, home.z + 30000 * Math.sin(i)], how));
      // (half beside the core's places, half on a ring round home: the beside alone come to more than 120)
      const rows = [...beside.slice(0, 60), ...ring.slice(0, 60)];
      const paint = (marks) => renderToStaticMarkup(<NavChart view={v} frame={frame} marks={marks} ship={home} />);
      const alone = paint(HAND_MARKS);
      const crowded = paint(mergeMarks(HAND_MARKS, generatedMarks(rows)));
      const side = (html, id) => li(html, id).match(/data-side="(\w+)"/)?.[1];
      const named = handy.filter((m) => li(alone, m.id) && !li(alone, m.id).includes('data-quiet'));
      expect(named.length, levelOf(v.range)).toBeGreaterThanOrEqual(least);
      for (const m of named) {
        expect(li(crowded, m.id), m.id).not.toContain('data-quiet');
        expect(side(crowded, m.id), m.id).toBe(side(alone, m.id));
      }
      // (the crowd is still on the chart: those on the core's dots and names under them, the rest lit)
      expect(crowded).toContain('data-under');
      expect(rows.filter((r) => li(crowded, r.id) && !li(crowded, r.id).includes('data-under')).length, levelOf(v.range)).toBeGreaterThanOrEqual(lit);
    }
  });
});

// (the star chart thins names where places crowd; lane 6b's generated places give way to the core: the two
// together, so a generated place never thins a hand-made name, one hidden under the core thins nothing, and
// what moves and the places thin only their own names)
describe('the thinning, with the generated places giving way', () => {
  const close = stageView({ range: 5000 });
  const atPx = (x, y) => unproject(close, [(x - frame.cx) / frame.r, (y - frame.cy) / frame.r]);
  const hand = { id: 'dock', kind: 'station', name: 'Dockyard', at: atPx(frame.cx, frame.cy), priority: 40, color: '#cfe8ff', levels: ['system'], shape: 'dot', pickable: true };
  const gen = (id, x, y, priority = 20) => ({ id, kind: 'world', name: `World ${id.slice(-1)}`, at: atPx(x, y), priority, color: '#8a6', levels: ['system'], shape: 'dot', pickable: true, generated: true, tags: [] });
  it('never lets a generated place, however rich, thin a hand-made name', () => {
    // (a planet round the ship with every trait ranks 44, over a station's 40: it still gives way)
    const html = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[hand, gen('E:0,0:1:1', frame.cx - 30, frame.cy, 44)]} />);
    expect(li(html, 'dock')).not.toContain('data-quiet');
  });
  // (a crowd of generated lights is left off till the chart closes on it; a place beside a part of space's
  // name is no crowd: it keeps its light, its own name waiting for a hover, as the core's worlds do)
  it('keeps a place you know beside a neighbourhood’s name on the chart, its name thinned', () => {
    const part = { id: 'chart:somewhere', kind: 'region', name: 'Hero Reach', at: atPx(frame.cx, frame.cy), priority: 72, color: '#ffd9a0', levels: ['system'], shape: 'dot', pickable: false };
    const html = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[part, gen('E:0,0:1:1', frame.cx, frame.cy + 30)]} />);
    expect(li(html, 'E:0,0:1:1')).toContain('data-quiet');
    expect(html).toMatch(/data-id="E:0,0:1:1"[^>]*><button type="button" class="navmap-place"/);
  });
  // (main's planets round the ship, from where(), beside the scene's chart's systems: from the neighbourhood a
  // system is its star, its planets coming in as the chart closes on it, however rich they are)
  it('ranks a generated system over the planets round it, so its star stands for them from further out', () => {
    const star = generatedMarks([chartRow({ id: 'E:1,0:0', place: 'system', kind: 'star', name: 'Ledex', type: 'Yellow star system', at: atPx(frame.cx, frame.cy), color: '#ffd27a', reach: 80, cube: [1, 0, 0] })]).map((m) => ({ ...m, levels: ['system'] }));
    const rich = planetMarks([{ id: 'E:1,0:0:2', name: 'Taecle', at: atPx(frame.cx + 30, frame.cy), color: '#88aa66', tags: ['anomaly', 'rare', 'exotic', 'ruins', 'secret', 'station'] }]).map((m) => ({ ...m, levels: ['system'] }));
    const html = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[...rich, ...star]} />);
    expect(li(html, 'E:1,0:0')).not.toBe('');
    expect(li(html, 'E:1,0:0')).not.toContain('data-quiet');
    expect(li(html, 'E:1,0:0:2')).toBe('');
  });
  // (what moves is the chart's news, named over the places as lane 6b drew it: a flare on the system picked
  // keeps its name beside the pick's, and a fight by a station its own; two of what moves still thin each other)
  it('lets no place thin the name of what moves, the pick’s included', () => {
    const [x, y, z] = atPx(frame.cx, frame.cy);
    const star = generatedMarks([chartRow({ id: 'E:1,0:0', place: 'system', kind: 'star', name: 'Ledex', type: 'Red dwarf system', at: [x, y, z], color: '#ffd27a', reach: 80, cube: [1, 0, 0] })]).map((m) => ({ ...m, levels: ['system'] }));
    const flare = liveMarks({ ship: { x: 0, y: 0, z: 0 }, events: [{ id: 'flare:1', kind: 'flare', name: 'A solar flare', x, y, z }] });
    const picked = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[...flare, ...star]} pick="E:1,0:0" />);
    expect(li(picked, 'E:1,0:0')).not.toContain('data-quiet');
    expect(li(picked, 'event:flare:1')).not.toContain('data-quiet');
    expect(li(picked, 'event:flare:1')).toMatch(/data-side="\w+"/);
    const [fx, fy, fz] = atPx(frame.cx + 30, frame.cy + 20);
    const fights = liveMarks({ ship: { x: 0, y: 0, z: 0 }, farFights: [{ id: 'f1', x: fx, y: fy, z: fz, label: 'Fighting near Dockyard' }, { id: 'f2', x: fx, y: fy, z: fz + 1, label: 'Fighting near the Docks' }] });
    const docked = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[hand, ...fights]} />);
    expect(li(docked, 'dock')).not.toContain('data-quiet');
    expect(fights.filter((m) => li(docked, m.id).includes('data-quiet'))).toHaveLength(1);
  });
  // (the pick and the place lit from the list are weighed before everything else, the core's names
  // included: a generated system picked or hovered beside a hand-made world keeps its name, and the
  // world's gives way to it, so the two never stand side by side, running into each other)
  it('names a generated place picked or lit from the list, and the world beside it keeps its name too', () => {
    const world = { id: 'nearby', kind: 'world', name: 'Nearworld', at: atPx(frame.cx, frame.cy), priority: 60, color: '#fff', levels: ['system'], shape: 'dot', pickable: true };
    const star = generatedMarks([chartRow({ id: 'E:1,0:0', place: 'system', kind: 'star', name: 'Ledex', type: 'Yellow star system', at: atPx(frame.cx - 25, frame.cy), color: '#ffd27a', reach: 80, cube: [1, 0, 0] })]).map((m) => ({ ...m, levels: ['system'] }));
    const alone = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[world, ...star]} />);
    expect(li(alone, 'nearby')).not.toContain('data-quiet');
    for (const lit of ['pick', 'hover']) {
      const html = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[world, ...star]} {...{ [lit]: 'E:1,0:0' }} />);
      expect(li(html, 'E:1,0:0'), lit).toMatch(/data-side="\w+"/);
      expect(li(html, 'E:1,0:0'), lit).not.toContain('data-quiet');
      // (the world beside it is one of the portfolio's: it keeps its name too, beside it or set off on a leader)
      expect(li(html, 'nearby'), lit).not.toContain('data-quiet');
    }
  });
  it('lets one hidden under the core thin nothing', () => {
    // (one on the far end of the station's name, under it and hidden; another a little below it, clear of the station)
    const html = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[hand, gen('E:0,0:1:1', frame.cx + 60, frame.cy, 29), gen('E:0,0:1:2', frame.cx + 60, frame.cy + 45)]} />);
    expect(li(html, 'dock')).toContain('data-side="right"');
    expect(li(html, 'E:0,0:1:1')).toContain('data-under');
    expect(li(html, 'E:0,0:1:2')).not.toBe('');
  });
  // (hidden only under what is drawn: a name the thinning takes off hides nothing, so a generated place on
  // it is back on the chart, weighed and named with the rest; the light of a place thinned is still drawn,
  // and one on it stays under it)
  it('hides a generated place only under a name or a light that is drawn', () => {
    // (a world on the very spot the station stands on: the one hand-made name that takes another's)
    const big = { id: 'big', kind: 'world', name: 'Big', at: atPx(frame.cx - 6, frame.cy), priority: 60, color: '#fff', levels: ['system'], shape: 'dot', pickable: true };
    const dock = { ...hand, name: 'Dockyard Station' };
    const star = (id, x) => generatedMarks([chartRow({ id, place: 'system', kind: 'star', name: 'Ledex', type: 'Yellow star system', at: atPx(x, frame.cy), color: '#ffd27a', reach: 80, cube: [1, 0, 0] })]).map((m) => ({ ...m, levels: ['system'] }));
    const draw = (marks) => renderToStaticMarkup(<NavChart view={close} frame={frame} marks={marks} />);
    const two = draw([dock, ...star('E:1,0:0', frame.cx + 70)]);
    expect(li(two, 'dock')).toContain('data-side="right"');
    expect(li(two, 'E:1,0:0')).toContain('data-under');
    // (the world beside the station thins its name: the star on it is named, with its light and its button)
    const three = draw([big, dock, ...star('E:1,0:0', frame.cx + 70)]);
    expect(li(three, 'dock')).toContain('data-quiet');
    expect(li(three, 'E:1,0:0')).not.toContain('data-under');
    expect(li(three, 'E:1,0:0')).toMatch(/data-side="\w+"/);
    expect(three).toMatch(/data-id="E:1,0:0"[^>]*><button type="button" class="navmap-place"/);
    // (on the thinned station's own light)
    expect(li(draw([big, dock, ...star('E:1,0:1', frame.cx + 3)]), 'E:1,0:1')).toContain('data-under');
  });
  // (a place you know pinned at the edge is named at its own rank, after the core's names: it thins none)
  // (main's names wait for a hover where the plane's light is under 0.7; a place you know that's pinned or
  // picked is the chart's to keep, named wherever it is)
  it('names a place you know pinned or picked out where a name waits for a hover', () => {
    const z = -400000;
    expect(lightAt(-z / view.range)).toBeGreaterThan(0.55);
    expect(lightAt(-z / view.range)).toBeLessThan(0.7);
    const world = { id: 'w', kind: 'world', name: 'Faraway', at: [-60000, 0, z], priority: 60, color: '#fff', levels: ['neighbourhood'], pickable: true };
    const row = chartRow({ id: 'E:0,-3:0', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [60000, 0, z], color: '#ffd27a', reach: 80, cube: [0, 0, -3] }, { how: 'visited' });
    const pinned = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={[world, ...generatedMarks([row], { pinned: true })]} />);
    expect(li(pinned, 'w')).toContain('data-quiet'); // (a hand-made world out there is a light, its name for a hover)
    expect(li(pinned, 'E:0,-3:0')).toMatch(/data-side="\w+"/);
    expect(li(pinned, 'E:0,-3:0')).not.toContain('data-quiet');
    const picked = renderToStaticMarkup(<NavChart view={view} frame={frame} marks={[world, ...generatedMarks([row])]} pick="E:0,-3:0" />);
    expect(li(picked, 'E:0,-3:0')).toContain('data-pick');
    expect(li(picked, 'E:0,-3:0')).not.toContain('data-quiet');
  });
  it('never lets a pinned generated place thin a hand-made name', () => {
    const row = chartRow({ id: 'E:1,0:0', place: 'system', kind: 'star', name: 'Ledex', type: 'Yellow star system', at: atPx(frame.cx, frame.cy + 30), color: '#ffd27a', reach: 80, cube: [1, 0, 0] }, { how: 'visited' });
    for (const pinned of [false, true]) {
      const html = renderToStaticMarkup(<NavChart view={close} frame={frame} marks={[hand, ...generatedMarks([row], { pinned }).map((m) => ({ ...m, levels: ['system'] }))]} />);
      expect(li(html, 'dock'), `pinned: ${pinned}`).not.toContain('data-quiet');
      // (pinned, it's named beside the station; not, it's in the station's crowd, off till the chart closes on it)
      expect(li(html, 'E:1,0:0').includes('data-side'), `pinned: ${pinned}`).toBe(pinned);
    }
  });
  // (a hand-made name hides a place you know under it, as the core's names do, out at the universe's level too)
  it('hides a place you know under a hand-made world’s name', () => {
    const wide = stageView({ focus: [4e6, 0, 0], range: 1e6 });
    const pxOf = (x, y) => unproject(wide, [(x - frame.cx) / frame.r, (y - frame.cy) / frame.r]);
    const world = { id: 'w', kind: 'world', name: 'The Pale Reach', at: pxOf(frame.cx, frame.cy), priority: 60, color: '#fff', levels: ['universe'], shape: 'dot', pickable: true };
    const alone = renderToStaticMarkup(<NavChart view={wide} frame={frame} marks={[world]} />);
    const [lx, ly] = /--lx:(-?[\d.]+)px;--ly:(-?[\d.]+)px/.exec(alone).slice(1).map(Number);
    const end = [frame.cx + lx + 'The Pale Reach'.length * 6.3, frame.cy + ly + 10]; // (its name's right end: NavChart's measure with no canvas)
    const known = generatedMarks([chartRow({ id: 'E:40,0:0', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: pxOf(...end), color: '#ffd27a', reach: 80, cube: [40, 0, 0] }, { how: 'visited' })]);
    const core = renderToStaticMarkup(<NavChart view={wide} frame={frame} marks={[world, ...known]} />);
    expect(li(core, 'w')).toContain('data-side="right"');
    expect(li(core, 'E:40,0:0')).toContain('data-under');
  });
});

describe('the chart as an instrument', () => {
  const ship = { x: 0, y: 0, z: 0, heading: 0 };
  const far = markById('marvel');
  it('draws the helm’s course to the point clicked, with a ring where it ends, and no ring for any other course', () => {
    const to = [400, 0, -300];
    const html = draw({ ship, course: { to, drive: 'helm', tag: null } });
    const line = tags(html, 'navmap-course')[0];
    expect(line).toContain('data-drive="helm"');
    const ring = tags(html, 'navmap-helm-goal')[0];
    expect(ring).toBeDefined();
    const p = project(view, to);
    const end = toFrame(frame, [p.u, p.v], { pin: true });
    expect(Number(/cx="([-\d.e]+)"/.exec(ring)[1])).toBeCloseTo(end.x, 4);
    expect(Number(/cy="([-\d.e]+)"/.exec(ring)[1])).toBeCloseTo(end.y, 4);
    expect(Number(/x2="([-\d.e]+)"/.exec(line)[1])).toBeCloseTo(end.x, 4);
    expect(tags(html, 'navmap-eta')).toHaveLength(0);
    expect(tags(draw({ ship, course: { to, drive: 'plot', tag: null } }), 'navmap-helm-goal')).toHaveLength(0);
    expect(tags(draw({ ship: null, course: { to, drive: 'helm', tag: null } }), 'navmap-helm-goal')).toHaveLength(0);
  });
  it('writes the trip on the course, where the line has room for it, and keeps the names off it', () => {
    const html = draw({ ship, pick: far.id, course: { to: far.at, drive: 'plot', tag: '18 s · 5,200 ship-lengths' } });
    const tag = tags(html, 'navmap-eta')[0];
    expect(tag).toBeDefined();
    expect(tag).toContain('data-drive="plot"');
    expect(tag).toContain('aria-hidden="true"');
    expect(html).toContain('>18 s · 5,200 ship-lengths</span>');
    // (two fifths of the way from the ship: the ship is at the focus)
    const p = project(view, far.at);
    const to = toFrame(frame, [p.u, p.v], { pin: true });
    const m = /left:([-\d.e]+)%;top:([-\d.e]+)%/.exec(tag);
    expect(Number(m[1])).toBeCloseTo(((frame.cx + (to.x - frame.cx) * 0.4) / frame.w) * 100, 4);
    expect(Number(m[2])).toBeCloseTo(((frame.cy + (to.y - frame.cy) * 0.4) / frame.h) * 100, 4);
    // (no tag, or a course too short to write it on, or no ship: none)
    expect(tags(draw({ ship, pick: far.id, course: { to: far.at, drive: 'plot' } }), 'navmap-eta')).toHaveLength(0);
    expect(tags(draw({ ship, course: { to: [10, 0, 10], drive: 'plot', tag: '1 s' } }), 'navmap-eta')).toHaveLength(0);
    expect(tags(draw({ ship: null, course: { to: far.at, drive: 'plot', tag: '1 s' } }), 'navmap-eta')).toHaveLength(0);
  });
  it('puts no name under the trip it writes on the course', () => {
    // (a place right where the tag goes, two fifths along a course 400 px long: its name, on its right with no tag,
    // is set off on a leader once the tag is there)
    const there = { id: 'there', kind: 'world', name: 'There', at: unproject(view, [160 / frame.r, 0]), priority: 1, color: '#fff', levels: ['neighbourhood'], pickable: true };
    const to = unproject(view, [400 / frame.r, 0]);
    const side = (tag) => /data-side="([a-z]+)"/.exec(li(renderToStaticMarkup(<NavChart view={view} frame={frame} marks={[there]} ship={ship} course={{ to, drive: 'plot', tag }} />), 'there'))?.[1];
    expect(side(null)).toBe('right');
    expect(side('18 s · 5,200 ship-lengths')).toBe('lead');
  });
  it('frames its readouts as one strip, the tools beside it', () => {
    const html = draw({ ship, readout: 'Sector 0, 0, 0', helmNote: 'W A S D to drive', tools: { onZoomIn() {}, onZoomOut() {} } });
    const strip = html.slice(html.indexOf('class="navmap-strip"'), html.indexOf('class="navmap-tools"'));
    expect(strip).toContain('Sector 0, 0, 0');
    expect(strip).toContain('navmap-scale');
    expect(strip).toContain('navmap-helm');
    expect(html.indexOf('class="navmap-strip"')).toBeLessThan(html.indexOf('class="navmap-tools"'));
  });
  it('says when the helm is held, so a narrow stage keeps that and not the keys', () => {
    const held = draw({ ship, readout: 'Sector 0, 0, 0', helmNote: 'Jammed: the helm is held', helmHeld: true });
    expect(held).toMatch(/<p class="navmap-readout navmap-helm" data-held="true">Jammed: the helm is held<\/p>/);
    // (under way, it's under way, held or not)
    expect(draw({ ship, readout: 'Sector 0, 0, 0', helmNote: 'Jammed: the helm is held', helmHeld: true, driving: true })).not.toContain('data-held');
  });
  it('rings the ship with a reticle, but not when it is pinned to the edge', () => {
    expect(tags(draw({ ship }), 'navmap-ship-ticks')).toHaveLength(1);
    const d = tags(draw({ ship }), 'navmap-ship-ticks')[0].match(/d="([^"]+)"/)[1];
    expect(d.match(/M/g)).toHaveLength(36);
    expect(tags(draw({ ship: { x: 9e6, y: 2e5, z: 0, heading: 0 } }), 'navmap-ship-ticks')).toHaveLength(0);
  });
});
