import { describe, expect, it } from 'vitest';
import { AIDS, aidOf, applyAid } from './aids';

const flying = { shield: 30, shieldMax: 100, ammo: 0, ammoMax: 4, heavy: true };

describe('the aids a fight takes from the hold', () => {
  it('knows a shield cell and an ammo pack, and nothing else', () => {
    expect(aidOf('cells')).toBe('shield');
    expect(aidOf('ammo')).toBe('ammo');
    expect(aidOf('patches')).toBe(null);
    expect(applyAid('iron', flying)).toEqual({ ok: false, why: 'unknown' });
  });

  it('puts a cell’s worth back on the shields, never past the ship’s own most', () => {
    expect(applyAid('cells', flying)).toEqual({ ok: true, why: null, shield: 30 + AIDS.cells.shield });
    expect(applyAid('cells', { ...flying, shield: 80 })).toMatchObject({ ok: true, shield: 100 });
    expect(applyAid('cells', { ...flying, shield: 80, shieldMax: 90 })).toMatchObject({ ok: true, shield: 90 });
    expect(applyAid('cells', { ...flying, shield: 100 })).toEqual({ ok: false, why: 'full' });
  });

  it('fills the heavy weapon’s rack to its own most, and refuses with none fitted or a full rack', () => {
    expect(applyAid('ammo', flying)).toEqual({ ok: true, why: null, ammo: 4 });
    expect(applyAid('ammo', { ...flying, ammo: 2, ammoMax: 6 })).toMatchObject({ ok: true, ammo: 6 });
    expect(applyAid('ammo', { ...flying, ammo: 4 })).toEqual({ ok: false, why: 'full' });
    expect(applyAid('ammo', { ...flying, heavy: false })).toEqual({ ok: false, why: 'noheavy' });
  });

  it('refuses on foot, wrecked, going down, in a jump’s spool, and a cell docked', () => {
    for (const [flag, why] of [['onFoot', 'foot'], ['crashed', 'crashed'], ['diving', 'diving'], ['spooling', 'spooling']]) {
      expect(applyAid('cells', { ...flying, [flag]: true }), flag).toEqual({ ok: false, why });
      expect(applyAid('ammo', { ...flying, [flag]: true }), flag).toEqual({ ok: false, why });
    }
    expect(applyAid('cells', { ...flying, docked: true })).toEqual({ ok: false, why: 'docked' });
    expect(applyAid('ammo', { ...flying, docked: true })).toMatchObject({ ok: true });
  });
});
