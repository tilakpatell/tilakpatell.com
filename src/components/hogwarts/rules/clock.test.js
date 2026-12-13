import { describe, expect, it } from 'vitest';
import { weatherAt } from './weather';
import { LOOK } from '../look';

// (the look’s two blooms)
const GLOW = { day: LOOK.bloom, night: LOOK.nightBloom };
import { ARRIVE, DAY, EDGE, HOUR, dayOf, edgeOf, glowAt, daylight, hourOf, keyLight, light, moonAt, newClock, parseAt, setHour, shadeOf, skyColour, step, strikes, sunAt, windowsAt } from './clock';

// ride the clock a world day at a frame a second
const ride = (c, seconds, dt = 1) => {
  let s = c;
  for (let i = 0; i < seconds / dt; i++) s = step(s, dt);
  return s;
};

describe('the world’s day', () => {
  it('is twenty-four real minutes, a world hour a real minute', () => {
    expect(DAY).toBe(1440);
    expect(HOUR).toBe(60);
    const c = ride(newClock({ hour: 6 }), HOUR);
    expect(hourOf(c)).toBeCloseTo(7, 9);
    const d = ride(newClock({ hour: 6 }), DAY);
    expect(hourOf(d)).toBeCloseTo(6, 6);
    expect(dayOf(d)).toBe(1);
  });

  it('opens at the arrival’s dusk, and stands still at rate 0', () => {
    expect(hourOf(newClock())).toBe(ARRIVE);
    const still = newClock({ rate: 0 });
    expect(step(still, 30)).toBe(still);
  });

  it('sets an hour on the same day, or the next going forward', () => {
    const c = newClock({ hour: 20, day: 2 });
    expect(hourOf(setHour(c, 8))).toBe(8);
    expect(dayOf(setHour(c, 8))).toBe(2);
    expect(dayOf(setHour(c, 8, { forward: true }))).toBe(3);
  });

  it('reads an address’s hour', () => {
    expect(parseAt('noon')).toBe(12.5);
    expect(parseAt('night')).toBe(23);
    expect(parseAt('18:30')).toBeCloseTo(18.5, 9);
    expect(parseAt('7')).toBe(7);
    expect(parseAt('dusk')).toBeGreaterThan(daylight(1).set);
    expect(parseAt('dawn')).toBeLessThan(daylight(1).rise);
    expect(parseAt('teatime')).toBeNull();
    expect(parseAt('25:00')).toBeNull();
    expect(parseAt(null)).toBeNull();
  });
});

describe('the sun and the moon', () => {
  it('crosses the horizon at the week’s rise and set, south and highest at noon', () => {
    for (const week of [1, 4, 8, 12]) {
      const { rise, set, high } = daylight(week);
      expect(sunAt(rise, week).el).toBeCloseTo(0, 6);
      expect(sunAt(set, week).el).toBeCloseTo(0, 6);
      const noon = sunAt((rise + set) / 2, week);
      expect(noon.el).toBeCloseTo(high, 6);
      expect(noon.az).toBeCloseTo(0, 6);
      expect(sunAt((rise + set) / 2 + 12, week).el).toBeLessThan(0);
    }
  });

  it('rises in the east and sets in the west', () => {
    const { rise, set } = daylight(1);
    expect(Math.sin(sunAt(rise, 1).az)).toBeGreaterThan(0.5);
    expect(Math.sin(sunAt(set, 1).az)).toBeLessThan(-0.5);
  });

  it('keeps December’s days short and low', () => {
    const sep = daylight(1);
    const dec = daylight(8);
    expect(dec.set - dec.rise).toBeLessThan(sep.set - sep.rise - 4);
    expect(dec.high).toBeLessThan(sep.high / 2);
  });

  it('a full moon up on the first night, waning after', () => {
    const first = moonAt(23, 0);
    expect(first.phase).toBeGreaterThan(0.95);
    expect(first.el).toBeGreaterThan(0.3);
    expect(moonAt(23, 14).phase).toBeLessThan(0.1);
  });
});

describe('the light', () => {
  it('is dark and starry at midnight, bright and starless at noon', () => {
    const night = light(0);
    const noon = light(12.5);
    expect(night.stars).toBeGreaterThan(0.8);
    expect(noon.stars).toBe(0);
    expect(noon.ambient).toBeGreaterThan(night.ambient * 2);
    expect(noon.fog.colour[1]).toBeGreaterThan(night.fog.colour[1] * 10);
  });

  it('warms the sun as it goes down', () => {
    const noon = light(12.5).sun.colour;
    const low = light(daylight(1).set - 0.3).sun.colour;
    expect(low[2] / low[0]).toBeLessThan(noon[2] / noon[0]);
  });

  it('casts by the moon at night and by the sun by day', () => {
    expect(keyLight(light(12.5)).moon).toBe(false);
    expect(keyLight(light(12.5)).intensity).toBeGreaterThan(2);
    const night = keyLight(light(1));
    expect(night.moon).toBe(true);
    expect(night.intensity).toBeGreaterThan(0.4);
  });

  it('lights the night by a sky that is not the haze’s black', () => {
    const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const night = light(23);
    // (the first night: a full moon, the sky light several times the haze)
    expect(lum(skyColour(night))).toBeGreaterThan(lum(night.fog.colour) * 3);
    expect(skyColour(night)[2]).toBeGreaterThan(skyColour(night)[0] * 1.8);
    // (by day it is the haze’s own, as it was)
    const noon = light(12.5);
    expect(skyColour(noon)).toEqual(noon.fog.colour);
    // (and the moon’s side of a thing is brighter than its shade)
    const key = keyLight(night);
    expect((lum(key.colour) * key.intensity) / Math.PI).toBeGreaterThan(lum(shadeOf(night)) * 1.4);
  });

  it('greys and thickens under cloud, and hides the stars', () => {
    const clear = light(0);
    const cloudy = light(0, { weather: { cloud: 1, rain: 1 } });
    expect(cloudy.fog.density).toBeGreaterThan(clear.fog.density * 1.8);
    expect(cloudy.stars).toBe(0);
  });

  it('gives a shade that is never black and never brighter than a clear day’s', () => {
    for (let h = 0; h < 24; h += 0.5) {
      const l = light(h);
      const s = shadeOf(l);
      const lum = 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
      expect(lum).toBeGreaterThan(0.06);
      expect(lum).toBeLessThan(0.29);
    }
  });
});

describe('the castle’s windows and the bell', () => {
  it('are dark by day, lit from dusk, fewer after midnight', () => {
    expect(windowsAt(12.5)).toBe(0);
    expect(windowsAt(ARRIVE)).toBe(0); // (the world opens by day)
    expect(windowsAt(19.9)).toBeGreaterThan(0.4);
    expect(windowsAt(22)).toBe(1);
    expect(windowsAt(3)).toBeLessThan(0.7);
    expect(windowsAt(3)).toBeGreaterThan(0.5);
    expect(light(22).windows).toBe(1);
  });

  it('strikes the hour as the clock passes it, and nothing between', () => {
    expect(strikes(6.9, 7.01)).toBe(7);
    expect(strikes(11.9, 12.1)).toBe(12);
    expect(strikes(23.95, 24.05)).toBe(12);
    expect(strikes(13.5, 14.2)).toBe(2);
    expect(strikes(7.1, 7.9)).toBe(0);
    expect(strikes(8, 7)).toBe(0);
  });

  it('strikes twenty-four times a world day', () => {
    let c = newClock({ hour: 0.5 });
    let n = 0;
    for (let i = 0; i < DAY; i++) {
      const next = step(c, 1);
      if (strikes(c.t, next.t)) n += 1;
      c = next;
    }
    expect(n).toBe(24);
  });
});

// The light on the grounds a tenth of a real second (a tenth of a world
// minute) after the last, over two world days at a week of the autumn and
// one of the winter, with the weather: nothing a person sees may step.
describe('the day without a jump', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const seen = (h, week, day) => {
    const l = light(h, { week, day, weather: weatherAt({ week, day, hour: h }) });
    const k = keyLight(l);
    return { lit: k.colour.map((c) => c * k.intensity), shade: shadeOf(l, k), sky: skyColour(l), fog: l.fog.colour, stars: l.stars, exposure: l.exposure, windows: l.windows, cloud: l.cloud };
  };
  const steps = (week) => {
    let worst = { d: 0 };
    let was = null;
    for (let t = 0; t < 48; t += 1 / 600) {
      const now = seen(t % 24, week, Math.floor(t / 24));
      if (was)
        for (const key of Object.keys(now)) {
          const a = [now[key]].flat();
          const b = [was[key]].flat();
          for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > worst.d) worst = { d: Math.abs(a[i] - b[i]), key, at: t };
        }
      was = now;
    }
    return worst;
  };
  it('hands the light from the sun to the moon at dusk, and back at dawn, from nothing', () => {
    // (the key’s strength itself, either side of the hand-over)
    for (const week of [1, 8]) {
      const { set, rise } = daylight(week);
      for (const near of [set, rise])
        for (let h = near - 0.6; h < near + 0.6; h += 1 / 600) {
          const a = keyLight(light(h, { week }));
          const b = keyLight(light(h + 1 / 600, { week }));
          expect(Math.abs(lum(a.colour) * a.intensity - lum(b.colour) * b.intensity)).toBeLessThan(0.01);
        }
    }
  });
  it('moves the lit colour, the shade, the sky, the haze, the stars, the eye and the windows by less than a hundredth a step', () => {
    for (const week of [1, 8]) expect(steps(week).d).toBeLessThan(0.01);
  });
});

describe('the look’s edge and the glow by the hour', () => {
  it('by day the house’s own edge and the house’s bloom, to the number', () => {
    const noon = light(13);
    expect(edgeOf(keyLight(noon))).toEqual(EDGE.day);
    expect(glowAt(noon, GLOW)).toEqual({ threshold: LOOK.bloom.threshold, strength: LOOK.bloom.strength });
  });

  it('under a full moon the edge is the wide one, and the bloom’s line is down where a candle’s pane is over it', () => {
    const night = light(0);
    const key = keyLight(night);
    expect(key.moon).toBe(true);
    const [from, to] = edgeOf(key);
    expect(from).toBeCloseTo(EDGE.moon[0], 6);
    expect(to).toBeCloseTo(EDGE.moon[1], 6);
    const g = glowAt(night, GLOW);
    expect(g.threshold).toBeCloseTo(GLOW.night.threshold, 6);
    expect(g.strength).toBeCloseTo(GLOW.night.strength, 6);
  });

  it('neither jumps through dusk: a second’s step moves the edge and the line by a hair', () => {
    let was = null;
    for (let h = 17; h <= 23; h += 1 / 60) {
      const l = light(h);
      const now = [...edgeOf(keyLight(l)), glowAt(l, GLOW).threshold, glowAt(l, GLOW).strength];
      if (was) for (let i = 0; i < now.length; i++) expect(Math.abs(now[i] - was[i]), `${h} ${i}`).toBeLessThan(0.02);
      was = now;
    }
  });

  it('keeps the edge ordered and the glow between its ends at every hour', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const l = light(h);
      const [from, to] = edgeOf(keyLight(l));
      expect(from).toBeLessThan(to);
      const g = glowAt(l, GLOW);
      expect(g.threshold).toBeGreaterThanOrEqual(GLOW.night.threshold - 1e-9);
      expect(g.threshold).toBeLessThanOrEqual(1);
      expect(g.strength).toBeGreaterThanOrEqual(0.25);
      expect(g.strength).toBeLessThanOrEqual(GLOW.night.strength + 1e-9);
    }
  });
});
