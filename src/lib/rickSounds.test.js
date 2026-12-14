import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HUM, RICK, SERIES, fileOf, rateOf, takeAfter } from './rickSounds';
import { CLIPS } from './clips';
import { DESIGNS, HOLD } from '../../scripts/audio/rickDesigns.mjs';
import { RATE, rng } from '../../scripts/audio/synth.mjs';

const at = (path) => new URL(`../../public${path}`, import.meta.url);
const filesOf = (name) => (RICK[name].takes ? Array.from({ length: RICK[name].takes }, (_, k) => fileOf(name, k + 1)) : [fileOf(name, 0)]);

describe('Rick’s sounds', () => {
  it('each have their file under public/, and a design that makes it', () => {
    for (const name of Object.keys(RICK)) {
      for (const file of filesOf(name)) {
        expect(existsSync(at(file)), file).toBe(true);
        expect(statSync(at(file)).size, file).toBeGreaterThan(2000);
        expect(DESIGNS[file.slice('/audio/rick/'.length, -4)], file).toBeTruthy();
      }
    }
    expect(existsSync(at(HUM.src))).toBe(true);
  });

  it('put the series’ own recording first wherever the site holds one', () => {
    for (const [name, real] of Object.entries(SERIES)) {
      expect(RICK[name], name).toBeTruthy();
      expect(existsSync(at(CLIPS[real.clip].src)), real.clip).toBe(true);
    }
    expect(Object.keys(SERIES).sort()).toEqual(['gun', 'portal-open']);
  });

  it('are all the designs there are, so none is made and left unplayed', () => {
    const played = new Set([...Object.keys(RICK).flatMap(filesOf), HUM.src]);
    for (const name of Object.keys(DESIGNS)) expect(played.has(`/audio/rick/${name}.mp3`), name).toBe(true);
  });

  it('never play the same take twice running, and reach every take', () => {
    const rand = rng(5);
    for (const takes of [2, 3, 4]) {
      const seen = new Set();
      let last = 0;
      for (let i = 0; i < 200; i++) {
        const next = takeAfter(takes, last, rand);
        expect(next).toBeGreaterThanOrEqual(1);
        expect(next).toBeLessThanOrEqual(takes);
        expect(next).not.toBe(last);
        seen.add(next);
        last = next;
      }
      expect(seen.size).toBe(takes);
    }
    expect(takeAfter(0, 0, rand)).toBe(0);
    expect(takeAfter(1, 1, rand)).toBe(1);
  });

  it('stray in pitch only within their spread', () => {
    const rand = rng(9);
    for (let i = 0; i < 100; i++) {
      const r = rateOf(0.08, rand);
      expect(r).toBeGreaterThanOrEqual(0.92);
      expect(r).toBeLessThanOrEqual(1.08);
    }
  });
});

describe('the designs', () => {
  const made = Object.fromEntries(Object.entries(DESIGNS).map(([name, d]) => [name, d.make()]));

  it('are the same samples every time, two channels, whole numbers, under full scale', () => {
    for (const [name, d] of Object.entries(DESIGNS)) {
      const [l, r] = made[name];
      expect(r.length, name).toBe(l.length);
      expect(l.length / RATE, name).toBeCloseTo(d.seconds, 1);
      let top = 0;
      for (const v of l) {
        expect(Number.isFinite(v)).toBe(true);
        top = Math.max(top, Math.abs(v));
      }
      expect(top, name).toBeGreaterThan(0.5);
      expect(top, name).toBeLessThanOrEqual(0.9);
    }
    const again = DESIGNS['gun-1'].make()[0];
    expect(Array.from(again.slice(0, 2000))).toEqual(Array.from(made['gun-1'][0].slice(0, 2000)));
  });

  it('give each take its own sound', () => {
    const a = made['gun-1'][0];
    const b = made['gun-2'][0];
    let apart = 0;
    for (let i = 0; i < a.length; i++) apart += Math.abs(a[i] - b[i]);
    expect(apart / a.length).toBeGreaterThan(0.01);
  });

  it('loop the held portal without a step at its join, three periods long', () => {
    const [l] = made['portal-hold'];
    const period = HOLD.period * RATE;
    expect(l.length).toBe(period * HOLD.periods);
    expect(HUM.period).toBe(HOLD.period);
    const steps = [];
    for (let i = 1; i < period; i++) steps.push(Math.abs(l[i] - l[i - 1]));
    steps.sort((x, y) => x - y);
    const usual = steps[Math.floor(steps.length * 0.99)];
    expect(Math.abs(l[period] - l[period - 1])).toBeLessThan(usual);
    expect(l[period + 100]).toBe(l[100]);
  });
});
