import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SUB, TOWARD, TYPE, classOf, shownText, widthOf } from './names';
import { markById } from './marks';

const css = readFileSync(new URL('../navmap.css', import.meta.url), 'utf8');
const rule = (sel) => css.slice(css.indexOf(sel)).match(/\{([^}]*)\}/)?.[1] ?? '';
const gen = { id: 'E:1,0:0', kind: 'star', name: 'Ledex', generated: true, pickable: true };

describe('the classes a name on the chart is set in', () => {
  it('says what each mark is', () => {
    expect(classOf(markById('maw'))).toBe('place');
    expect(classOf(markById('experience'))).toBe('place');
    expect(classOf(markById('chart:home'))).toBe('group');
    expect(classOf(gen)).toBe('gen');
    expect(classOf({ id: 'E:0,0:1:2', kind: 'world', name: 'A planet round the ship' })).toBe('gen'); // (by its id: where()'s planets)
    expect(classOf({ id: 'area:R:1,2', kind: 'area', name: 'The Ithira Reef' })).toBe('area');
    for (const kind of ['fight', 'event', 'came', 'pilot', 'traffic']) expect(classOf({ id: `${kind}:1`, kind }), kind).toBe('live');
  });
  it('sets a part of space and an area in capitals, a place as it’s written', () => {
    expect(shownText(markById('chart:home'))).toBe('EARTH STATIONS');
    expect(shownText({ id: 'area:R:1,2', kind: 'area', name: 'The Ithira Reef' })).toBe('THE ITHIRA REEF');
    expect(shownText(markById('maw'))).toBe('The Maw');
    expect(shownText({ id: 'x', kind: 'world' })).toBe('');
  });
  it('measures a name in its own type: its letters, their spacing, what’s beside it and its padding', () => {
    const text = (t, type) => t.length * type.rem * 10; // (a stand-in for the browser's measure)
    const home = markById('chart:home');
    const letters = 'EARTH STATIONS'.length;
    const bare = widthOf(home, { caption: true, text });
    expect(bare).toBe(Math.ceil(letters * TYPE.group.rem * 10 + letters * TYPE.group.track * TYPE.group.rem * 16) + TYPE.group.pad);
    // (closed, what's in it is beside it; at the stage's edge an arrow instead)
    expect(widthOf(home, { text })).toBe(Math.ceil(letters * TYPE.group.rem * 10 + letters * TYPE.group.track * TYPE.group.rem * 16 + SUB.gap + '6 stations'.length * SUB.rem * 10) + TYPE.group.pad);
    expect(widthOf(home, { toward: true, text })).toBe(bare + TOWARD);
    expect(widthOf(markById('maw'), { text })).toBe(Math.ceil('The Maw'.length * TYPE.place.rem * 10) + TYPE.place.pad);
    // (a generated planet's traits' glyphs are on its line)
    expect(widthOf({ ...gen, tags: ['ruins'] }, { text })).toBeGreaterThan(widthOf(gen, { text }));
    // (with no canvas to measure by, a guess: wider for a longer name, and for capitals)
    expect(widthOf({ ...gen, name: 'Ledexandria' })).toBeGreaterThan(widthOf(gen));
    expect(widthOf(home, { caption: true })).toBeGreaterThan(widthOf({ ...gen, name: 'Earth stations' }));
  });
  it('agrees with the stylesheet, class for class: its size, weight, spacing, capitals and padding', () => {
    for (const [cls, type] of Object.entries(TYPE)) {
      const r = rule(`.navmap-places > li[data-class='${cls}'] .navmap-name {`);
      expect(r, cls).not.toBe('');
      // (a place is the chart's own size: .navmap-place's 0.75rem)
      if (cls === 'place') expect(css).toMatch(/\.navmap-place \{[^}]*font-size: 0\.75rem/);
      else expect(r, cls).toContain(`font-size: ${type.rem}rem`);
      if (type.weight !== 400) expect(r, cls).toContain(`font-weight: ${type.weight}`);
      if (type.track) expect(r, cls).toContain(`letter-spacing: ${type.track}em`);
      expect(r.includes('text-transform: uppercase'), cls).toBe(type.upper);
      const pad = /padding: 0 (\d+)px/.exec(r);
      expect(pad ? Number(pad[1]) * 2 : null, cls).toBe(type.pad);
      // (nothing a player reads is under 0.7 rem: docs/health/RULES.md)
      expect(type.rem, cls).toBeGreaterThanOrEqual(0.7);
    }
    const sub = rule('.navmap-sub {');
    expect(sub).toContain(`margin-left: ${SUB.gap}px`);
    expect(sub).toContain(`font-size: ${SUB.rem}rem`);
    const toward = rule('.navmap-toward {');
    expect(Number(/width: (\d+)px/.exec(toward)[1]) + Number(/margin-right: (\d+)px/.exec(toward)[1])).toBe(TOWARD);
  });
});
