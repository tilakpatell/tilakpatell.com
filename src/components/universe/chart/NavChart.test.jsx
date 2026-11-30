import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NavChart from './NavChart';
import { project, toFrame } from './projection';
import { HAND_MARKS, markById } from './marks';
import { stageFrame, stageView } from './stage';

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
});
