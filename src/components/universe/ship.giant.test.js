import { describe, expect, it } from 'vitest';
import { OPEN_SPACE, OVERDRIVE, SOLIDS, autopilot, clearOf, clearPark, spawn, step } from './ship';

// The autopilot beside a gargantuan: a solid thousands across, steered round
// as the scene hands it (lane 4c's Tempest, nearThings.js's part: 5,775 round
// its middle), with the stop just out past the ring clearPark keeps clear
// round it, where park.js leaves a stop at a place in that ring. Laid out as
// main's rock Thiathaethi (E:0,0:w2645) is by Tempest's middle.
const GIANT = { id: 'giant', at: [0, 0, 0], r: 5775, reach: 5775 * 1.2 };
const DY = -1818; // (the rock below the giant's middle)
const ROCK = { id: 'rock', at: [471, DY, 365], r: 9, reach: 29 };
const WIDE = Math.sqrt(clearOf(GIANT.r) ** 2 - DY ** 2) + 1;
const u = Math.hypot(ROCK.at[0], ROCK.at[2]);
const PARK = { x: (ROCK.at[0] / u) * WIDE, y: DY, z: (ROCK.at[2] / u) * WIDE, heading: Math.atan2(ROCK.at[0], ROCK.at[2]) };
const space = { ...OPEN_SPACE, goals: { ...OPEN_SPACE.goals, rock: ROCK } };

function trip(from, od, limit) {
  let ship = { ...spawn(null), x: from[0], y: DY, z: from[1] };
  for (let t = 0; t < limit; t += 1 / 30) {
    const a = autopilot(ship, 'rock', PARK, space, od, null, [GIANT]);
    if (a.done) return { t, ship };
    ship = step(ship, a.input, 1 / 30, [...SOLIDS, GIANT], space).ship;
  }
  return { t: Infinity, ship };
}

describe('the autopilot by a gargantuan', () => {
  it('leaves the stop where it is: out past the ring it keeps clear', () => {
    expect(clearPark(PARK, [GIANT])).toBe(PARK);
  });
  // (it counts a solid dead ahead when the way the nose points comes within its margin before it could stop. It
  // counted one whose middle was no further than that and its own radius, however far off to the side: by a giant
  // thousands across, a whole band of headings that pass it by. Steering for the stop took the nose into that band,
  // swerving out of it took it back, and the ship ground round at cruise or circled a few units off the stop for
  // good. A trip to Thiathaethi from 12,000 out on the home side took 764 s at cruise; at super speed, from most
  // ways round, it never stopped)
  it.each([
    ['at cruise', 1],
    ['at super speed', OVERDRIVE],
  ])('flies to it from every way round, 12,500 from the giant’s middle, %s, and stops in good time', (_, od) => {
    const slow = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 2 * Math.PI + 0.03; // (the first just off the line home is on, as the review flew it)
      const { t, ship } = trip([Math.cos(a) * 12500, Math.sin(a) * 12500], od, 240);
      if (!(t < 240)) slow.push(`${k}: ${Math.hypot(ship.x - PARK.x, ship.y - PARK.y, ship.z - PARK.z).toFixed(1)} off`);
      else expect(Math.hypot(ship.x - GIANT.at[0], ship.y - GIANT.at[1], ship.z - GIANT.at[2])).toBeGreaterThan(GIANT.r);
    }
    expect(slow).toEqual([]);
  });
});
