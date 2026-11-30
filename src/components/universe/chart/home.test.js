import { describe, expect, it } from 'vitest';
import { POSITIONS, SECTORS } from '../layout';
import { NAV } from '../words';
import { homeOffer } from './home';

const READY = { ready: true, wait: 0, why: null };
const CHARGING = { ready: false, wait: 3.2, why: 'charging' };
const JAMMED = { ready: false, wait: 0, why: 'interdicted' };
// (80 sectors out, as a ship left there would be: 9.6 million from home)
const FAR = { x: 9.6e6, y: 0, z: 0, heading: 0, speed: 0 };
const at = ([x, y, z]) => ({ x, y, z, heading: 0, speed: 0 });

describe('one press for Home', () => {
  it('offers the jump home to a ship far out that can fly', () => {
    expect(homeOffer({ ship: FAR, canFly: true, hyper: READY, asked: false })).toEqual({ show: true, label: NAV.home, title: NAV.homeTitle, disabled: false, go: false });
    expect(NAV.home).toBe('Fly home');
    expect(NAV.homeTitle).toBe('Jump back to the home system');
  });
  it('jumps at once when pressed with the jump ready', () => {
    expect(homeOffer({ ship: FAR, canFly: true, hyper: READY, asked: true })).toMatchObject({ show: true, go: true });
  });
  it('waits out the charge when pressed while the jump charges, and says so', () => {
    expect(homeOffer({ ship: FAR, canFly: true, hyper: CHARGING, asked: true })).toMatchObject({ show: true, label: 'Jumping home in 4 s', disabled: true, go: false });
    // (the charge done, the press still waiting: now it jumps)
    expect(homeOffer({ ship: FAR, canFly: true, hyper: READY, asked: true }).go).toBe(true);
    // not pressed, the charge is no reason to hold the button back: the press is what waits
    expect(homeOffer({ ship: FAR, canFly: true, hyper: CHARGING, asked: false })).toMatchObject({ show: true, label: NAV.home, disabled: false, go: false });
  });
  it('waits for the hunters to be shaken off when pressed while they jam the jump', () => {
    expect(homeOffer({ ship: FAR, canFly: true, hyper: JAMMED, asked: true })).toMatchObject({ show: true, label: NAV.homeJammed, disabled: true, go: false });
  });
  it('offers it at a world, every one being out past the Core’s edge', () => {
    expect(homeOffer({ ship: at(POSITIONS.marvel), canFly: true, hyper: READY, asked: false }).show).toBe(true);
  });
  it('offers nothing near home, in the Curve, with no ship, or with a ship that can’t fly', () => {
    for (const ship of [at([0, 0, 0]), at([0, 50000, 0]), at(SECTORS.rickmorty.origin), null]) {
      expect(homeOffer({ ship, canFly: Boolean(ship), hyper: READY, asked: false }).show, JSON.stringify(ship)).toBe(false);
    }
    // (on foot, or crashed: the nav map's canFly)
    expect(homeOffer({ ship: FAR, canFly: false, hyper: READY, asked: false }).show).toBe(false);
    expect(homeOffer({ ship: FAR, canFly: false, hyper: READY, asked: true }).go).toBe(false);
  });
});
