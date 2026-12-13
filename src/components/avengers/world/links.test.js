import { readFileSync } from 'node:fs';
import { matchPath } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { HQ_HOME, HQ_PALETTE, LINKS, PAGE_HOME, backTarget, gameOf, hqState, inHq, linkOf, movedTo, placeAt, placeOf } from './links';
import { PLACES } from './rules';
import { THINGS_TO_DO } from '../../../data/todo';
import { PAGES } from '../../guide/pages';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('the compound’s addresses', () => {
  it('names each building by its place, as the spec’s table does, in the compound’s order', () => {
    expect(HQ_HOME).toBe('/avengers/compound');
    expect(PAGE_HOME).toBe('/avengers');
    expect(Object.fromEntries(LINKS.map((l) => [l.slug, l.id]))).toEqual({ workshop: 'stark', lawn: 'thor', training: 'cap', range: 'hawkeye', operations: 'widow', lab: 'banner', gate: 'spidey', hangar: 'vault' });
    expect(LINKS.map((l) => l.id)).toEqual(PLACES.map((p) => p.id));
  });

  it('goes both ways', () => {
    for (const p of PLACES) {
      const to = linkOf(p.id);
      expect(to, p.id).toMatch(/^\/avengers\/compound\/[a-z]+$/);
      expect(placeOf(to.slice('/avengers/compound/'.length)), p.id).toBe(p.id);
    }
    expect(linkOf('spidey')).toBe('/avengers/compound/gate');
    expect(placeOf('hangar')).toBe('vault');
  });

  it('knows no other slug or place', () => {
    for (const s of ['nowhere', 'stark', 'Gate', 'gate/', ' gate', '', undefined, null, 7]) expect(placeOf(s), String(s)).toBe(null);
    for (const id of ['nobody', 'gate', '', undefined, null]) expect(linkOf(id), String(id)).toBe(null);
  });

  it('names each game as its own title screen does', () => {
    expect(LINKS.map((l) => l.game)).toEqual(['Repulsor Range', 'Hold the Lawn', 'Ricochet', 'Trick Shot', 'Infiltration', 'Smash Run', 'Thwip!', 'Tesseract Run']);
    expect(gameOf('cap')).toBe('Ricochet');
    expect(gameOf('nobody')).toBe(null);
  });

  it('tells the compound’s addresses from the rest, as the router matches them', () => {
    for (const p of ['/avengers/compound', '/avengers/compound/', '/avengers/compound/gate', '/avengers/compound/gate/', '/avengers/compound/nowhere', '/Avengers/Compound/Gate']) expect(inHq(p), p).toBe(true);
    for (const p of ['/', '/avengers', '/avengers/', '/avengers/gate', '/avengersx', '/avengers/compoundx', '/avengers/compound/gate/deeper', '/middle-earth/moria', '', undefined, null]) expect(inHq(p), String(p)).toBe(false);
  });

  it('sends a building’s old address to its new one, and anything else under the page to the page', () => {
    for (const l of LINKS) expect(movedTo(`/avengers/${l.slug}`), l.slug).toBe(`/avengers/compound/${l.slug}`);
    expect(movedTo('/avengers/gate/')).toBe('/avengers/compound/gate');
    expect(movedTo('/Avengers/Gate')).toBe('/avengers/compound/gate');
    for (const p of ['/avengers/nowhere', '/avengers/stark', '/avengers/gate/deeper']) expect(movedTo(p), p).toBe(PAGE_HOME);
    for (const p of ['/avengers', '/avengers/', '/avengers/compound', '/avengers/compound/gate', '/avengers/citadel', '/Avengers/Citadel/', '/middle-earth', '', undefined, null]) expect(movedTo(p), String(p)).toBe(null);
  });

  it('goes back in the page only from a door the page opened, else puts the compound in its place', () => {
    expect(hqState).toEqual({ hq: true });
    expect(backTarget({ state: hqState, key: 'k1' })).toBe(-1);
    expect(backTarget({ state: { hq: true }, key: 'k1' })).toBe(-1); // reloaded: the entry keeps its state and key
    expect(backTarget({ state: null, key: 'k1' })).toBe(HQ_HOME); // the palette, the checklist, the tour
    expect(backTarget({ state: null, key: 'default' })).toBe('/avengers/compound'); // a shared link, the first entry
    expect(backTarget({ state: hqState, key: 'default' })).toBe('/avengers/compound');
    expect(backTarget({ state: { feed: true }, key: 'k1' })).toBe('/avengers/compound');
    expect(backTarget(undefined)).toBe('/avengers/compound');
  });

  it('is one route App.jsx declares, matched as the router matches, on one page', () => {
    const app = read('../../../App.jsx');
    const pats = [...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*'); // (the not-found page matches anything)
    expect(pats).toContain('/avengers/compound/:place?');
    expect(pats).toContain('/avengers'); // (the page, its own route)
    expect(pats).toContain('/avengers/*'); // (an old address, sent on)
    // the router ranks a static segment over a splat, so the compound's route wins its own addresses
    for (const to of [HQ_HOME, ...LINKS.map((l) => linkOf(l.id))]) expect(pats.filter((p) => p !== '/avengers/*' && matchPath({ path: p, end: true }, to)), to).toEqual(['/avengers/compound/:place?']);
    expect(app).toMatch(/inHq\(pathname\)\s*\?\s*'\/avengers\/compound'/); // pageKey: one page for every address
  });

  it('names the compound and each game for the palette, at its own address', () => {
    expect(HQ_PALETTE.map((r) => [r.id, r.label, r.to])).toEqual([
      ['w-av', 'Avengers HQ', '/avengers/compound'],
      ['w-av-workshop', 'Avengers HQ · Repulsor Range', '/avengers/compound/workshop'],
      ['w-av-lawn', 'Avengers HQ · Hold the Lawn', '/avengers/compound/lawn'],
      ['w-av-training', 'Avengers HQ · Ricochet', '/avengers/compound/training'],
      ['w-av-range', 'Avengers HQ · Trick Shot', '/avengers/compound/range'],
      ['w-av-operations', 'Avengers HQ · Infiltration', '/avengers/compound/operations'],
      ['w-av-lab', 'Avengers HQ · Smash Run', '/avengers/compound/lab'],
      ['w-av-gate', 'Avengers HQ · Thwip!', '/avengers/compound/gate'],
      ['w-av-hangar', 'Avengers HQ · Tesseract Run', '/avengers/compound/hangar'],
      ['w-av-citadel', 'The Citadel at the End of Time', '/avengers/citadel'],
      ['w-av-page', 'Avengers: Doomsday', '/avengers'],
    ]);
    expect(HQ_PALETTE[0].keywords).toMatch(/^marvel avengers compound tower .* world$/);
    expect(HQ_PALETTE.at(-1).keywords).toMatch(/^marvel avengers doomsday [a-z0-9 -]+$/);
    for (const l of LINKS) {
      const r = HQ_PALETTE.find((x) => x.id === `w-av-${l.slug}`);
      expect(r.keywords, r.id).toMatch(/^marvel avengers hq game [a-z0-9 -]+$/);
      expect(r.keywords, r.id).toContain(l.game.toLowerCase().replace('!', ''));
    }
  });

  it('is in the command palette under Worlds, none of it an Easter egg', () => {
    const src = read('../../CommandPalette.jsx');
    expect(src).toMatch(/\.\.\.HQ_PALETTE\.map\(\(r\) => \(\{ \.\.\.r, group: 'Worlds', icon: RiArrowRightLine, run: go\(r\.to\) \}\)\)/);
    expect(src).not.toMatch(/id: 'w-av'/);
  });

  it('is where the checklist and the guide send you for a building', () => {
    expect(THINGS_TO_DO.find((t) => t.id === 'thwip').to).toBe(linkOf('spidey'));
    for (const t of THINGS_TO_DO.filter((t) => t.to.startsWith('/avengers/compound/'))) expect(placeOf(t.to.split('/')[3]), t.id).not.toBe(null);
    const tips = PAGES['/avengers/compound'].tips.map(([, v]) => v).join(' ');
    const slugs = LINKS.map((l) => l.slug);
    expect(tips).toContain(`#${HQ_HOME}/`);
    expect(tips).toContain(`${slugs.slice(0, -1).join(', ')} or ${slugs.at(-1)}`);
  });
  it('reads the building from its address, three parts deep since the compound moved', () => {
    expect(placeAt('/avengers/compound/workshop')).toBe(placeOf('workshop'));
    expect(placeAt('/avengers/compound/workshop')).not.toBe(null);
    expect(placeAt('/avengers/compound')).toBe(null);
    expect(placeAt('/avengers/workshop')).toBe(null);
    expect(placeAt('/avengers')).toBe(null);
  });
});
