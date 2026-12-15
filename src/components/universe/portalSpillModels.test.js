import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COUCH_METRES, MODEL_KINDS, MODEL_THINGS, glowMask, modelScale } from './portalSpillModels';
import { ALL_THINGS, RIFT_THINGS, THINGS, TRICKLES } from './portalSpillPlan';
import { PROPS } from './portalSpillProps';

const file = (name, cut) => new URL(`../../../public/models/gen3d/${name}${cut}.glb`, import.meta.url);

describe("the rift's nine models", () => {
  it('are nine, beside the built things and never in their place', () => {
    expect(MODEL_KINDS).toHaveLength(9);
    for (const k of MODEL_KINDS) {
      expect(ALL_THINGS).not.toContain(k);
      expect(PROPS[k]).toBeUndefined();
    }
    expect(RIFT_THINGS).toEqual([...THINGS, ...MODEL_KINDS]);
    expect(TRICKLES.rift.things).toBe(RIFT_THINGS);
  });

  it('each has its four cuts on disk', () => {
    for (const k of MODEL_KINDS) for (const cut of ['.ultra', '.hq', '', '.lo']) expect(fs.existsSync(file(MODEL_THINGS[k].file, cut)), `${k}${cut}`).toBe(true);
  });

  it('are their real size: a palm-sized one a small part of a couch, none bigger than half a metre', () => {
    for (const k of MODEL_KINDS) {
      expect(MODEL_THINGS[k].metres).toBeGreaterThan(0.04);
      expect(MODEL_THINGS[k].metres).toBeLessThan(0.5);
    }
    expect(modelScale('crystal', 1)).toBeCloseTo(0.09 / COUCH_METRES, 6);
    expect(modelScale('saucetub', 1)).toBeLessThan(modelScale('butterbot', 1));
    expect(modelScale('butterbot', 1)).toBeLessThan(modelScale('battery', 1));
  });

  it('the five that glow shine at their hue and nowhere else', () => {
    const glowing = MODEL_KINDS.filter((k) => MODEL_THINGS[k].glow);
    expect(glowing.sort()).toEqual(['battery', 'cablebox', 'crystal', 'freezeray', 'fuelcell']);
    const hsv = (deg) => {
      const f = (n) => {
        const k = (n + deg / 60) % 6;
        return 1 - Math.max(0, Math.min(k, 4 - k, 1));
      };
      return [f(5), f(3), f(1)];
    };
    for (const k of glowing) {
      const g = MODEL_THINGS[k].glow;
      expect(glowMask(hsv(g.hue * 360), g), k).toBeGreaterThan(0.99);
      expect(glowMask(hsv(g.hue * 360 + 180), g), k).toBe(0);
      expect(glowMask([0.5, 0.5, 0.5], g), `${k} grey`).toBe(0);
      expect(glowMask([0, 0, 0], g), `${k} black`).toBe(0);
      // (and over the bloom's threshold of 1 where it does)
      expect(g.gain).toBeGreaterThan(1);
    }
  });
});
