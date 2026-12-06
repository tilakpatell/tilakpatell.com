import { describe, expect, it } from 'vitest';
import { MISSIONS } from './game/areas';
import { DESERT_RELIC, campaignOf, honoursOf, lineOf, peopleOf, planetOf, rolloutOf, standingOf } from './campaign';
import { KEYS } from './record';
import { createRecord } from './record';

const rec = (world = {}, more = {}) => {
  const r = createRecord({ storage: null });
  r.world(world);
  if (more.side) r.setSide(more.side);
  for (const [side, id] of more.relics ?? []) r.relic(side, id);
  for (const [side, level, score] of more.bests ?? []) r.rolloutBest(side, level, score);
  for (const [side, i] of more.reached ?? []) r.rolloutReached(side, i);
  return r.get();
};
const AUTOBOT = ['hold-gates', 'energon-run', 'wake-metroplex', 'defend-pad', 'matrix', 'report', 'mine', 'relic'];
const DECEPTICON = ['kaon-pits', 'kaon-dark', 'kaon-run', 'kaon-zeta'];

describe('the campaign the page shows', () => {
  it('every mission is on one side’s campaign, once', () => {
    const a = campaignOf(rec(), 'autobot');
    const d = campaignOf(rec(), 'decepticon');
    expect(a.missions.map((m) => m.id)).toEqual(AUTOBOT);
    expect(d.missions.map((m) => m.id)).toEqual(DECEPTICON);
    expect(a.total + d.total).toBe(MISSIONS.length);
  });

  it('nothing done: the first missions are open, the rest say what they wait for', () => {
    const c = campaignOf(rec(), 'autobot');
    expect(c.done).toBe(0);
    expect(c.whole).toBe(false);
    expect(c.missions.map((m) => m.state)).toEqual(['next', 'open', 'open', 'locked', 'locked', 'open', 'locked', 'locked']);
    expect(c.next).toMatchObject({ id: 'hold-gates', title: 'Hold the gates', giver: 'Grimlock', place: 'Iacon' });
    expect(c.missions[3].needs).toEqual(['Hold the gates', 'Energon run', 'Wake Metroplex']);
    expect(c.missions[7]).toMatchObject({ place: 'Jasper, Nevada', giver: 'Arcee', needs: ['The energon mine'] });
  });

  it('half done: what is done is done, and the next is the first still open', () => {
    const c = campaignOf(rec({ done: ['hold-gates', 'energon-run', 'wake-metroplex', 'report'] }), 'autobot');
    expect(c.done).toBe(4);
    expect(c.missions.map((m) => m.state)).toEqual(['done', 'done', 'done', 'next', 'locked', 'done', 'open', 'locked']);
    expect(c.next.id).toBe('defend-pad');
    expect(c.missions[3].needs).toEqual([]);
  });

  it('all done: whole, and nothing next', () => {
    const c = campaignOf(rec({ done: [...AUTOBOT, 'kaon-pits'] }), 'autobot');
    expect(c).toMatchObject({ done: 8, total: 8, whole: true, next: null });
    expect(campaignOf(rec({ done: [...AUTOBOT, 'kaon-pits'] }), 'decepticon')).toMatchObject({ done: 1, total: 4, whole: false });
  });

  it('a mission the areas no longer have is not counted', () => {
    expect(campaignOf(rec({ done: ['hold-gates', 'gone-mission'] }), 'autobot').done).toBe(1);
  });

  it('says where the war stands, at nothing, part and all, for each side', () => {
    expect(lineOf(campaignOf(rec(), 'autobot'))).toBe('Iacon is under siege and nothing is done yet. Grimlock is waiting in Iacon: Hold the gates.');
    expect(lineOf(campaignOf(rec({ done: ['hold-gates'] }), 'autobot'))).toBe('1 of 8 missions done. Next: Energon run, from Bumblebee in Iacon.');
    expect(lineOf(campaignOf(rec({ done: AUTOBOT }), 'autobot'))).toBe('All 8 missions done. Iacon stands, and the Matrix is where it belongs.');
    expect(lineOf(campaignOf(rec(), 'decepticon'))).toBe('Kaon is waiting for its lord and nothing is done yet. Soundwave is waiting in Kaon: The pits of Kaon.');
    expect(lineOf(campaignOf(rec({ done: DECEPTICON }), 'decepticon'))).toBe('All 4 missions done. Zeta Prime has fallen, and Kaon answers to you.');
  });
});

describe('what stands', () => {
  it('the Matrix, the desert relic and both wars', () => {
    expect(standingOf(rec())).toEqual({ matrix: false, desertRelic: false, autobot: { done: 0, total: 8 }, decepticon: { done: 0, total: 4 }, whole: false });
    expect(standingOf(rec({ done: ['matrix', 'relic'] }))).toMatchObject({ matrix: true, desertRelic: true });
    expect(standingOf(rec({ done: [...AUTOBOT, ...DECEPTICON] })).whole).toBe(true);
    expect(DESERT_RELIC.mission).toBe('relic');
    expect(MISSIONS.some((m) => m.id === DESERT_RELIC.mission)).toBe(true);
  });
});

describe('who was met', () => {
  it('everyone in the world, once, each with a place and a side', () => {
    const all = peopleOf(rec());
    expect(all.map((p) => p.name)).toEqual(['Bumblebee', 'Jazz', 'Grimlock', 'Jetfire', 'Ultra Magnus', 'Zeta Prime', 'Ratchet', 'Bulkhead', 'Arcee', 'Soundwave', 'Shockwave', 'Barricade', 'Starscream']);
    expect(all.every((p) => !p.met)).toBe(true);
    expect(all.find((p) => p.name === 'Ratchet')).toMatchObject({ place: 'Autobot base, Jasper', side: 'autobot' });
    expect(all.find((p) => p.name === 'Starscream')).toMatchObject({ place: 'Kaon', side: 'decepticon' });
  });

  it('Bumblebee is met in Iacon or at the base', () => {
    expect(peopleOf(rec({ met: ['bee'] })).find((p) => p.name === 'Bumblebee').met).toBe(true);
    expect(peopleOf(rec({ met: ['bumblebee'] })).find((p) => p.name === 'Bumblebee').met).toBe(true);
    expect(peopleOf(rec({ met: ['jazz', 'nobody'] })).filter((p) => p.met).map((p) => p.name)).toEqual(['Jazz']);
  });
});

describe('the planet as this visitor has left it', () => {
  it('an Autobot’s fires die down and the cities light as the missions are done', () => {
    const none = planetOf(rec());
    const half = planetOf(rec({ done: AUTOBOT.slice(0, 4) }));
    const all = planetOf(rec({ done: AUTOBOT }));
    expect(none).toMatchObject({ war: 0.6, cities: 1, energon: 1, caption: 'At war: Iacon under siege' });
    expect(half.war).toBeLessThan(none.war);
    expect(all.war).toBeLessThan(half.war);
    expect(all.war).toBeGreaterThan(0.15); // (the war is never over)
    expect(half.cities).toBeGreaterThan(none.cities);
    expect(all.cities).toBeGreaterThan(half.cities);
    expect(half.caption).toBe('The fires are dying down: 4 of 8');
    expect(all.caption).toBe('Iacon stands: 8 of 8');
  });

  it('a Decepticon’s burns hotter, its cities going dark', () => {
    const none = planetOf(rec({}, { side: 'decepticon' }));
    const all = planetOf(rec({ done: DECEPTICON }, { side: 'decepticon' }));
    expect(none).toMatchObject({ war: 1, cities: 1, energon: 1, caption: 'At war: Kaon stirs' });
    expect(all.war).toBeGreaterThan(none.war);
    expect(all.cities).toBeLessThan(none.cities);
    expect(all.energon).toBeGreaterThan(none.energon);
    expect(all.caption).toBe('Cybertron is Megatron’s: 4 of 4');
    expect(planetOf(rec({ done: DECEPTICON.slice(0, 2) }, { side: 'decepticon' })).caption).toBe('The fires are spreading: 2 of 4');
  });

  it('each side’s planet is its own war: the other’s missions do not move it', () => {
    expect(planetOf(rec({ done: DECEPTICON }))).toMatchObject({ war: 0.6, cities: 1 });
  });
});

describe('Roll out, from the record', () => {
  it('nothing played, then the best run and how far it got', () => {
    expect(rolloutOf(rec(), 'autobot')).toEqual({ best: 0, level: null, reached: 0, stage: 'Jasper, Nevada', played: false });
    const r = rec({}, { bests: [['autobot', 'recruit', 900], ['autobot', 'prime', 4200], ['decepticon', 'autobot', 10]], reached: [['autobot', 2]] });
    expect(rolloutOf(r, 'autobot')).toEqual({ best: 4200, level: 'Prime', reached: 2, stage: 'Kaon, Cybertron', played: true });
    expect(rolloutOf(r, 'decepticon')).toMatchObject({ best: 10, level: 'Autobot', reached: 0, played: true });
  });
});

describe('Cybertron’s achievements', () => {
  it('counts its own, and no other page’s', () => {
    expect(honoursOf(rec())).toEqual({ have: 0, total: 16 });
    const storage = { getItem: (k) => (k === KEYS.achievements ? JSON.stringify(['cyMatrix', 'iacon', 'explorer', 'spacebridge']) : null), setItem: () => {} };
    expect(honoursOf(createRecord({ storage }).get())).toEqual({ have: 3, total: 16 });
  });
});
