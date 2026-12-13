import { describe, expect, it } from 'vitest';
import { deskKey } from './deskKeys';

const fake = () => {
  const calls = [];
  const desk = new Proxy({}, { get: (_, k) => (...a) => calls.push([k, ...a]) });
  return { desk, calls };
};

describe('the keys at Bilbo’s desk', () => {
  it('turns the pages', () => {
    const { desk, calls } = fake();
    expect(deskKey(desk, 'ArrowRight', {})).toBe(true);
    expect(deskKey(desk, 'PageUp', {})).toBe(true);
    expect(calls).toEqual([['turn', 1], ['turn', -1]]);
  });

  it('puts the Ring on when it is held, and casts it in the fire only then', () => {
    const { desk, calls } = fake();
    deskKey(desk, 'r', { ring: { held: true } });
    deskKey(desk, 'F', { ring: { held: true } });
    deskKey(desk, 'R', { ring: {} });
    deskKey(desk, 'f', { ring: {} });
    expect(calls).toEqual([['wearRing', true], ['ringToFire'], ['wearRing']]);
  });

  it('takes up the stone and turns the head round the study or to the window and back', () => {
    const { desk, calls } = fake();
    deskKey(desk, 'p', {});
    deskKey(desk, 'L', { view: 'book' });
    deskKey(desk, 'l', { view: 'look' });
    deskKey(desk, 'w', { view: 'book' });
    deskKey(desk, 'W', { view: 'window' });
    deskKey(desk, 'b', { view: 'window' });
    expect(calls).toEqual([['holdStone'], ['setView', 'look'], ['setView', 'book'], ['setView', 'window'], ['setView', 'book'], ['setView', 'book']]);
  });

  it('steps back with Esc: the stone, the Ring, the view, then up from the desk', () => {
    const { desk, calls } = fake();
    let stood = 0;
    const stand = () => (stood += 1);
    deskKey(desk, 'Escape', { stone: true, ring: { held: true }, view: 'look' }, stand);
    deskKey(desk, 'Escape', { ring: { held: true }, view: 'look' }, stand);
    deskKey(desk, 'Escape', { view: 'look' }, stand);
    deskKey(desk, 'Escape', { view: 'book' }, stand);
    expect(calls).toEqual([['holdStone', false], ['holdRing', false], ['setView', 'book']]);
    expect(stood).toBe(1);
  });

  it('leaves every other key, and does nothing with no desk', () => {
    const { desk, calls } = fake();
    expect(deskKey(desk, 'q', {})).toBe(false);
    expect(deskKey(null, 'ArrowRight', {})).toBe(false);
    expect(calls).toEqual([]);
  });
});
