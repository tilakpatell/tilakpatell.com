import { describe, expect, it } from 'vitest';
import { HOUSES, TRIM, seatDye, trimPairLinear, crestOf, crimsonLinear, houseOf, recolour, trimLinear, trimOf } from './house';

const px = (...rgb) => new Uint8ClampedArray(rgb.flatMap((c) => [...c, 255]));

describe('a student’s house in their robes', () => {
  it('knows the four houses and nothing else', () => {
    expect(houseOf('Slytherin')).toBe('slytherin');
    expect(houseOf('durmstrang')).toBe(null);
    expect(houseOf(null)).toBe(null);
  });

  it('tells the trim from skin, red hair and the robe’s black', () => {
    expect(trimOf(120, 20, 24)).toBe(1); // the scarf’s crimson
    expect(trimOf(70, 8, 10)).toBe(1); // in shade
    expect(trimOf(200, 150, 40)).toBe(2); // its gold
    expect(trimOf(232, 160, 128)).toBe(0); // a face
    expect(trimOf(170, 70, 20, { gold: false })).toBe(0); // red hair (Ron’s: his body’s gold is off, TRIM)
    expect(trimOf(20, 20, 22)).toBe(0); // the robe
    expect(trimOf(200, 150, 40, { gold: false })).toBe(0); // a body whose gold can’t be told
  });

  it('paints the trim in the house’s colours, keeping its shade, and leaves the rest', () => {
    const before = px([120, 20, 24], [60, 10, 12], [200, 150, 40], [232, 160, 128]);
    const after = recolour(before, 'slytherin');
    const g = HOUSES.slytherin.first;
    // (green where it was crimson, the darker fold darker)
    expect(after[1]).toBeGreaterThan(after[0]);
    expect(after[1] / g[1]).toBeCloseTo(120 / 255 / 0.36, 1);
    expect(after[5]).toBeLessThan(after[1]);
    // (silver where it was gold)
    expect(Math.abs(after[8] - after[10])).toBeLessThan(20);
    // (the face as it was)
    expect([...after.slice(12, 16)]).toEqual([232, 160, 128, 255]);
  });

  it('never dyes the hair, whatever its colour: an auburn head is as warm as the gold', () => {
    const before = px([200, 150, 40], [200, 150, 40]);
    const after = recolour(before, 'slytherin', { keep: new Uint8Array([0, 1]) });
    expect(Math.abs(after[0] - after[2])).toBeLessThan(20); // (the stripe silver)
    expect([...after.slice(4, 8)]).toEqual([200, 150, 40, 255]); // (the hair as painted)
  });

  it('takes a body’s own floor for its gold, where its hair or skin is as warm', () => {
    // (an auburn texel at 28°, a stripe's gold at 40°)
    expect(trimOf(200, 120, 40)).toBe(2);
    expect(trimOf(200, 120, 40, { goldFrom: 34 })).toBe(0);
    expect(trimOf(220, 175, 40, { goldFrom: 34 })).toBe(2);
    // (a dark brown of the gold's hue, under the body's least value)
    expect(trimOf(120, 75, 30, { goldV: 0.6 })).toBe(0);
    expect(trimOf(120, 75, 30)).toBe(2);
    expect(trimOf(200, 150, 40, { goldS: 0.9 })).toBe(0);
  });

  it('dyes the school’s six students, each painted in crimson and gold', () => {
    for (const b of ['student-a', 'student-b', 'student-c', 'student-d', 'student-e', 'student-f']) expect(TRIM[b], b).toBeDefined();
  });

  it('gives Gryffindor’s own picture back as it is', () => {
    const before = px([120, 20, 24]);
    expect(recolour(before, 'gryffindor')).toBe(before);
  });
});

describe('the crest on the chest', () => {
  // (a picture 9 texels wide: a warm patch on black at the left, the same warm next to a face at the right)
  const W = 9;
  const pic = () => {
    const p = new Uint8ClampedArray(W * 3 * 4);
    const put = (x, y, rgb) => p.set([...rgb, 255], (y * W + x) * 4);
    for (let y = 0; y < 3; y++) for (let x = 0; x < W; x++) put(x, y, [10, 10, 12]);
    put(0, 1, [200, 120, 50]); // (the crest's orange, on the robe)
    put(7, 1, [200, 120, 50]); // (the same warm, at a face's edge)
    put(8, 1, [232, 160, 128]); // (the face)
    return p;
  };
  it('is told from a face’s edge by what is round it', () => {
    const m = crestOf(pic(), W);
    expect(m[W + 0]).toBe(1);
    expect(m[W + 7]).toBe(0);
  });
  it('takes the house’s second colour on a body whose gold can be told; the face’s edge stays', () => {
    const out = recolour(pic(), 'slytherin', { gold: true, width: W });
    expect(Math.abs(out[(W + 0) * 4] - out[(W + 0) * 4 + 2])).toBeLessThan(25); // (silver)
    expect([...out.slice((W + 7) * 4, (W + 7) * 4 + 3)]).toEqual([200, 120, 50]);
    // (without the picture's width, or on a body whose gold is off, nothing of it is touched)
    expect([...recolour(pic(), 'slytherin', { gold: false, width: W }).slice(W * 4, W * 4 + 3)]).toEqual([200, 120, 50]);
  });
});

describe('the trim in the light’s own values, for a crowd’s seats', () => {
  const lin = (c) => ((c / 255) <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const L = (r, g, b) => [lin(r), lin(g), lin(b)];
  it('tells the crimson from a face and from red hair', () => {
    expect(crimsonLinear(...L(128, 22, 26))).toBe(true);
    expect(crimsonLinear(...L(70, 8, 10))).toBe(true);
    expect(crimsonLinear(...L(100, 20, 15))).toBe(true); // (Ron's maroon tie: a little less blue than green)
    expect(crimsonLinear(...L(232, 160, 128))).toBe(false);
    expect(crimsonLinear(...L(170, 70, 20))).toBe(false);
    expect(crimsonLinear(...L(120, 30, 8))).toBe(false); // (red hair in its darkest shade, as red as the trim)
    expect(crimsonLinear(...L(20, 20, 22))).toBe(false);
  });
  it('gives each house but Gryffindor its colour to lay on, linear', () => {
    expect(trimLinear('gryffindor')).toBeNull();
    expect(trimLinear(null)).toBeNull();
    const g = trimLinear('slytherin');
    expect(g[1]).toBeGreaterThan(g[0]);
    expect(g.every((c) => c >= 0 && c <= 1)).toBe(true);
  });
});

describe('a crowd seat in its table’s house', async () => {
  const { bodies } = (await import('./fixtures/trim-medians.json')).default;
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const toLin = (rgb) => rgb.map((v) => lin(v / 255));
  // (the nearer of two colours, by the direction of its linear values: a dyed texel is the house's colour at its own shade)
  const dir = (v) => {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  };
  const like = (got, want) => dir(got).reduce((a, x, i) => a + x * dir(want)[i], 0);

  it('leaves Gryffindor’s seats as painted and knows no other house', () => {
    expect(trimPairLinear('gryffindor')).toBe(null);
    expect(trimPairLinear('durmstrang')).toBe(null);
    expect(seatDye([0.2, 0.01, 0.01], null)).toEqual([0.2, 0.01, 0.01]);
  });

  it.each(Object.keys(bodies))('%s: the crimson takes its table’s first colour and the gold its second, in every house', (key) => {
    const body = key.replace(/\.(mid|lo)$/, '');
    for (const house of ['slytherin', 'ravenclaw', 'hufflepuff']) {
      const pair = trimPairLinear(house);
      const first = seatDye(toLin(bodies[key].crimson), pair, TRIM[body]);
      const second = seatDye(toLin(bodies[key].gold), pair, TRIM[body]);
      expect(like(first, pair.first), `${key} ${house} crimson`).toBeGreaterThan(0.99);
      expect(like(second, pair.second), `${key} ${house} gold`).toBeGreaterThan(0.99);
    }
  });

  it('never dyes a face, a brown skin or the hair the body’s floors keep', () => {
    const pair = trimPairLinear('slytherin');
    const same = (rgb, body) => expect(seatDye(toLin(rgb), pair, TRIM[body])).toEqual(toLin(rgb));
    same([236, 196, 170], 'student-a'); // a pale face
    same([176, 116, 80], 'student-e'); // a brown skin
    same([170, 80, 30], 'student-d'); // auburn hair
    same([70, 45, 28], 'student-f'); // brown hair
    same([28, 28, 30], 'student-b'); // the robe
  });
});
