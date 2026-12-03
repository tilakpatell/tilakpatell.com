import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NavChart from './NavChart';
import { project, toFrame } from './projection';
import { HAND_MARKS, markById } from './marks';
import { stageFrame, stageView } from './stage';
import { SHIP_SHAPES } from './shipShapes';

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
  it('keeps the home system’s name on the chart from anywhere, but leaves it to the sun close in', () => {
    expect(li(draw({ view: stageView({ focus: [9e6, 0, 0], range: 120000 }) }), 'chart:home')).not.toBe('');
    expect(li(draw({ view: stageView({ range: 2000 }) }), 'chart:home')).toBe('');
    expect(li(draw({ view: stageView({ focus: [60000, 0, 0], range: 2000 }) }), 'chart:home')).not.toBe('');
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
  it('says what a square of the grid is', () => {
    expect(draw({ view: stageView({ range: 1000000 }), readout: 'Sector 0, 0, 0' })).toContain('A square: 1 sector');
    expect(draw({ readout: 'Sector 0, 0, 0' })).toContain('A square: 1/10 sector');
    expect(draw({ view: stageView({ range: 400 }), readout: 'Sector 0, 0, 0' })).toContain('A square: 1/1,000 sector');
    expect(draw({ view: stageView({ range: 3000000 }), readout: 'Sector 0, 0, 0' })).toContain('A square: 5 sectors');
  });
});

describe('the chart pulled far out', () => {
  it('names the Expanse’s regions across the stage, none of them twice, none of them a place to pick', () => {
    const html = draw({ view: stageView({ range: 6000000 }) });
    const areas = html.match(/<li[^>]*data-kind="area"[^>]*>/g) ?? [];
    expect(areas.length).toBeGreaterThan(8);
    const ids = areas.map((t) => /data-id="([^"]+)"/.exec(t)[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(areas.filter((t) => !t.includes('data-quiet')).length).toBeGreaterThan(3); // (some named, the crowd thinned)
    // closer in there are none of the lattice's: the ship's own ring is the scene's to give
    expect(draw({}).match(/data-kind="area"/g)).toBeNull();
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
    expect(html).toContain('<g transform="rotate(-90) scale(1.5)">'); // (heading 0 is −z: up the plane)
    expect(draw({ ship: { ...ship, heading: -Math.PI / 2 }, shipKind: 'falcon' })).toContain('<g transform="rotate(0) scale(1.5)">');
    expect(draw({ ship, shipKind: 'falcon', view: stageView({ range: 120000, yaw: Math.PI / 2 }) })).toContain('<g transform="rotate(0) scale(1.5)">');
    // looking straight down, it isn't flattened at all
    expect(draw({ ship, shipKind: 'falcon', view: stageView({ range: 120000, pitch: 0 }) })).toContain('<g transform="scale(1 1)">');
  });
  it('has its ring and its engines’ glow', () => {
    const html = draw({ ship, shipKind: 'xwing' });
    expect(tags(html, 'navmap-ship-halo')).toHaveLength(1);
    expect(tags(html, 'navmap-ship-engine')).toHaveLength(SHIP_SHAPES.xwing.engines.length);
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
});

describe('the Expanse’s named regions on the stage', () => {
  it('names a region over its middle, in its colour, with no button and no light of its own', () => {
    const area = { id: 'area:R:1,0', kind: 'area', name: 'The Pale Reach', at: [480000, 0, 120000], priority: 72, color: '#bfe6ff', levels: ['neighbourhood', 'universe'], shape: 'dot', pickable: false };
    const html = renderToStaticMarkup(<NavChart view={stageView({ focus: [400000, 0, 0], range: 400000 })} frame={frame} marks={[area]} />);
    expect(li(html, 'area:R:1,0')).toContain('data-kind="area"');
    expect(html).toContain('class="navmap-place navmap-region-btn navmap-area"');
    expect(html).toContain('The Pale Reach');
    expect(html).not.toContain('<button type="button" class="navmap-place"');
  });
});
