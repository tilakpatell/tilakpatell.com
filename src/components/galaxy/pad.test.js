import { describe, expect, it } from 'vitest';
import { GALAXY_PRESSES } from './pad';
import { PAD_CAPS } from '../../lib/padInUse';

describe('the galaxy’s controller buttons', () => {
  it('each have a cap for the HUD and the help, and none twice', () => {
    for (const does of Object.values(GALAXY_PRESSES)) expect(PAD_CAPS[does], does).toBeTruthy();
    expect(new Set(Object.values(GALAXY_PRESSES)).size).toBe(Object.keys(GALAXY_PRESSES).length);
  });

  it('mean the galaxy’s keys: ↓ the gate home (no scan here), X what E does, the sticks and triggers flying', () => {
    expect(GALAXY_PRESSES.down).toBe('home');
    expect(GALAXY_PRESSES.x).toBe('act');
    expect(GALAXY_PRESSES.start).toBe('menu');
    for (const k of ['a', 'rt', 'lt', 'lx', 'ry']) expect(GALAXY_PRESSES[k]).toBeUndefined();
  });

  it('click the sticks for a fight’s aids, as on the universe map: L3 a shield cell, R3 an ammo pack', () => {
    expect(GALAXY_PRESSES.l3).toBe('cell');
    expect(GALAXY_PRESSES.r3).toBe('pack');
    expect(PAD_CAPS.cell).toBe('L3');
    expect(PAD_CAPS.pack).toBe('R3');
  });
});
