import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../lib/arms/ship';
import { ARSENAL } from './weapons';
import { BOLT_COLOURS, BOLT_FORMS, POWER_SHOTS, ROUND_FORMS, powerShot, shotLook } from './shotLooks';

const CREWS = ['xwing', 'falcon', 'cruiser', 'rv'];

describe('each crew’s shots, as their weapons are named', () => {
  it('the X-wing: red laser cannons, blue ion bolts, proton torpedoes', () => {
    expect([shotLook('xwing', 'blaster').form, shotLook('xwing', 'spread').form, shotLook('xwing', 'heavy').form]).toEqual(['laser', 'ion', 'torpedo']);
  });
  it('the Falcon: the quad lasers in pairs, flak shells, concussion missiles', () => {
    expect([shotLook('falcon', 'blaster').form, shotLook('falcon', 'spread').form, shotLook('falcon', 'heavy').form]).toEqual(['quad', 'flak', 'missile']);
  });
  it('the cruiser: a green laser, plasma blobs, portal grenades', () => {
    expect([shotLook('cruiser', 'blaster').form, shotLook('cruiser', 'spread').form, shotLook('cruiser', 'heavy').form]).toEqual(['laser', 'plasma', 'grenade']);
  });
  it('the RV: a pistol’s tracers, a shotgun’s pellets, a crystal of fulminated mercury', () => {
    expect([shotLook('rv', 'blaster').form, shotLook('rv', 'spread').form, shotLook('rv', 'heavy').form]).toEqual(['tracer', 'pellet', 'crystal']);
  });
  it('a ship no crew flies fires plain bolts and torpedoes', () => {
    expect([shotLook('tie', 'blaster').form, shotLook('tie', 'spread').form, shotLook(null, 'heavy').form]).toEqual(['laser', 'laser', 'torpedo']);
  });
});

describe('a look', () => {
  it('names a form the drawing knows, on its line', () => {
    for (const kind of [...CREWS, 'tie'])
      for (const [id, w] of Object.entries(WEAPONS)) {
        if (w.unique) continue; // (the skill tree's four draw themselves: uniqueArms.js)
        const l = shotLook(kind, id);
        expect(w.heavy ? ROUND_FORMS : BOLT_FORMS, `${kind} ${id}`).toContain(l.form);
        expect(l.colour, `${kind} ${id}`).toMatch(/^#[0-9a-f]{6}$/);
        expect(l.size).toBeGreaterThan(0);
      }
  });
  it('the stock rack’s rounds glow in the crew’s own heavy colour (weapons.js’s ARSENAL, what other pilots see)', () => {
    for (const kind of CREWS) expect(shotLook(kind, 'heavy').colour).toBe(ARSENAL[kind].heavy);
  });
  it('the blaster’s colour is the crew’s (BOLT_COLOURS, the other pilots’ too), or the paint job’s', () => {
    for (const kind of CREWS) expect(shotLook(kind, 'blaster').colour).toBe(BOLT_COLOURS[kind]);
    expect(shotLook('xwing', 'blaster', { paint: { bolt: '#3dff6a' } }).colour).toBe('#3dff6a');
    // (the paint is the guns’: what the secondary and the rack fire keep theirs)
    expect(shotLook('xwing', 'spread', { paint: { bolt: '#3dff6a' } }).colour).toBe(shotLook('xwing', 'spread').colour);
    expect(shotLook('xwing', 'heavy', { paint: { bolt: '#3dff6a' } }).colour).toBe(ARSENAL.xwing.heavy);
  });
  it('a part fitted fires as itself, whoever flies it', () => {
    for (const kind of CREWS) {
      expect(shotLook(kind, 'ion').form).toBe('ion');
      expect(shotLook(kind, 'flak').form).toBe('flak');
      expect(shotLook(kind, 'missiles').form).toBe('missile');
      expect(shotLook(kind, 'mk2').form).toBe('torpedo');
    }
    expect(shotLook('rv', 'mk2').size).toBeGreaterThan(shotLook('xwing', 'heavy').size);
  });
  it('Megatron’s fusion cannon on the guns fires its own big shot, and the paint still colours it', () => {
    expect(shotLook('cruiser', 'blaster', { guns: 'fusion' }).form).toBe('fusion');
    expect(shotLook('cruiser', 'blaster', { guns: 'twin' }).form).toBe('laser');
    expect(shotLook('falcon', 'blaster', { guns: 'fusion', paint: { bolt: '#3dff6a' } }).colour).toBe('#3dff6a');
  });
  it('only the flak bursts at the end of its flight', () => {
    expect(shotLook('falcon', 'spread').bursts).toBe(true);
    expect(shotLook('xwing', 'flak').bursts).toBe(true);
    for (const kind of CREWS) expect(shotLook(kind, 'blaster').bursts).toBe(false);
  });
  it('is the same object for the same asking (fire() asks every shot)', () => {
    expect(shotLook('xwing', 'heavy')).toBe(shotLook('xwing', 'heavy'));
    expect(shotLook('falcon', 'blaster', { paint: { bolt: '#3dff6a' } })).toBe(shotLook('falcon', 'blaster', { paint: { bolt: '#3dff6a' } }));
  });
});

describe('the powers’ shots are the crews’ own weapons', () => {
  it('the salvo is the X-wing’s proton torpedoes, Chewie’s the Falcon’s quad lasers, Walt’s the RV’s crystal, bigger', () => {
    expect(powerShot('salvo')).toMatchObject({ form: shotLook('xwing', 'heavy').form, colour: shotLook('xwing', 'heavy').colour });
    expect(powerShot('quad')).toMatchObject({ form: shotLook('falcon', 'blaster').form, colour: shotLook('falcon', 'blaster').colour });
    expect(powerShot('heisenberg')).toMatchObject({ form: shotLook('rv', 'heavy').form, colour: shotLook('rv', 'heavy').colour });
    expect(powerShot('heisenberg').size).toBeGreaterThan(shotLook('rv', 'heavy').size * 3);
  });
  it('a power with no shot of its own has none', () => {
    expect(powerShot('focus')).toBeNull();
    expect(Object.keys(POWER_SHOTS).sort()).toEqual(['heisenberg', 'quad', 'salvo']);
  });
});
