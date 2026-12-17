import { describe, expect, it } from 'vitest';
import { GROUP, GROUPS, groupById, groupOf, groupPx, groupStates, rangeToOpen } from './groups';
import { HAND_MARKS, presetView } from './marks';
import { stageFrame, stageView } from './stage';
import { destinationById } from '../nav';
import { WONDERS } from '../deep';

const OPEN = new Set(WONDERS.filter((w) => w.open).map((w) => w.id));

const frame = stageFrame({ w: 1220, h: 880 }, { top: 110, right: 340 });
const at = (range, focus = [0, 0, 0]) => groupStates(stageView({ range, focus }), frame);

describe('the parts of space the hand-made places belong to', () => {
  it('puts every hand-made place of the map’s in one, and only one (the old pocket’s, still in Fly to, in none)', () => {
    // (an open nebula, deep.js's `open`, is no one's: alone in open space, as the Maw is not, in no part of space's group)
    const places = HAND_MARKS.filter((m) => m.pickable && destinationById(m.id)?.sector !== 'rickmorty' && !OPEN.has(m.id));
    for (const m of places) expect(groupOf(m.id), m.id).not.toBeNull();
    const all = GROUPS.flatMap((g) => g.members.filter((id) => !id.startsWith('chart:')));
    expect(new Set(all).size).toBe(all.length);
    // (all of them members of one, but Earth: the Home system's ground, in it and counted among no one's places)
    expect(groupOf('travel')).toBe('chart:home');
    expect(all).not.toContain('travel');
    expect(all.length).toBe(places.length - 1);
  });
  it('knows the Home system’s six stations, the Core round it and the neighbourhoods', () => {
    expect(groupById('chart:home')).toMatchObject({ key: 'home', parent: 'chart:core', sub: '6 stations', levels: ['system'] });
    expect(groupById('chart:home').members).toHaveLength(6);
    expect(groupById('chart:core')).toMatchObject({ key: 'core', name: 'The Core', parent: null, sub: '6 stations, 6 wonders', levels: null, plain: true });
    expect(groupById('chart:core').members).toEqual(expect.arrayContaining(['chart:home', 'maw', 'aurelia', 'glacia', 'wanderer', 'graveyard', 'vault']));
    expect(groupById('chart:heroes').members).toEqual(expect.arrayContaining(['marvel', 'invincible', 'transformers', 'ember']));
    expect(groupOf('rmportal')).toBe('chart:rift'); // (the portal stands by Dimension C-137, in its neighbourhood)
    // (the Curve is a universe of its own, /curve: none of the map's)
    expect(groupById('chart:curve')).toBeNull();
    expect(groupOf('citadel')).toBeNull();
    expect(groupById('nowhere')).toBeNull();
    expect(groupOf('nowhere')).toBeNull();
  });
  it('reaches as far as its furthest member, and a little past', () => {
    for (const g of GROUPS) {
      for (const id of g.members) {
        const m = HAND_MARKS.find((x) => x.id === id);
        expect(Math.hypot(m.at[0] - g.at[0], m.at[2] - g.at[2]), `${id} in ${g.id}`).toBeLessThanOrEqual(g.radius);
      }
    }
  });
  it('is closed while it’s small on the page and open once it’s big, by its size at the chart’s middle', () => {
    const home = groupById('chart:home');
    expect(groupPx(stageView({ range: 1000 }), frame, home)).toBeCloseTo((home.radius / 1000) * frame.r, 9);
    // (wherever the chart is dragged: a group doesn't open and close as it moves up and down the plane)
    expect(groupPx(stageView({ range: 1000, focus: [5000, 0, -9000] }), frame, home)).toBeCloseTo((home.radius / 1000) * frame.r, 9);
    // (900 till the home system's edge moved out with its ring, 2026-12-12: 1.39 times as far; 1,250 and 6,000 till it
    // moved out again with the stations grown to their true size, 2026-12-17: 4.45 times as far)
    expect(at(5600).get('chart:home')).toMatchObject({ open: true, shown: true, caption: true });
    expect(at(26700).get('chart:home')).toMatchObject({ open: false, shown: true, caption: false });
    expect(at(26700).get('chart:core').open).toBe(true);
  });
  it('shows one name for a part of space inside another that is closed: the Core’s, not the Home system’s', () => {
    const far = at(437000);
    expect(far.get('chart:core')).toMatchObject({ open: false, shown: true });
    expect(far.get('chart:home')).toMatchObject({ open: false, shown: false });
    for (const id of ['chart:heroes', 'chart:oldroads', 'chart:earthside', 'chart:stage', 'chart:arcade', 'chart:rift', 'chart:maelstrom']) expect(far.get(id), id).toMatchObject({ open: false, shown: true });
  });
  it('gives the Core no caption once it’s open, and drops any caption that would fill the stage', () => {
    expect(at(60000).get('chart:core')).toMatchObject({ open: true, shown: false });
    expect(at(300).get('chart:home')).toMatchObject({ open: true, shown: false }); // (over GROUP.caption px: it fills the stage)
    expect((groupById('chart:home').radius / 300) * frame.r).toBeGreaterThan(GROUP.caption);
  });
  it('opens a group by its size, and the Home system only where its places are drawn: at a system’s zoom', () => {
    const home = groupById('chart:home');
    expect(rangeToOpen(home, frame.r)).toBe(Math.min((home.radius * frame.r) / GROUP.open, 8000));
    expect(rangeToOpen(groupById('chart:heroes'), frame.r)).toBeCloseTo((groupById('chart:heroes').radius * frame.r) / GROUP.open, 6);
  });
  it('opens on a small stage too: a phone’s chart, by a share of its range', () => {
    const phone = stageFrame({ w: 390, h: 360 });
    expect(phone.r * GROUP.share).toBeLessThan(GROUP.open);
    for (const g of GROUPS.filter((x) => x.key !== 'core')) {
      for (const f of [frame, phone]) expect(groupStates(presetView(g.key, null), f).get(g.id).open, `${g.id} at ${f.w}`).toBe(true);
    }
  });
  it('opens the Core from its name, wide enough to see all of it', () => {
    const v = presetView('core', { x: 0, y: 300, z: 0 });
    expect(v).toMatchObject({ focus: [0, 300, 0], follow: false, lens: 'camera' });
    expect(groupStates(v, frame).get('chart:core').open).toBe(true);
    expect(v.range).toBeGreaterThan(groupById('chart:core').radius);
  });
});
