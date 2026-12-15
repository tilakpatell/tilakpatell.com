import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ENGINES, LAYER, layerSrc, passOf } from './sounds';
import { TYPES } from './traffic';
import { LOOP } from '../../../scripts/audio/engineDesigns.mjs';

const onDisk = (src) => existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)));

describe('the ships’ engines and passes', () => {
  it('gives every flown ship its recording and its class’s three layers', () => {
    for (const [kind, spec] of Object.entries(ENGINES)) {
      expect(onDisk(spec.src), `${kind}'s recording`).toBe(true);
      for (const layer of ['body', 'burn', 'retro']) expect(onDisk(layerSrc(spec.cls, layer)), `${kind}'s ${layer}`).toBe(true);
    }
    expect(LAYER.period).toBe(LOOP.period); // (the player loops the period the designs wrote)
  });

  it('lets nothing with an engine go past in silence or as a bare rush', () => {
    const engineless = new Set(['meeseeks', 'birdperson']); // (he says it himself; wings)
    for (const [kind, type] of Object.entries(TYPES)) {
      if (!type.flyby || engineless.has(kind)) continue;
      const pass = passOf(kind);
      expect(pass, `${kind} passes with a sound of its own or its class's`).not.toBeNull();
      if (['fighter', 'freighter', 'saucer', 'ground'].includes(pass)) expect(onDisk(layerSrc(pass, 'pass')), `${kind}'s pass`).toBe(true);
    }
  });
});
