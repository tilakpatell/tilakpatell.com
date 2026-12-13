import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = read('./Avengers.jsx');
const PARTS = ['Masthead', 'Premise', 'Ledger', 'Stones', 'Archive', 'ClockFace', 'Sky'];
const parts = Object.fromEntries(PARTS.map((name) => [name, read(`../components/avengers/page/${name}.jsx`)]));
const all = [page, ...Object.values(parts)].join('\n');

describe('the Doomsday page', () => {
  it('runs top to bottom: the masthead with the wreck over it, the ways in, the premise, the saga, the ledger, the stones, a closed archive, the worlds', () => {
    const at = ['<Masthead', '<Wreck', 'id="dd-ways"', '<Premise', '<Saga', '<Ledger', '<Stones', '<Archive', '<WorldSwitcher'].map((s) => page.indexOf(s));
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
  it('opens one way in, the compound, with a picture of the place the site draws: a wing not built has no panel', () => {
    expect(page.match(/className="dd-way"/g)).toHaveLength(1);
    expect(page).toContain('<Link to={HQ_HOME} className="btn btn-primary">');
    expect(page).toContain("const COMPOUND_STILL = '/avengers/compound.webp';");
    expect(existsSync(new URL('../../public/avengers/compound.webp', import.meta.url))).toBe(true);
    expect(page).toMatch(/<img src=\{COMPOUND_STILL\} alt="[^"]{40,}"/);
  });
  it('leaves the crash to its own layer over the masthead, not inside it, and keeps the Citadel’s door shut', () => {
    expect(parts.Masthead).not.toMatch(/Wreck|wreck/);
    const wreck = read('../components/avengers/page/Wreck.jsx');
    expect(wreck).toContain("lazy(() => import('../../arrival/PageArrival'))");
    expect(wreck).toContain('still={!live}');
    expect(wreck).toContain('downCard()');
    expect(read('../components/HomeLanded.jsx')).toContain('CRASH_PAGES.includes(on.id)');
  });
  it('sizes by the small viewport, never vh', () => {
    expect(read('../styles/lazy/doomsday.css')).not.toMatch(/\d(vh)\b/);
  });
});
