import { describe, expect, it } from 'vitest';
import { BAY, commandOf, createBay, land, landingOk, launch, stepBay } from './hangar';

const MOUTH = { at: [0, -40, 0], axis: [0, -1, 0], width: 80, height: 30 };
// straight up the axis into the mouth, slow
const IN = { at: [0, -240, 0], velocity: [0, 30, 0] };

describe('the hangar', () => {
  it('launches the fighter, the ship taking its own command until it is back', () => {
    let bay = createBay();
    expect(commandOf(bay)).toBe('player');
    const go = launch(bay, 10);
    expect(go.ok).toBe(true);
    bay = go.bay;
    expect(bay.phase).toBe('launching');
    expect(commandOf(bay)).toBe('ship');
    expect(stepBay(bay, 10 + BAY.launch - 0.01).phase).toBe('launching');
    bay = stepBay(bay, 10 + BAY.launch);
    expect(bay.phase).toBe('flying');
    expect(bay.ready).toBe(0);
  });

  it('launches nothing with the hangar out, the bay empty or the fighter already out', () => {
    expect(launch(createBay(), 0, { hangar: false })).toMatchObject({ ok: false, why: 'hangar' });
    expect(launch(createBay({ fighters: 0 }), 0)).toMatchObject({ ok: false, why: 'empty' });
    expect(launch(launch(createBay(), 0).bay, 1)).toMatchObject({ ok: false, why: 'out' });
  });

  it('lands a fighter flown slowly into the mouth, along the bay’s axis', () => {
    expect(landingOk(MOUTH, IN)).toEqual({ ok: true, why: null });
    let bay = stepBay(launch(createBay(), 0).bay, BAY.launch);
    const down = land(bay, 100, MOUTH, IN);
    expect(down.ok).toBe(true);
    bay = stepBay(down.bay, 100 + BAY.land);
    expect(bay.phase).toBe('docked');
    expect(bay.ready).toBe(1);
    expect(commandOf(bay)).toBe('player');
  });

  it('turns a landing away that is too far, wide, fast or crooked', () => {
    expect(landingOk(MOUTH, { ...IN, at: [0, -40 - BAY.reach - 10, 0] }).why).toBe('far');
    expect(landingOk(MOUTH, { ...IN, at: [0, 0, 0] }).why).toBe('far');
    expect(landingOk(MOUTH, { ...IN, at: [200, -240, 0] }).why).toBe('wide');
    expect(landingOk(MOUTH, { ...IN, velocity: [0, BAY.slow + 5, 0] }).why).toBe('fast');
    expect(landingOk(MOUTH, { ...IN, velocity: [25, 10, 0] }).why).toBe('angle');
    const flying = stepBay(launch(createBay(), 0).bay, BAY.launch);
    expect(land(flying, 1, MOUTH, IN, { hangar: false })).toMatchObject({ ok: false, why: 'hangar' });
    expect(land(createBay(), 1, MOUTH, IN)).toMatchObject({ ok: false, why: 'docked' });
  });
});
