import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = read('./Avengers.jsx');
const PARTS = ['Masthead', 'Premise', 'Ledger', 'Stones', 'Archive', 'ClockFace', 'Sky'];
const parts = Object.fromEntries(PARTS.map((name) => [name, read(`../components/avengers/page/${name}.jsx`)]));
const all = [page, ...Object.values(parts)].join('\n');

describe('the Doomsday page', () => {
  it('runs top to bottom: the masthead, the ways in, the premise, the ledger, the stones, a closed archive, the worlds', () => {
    const at = ['<Masthead', 'id="dd-ways"', '<Premise', '<Ledger', '<Stones', '<Archive', '<WorldSwitcher'].map((s) => page.indexOf(s));
    expect(at.every((i) => i > -1), String(at)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(parts.Archive).toMatch(/<details id="dd-archive" className="dd-archive[^>]*>/);
    expect(parts.Archive).not.toMatch(/<details[^>]*\sopen/);
  });
  it('has one title, which a crashed ship can find', () => {
    expect(all.match(/<h1\b/g)).toHaveLength(1);
    expect(parts.Masthead).toMatch(/<h1 className="dd-title" data-page-title/);
  });
  it('moves the clock only by what the visitor holds', () => {
    expect(page).toContain('const state = reading(stoneDeeds(earned));');
    expect(page).toContain('const earned = useStones();');
    expect(all).not.toMatch(/new Date|Date\.now|setInterval/);
  });
  it('draws no 3D and loads no model: HTML, SVG and one 2D canvas', () => {
    expect(all).not.toMatch(/from 'three|@react-three|\.glb|useGLTF|ModelCredits/);
    expect(parts.Sky).toContain("getContext('2d')");
    expect(all.match(/<canvas\b/g)).toHaveLength(1);
  });
  it('runs its sky only while it is on screen, and holds it still for less motion', () => {
    expect(parts.Sky).toContain('const loop = reduced ? null : shownLoop(el, frame');
    const css = read('../styles/lazy/doomsday.css');
    expect(css.match(/@media \(prefers-reduced-motion: reduce\)/g)).toHaveLength(1);
    for (const moving of ['dd-flow', 'dd-ring']) expect(css).toContain(`@keyframes ${moving}`);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.dd-strand, \.dd-meet-ring \{ animation: none; \}/);
  });
  it('opens one way in, the compound: a wing not built has no panel', () => {
    expect(page.match(/className="dd-way"/g)).toHaveLength(1);
    expect(page).toContain('<Link to={HQ_HOME} className="btn btn-primary">');
  });
  it('sizes by the small viewport, never vh', () => {
    expect(read('../styles/lazy/doomsday.css')).not.toMatch(/\d(vh)\b/);
  });
});
