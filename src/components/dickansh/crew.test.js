import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIRST_LOOK, LOOK_KEY, WHO_KEY, YOU, createCrew, lookOffWire, nextWho } from './crew';

// the universe's face, as far as the crew asks of it
const PARTY = {
  cruiser: [
    { id: 'rick', name: 'Rick', src: { meshy: 'rick' } },
    { id: 'morty', name: 'Morty', src: { meshy: 'morty' } },
  ],
  rv: [
    { id: 'walt', name: 'Walt', src: { url: '/walt.glb' } },
    { id: 'jesse', name: 'Jesse', src: { url: '/jesse.glb' } },
  ],
  falcon: [
    { id: 'chewie', name: 'Chewie', src: { rig: 'chewie' } },
    { id: 'han', name: 'Han', src: { rig: 'han' } },
  ],
  xwing: [
    { id: 'luke', name: 'Luke', src: { rig: 'luke' } },
    { id: 'artoo', name: 'Artoo', src: { built: 'artoo' } },
  ],
};
const WEARS = ['rick', 'morty', 'walt', 'jesse'];
const face = (over = {}) => {
  const f = {
    PARTY,
    SHIP_KEY: 'ship',
    parseShip: (id) => (id in PARTY ? id : null),
    // (kept looks: this browser's, by who)
    lookFor: vi.fn((who) => (WEARS.includes(who) ? { body: `${who}-kept` } : null)),
    crewCast: () => ({ load: vi.fn(async () => {}) }),
    loadCrewFigure: vi.fn(async (spec) => ({ model: {}, of: spec.id })),
    builtFigure: vi.fn((spec) => ({ model: {}, built: spec.src.built })),
    ...over,
  };
  return f;
};
const store = (kept) => vi.stubGlobal('window', { localStorage: { getItem: (k) => (k in kept ? JSON.stringify(kept[k]) : null), setItem: () => {} } });

afterEach(() => vi.unstubAllGlobals());

describe('who walks the hall', () => {
  it('is the first of the ship you fly, in the look kept for them', async () => {
    store({ ship: 'rv' });
    const f = face();
    const mine = await createCrew({ load: async () => f }).mine();
    expect(mine).toEqual({ party: [{ id: 'walt', name: 'Walt' }, { id: 'jesse', name: 'Jesse' }, YOU], index: 0, id: 'walt', look: { body: 'walt-kept' } });
  });

  it('is the other of the two once you have changed', async () => {
    store({ ship: 'cruiser', [WHO_KEY]: 1 });
    const mine = await createCrew({ load: async () => face() }).mine();
    expect(mine.id).toBe('morty');
    expect(mine.look).toEqual({ body: 'morty-kept' });
  });

  it('is the Falcon’s, with no look, where no ship was ever chosen', async () => {
    store({});
    const mine = await createCrew({ load: async () => face() }).mine();
    expect(mine.id).toBe('chewie');
    expect(mine.look).toBeNull();
  });
});

describe('walking as yourself', () => {
  it('is the third choice, in the look you kept', async () => {
    store({ ship: 'cruiser', [WHO_KEY]: 2, [LOOK_KEY]: { body: 'woman', shirt: 'teal', legs: 'denim' } });
    const f = face();
    const mine = await createCrew({ load: async () => f }).mine();
    expect(mine).toMatchObject({ index: 2, id: 'you', look: { body: 'woman', shirt: 'teal', legs: 'denim' } });
    expect(f.lookFor).not.toHaveBeenCalled();
  });

  it('is in the first look where none was kept, or the one kept is no look', async () => {
    store({ [WHO_KEY]: 2, [LOOK_KEY]: { body: 'dragon', shirt: 'gold' } });
    expect((await createCrew({ load: async () => face() }).mine()).look).toEqual(FIRST_LOOK);
  });

  it('goes round the ship’s two and yourself', () => {
    const party = [{ id: 'rick' }, { id: 'morty' }, YOU];
    expect(nextWho({ party, index: 0 })).toBe(1);
    expect(nextWho({ party, index: 1 })).toBe(2);
    expect(nextWho({ party, index: 2 })).toBe(0);
  });
});

describe('a figure made', () => {
  it('wears the look handed in, whichever of the four it is', async () => {
    const f = face();
    const crew = createCrew({ load: async () => f });
    await crew.make('jesse', { body: 'jesselab' });
    await crew.make('rick', { body: 'cowboyrick' });
    expect(f.loadCrewFigure.mock.calls[0][2]).toEqual({ jesse: { body: 'jesselab' } });
    expect(f.loadCrewFigure.mock.calls[1][2]).toEqual({ rick: { body: 'cowboyrick' } });
  });

  it('never wears what this browser keeps: a friend who sent no look is as the show has them', async () => {
    const f = face();
    await createCrew({ load: async () => f }).make('walt', null);
    // (looks are given, so the universe reads none of its own)
    expect(f.loadCrewFigure.mock.calls[0][2]).toEqual({ walt: null });
    expect(f.lookFor).not.toHaveBeenCalled();
  });

  it('is the stand-in the landing builds where the model can’t be had', async () => {
    const f = face({ loadCrewFigure: vi.fn(async () => null) });
    const crew = createCrew({ load: async () => f });
    expect((await crew.make('han')).fig.built).toBe('han');
    expect((await crew.make('artoo')).fig.built).toBe('artoo');
  });

  it('is one of the site’s own people, in your look, where the model can’t be had and a person can', async () => {
    const f = face({ loadCrewFigure: vi.fn(async () => null) });
    const person = vi.fn(async (look) => ({ model: {}, own: look }));
    const crew = createCrew({ load: async () => f, person });
    const han = await crew.make('han', { body: 'woman', shirt: 'teal', legs: 'navy' });
    expect(han.fig.own).toEqual({ body: 'woman', shirt: 'teal', legs: 'navy' });
    expect(han.spec.id).toBe('han'); // (still who they chose, by name)
    expect((await crew.make('artoo')).fig.built).toBe('artoo'); // (Artoo is built, by design)
  });

  it('is Han for someone the universe doesn’t know', async () => {
    const f = face();
    expect((await createCrew({ load: async () => f }).make('nobody')).spec.id).toBe('han');
  });
});

describe('a look off the wire', () => {
  it('is an object small enough to be one, or none', () => {
    expect(lookOffWire({ body: 'rick' })).toEqual({ body: 'rick' });
    expect(lookOffWire('rick')).toBeNull();
    expect(lookOffWire([1])).toBeNull();
    expect(lookOffWire({ body: 'x'.repeat(900) })).toBeNull();
  });
});
