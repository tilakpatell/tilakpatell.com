import { describe, expect, it } from 'vitest';
import { ASK_MS, FLOOR, QUESTIONS, TOP, askOf, points, questionsOf, rng } from './quiz';

// a made-up museum, the sealed value's shape (names and facts invented)
const museum = {
  exhibits: [
    { id: 'a', wing: 'Early days', title: 'The red bicycle', blurb: 'A bicycle ridden into a pond, twice.', items: ['A bell', 'A bent wheel'] },
    { id: 'b', wing: 'Early days', title: 'The school play', blurb: 'He forgot one line and made up ten.', items: ['A paper crown', 'A script'] },
    { id: 'c', wing: 'The films', title: 'The first ticket', blurb: 'Front row, every time.', items: ['A stub', 'Popcorn'] },
    { id: 'd', wing: 'The friends', title: 'The long drive', blurb: 'Nine hours for one dosa.', items: ['A map', 'A flask'] },
    { id: 'e', wing: 'The friends', title: 'The cricket bat', blurb: 'Never out, he says.', items: ['A ball', 'A glove'] },
  ],
  doc: {
    lines: [
      { t: 'A bell', x: 0 },
      { t: 'The red bicycle, again', x: 0 }, // (names its own exhibit: left out)
      { t: 'A paper crown', x: 1 },
      { t: 'Watch it', x: 2, link: 'https://example.com/v' }, // (a link: left out)
      { t: 'A map', x: 3 },
    ],
  },
  photos: [
    { src: '/dickansh/sealed/1.bin', caption: 'At the beach' },
    { src: '/dickansh/sealed/2.bin', caption: 'The wedding' },
    { src: '/dickansh/sealed/3.bin', caption: 'Graduation' },
  ],
};

describe('points', () => {
  it('is 1,000 at once, 500 on the bell, nought when wrong', () => {
    expect(points(true, 0)).toBe(TOP);
    expect(points(true, ASK_MS)).toBe(FLOOR);
    expect(points(false, 0)).toBe(0);
  });
  it('never rises as the answer comes later, and stays between the floor and the top', () => {
    let last = Infinity;
    for (let ms = -500; ms <= ASK_MS + 2000; ms += 250) {
      const p = points(true, ms);
      expect(p).toBeLessThanOrEqual(last);
      expect(p).toBeGreaterThanOrEqual(FLOOR);
      expect(p).toBeLessThanOrEqual(TOP);
      last = p;
    }
  });
  it('takes a time that is no number as the bell', () => {
    expect(points(true, NaN)).toBe(FLOOR);
    expect(points(true, undefined)).toBe(FLOOR);
  });
});

describe('questionsOf', () => {
  it('is the same for the same museum and seed, and differs for another seed', () => {
    expect(questionsOf(museum, 42)).toEqual(questionsOf(museum, 42));
    expect(questionsOf(museum, 42)).not.toEqual(questionsOf(museum, 43));
  });
  it('asks a game’s worth, each with two to four different choices and the right one among them', () => {
    const qs = questionsOf(museum, 7);
    expect(qs).toHaveLength(QUESTIONS);
    for (const q of qs) {
      expect(q.choices.length).toBeGreaterThanOrEqual(2);
      expect(q.choices.length).toBeLessThanOrEqual(4);
      expect(new Set(q.choices).size).toBe(q.choices.length);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.choices.length);
      expect(askOf(q)).toBeTruthy();
    }
  });
  it('mixes its kinds, and asks no question twice', () => {
    const qs = questionsOf(museum, 11, 20);
    expect(new Set(qs.map((q) => q.kind)).size).toBeGreaterThanOrEqual(4);
    const keys = qs.map((q) => `${q.kind}:${q.ask}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('gets each kind right', () => {
    const qs = questionsOf(museum, 3, 40);
    const byTitle = Object.fromEntries(museum.exhibits.map((ex) => [ex.title, ex]));
    for (const q of qs) {
      const right = q.choices[q.answer];
      if (q.kind === 'line') expect(museum.doc.lines.find((l) => l.t === q.ask && museum.exhibits[l.x].title === right)).toBeTruthy();
      if (q.kind === 'plaque') expect(byTitle[right].blurb).toBe(q.ask);
      if (q.kind === 'item') {
        expect(byTitle[q.ask].items).toContain(right);
        // (none of the wrong ones is in it too)
        for (const c of q.choices) if (c !== right) expect(byTitle[q.ask].items).not.toContain(c);
      }
      if (q.kind === 'wing') expect(byTitle[q.ask].wing).toBe(right);
      if (q.kind === 'photo') expect(museum.photos[q.photo].caption).toBe(right);
    }
  });
  it('leaves out a line that names its exhibit, and a link', () => {
    const asks = questionsOf(museum, 5, 60).filter((q) => q.kind === 'line').map((q) => q.ask);
    expect(asks).not.toContain('The red bicycle, again');
    expect(asks).not.toContain('Watch it');
  });
  it('asks what it can of a small or broken museum, and nothing of none', () => {
    expect(questionsOf(null, 1)).toEqual([]);
    expect(questionsOf({ exhibits: [{ title: 'Only one' }] }, 1)).toEqual([]);
    const two = questionsOf({ exhibits: [{ title: 'One', blurb: 'First' }, { title: 'Two', blurb: 'Second' }] }, 1);
    expect(two.length).toBe(2);
    expect(questionsOf({ exhibits: 'nope', doc: { lines: [null, 3] }, photos: [{}] }, 1)).toEqual([]);
  });
  it('cuts a long plaque short', () => {
    const long = 'word '.repeat(100);
    const qs = questionsOf({ exhibits: [{ title: 'One', blurb: long }, { title: 'Two', blurb: 'Short' }] }, 2);
    expect(qs.every((q) => q.ask.length <= 220)).toBe(true);
  });
});

describe('rng', () => {
  it('draws the same for the same seed, between nought and one', () => {
    const a = rng(9);
    const b = rng(9);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});
