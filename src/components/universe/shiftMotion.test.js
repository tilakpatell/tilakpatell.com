import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRESSES } from './menu/dress';
import { SHIFT } from './hudSkin';
import { MOTIONS, frameFor, lifted, shiftMotion, staggerFor } from './shiftMotion';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const dresses = read('./menu/dresses.css');
const shiftCss = read('./shift.css');
// a dress's keyframes, as written, and the animation a dress's menu opens with
const keyframes = (name) => new RegExp(`@keyframes ${name} \\{(.*)\\}\\s*$`, 'm').exec(dresses)?.[1] ?? '';
const opening = (dress, part) => new RegExp(`\\.fm\\[data-dress='${dress}'\\] \\.${part} \\{ animation: ([^;]+);`).exec(dresses)?.[1] ?? '';
const fn = (filter, name) => Number(new RegExp(`${name}\\(([-\\d.]+)`).exec(filter)?.[1]);
const names = (filter) => filter.match(/[a-z-]+(?=\()/g);
const WAYS = ['out', 'in'];

describe('the shift’s motion', () => {
  it('has both halves for every ship’s dress, and the house look’s for anything else', () => {
    expect(Object.keys(MOTIONS).sort()).toEqual([...DRESSES].sort());
    for (const d of DRESSES) for (const way of WAYS) expect(shiftMotion(d, way).frames.length).toBeGreaterThanOrEqual(2);
    expect(shiftMotion('nope', 'in')).toEqual(shiftMotion('house', 'in'));
    expect(shiftMotion(undefined, 'out')).toEqual(shiftMotion('house', 'out'));
  });

  it('goes down to a glimmer and comes back lit, its frames in order, each frame’s filter the same list', () => {
    for (const d of DRESSES) {
      for (const way of WAYS) {
        const { frames, ms } = shiftMotion(d, way);
        expect(frames[0].offset).toBe(0);
        expect(frames.at(-1).offset).toBe(1);
        for (let i = 1; i < frames.length; i++) expect(frames[i].offset).toBeGreaterThan(frames[i - 1].offset);
        for (const f of frames) expect(names(f.filter)).toEqual(names(frames[0].filter));
        expect(ms).toBeLessThanOrEqual(way === 'out' ? SHIFT.outMs : SHIFT.inMs);
      }
      const out = shiftMotion(d, 'out').frames;
      const back = shiftMotion(d, 'in').frames;
      expect(fn(out[0].filter, 'opacity')).toBe(1);
      expect(fn(out.at(-1).filter, 'opacity')).toBeLessThanOrEqual(0.1);
      expect(fn(back[0].filter, 'opacity')).toBe(fn(out.at(-1).filter, 'opacity')); // (the way back starts where the way down held it)
      const lit = back.at(-1);
      expect(fn(lit.filter, 'opacity')).toBe(1);
      if (lit.filter.includes('brightness')) expect(fn(lit.filter, 'brightness')).toBe(1);
      if (lit.filter.includes('hue-rotate')) expect(fn(lit.filter, 'hue-rotate')).toBe(0);
      expect(lit.lift ?? 0).toBe(0);
      expect(lit.turn ?? 0).toBe(0);
      // (never blurred: a blur on each part, redrawn every frame, cost frames on a tablet)
      for (const f of [...out, ...back]) expect(f.filter).not.toMatch(/blur|drop-shadow|url/);
    }
  });

  it('is the Falcon’s plates, as its menu opens: up from 70px, a little past, and home, the next 60 ms on', () => {
    expect(keyframes('fm-plates')).toMatch(/0% \{ transform: translateY\(70px\); opacity: 0; \} 70% \{ transform: translateY\(-5px\); opacity: 1; \}/);
    const { frames, ms, stagger } = shiftMotion('falcon', 'in');
    expect(frames.map((f) => [f.offset, f.lift])).toEqual([
      [0, 70],
      [0.7, -5],
      [1, 0],
    ]);
    expect(opening('falcon', 'hud-pause-panel')).toBe(`fm-plates ${ms / 1000}s ${frames[0].easing} both`);
    expect(opening('falcon', 'hud-pause-tabs')).toContain(`${stagger / 1000}s`);
  });

  it('is the RV’s tiles, as its menu’s turn: over from 90°, 70 ms apart', () => {
    expect(keyframes('fm-flip')).toMatch(/rotateX\(90deg\)/);
    const { frames, ms, stagger } = shiftMotion('rv', 'in');
    expect(frames.map((f) => f.turn)).toEqual([90, 0]);
    expect(opening('rv', 'hud-pause-tab')).toBe(`fm-flip ${ms / 1000}s ${frames[0].easing} both`);
    expect(dresses).toContain(`calc(var(--i) * ${stagger}ms)`);
    expect(shiftMotion('rv', 'out').frames.at(-1).turn).toBe(-90); // (the old face turns away the same way round)
  });

  it('is the cruiser’s portal light, as its menu opens, and the portal itself', () => {
    expect(keyframes('fm-portal')).toMatch(/filter: hue-rotate\(40deg\) brightness\(1\.6\)/);
    const back = shiftMotion('cruiser', 'in');
    expect(fn(back.frames[0].filter, 'hue-rotate')).toBe(40);
    expect(fn(back.frames[0].filter, 'brightness')).toBe(1.6);
    expect(opening('cruiser', 'hud-pause-panel')).toContain(back.frames[0].easing);
    expect(back.portal).toBe(true);
    for (const d of DRESSES.filter((x) => x !== 'cruiser')) expect(shiftMotion(d, 'in').portal).toBe(false);
  });

  it('is the X-wing’s readout, as its menu opens: fm-flicker’s steps, bright as fm-scan, settling', () => {
    const steps = [...keyframes('fm-flicker').matchAll(/([\d, %]+?) \{ opacity: ([\d.]+); \}/g)].flatMap(([, at, o]) => at.split(',').map((p) => [Number.parseFloat(p) / 100, Number(o)]));
    const { frames } = shiftMotion('xwing', 'in');
    expect(frames.map((f) => [f.offset, fn(f.filter, 'opacity')])).toEqual(steps.map(([at, o]) => [at, o === 0 ? fn(frames[0].filter, 'opacity') : o]));
    expect(keyframes('fm-scan')).toMatch(/brightness\(2\.2\)/);
    expect(fn(frames[0].filter, 'brightness')).toBe(2.2);
    for (let i = 1; i < frames.length; i++) expect(fn(frames[i].filter, 'brightness')).toBeLessThan(fn(frames[i - 1].filter, 'brightness'));
    expect(frames[0].easing).toBe('steps(1, end)');
  });

  it('is the house glass’s plain dissolve with no ship, moving nothing', () => {
    for (const way of WAYS) for (const f of shiftMotion('house', way).frames) expect([f.lift, f.turn]).toEqual([undefined, undefined]);
  });
});

describe('the pieces, one after another', () => {
  it('fits them in the half’s time, never further apart than the dress has them', () => {
    const m = shiftMotion('rv', 'in');
    for (const n of [2, 4, 7, 9]) {
      const gap = staggerFor(m, n, SHIFT.inMs);
      expect(gap).toBeLessThanOrEqual(m.stagger);
      expect((n - 1) * gap + m.ms).toBeLessThanOrEqual(SHIFT.inMs + 1e-9);
    }
    expect(staggerFor(m, 1, SHIFT.inMs)).toBe(0);
    expect(staggerFor(shiftMotion('house', 'in'), 5, SHIFT.inMs)).toBe(0);
  });

  it('lifts a piece from where it sits, its own translate kept', () => {
    expect(lifted('none', 70)).toBe('0px calc(0px + 70px)');
    expect(lifted('-50%', -5)).toBe('-50% calc(0px + -5px)');
    expect(lifted('calc(-50% - 12px)', 70)).toBe('calc(-50% - 12px) calc(0px + 70px)');
    expect(lifted('10px 4px', 0)).toBe('10px calc(4px + 0px)');
    expect(lifted('1px 2px 3px', 5)).toBe('1px calc(2px + 5px) 3px');
  });

  it('moves a part only where it is a piece, and then only by translate and rotate (the compositor’s)', () => {
    const [plate] = shiftMotion('falcon', 'in').frames;
    expect(frameFor(plate, { moves: false })).toEqual({ offset: 0, filter: plate.filter, easing: plate.easing });
    expect(frameFor(plate, { moves: true, base: '-50%' })).toEqual({ offset: 0, filter: plate.filter, easing: plate.easing, translate: '-50% calc(0px + 70px)' });
    expect(frameFor(shiftMotion('rv', 'in').frames[0], { moves: true }).rotate).toBe('x 90deg');
    for (const d of DRESSES) for (const way of WAYS) for (const f of shiftMotion(d, way).frames) for (const k of Object.keys(frameFor(f, { moves: true }))) expect(['offset', 'easing', 'filter', 'translate', 'rotate']).toContain(k);
  });
});

describe('the cruiser’s portal (shift.css)', () => {
  const frames = [...shiftCss.matchAll(/@keyframes ([\w-]+) \{(.*)\}$/gm)];

  it('is the site’s shared portal face, drawing nothing of its own', () => {
    expect(read('./HudShift.jsx')).toContain("from '../../lib/three/rick-portal.webp'");
    expect(shiftCss).not.toMatch(/gradient\(|url\(|<svg|data:/);
  });

  it('only moves and fades, never past full size, so the compositor plays it alone', () => {
    expect(frames.length).toBeGreaterThan(0);
    for (const [, name, body] of frames) {
      for (const [, prop] of body.matchAll(/([a-z-]+):/g)) expect(['transform', 'opacity'], name).toContain(prop);
      expect(body, name).not.toMatch(/var\(/);
      for (const [, k] of body.matchAll(/scale\(([\d.]+)\)/g)) expect(Number(k), name).toBeLessThanOrEqual(1);
    }
    for (const [, name] of shiftCss.matchAll(/animation: ([\w-]+) /g)) expect(frames.map((f) => f[1])).toContain(name);
    expect(shiftCss).not.toMatch(/mix-blend-mode|filter:|backdrop|text-shadow/);
  });

  it('isn’t there with reduced motion', () => {
    expect(shiftCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.hud-portal \{ display: none; \}/);
  });
});
