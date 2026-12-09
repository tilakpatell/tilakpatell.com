import { describe, expect, it } from 'vitest';
import { HOUSE_INK, chartInk, parseColour } from './ink';

const rgb = (s) => s.split(',').map(Number);
// (a colour's light, roughly: what the eye reads as how bright it is)
const light = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
// (how far a colour leans to one hue: its brightest channel over its dimmest)
const lean = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);

describe('the chart’s colours', () => {
  it('reads a colour the way a stylesheet or a canvas writes it', () => {
    expect(parseColour('#ffb347')).toEqual([255, 179, 71]);
    expect(parseColour(' #fc8 ')).toEqual([255, 204, 136]);
    expect(parseColour('rgb(3 13 28 / 0.96)')).toEqual([3, 13, 28]);
    expect(parseColour('rgba(10, 14, 22, 0.96)')).toEqual([10, 14, 22]);
    expect(parseColour('rgb(255, 90, 90)')).toEqual([255, 90, 90]);
    for (const bad of ['', null, undefined, 'color-mix(in srgb, red, blue)', 'not a colour', '#12']) expect(parseColour(bad)).toBeNull();
  });
  it('is the house’s blue with nothing to go by, and with what it can’t read', () => {
    expect(chartInk()).toEqual(HOUSE_INK);
    expect(chartInk({ accent: 'nonsense', ground: '' })).toEqual(HOUSE_INK);
  });
  it('takes its lines and its glow from the accent: a Falcon’s chart is amber, a cruiser’s green, never the house’s blue', () => {
    const falcon = chartInk({ accent: '#ffb347', ground: '#212428' });
    const cruiser = chartInk({ accent: '#97ce4c', ground: '#10180f' });
    for (const key of ['line', 'major', 'text', 'glow']) {
      const [r, , b] = rgb(falcon[key]);
      expect(r).toBeGreaterThan(b); // (warm, not blue)
      const [cr, cg, cb] = rgb(cruiser[key]);
      expect(cg).toBeGreaterThan(Math.max(cr, cb)); // (green leads)
    }
    // (the lines are the accent quietened toward grey, so the places' own colours are what read)
    expect(lean(rgb(falcon.line))).toBeLessThan(lean([255, 179, 71]));
  });
  it('keeps the ground space’s dark in any skin, a light one too, in its own hue', () => {
    for (const ground of ['#212428', '#10180f', 'rgb(3 13 28 / 0.96)', '#f4f0e8', '#ffffff', '#ff0000']) {
      const ink = chartInk({ accent: '#ffb347', ground });
      expect(light(rgb(ink.top))).toBeLessThan(0.07);
      expect(light(rgb(ink.foot))).toBeLessThan(light(rgb(ink.top)) + 1e-9);
    }
    const [r, g, b] = rgb(chartInk({ accent: '#97ce4c', ground: '#10180f' }).top);
    expect(g).toBeGreaterThanOrEqual(Math.max(r, b)); // (the cruiser's dark is a green dark)
  });
  it('keeps the words on the plane readable over its ground', () => {
    for (const accent of ['#ffb347', '#7fb2ff', '#97ce4c', '#9bbc0f', '#ff5a5a', '#d9b45a', '#1a1a1a']) {
      const ink = chartInk({ accent, ground: '#212428' });
      expect(light(rgb(ink.text)) - light(rgb(ink.top))).toBeGreaterThan(0.45);
    }
  });
});
