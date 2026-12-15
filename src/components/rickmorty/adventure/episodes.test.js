import { describe, expect, it } from 'vitest';
import { AREAS, HOTSPOTS, TASKS } from '../world/rules';
import { QUESTS } from '../citadel/story';
import { DESTINATIONS, DIAL } from '../world/dimensions/destinations';
import { EPISODES, READY, START, STEP_TYPES, WINS } from './episodes';
import { CARRIED } from '../planets/saves';
import { PLANET_SITES } from '../planets';

// every step of an episode, an `all`'s parts included
const stepsOf = (e) => e.steps.flatMap((s) => (s.type === 'all' ? [s, ...s.steps] : [s]));
const allSteps = () => EPISODES.flatMap(stepsOf);

describe('the adventure’s episodes', () => {
  it('has thirteen episodes, every one ready', () => {
    expect(EPISODES).toHaveLength(13);
    expect(READY).toBe(13);
    expect(READY).toBe(EPISODES.length);
    expect(new Set(EPISODES.map((e) => e.id)).size).toBe(13);
  });

  it('knows every step it waits for', () => {
    // (C-137's tasks, and those a planet's site took over, each a quest on that site by the same id)
    const carried = Object.entries(CARRIED).flatMap(([planet, ids]) => ids.filter((id) => PLANET_SITES[planet]?.quests?.some((q) => q.id === id)));
    const tasks = new Set([...TASKS.map((t) => t.id), ...carried]);
    const quests = new Set(QUESTS.map((q) => q.id));
    for (const s of allSteps()) {
      expect(STEP_TYPES).toContain(s.type);
      if (s.type === 'task') expect(tasks.has(s.id), s.id).toBe(true);
      if (s.type === 'citadel') expect(quests.has(s.id), s.id).toBe(true);
      if (s.type === 'win') expect(WINS).toContain(s.game);
      if (s.type === 'enter') expect(s.area in AREAS || s.area.startsWith('page:'), s.area).toBe(true);
      if (s.type === 'use') expect(HOTSPOTS.some((h) => h.id === s.id), s.id).toBe(true);
      if (s.type === 'all') expect(s.steps.length).toBeGreaterThan(1);
      expect(s.text.length).toBeGreaterThan(10);
      expect(s.text).not.toMatch(/!/);
    }
  });

  it('says what each step needs: the portal back from a place with a clock, the running order, the first move', () => {
    for (const s of allSteps()) {
      const d = s.type === 'task' && DESTINATIONS.find((x) => x.tasks.some((t) => t.id === s.id));
      if (d && (d.escape || d.collect?.escape)) expect(s.text, s.id).toMatch(/portal/);
    }
    const step = (id) => allSteps().find((s) => s.id === id).text;
    expect(step('cablestudio')).not.toMatch(/every channel/);
    expect(step('cablestudio')).toMatch(/running order/);
    expect(step('heistcon')).toMatch(/crew/);
    expect(step('evilrick')).toMatch(/pods/);
    // (seen is a hunt, not a catch)
    expect(step('gromflomites')).not.toMatch(/seeing you/);
  });

  it('says how to tell our Jerry at the Jerryboree, in its step', () => {
    const step = allSteps().find((s) => s.id === 'jerryboree');
    const ours = DESTINATIONS.find((d) => d.id === 'jerryboree').find.tells.ours; // ('He offers you an apple')
    expect(step.text.toLowerCase()).toContain(ours.toLowerCase().replace(/^he /, ''));
  });

  it('sends a step to the dial place its task is in', () => {
    const dial = new Set(DIAL.map((d) => d.id));
    for (const s of allSteps()) {
      if (s.place) expect(dial.has(s.place), s.place).toBe(true);
      const home = s.type === 'task' && DESTINATIONS.find((d) => d.tasks.some((t) => t.id === s.id));
      if (home) expect(s.place, s.id).toBe(home.id);
    }
  });

  it('opens every dial place, each once', () => {
    const opened = [...START, ...EPISODES.flatMap((e) => e.unlocks)];
    expect(START).toEqual(['customs']);
    expect(new Set(opened).size).toBe(opened.length);
    expect(new Set(opened)).toEqual(new Set(DIAL.map((d) => d.id)));
  });

  it('opens a step’s place before the step comes up', () => {
    EPISODES.forEach((e, i) => {
      const open = new Set([...START, ...EPISODES.slice(0, i).flatMap((x) => x.unlocks)]);
      for (const s of stepsOf(e)) if (s.place) expect(open.has(s.place), `${e.id}: ${s.place}`).toBe(true);
    });
  });

  it('gives each episode a title, and lines to open and close it in the site’s voice', () => {
    for (const e of EPISODES) {
      expect(e.title.length).toBeGreaterThan(2);
      for (const lines of [e.intro, e.outro]) {
        expect(lines.length, e.id).toBeGreaterThan(0);
        for (const [who, text] of lines) {
          expect(['Rick', 'Morty']).toContain(who);
          expect(text.length).toBeGreaterThan(10);
          expect(text).not.toMatch(/!|'|"/);
        }
      }
    }
  });

  it('starts with Wiped, from the street to Customs', () => {
    const [wiped] = EPISODES;
    expect(wiped.title).toBe('Wiped');
    expect(wiped.steps.map((s) => s.id)).toEqual(['diner', 'basement', 'mindblowers', 'customs']);
    expect(wiped.unlocks).toEqual(['annex', 'meeseeksgolf']);
    expect(wiped.steps[0].text).toBe('A Federation agent is in a booth at Shoney’s, up the street. Hear what the Federation wants.');
  });

  it('goes on with Arcade money: Roy, then a walkway cabinet’s target', () => {
    const arcade = EPISODES[1];
    expect(arcade.title).toBe('Arcade money');
    expect(arcade.steps.map((s) => s.id ?? s.game)).toEqual(['roy', 'cabinet']);
    expect(arcade.steps[1]).toMatchObject({ type: 'win', game: 'cabinet', place: 'annex' });
    // (which cabinet: the one that plays)
    expect(arcade.steps[1].text).toContain('Plumbus Smash');
    expect(arcade.unlocks).toEqual(['agency', 'simulation']);
  });

  it('goes on with House guests: Total Rickall, Dr. Wong, then the sewer', () => {
    const guests = EPISODES[2];
    expect(guests.title).toBe('House guests');
    expect(guests.steps.map((s) => s.id)).toEqual(['rickall', 'wong', 'sewer']);
    expect(guests.steps[2]).toMatchObject({ type: 'task', id: 'sewer', place: 'agency' });
    expect(guests.unlocks).toEqual(['microverse', 'anatomy', 'storytrain']);
  });

  it('goes on with Small problems: the Microverse, then Anatomy Park', () => {
    const small = EPISODES[3];
    expect(small.title).toBe('Small problems');
    expect(small.steps.map((s) => s.id)).toEqual(['microverse', 'anatomy']);
    expect(small.steps[0]).toMatchObject({ type: 'task', id: 'microverse', place: 'microverse' });
    expect(small.steps[1]).toMatchObject({ type: 'task', id: 'anatomy', place: 'anatomy' });
    expect(small.unlocks).toEqual(['gromflomites', 'fortress']);
  });

  it('goes on with Heat: the cruiser’s chase, then the Gromflomite base', () => {
    const heat = EPISODES[4];
    expect(heat.title).toBe('Heat');
    expect(heat.steps.map((s) => s.id ?? s.game)).toEqual(['chase', 'gromflomites']);
    expect(heat.steps[0]).toMatchObject({ type: 'win', game: 'chase' });
    expect(heat.steps[0].place).toBe(undefined); // (the cruiser's in the street: no dial place)
    expect(heat.steps[1]).toMatchObject({ type: 'task', id: 'gromflomites', place: 'gromflomites' });
    expect(heat.unlocks).toEqual(['needful', 'vat', 'nimbus']);
  });

  it('goes on with Bad deals: Needful Things, then the vat of acid', () => {
    const deals = EPISODES[5];
    expect(deals.title).toBe('Bad deals');
    expect(deals.steps.map((s) => s.id)).toEqual(['needful', 'vat']);
    expect(deals.steps[0]).toMatchObject({ type: 'task', id: 'needful', place: 'needful' });
    expect(deals.steps[1]).toMatchObject({ type: 'task', id: 'vat', place: 'vat' });
    expect(deals.unlocks).toEqual(['jerryboree', 'gloopynoops', 'prison']);
  });

  it('goes on with The Jerry problem: the Jerryboree, then St. Gloopy Noops', () => {
    const jerry = EPISODES[6];
    expect(jerry.title).toBe('The Jerry problem');
    expect(jerry.steps.map((s) => s.id)).toEqual(['jerryboree', 'gloopynoops']);
    expect(jerry.steps[0]).toMatchObject({ type: 'task', id: 'jerryboree', place: 'jerryboree' });
    expect(jerry.steps[1]).toMatchObject({ type: 'task', id: 'gloopynoops', place: 'gloopynoops' });
    expect(jerry.unlocks).toEqual(['cablestudio', 'schwifty', 'dream']);
  });

  it('goes on with Prime time: the cable studio, then Get Schwifty', () => {
    const prime = EPISODES[7];
    expect(prime.title).toBe('Prime time');
    expect(prime.steps.map((s) => s.id)).toEqual(['cablestudio', 'schwifty']);
    expect(prime.steps[0]).toMatchObject({ type: 'task', id: 'cablestudio', place: 'cablestudio' });
    expect(prime.steps[1]).toMatchObject({ type: 'task', id: 'schwifty', place: 'schwifty' });
    expect(prime.unlocks).toEqual(['fantasy', 'froopyland', 'dim35c']);
  });

  it('goes on with Fairy tales: Fantasy World, then Froopyland', () => {
    const fairy = EPISODES[8];
    expect(fairy.title).toBe('Fairy tales');
    expect(fairy.steps.map((s) => s.id)).toEqual(['fantasy', 'froopyland']);
    expect(fairy.steps[0]).toMatchObject({ type: 'task', id: 'fantasy', place: 'fantasy' });
    expect(fairy.steps[1]).toMatchObject({ type: 'task', id: 'froopyland', place: 'froopyland' });
    expect(fairy.unlocks).toEqual(['citadel', 'frundles']);
  });

  it('goes on with The Citadel: dial it, then out past the Cop Ricks', () => {
    const citadel = EPISODES[9];
    expect(citadel.title).toBe('The Citadel');
    expect(citadel.steps.map((s) => s.type)).toEqual(['enter', 'citadel']);
    expect(citadel.steps[0]).toMatchObject({ type: 'enter', area: 'page:/c-137/citadel', place: 'citadel' });
    expect(citadel.steps[1]).toMatchObject({ type: 'citadel', id: 'citadelout' });
    expect(citadel.unlocks).toEqual(['birdworld', 'gearworld', 'pluto', 'squanch']);
  });

  it('goes on with The sector: its four planets in any order', () => {
    const sector = EPISODES[10];
    expect(sector.title).toBe('The sector');
    expect(sector.steps).toHaveLength(1);
    expect(sector.steps[0].type).toBe('all');
    expect(sector.steps[0].steps.map((s) => [s.type, s.id, s.place])).toEqual([
      ['task', 'birdworld', 'birdworld'],
      ['task', 'gearworld', 'gearworld'],
      ['task', 'pluto', 'pluto'],
      ['task', 'squanch', 'squanch'],
    ]);
    expect(sector.unlocks).toEqual(['heistcon', 'vindicators']);
  });

  it('goes on with Big score: Heist-Con, then the Vindicators', () => {
    const big = EPISODES[11];
    expect(big.title).toBe('Big score');
    expect(big.steps.map((s) => s.id)).toEqual(['heistcon', 'vindicators']);
    expect(big.steps[0]).toMatchObject({ type: 'task', id: 'heistcon', place: 'heistcon' });
    expect(big.steps[1]).toMatchObject({ type: 'task', id: 'vindicators', place: 'vindicators' });
    expect(big.unlocks).toEqual(['blooddome', 'evilrick']);
  });
});
