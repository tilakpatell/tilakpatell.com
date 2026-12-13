import { describe, expect, it } from 'vitest';
import { HOME_EDGE, inLine, loadingWhere, wordsOf } from './loadingWhere';
import { HOME_RADIUS, LAID, SECTORS } from './layout';
import { WONDERS } from './deep';
import { whereOf } from './arrival/where';
import { neighbourhoodById } from './neighbourhoods';
import { UNIVERSE, hash64, leadSystems } from '../expanse/shared/gen';
import { sectorCentre } from '../../lib/space/address';
import { LOADING_WORDS } from './words';

const save = (x, y, z, place = null) => whereOf({ x, y, z, heading: 0.5 }, { place, t: 100 });
const curveAt = (dx, dz) => [SECTORS.rickmorty.origin[0] + dx, 0, SECTORS.rickmorty.origin[2] + dz];

describe('where the loading page says the ship is bound', () => {
  it('takes the page’s pick, then a link, then a pocket, then a save, then the arrival, as the spawn does', () => {
    const saved = save(...curveAt(800, 300));
    expect(loadingWhere({ selected: 'marvel', link: 'aurelia', pocket: 'Marble', saved }).id).toBe('marvel');
    expect(loadingWhere({ link: 'aurelia', pocket: 'Marble', saved }).id).toBe('aurelia');
    expect(loadingWhere({ pocket: 'Marble', saved }).kind).toBe('pocket');
    expect(loadingWhere({ saved }).kind).toBe('resume');
    expect(loadingWhere({}).kind).toBe('arrival');
  });

  it('is bound for a picked world where it was laid, by its world’s name', () => {
    const w = loadingWhere({ selected: 'marvel' });
    expect(w).toMatchObject({ kind: 'bound', chart: 'universe', id: 'marvel', name: 'The Citadel at the End of Time' });
    expect(w.at).toEqual([...LAID.marvel]);
  });

  it('charts the Curve for one of its worlds, a save in it and the Citadel', () => {
    expect(loadingWhere({ selected: 'gazorpazorp' })).toMatchObject({ kind: 'bound', chart: 'curve', name: 'Gazorpazorp' });
    expect(loadingWhere({ link: 'citadel' })).toMatchObject({ chart: 'curve', name: 'The Citadel' });
    const w = loadingWhere({ saved: save(...curveAt(-1500, 2200)) });
    expect(w).toMatchObject({ kind: 'resume', chart: 'curve', name: SECTORS.rickmorty.name });
    expect(w.at[2]).toBeCloseTo(SECTORS.rickmorty.origin[2] + 2200, 1);
  });

  it('is bound for a wonder, and for a generated place by the name the sky gives it', () => {
    const aurelia = WONDERS.find((x) => x.id === 'aurelia');
    expect(loadingWhere({ link: 'aurelia' })).toMatchObject({ kind: 'bound', chart: 'universe', name: 'Aurelia', at: aurelia.at });
    const [sys] = leadSystems(UNIVERSE, 2, 0, 1, 1, { whole: true });
    expect(loadingWhere({ link: 'E:2,1:0' })).toMatchObject({ kind: 'bound', name: sys.name, at: sys.at });
    // (in a pocket universe, its own system there)
    const [mine] = leadSystems(hash64('marble'), 2, 0, 1, 1, { whole: true });
    expect(loadingWhere({ link: 'E:2,1:0', pocket: 'Marble', universe: hash64('marble') })).toMatchObject({ name: mine.name, at: mine.at });
    // (a wonder of a sector's, or a system past the sky's first: its sector's middle, unnamed)
    expect(loadingWhere({ link: 'E:2,1:w0' })).toMatchObject({ kind: 'bound', name: null, at: sectorCentre(2, 0, 1) });
  });

  it('starts a pocket universe at the home system’s edge, whatever is saved', () => {
    expect(loadingWhere({ pocket: 'Marble', saved: save(200000, 0, 100000) })).toEqual({ kind: 'pocket', chart: 'universe', at: [...HOME_EDGE], id: null, name: null });
    expect(HOME_EDGE[2]).toBeGreaterThan(HOME_RADIUS);
  });

  it('goes back where a save left off, named for its place, its region or the home system', () => {
    const [x, y, z] = LAID.marvel;
    expect(loadingWhere({ saved: save(x + 400, y, z, 'marvel') })).toMatchObject({ kind: 'resume', id: 'marvel', name: 'The Citadel at the End of Time' });
    const n = neighbourhoodById('heroes');
    expect(loadingWhere({ saved: save(n.centre[0] + 900, 0, n.centre[2] + 300) }).name).toBe('Hero Reach');
    expect(loadingWhere({ saved: save(0, 40, HOME_RADIUS + 100) }).name).toBe('the home system');
    const far = loadingWhere({ saved: save(7 * 120000 + 3000, 0, -5 * 120000) });
    expect(far).toMatchObject({ kind: 'resume', chart: 'universe' });
    expect(far.at[0]).toBeCloseTo(7 * 120000 + 3000, 1);
  });

  it('takes a save it can’t trust, or none, as the arrival', () => {
    for (const saved of [null, {}, { sector: [0, 0, 0] }, 'here', 42]) expect(loadingWhere({ saved }).kind).toBe('arrival');
    expect(loadingWhere({ saved: { get sector() { throw new Error('no'); } } }).kind).toBe('arrival');
    expect(loadingWhere({}).at).toEqual([...HOME_EDGE]);
  });

  it('takes an id that names nothing as no pick', () => {
    expect(loadingWhere({ selected: 'constructor', link: 'nowhere' }).kind).toBe('arrival');
  });
});

describe('what the loading page says', () => {
  it('titles the chart for what it charts, and says over it where the ship is bound', () => {
    expect(wordsOf(loadingWhere({}))).toEqual({ title: 'Charting the universe', kicker: 'Arriving at the home system', tag: 'You arrive' });
    expect(wordsOf(loadingWhere({ pocket: 'Marble' }), 'Marble')).toEqual({ title: 'Charting Marble', kicker: 'Pocket universe', tag: 'You arrive' });
    expect(wordsOf(loadingWhere({ selected: 'marvel', pocket: 'Marble' }), 'Marble')).toEqual({ title: 'Charting Marble', kicker: 'Pocket universe · Bound for the Citadel at the End of Time', tag: 'The Citadel at the End of Time' });
    expect(wordsOf(loadingWhere({ link: 'maw' }))).toMatchObject({ kicker: 'Bound for the Maw', tag: 'The Maw' });
    expect(wordsOf(loadingWhere({ link: 'E:2,1:w0' }))).toMatchObject({ kicker: 'Bound for deep space', tag: LOADING_WORDS.tags.bound });
    expect(wordsOf(loadingWhere({ saved: save(...curveAt(800, 300)) }))).toEqual({ title: 'Charting the Central Finite Curve', kicker: 'Back where you left off: the Central Finite Curve', tag: 'Your ship' });
    expect(wordsOf(loadingWhere({ saved: save(7 * 120000, 0, 0) })).kicker).toBe('Back where you left off');
  });

  it('reads a name mid-sentence', () => {
    expect(inLine('The Old Roads')).toBe('the Old Roads');
    expect(inLine('Near the Maw')).toBe('near the Maw');
    expect(inLine('Avengers HQ')).toBe('Avengers HQ');
    expect(inLine('Theed')).toBe('Theed');
    expect(inLine(null)).toBe(null);
    expect(inLine('')).toBe(null);
  });
});
