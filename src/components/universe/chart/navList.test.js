import { describe, expect, it } from 'vitest';
import { DESTINATIONS, DRIVES, HYPER } from '../nav';
import { CHART_WORDS, PLACE } from '../words';
import { CHARTED, chartRow, generatedMarks, mergeMarks } from './generated';
import { HAND_MARKS, liveMarks } from './marks';
import { cameraGoes, dimOf, familyView, firstPick, groupsOf, holderLine, lawLines, listOf, markFor, moreOf, panelBack, pickedOf, timesFor } from './navList';
import { FAMILIES, FAMILY_REACH } from '../../../lib/space/families';
import { levelOf } from './projection';

const row = (i, more = {}) => chartRow({ id: `E:1,0:${i}`, place: 'system', kind: 'star', name: `Star ${i}`, type: 'Yellow star system', at: [i * 1000, 0, 0], color: '#ffd27a', reach: 80, cube: [1, 0, 0], ...more });
const ship = { x: 0, y: 0, z: 0, heading: 0, speed: 0 };

describe('the nav map’s list', () => {
  it('fits the outer world and every inner orbit together at system detail', () => {
    for (const f of FAMILIES) {
      const sun = DESTINATIONS.find((d) => d.id === f.sun);
      const world = DESTINATIONS.find((d) => d.id === f.world);
      const { focus, range, follow } = familyView({ follow: true }, sun, world);
      const gap = (d) => Math.hypot(...d.at.map((x, i) => x - focus[i]));
      expect(levelOf(range)).toBe('system');
      expect(gap(sun) + FAMILY_REACH).toBeLessThan(range);
      if (world) expect(gap(world) + world.reach).toBeLessThan(range);
      else expect(focus).toEqual(sun.at); // (Halcyon's, whose named world was Earth: its star in the middle)
      expect(follow).toBe(false);
    }
  });
  it('picks first what the page picked, a hand-made place or any place id, unless the ship is there', () => {
    expect([firstPick('marvel'), firstPick('E:9,0:4'), firstPick('nowhere'), firstPick(null)]).toEqual(['marvel', 'E:9,0:4', null, null]);
    expect(firstPick('marvel', { now: { at: 'marvel' } })).toBeNull();
    expect(firstPick('e:9,0:4', { now: { place: 'E:9,0:4' } })).toBeNull();
  });
  it('shows a known place far off by its light row, plotting a course, till the scene has it', () => {
    const r = row(3);
    expect(pickedOf(r.id, { rowOf: (id) => (id === r.id ? r : null) })).toMatchObject({ id: r.id, name: 'Star 3', type: 'Yellow star system', about: PLACE.plotting, pending: true });
    const found = { ...r, about: 'A yellow star…' };
    expect(pickedOf(r.id, { look: { place: (id) => (id === r.id ? found : null) }, rowOf: () => r })).toBe(found);
    expect(pickedOf('marvel').name).toBe(DESTINATIONS.find((d) => d.id === 'marvel').name);
    expect(pickedOf('E:9,0:4')).toBeNull();
  });
  it('times a place the scene hasn’t found as nothing yet, by every drive, and throws nothing', () => {
    const none = { place: () => null, park: () => null };
    const t = timesFor(ship, 'E:9,0:4', none);
    expect(Object.keys(t).sort()).toEqual(DRIVES.map((d) => d.id).sort());
    expect(Object.values(t).every((v) => v === null)).toBe(true);
    expect(timesFor(null, 'marvel', none)).toEqual({});
  });
  it('times a place the scene has through its lookup’s park, as lane 3’s nav takes it', () => {
    const r = row(9);
    const look = { place: (id) => (id === r.id ? r : null), park: () => ({ x: 9000, y: 0, z: 0, heading: 0, offset: [0, 0, 0] }) };
    const t = timesFor(ship, r.id, look);
    expect(t.hyper).toBe(HYPER.length);
    expect(t.super).toBeGreaterThan(0);
    expect(timesFor(ship, r.id, { place: look.place }).super).toBeNull(); // (a lookup without its park: lane 3's dash)
  });
  it('lists every hand-made place and the first of the generated, generated systems under Star systems', () => {
    const more = Array.from({ length: 80 }, (_, i) => row(i));
    const { found, list, shown } = listOf('all', '', { more });
    expect(found.filter((d) => d.generated)).toHaveLength(80);
    expect(list.filter((d) => d.generated).map((d) => d.id)).toEqual(more.slice(0, CHARTED.list).map((d) => d.id));
    expect(list.filter((d) => !d.generated)).toHaveLength(found.filter((d) => !d.generated).length);
    expect(shown.size).toBe(found.length);
    const groups = groupsOf(list);
    expect(groups.every((g) => g.places.length > 0)).toBe(true);
    const systems = groups.find((g) => g.id === 'system');
    expect(systems.name).toBe('Star systems');
    expect(systems.places.filter((d) => d.generated)).toHaveLength(CHARTED.list);
    expect(listOf('all', 'Star 7', { more }).found.map((d) => d.id)).toContain('E:1,0:7');
  });
  it('lists local Expanse destinations first when given their ids and preserves the other groups', () => {
    const here = row(1);
    const known = row(2);
    const { list } = listOf('all', '', { more: [here, known] });
    const groups = groupsOf(list, new Set([here.id]));
    expect(groups[0]).toMatchObject({ id: 'nearby', name: 'Nearby places', places: [{ id: here.id }] });
    expect(groups[1].id).toBe('station');
    expect(groups.find((g) => g.id === 'system').places.map((d) => d.id)).toContain(known.id);
    expect(groups.flatMap((g) => g.places).filter((d) => d.id === here.id)).toHaveLength(1);
  });
  it('reserves list room for the chart focus when the generated list reaches its cap', () => {
    const more = Object.freeze(Array.from({ length: 70 }, (_, i) => row(i)));
    const here = more.at(-1);
    const defaultList = listOf('all', '', { more }).list;
    const { list, found } = listOf('all', '', { more, nearby: new Set([here.id]) });
    expect(defaultList.some((d) => d.id === here.id)).toBe(false);
    expect(list.filter((d) => d.generated)).toHaveLength(CHARTED.list);
    expect(list[0].id).toBe(here.id);
    expect(found.filter((d) => d.generated).map((d) => d.id)).toEqual(more.map((d) => d.id));
  });
  // (the planets round the ship are on the chart at the neighbourhood level, where the scene's chart has
  // none: a search or a filter finds them in the list as it leaves them lit on the chart)
  it('lists where()’s planets round the ship after the rest, found by name or type, as the chart has them', () => {
    const r = row(1);
    const live = liveMarks({ ship, generated: [{ id: 'E:1,0:0:2', name: 'Taecle', type: 'Rocky world', at: [9000, 0, 0], color: '#88aa66', tags: [] }], cameFrom: { id: 'E:1,0:w12', at: [3000, 0, 0] } });
    const marks = mergeMarks(HAND_MARKS, live, generatedMarks([r]));
    expect(listOf('all', 'taecle', { more: [r], marks }).list.map((d) => d.id)).toEqual(['E:1,0:0:2']);
    expect(listOf('all', 'rocky world', { more: [r], marks }).list.map((d) => d.id)).toContain('E:1,0:0:2');
    const worlds = listOf('world', '', { more: [r], marks });
    expect(groupsOf(worlds.list).find((g) => g.id === 'world').places.at(-1)).toMatchObject({ id: 'E:1,0:0:2', name: 'Taecle', type: 'Rocky world' });
    const all = listOf('all', '', { more: [r], marks });
    expect(all.list.filter((d) => d.generated).map((d) => d.id)).toEqual([r.id, 'E:1,0:0:2']); // (the chart's first, then where()'s)
    expect(all.shown.has('E:1,0:w12')).toBe(false); // (what moves is no place to list)
    // (the list and the chart agree: every place on the chart is listed or dimmed, never both)
    const places = marks.filter((m) => m.pickable && m.kind !== 'came');
    for (const [kind, query] of [['station', ''], ['world', ''], ['all', 'taecle'], ['all', 'star 1']]) {
      const { shown } = listOf(kind, query, { more: [r], marks });
      const dim = dimOf(marks, kind, query, { more: [r] });
      for (const m of places) expect(shown.has(m.id), `${kind} ${query} ${m.id}`).toBe(!dim.has(m.id));
    }
  });
  // (what a search or a filter leaves out goes faint on the chart: the generated places too, where()'s planets
  // round the ship among them, judged by the same filter and search as the list; what moves never)
  it('dims every place on the chart the filter or the search leaves out, but what moves', () => {
    const r = row(1);
    const live = liveMarks({ ship, generated: [{ id: 'E:1,0:0:2', name: 'Taecle', at: [9000, 0, 0], color: '#88aa66', tags: [] }], cameFrom: { id: 'E:1,0:w12', at: [3000, 0, 0] } });
    const marks = mergeMarks(HAND_MARKS, live, generatedMarks([r]));
    const station = DESTINATIONS.find((d) => d.kind === 'station').id;
    expect(dimOf(marks, 'all', '', { more: [r] }).size).toBe(0);
    const stations = dimOf(marks, 'station', '', { more: [r] });
    for (const id of ['E:1,0:0:2', r.id, 'marvel']) expect(stations.has(id), id).toBe(true);
    for (const id of [station, 'E:1,0:w12']) expect(stations.has(id), id).toBe(false);
    const taecle = dimOf(marks, 'all', 'taecle', { more: [r] });
    expect(taecle.has('E:1,0:0:2')).toBe(false);
    for (const id of [r.id, station]) expect(taecle.has(id), id).toBe(true);
    expect(dimOf(marks, 'world', '', { more: [r] }).has('E:1,0:0:2')).toBe(false);
  });
  it('puts the known after the places in view, those nearest the ship first', () => {
    const rows = [row(5), row(1), row(3)];
    const known = [row(1), row(9), row(2)];
    expect(moreOf(rows, known, ship).map((d) => d.id)).toEqual(['E:1,0:1', 'E:1,0:3', 'E:1,0:5', 'E:1,0:9', 'E:1,0:2']);
    expect(moreOf(rows, known, null).map((d) => d.id)).toEqual(['E:1,0:5', 'E:1,0:1', 'E:1,0:3', 'E:1,0:9', 'E:1,0:2']);
  });
  it('puts what the Maw has torn up last, once', () => {
    const torn = [{ ...row(7), torn: { back: 600 } }, { ...row(9), torn: { back: 600 } }];
    const out = moreOf([row(5)], [row(9)], null, torn);
    expect(out.map((d) => d.id)).toEqual(['E:1,0:5', 'E:1,0:9', 'E:1,0:7']);
    expect(out.at(-1).torn).toEqual({ back: 600 });
  });
  it('sends the camera only to a hand-made station or world: a generated place asks for a ship', () => {
    expect(cameraGoes(DESTINATIONS.find((d) => d.kind === 'station'))).toBe(true);
    expect(cameraGoes(DESTINATIONS.find((d) => d.kind === 'wonder'))).toBe(false);
    for (const d of [row(1), row(1, { place: 'station', kind: 'station' }), null]) expect(cameraGoes(d)).toBe(false);
  });
  it('finds the mark a pick reveals: hand-made, on the chart, or a known place’s light row', () => {
    const r = row(4);
    expect(markFor('marvel')?.id).toBe('marvel');
    expect(markFor('e:1,0:4', { merged: generatedMarks([r]) })?.id).toBe('E:1,0:4');
    expect(markFor(r.id, { rowOf: (id) => (id === r.id ? r : null) })).toMatchObject({ id: r.id, pickable: true, generated: true });
    expect(markFor('E:9,0:4', { rowOf: () => null })).toBeNull();
  });
  it('says whose space the ship is in, or nothing', () => {
    expect(holderLine({ id: 'empire', name: 'The Galactic Empire', side: 'starwars' })).toBe(`${PLACE.facts.held} the Galactic Empire`);
    expect(holderLine({ id: 'empire', name: 'The Galactic Empire' })).toBe(CHART_WORDS.holder('The Galactic Empire'));
    for (const none of [null, undefined, {}, { name: 7 }]) expect(holderLine(none)).toBeNull();
  });
  it('says what the law has on you in this sector, and where else there is a price on you', () => {
    for (const none of [null, undefined, {}, { stars: 0, bounty: 0, elsewhere: [] }]) expect(lawLines(none)).toEqual([]);
    expect(lawLines({ stars: 2, bounty: 1450 })).toEqual(['Wanted ★★ in this sector: 1,450 ¢ on your head']);
    expect(lawLines({ stars: 0, bounty: 300 })).toEqual(['300 ¢ on your head in this sector']);
    expect(lawLines({ stars: 0, bounty: 0, lawless: true })).toEqual([CHART_WORDS.law.lawless]);
    expect(lawLines({ stars: 0, bounty: 60, elsewhere: [{ name: 'the Core', bounty: 450 }, { name: 'Hero Reach', bounty: 200 }, { name: '', bounty: 9 }, { name: 'Paid', bounty: 0 }] })).toEqual(['60 ¢ on your head in this sector', 'Bounties elsewhere: the Core 450 ¢, Hero Reach 200 ¢']);
  });
  // (main's `wide` puts the side panel away; lane 6b's search speaks only there, its list, its count, “still
  // finding” and “Nothing by that name”, and a place you know off the chart's ask lights nothing on it; and on
  // a phone the list is the panel, the stage hidden: so each brings the panel back, as a pick does)
  it('brings the side panel back for a pick, a search, a kind or the list', () => {
    const none = { pick: null, query: '', kind: 'all', mode: 'chart' };
    expect(panelBack(none)).toBe(false);
    expect(panelBack({ ...none, query: '  ' })).toBe(false);
    expect(panelBack({ ...none, pick: 'marvel' })).toBe(true);
    expect(panelBack({ ...none, pick: 'E:1,0:4' })).toBe(true);
    expect(panelBack({ ...none, query: 'Ledex' })).toBe(true);
    expect(panelBack({ ...none, kind: 'system' })).toBe(true);
    expect(panelBack({ ...none, mode: 'list' })).toBe(true);
    expect(panelBack({})).toBe(false);
  });
});
