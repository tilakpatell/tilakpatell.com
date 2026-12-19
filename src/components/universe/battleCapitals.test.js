import { describe, expect, it } from 'vitest';
import { createBattle } from './battle';
import { BATTLE, seededRand } from './battleKit';
import { turretInArc } from './battleCapitals';
import { WARS } from './wars';

describe('battleCapitals firing arcs, slew and flank rate caps', () => {
  it('blocks port batteries from shooting starboard through the wedge hull and dorsal from shooting down through the keel', () => {
    const cap = { right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, fwd: { x: 0, y: 0, z: -1 } };
    const port = { side: -1, deck: 1, normal: { x: -0.94, y: 0.34, z: 0 } };
    const stbd = { side: 1, deck: 1, normal: { x: 0.94, y: 0.34, z: 0 } };
    const dorsal = { side: 0, deck: 1, normal: { x: 0, y: 0.99, z: 0.15 } };
    const ventral = { side: 0, deck: -1, normal: { x: 0, y: -0.99, z: 0.15 } };

    expect(turretInArc(cap, port, { x: 1, y: 0, z: 0 }, BATTLE.turret.flakArcCos)).toBe(false);
    expect(turretInArc(cap, port, { x: -1, y: 0, z: 0 }, BATTLE.turret.flakArcCos)).toBe(true);
    expect(turretInArc(cap, stbd, { x: -1, y: 0, z: 0 }, BATTLE.turret.flakArcCos)).toBe(false);
    expect(turretInArc(cap, dorsal, { x: 0, y: -1, z: 0 }, BATTLE.turret.flakArcCos)).toBe(false);
    expect(turretInArc(cap, ventral, { x: 0, y: 1, z: 0 }, BATTLE.turret.flakArcCos)).toBe(false);
  });

  it('caps flak volume per engaged flank well below the old 18.3/s laser wall and silences destroyed turrets', () => {
    const b = createBattle({ war: WARS.starwars, attacker: 0, at: [0, 0, 0], axis: [1, 0], perSide: 0, rand: seededRand('flakcap') });
    const impFlag = b.capitals.find((c) => c.team === 1 && c.role === 'flagship');
    const stbdTurrets = impFlag.turrets.filter((t) => t.side === 1);
    expect(stbdTurrets.length).toBeGreaterThan(0);
    // hover a target fighter right off the starboard flank (+impFlag.right = +z) inside flak range
    b.setYou(0);
    const you = { x: impFlag.pos.x + impFlag.right.x * 14, y: impFlag.pos.y + 4, z: impFlag.pos.z + impFlag.right.z * 14, alive: true };
    const fired = [];
    const origFire = b.fire;
    b.fire = (team, from, dir, kind, target) => {
      if (team === 1 && kind === 'flak') {
        const tu = impFlag.turrets.find((t) => Math.hypot(t.at.x - from.x, t.at.y - from.y, t.at.z - from.z) < 0.01);
        if (tu) {
          const bank = tu.side === 1 ? 'stbd' : tu.side === -1 ? 'port' : 'spine';
          fired.push({ bank, tu });
        }
      }
      return origFire(team, from, dir, kind, target);
    };
    const dt = 1 / 30;
    for (let i = 0; i < 300; i++) b.update(dt, you); // 10 seconds
    // port flank never fires through the wedge hull; each engaged bank stays <= 3.5–4.0 bolts/s
    const portShots = fired.filter((s) => s.bank === 'port').length;
    const stbdShots = fired.filter((s) => s.bank === 'stbd').length;
    const spineShots = fired.filter((s) => s.bank === 'spine').length;
    expect(portShots).toBe(0);
    expect(stbdShots / 10).toBeLessThanOrEqual(4.0);
    expect(spineShots / 10).toBeLessThanOrEqual(4.0);
    expect(fired.length).toBeGreaterThan(0);
    // destroying starboard & dorsal mounts permanently silences them
    for (const tu of impFlag.turrets) if (tu.side !== -1) tu.alive = false;
    fired.length = 0;
    for (let i = 0; i < 150; i++) b.update(dt, you);
    expect(fired.length).toBe(0);
  });
});
