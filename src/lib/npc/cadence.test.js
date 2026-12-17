import { describe, expect, test } from 'vitest';
import { createCadence, fits, outranks, LINE_REST, SPACING, SPEAKER_REST } from './cadence';

const HIT = [
  ['morty', 'Rick, we’re hit!'],
  ['rick', 'It’s a scratch, Morty.'],
];
const BOOST = [['rick', 'Wubba lubba dub dub!', 'wubba']];
const KILL = [['morty', 'Oh geez, Rick, I hit one!']];
const KILL2 = [['rick', 'Sorry, Birdperson. Again.']];

function clock(t = 0) {
  const c = { t, now: () => c.t, at: (s) => (c.t = s * 1000) };
  return c;
}

describe('global spacing', () => {
  test('chatter waits the spacing after any exchange', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    expect(k.ask({ kind: 'hit', pool: [HIT] })).toEqual(HIT);
    c.t = SPACING.chatter - 1;
    expect(k.ask({ kind: 'boost', pool: [BOOST] })).toBe(null);
    c.t = SPACING.chatter + 1;
    expect(k.ask({ kind: 'boost', pool: [BOOST] })).toEqual(BOOST);
  });

  test('a follow-on (an offer after its hello) is not held to the spacing', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    k.ask({ kind: 'npc', priority: 'news', pool: [KILL] });
    c.t = 10;
    expect(k.ask({ kind: 'npc', priority: 'news', pool: [KILL] })).toBe(null);
    expect(k.ask({ kind: 'npc', priority: 'news', pool: [BOOST], follow: true })).toEqual(BOOST);
  });

  test('news needs only a short gap, and an alert none', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    k.ask({ kind: 'boost', pool: [BOOST] });
    expect(k.ask({ kind: 'shields', priority: 'alert', pool: [HIT] })).toEqual(HIT);
    c.t = SPACING.news + 1;
    expect(k.ask({ kind: 'hunted', priority: 'news', pool: [KILL] })).toEqual(KILL);
  });
});

describe('a line again', () => {
  test('the same chatter is not said again within its rest, and the rest doubles', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    k.ask({ kind: 'hit', pool: [HIT] });
    c.t = LINE_REST - 1;
    expect(k.ask({ kind: 'hit', pool: [HIT] })).toBe(null);
    c.t = LINE_REST + 1;
    expect(k.ask({ kind: 'hit', pool: [HIT] })).toEqual(HIT);
    c.t += LINE_REST + 1; // second time: twice the rest
    expect(k.ask({ kind: 'hit', pool: [HIT] })).toBe(null);
    c.t += LINE_REST;
    expect(k.ask({ kind: 'hit', pool: [HIT] })).toEqual(HIT);
  });

  test('the same words under another kind are the same line', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    k.ask({ kind: 'boost', pool: [BOOST] });
    c.t = SPACING.chatter + 1;
    expect(k.ask({ kind: 'idle', pool: [BOOST] })).toBe(null);
  });

  test('a line heard in one exchange rests in every other', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    const LAUNCH = [BOOST[0], ['rick', 'Alright Morty, the whole site’s out here.']];
    k.ask({ kind: 'launch', priority: 'news', pool: [LAUNCH] });
    c.t = SPACING.chatter + SPEAKER_REST + 1;
    expect(k.ask({ kind: 'boost', pool: [BOOST] })).toBe(null);
  });

  test('a pool is said round, never the last one twice running', () => {
    const c = clock();
    const k = createCadence({ now: c.now, rest: { chatter: 0 } });
    const seen = [];
    for (let i = 0; i < 6; i++) {
      c.t += SPACING.chatter + SPEAKER_REST + 1;
      seen.push(k.ask({ kind: 'kill', pool: [KILL, KILL2] }));
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toEqual(seen[i - 1]);
  });

  test('the one not said yet is chosen first', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    k.ask({ kind: 'kill', pool: [KILL] });
    c.t = SPACING.chatter + SPEAKER_REST + 1;
    expect(k.ask({ kind: 'kill', pool: [KILL, KILL2] })).toEqual(KILL2);
  });

  test('an alert may come back sooner than chatter, but not straight away', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    k.ask({ kind: 'shields', priority: 'alert', pool: [HIT] });
    c.t = 1000;
    expect(k.ask({ kind: 'shields', priority: 'alert', pool: [HIT] })).toBe(null);
    c.t = 60_000;
    expect(k.ask({ kind: 'shields', priority: 'alert', pool: [HIT] })).toEqual(HIT);
  });
});

describe('a speaker', () => {
  test('chatter from whoever just spoke waits their rest', () => {
    const c = clock();
    const k = createCadence({ now: c.now, spacing: { chatter: 0 } });
    k.ask({ kind: 'hunted', priority: 'news', pool: [KILL] }); // morty speaks
    c.t = SPEAKER_REST - 1;
    expect(k.ask({ kind: 'hit', pool: [HIT] })).toBe(null); // morty again
    expect(k.ask({ kind: 'boost', pool: [BOOST] })).toEqual(BOOST); // rick is fresh
  });
});

describe('a kind', () => {
  test('a kind keeps its own gap', () => {
    const c = clock();
    const k = createCadence({ now: c.now, spacing: { chatter: 0 }, rest: { chatter: 0 }, speakerRest: 0 });
    k.ask({ kind: 'kill', pool: [KILL], gap: 30_000 });
    c.t = 29_000;
    expect(k.ask({ kind: 'kill', pool: [KILL2], gap: 30_000 })).toBe(null);
    c.t = 31_000;
    expect(k.ask({ kind: 'kill', pool: [KILL2], gap: 30_000 })).toEqual(KILL2);
  });

  test('nothing to say is nothing', () => {
    const k = createCadence({ now: () => 0 });
    expect(k.ask({ kind: 'hit', pool: [] })).toBe(null);
    expect(k.ask({ kind: 'hit', pool: [null, undefined] })).toBe(null);
  });

  test('a line refused leaves no mark', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    k.ask({ kind: 'boost', pool: [BOOST] });
    c.t = 1000;
    expect(k.ask({ kind: 'hit', pool: [HIT] })).toBe(null); // spacing
    c.t = SPACING.chatter + 1;
    expect(k.ask({ kind: 'hit', pool: [HIT] })).toEqual(HIT); // not held against it
  });
});

describe('context', () => {
  const BUMP = [
    ['rick', 'Riggity riggity wrecked, son!', 'riggity'],
    ['morty', 'Rick, you flew into a planet!'],
  ];
  test('a line naming what was not hit is left out of its exchange', () => {
    expect(fits(BUMP, { about: 'rock' })).toEqual([BUMP[0]]);
    expect(fits(BUMP, { about: 'planet' })).toEqual(BUMP);
    expect(fits(BUMP, {})).toEqual(BUMP); // no word on what: as written
  });
  test('an exchange with nothing left is not said', () => {
    expect(fits([['morty', 'We hit a planet!']], { about: 'station' })).toBe(null);
  });
  test('ask applies the context', () => {
    const k = createCadence({ now: () => 0 });
    expect(k.ask({ kind: 'bump', pool: [BUMP], about: 'pilot' })).toEqual([BUMP[0]]);
  });
});

describe('priority', () => {
  test('chatter never cuts what matters more; an alert cuts anything', () => {
    expect(outranks('chatter', 'news')).toBe(false);
    expect(outranks('chatter', 'chatter')).toBe(false);
    expect(outranks('news', 'chatter')).toBe(true);
    expect(outranks('alert', 'news')).toBe(true);
    expect(outranks('alert', 'alert')).toBe(true);
    expect(outranks('news', null)).toBe(true);
  });

  test('a stale chatter line goes unsaid', () => {
    const c = clock();
    const k = createCadence({ now: c.now });
    const e = k.stamp(BOOST, 'chatter');
    c.t = 3000;
    expect(k.fresh(e)).toBe(true);
    c.t = 6000;
    expect(k.fresh(e)).toBe(false);
    const a = k.stamp(HIT, 'alert');
    c.t = 12_000;
    expect(k.fresh(a)).toBe(true);
  });
});
