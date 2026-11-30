// One press for Home, on the nav map: a pilot far out (past the Core's
// edge, WHERE.far) takes it back to the home system's Home station. Pure,
// so NavMap.jsx's HomeOffer and its test read the same rule.
//
// Why it's always the jump: from the furthest a save can be (9.6 million
// out), super speed is about 3 h and cruise about 9 h; from the furthest
// neighbourhood, minutes. And the scene's travel(id, 'hyper') falls back
// to super speed at once when the jump isn't ready (charging for
// HYPER.recharge after a jump, or jammed by hunters). So a press while it
// isn't ready waits for it, in the open nav map, and says so; it never
// sets off at super speed.
//
// homeOffer({ ship, canFly, hyper, asked }) → { show, label, title, disabled, go }
//   ship: where()'s { x, y, z }, or null; canFly: the nav map's (a ship, not
//   on foot, not crashed); hyper: nav.js's hyperState { ready, wait, why };
//   asked: the button's been pressed and is waiting
//   show: a ship that can fly, far from home and not in the Curve (its way
//     home is its portal)
//   go: pressed, shown and the jump ready: ask for it now
//   pressed while it charges, it counts the seconds down; while hunters jam
//   it, it says to shake them off; either way disabled till it goes

import { farFromHome } from '../arrival/where';
import { NAV } from '../words';

export function homeOffer({ ship = null, canFly = false, hyper, asked = false }) {
  const show = Boolean(canFly && ship && farFromHome(ship));
  const ready = hyper?.ready ?? true;
  const base = { show, label: NAV.home, title: NAV.homeTitle, disabled: false, go: false };
  if (!show || !asked) return base;
  if (ready) return { ...base, go: true };
  if (hyper.why === 'interdicted') return { ...base, label: NAV.homeJammed, disabled: true };
  return { ...base, label: NAV.homeWait(Math.ceil(hyper.wait)), disabled: true };
}
