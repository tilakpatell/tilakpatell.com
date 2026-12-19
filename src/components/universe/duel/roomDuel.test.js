import { describe, expect, it, vi } from 'vitest';
import { BLADES, contact, impactFor } from './roomDuel';

describe('the duel in a room', () => {
  it('finds where two crossed blades meet', () => {
    const c = contact([[-0.5, 1.2, 0], [0.5, 1.2, 0]], [[0, 0.8, -0.1], [0, 1.6, -0.1]]);
    expect(c.dist).toBeCloseTo(0.1, 6);
    expect(c.at[0]).toBeCloseTo(0, 6);
    expect(c.at[1]).toBeCloseTo(1.2, 6);
    expect(c.at[2]).toBeCloseTo(-0.05, 6);
  });

  it('gives Vader the red blade', () => {
    expect(BLADES[0]).toBe('crimson');
    expect(BLADES[1]).not.toBe('crimson');
  });
});

describe('the lunge', () => {
  const attacking = (timeToHit, edgeT = 0.5, liveEnd = 1) => ({ attacking: true, timeToHit, edgeT, liveEnd });
  it('draws an attacker in over its wind-up, as far as its blow needs and no farther', async () => {
    const { LUNGE, lungeFor } = await import('./roomDuel');
    expect(lungeFor({ attacking: false }, 2.4)).toBe(0);
    expect(lungeFor(attacking(LUNGE.lead), 2.4)).toBe(0);
    expect(lungeFor(attacking(0), 2.4)).toBeCloseTo(Math.min(LUNGE.most, 2.4 - LUNGE.meet));
    expect(lungeFor(attacking(0), 1.3)).toBe(0); // close enough already
    expect(lungeFor(attacking(0), 9)).toBe(LUNGE.most);
    expect(lungeFor(attacking(0, 1.2, 1), 2.4)).toBe(0); // past its live edge: let go
  });
});

describe('tactile combat impact feel', () => {
  it('delivers ~55-85 ms hit-stop, camera micro-impulse, clash sparks and guard-break slow-mo', () => {
    const p = impactFor({ type: 'parry', perfect: false });
    const pp = impactFor({ type: 'parry', perfect: true, broken: true });
    const gb = impactFor({ type: 'guardBroken' });
    const heavy = impactFor({ type: 'hit', heavy: true, dmg: 22 });
    const light = impactFor({ type: 'hit', heavy: false, dmg: 8 });

    expect(p.hitStop).toBeCloseTo(0.055, 3);
    expect(pp.hitStop).toBeGreaterThan(p.hitStop);
    expect(pp.sparks).toBeGreaterThan(p.sparks);
    expect(pp.kickDeg).toBeGreaterThan(p.kickDeg);
    expect(pp.slow).toBeGreaterThan(0);
    expect(gb.hitStop).toBeGreaterThanOrEqual(0.08);
    expect(gb.slow).toBeGreaterThan(0.2);
    expect(gb.slowScale).toBeLessThan(0.7);
    expect(heavy.hitStop).toBeCloseTo(0.055, 3);
    expect(heavy.trauma).toBeGreaterThan(light.trauma);
    expect(impactFor({ type: 'strike' })).toBeNull();
  });
});

describe('a tell on the striker’s blade', () => {
  it('flares with the look, brightest at the moment to answer, and pulses gold for what cannot be blocked', async () => {
    const { tellFlare } = await import('./roomDuel');
    expect(tellFlare(null, 0)).toEqual({ flash: 0, gold: 0 });
    const early = tellFlare({ flare: 0.3, tint: 'blade', late: false }, 0);
    const late = tellFlare({ flare: 1, tint: 'blade', late: true }, 0);
    expect(late.flash).toBeGreaterThan(early.flash);
    expect(late.gold).toBe(0);
    const warn = [0, 0.05, 0.1, 0.15].map((t) => tellFlare({ flare: 1, tint: 'warning', late: true }, t).gold);
    expect(Math.max(...warn)).toBeGreaterThan(0.8);
    expect(Math.max(...warn) - Math.min(...warn)).toBeGreaterThan(0.2);
  });
});

// the room duel run whole, on two stand-in figures (the real ones are files the page fetches)
vi.mock('./duelFighter', async () => {
  const T = await import('three');
  const make = (kind) => {
    const root = new T.Group();
    const f = {
      kind,
      root,
      anim: { clips: {} },
      rig: {},
      height: 1.8,
      hiltUrl: null,
      pose(fighter) {
        root.position.set(fighter.pos[0], 0, fighter.pos[1]);
        root.rotation.y = fighter.yaw;
      },
      // (the hilt held up before the chest, the blade standing up and forward)
      grip(out) {
        out.at.set(Math.sin(root.rotation.y) * 0.35, 1.15, Math.cos(root.rotation.y) * 0.35).add(root.position);
        out.dir.set(Math.sin(root.rotation.y) * 0.4, 1, Math.cos(root.rotation.y) * 0.4).normalize();
        out.palm.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
        return out;
      },
      offGrip: (out) => out,
      source: () => 'stand-in',
      offset: () => 0,
      dispose() {},
    };
    return f;
  };
  return { loadFighter: async (kind) => make(kind) };
});
vi.mock('./duelGuard', () => ({ createGuard: () => ({ threat: null, step: () => ({ left: 0.35 }) }) }));

describe('the room duel, run', () => {
  const room = async (o = {}) => {
    const T = await import('three');
    const { createRoomDuel } = await import('./roomDuel');
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(50, 16 / 9, 0.05, 200);
    return { scene, duel: await createRoomDuel({ scene, camera, level: 'low', seed: 3, ...o }) };
  };

  it('lights the blades as the bout begins, yours first, with the figures’ own hilts asked for', async () => {
    const { LIGHT_AT } = await import('./roomDuel');
    const { duel } = await room();
    expect(duel.view().blades.map((b) => b.on)).toEqual([false, false]);
    let first = null;
    let both = null;
    for (let k = 0; k < 90; k++) {
      duel.step(1 / 60);
      const on = duel.view().blades.map((b) => b.on);
      if (on[0] && first == null) first = k / 60;
      if (on[0] && on[1] && both == null) both = k / 60;
    }
    expect(first).toBeGreaterThanOrEqual(LIGHT_AT[0] - 0.02);
    expect(both).toBeGreaterThan(first);
    duel.dispose();
  });

  it('sets the remote on you with B (drill): the duelist stands, the remote fires, the camera looks at it', async () => {
    const { duel } = await room();
    expect(duel.drill(true)).toBe(true);
    const at = [...duel.run.duel.f[1].pos];
    for (let k = 0; k < 6 * 60; k++) duel.step(1 / 60);
    const v = duel.view();
    expect(v.drill).toBe(true);
    expect(v.remote.active).toBe(true);
    expect(v.remote.shots).toBeGreaterThan(0);
    expect(Math.hypot(duel.run.duel.f[1].pos[0] - at[0], duel.run.duel.f[1].pos[1] - at[1])).toBeLessThan(0.2);
    expect(duel.note()).toMatch(/^Remote/);
    // (you turned to face it)
    const f = duel.run.duel.f[0];
    const r = v.remote.pos;
    const want = Math.atan2(r[0] - f.pos[0], r[2] - f.pos[1]);
    expect(Math.abs(Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)))).toBeLessThan(0.5);
    expect(duel.drill(false)).toBe(false);
    expect(duel.view().remote.active).toBe(false);
    duel.dispose();
  });

  it('turns a remote’s bolt on a guard raised in time and sends it home', async () => {
    const { duel } = await room({ drill: true });
    let returned = 0;
    let shots = 0;
    let since = Infinity;
    // (the guard raised 0.2 s after each shot, so the bolt meets it inside the parry window, and let go between)
    for (let k = 0; k < 40 * 60 && !returned; k++) {
      const n = duel.remote.view().shots;
      if (n > shots) [shots, since] = [n, 0];
      since += 1 / 60;
      const guard = since >= 0.2 && since < 0.9;
      duel.step(1 / 60, { key: (c) => (c === 'DuelGuard' && guard ? 1 : 0) });
      returned = duel.view().remote.returned;
    }
    expect(shots).toBeGreaterThan(0);
    expect(returned).toBeGreaterThan(0);
    duel.dispose();
  });

  it('fights to a finish when watched, and puts the blades away after the last blow', async () => {
    const { duel } = await room({ watch: true, brain: 2 });
    let over = false;
    let dead = false;
    for (let k = 0; k < 240 * 60 && !over; k++) {
      const r = duel.step(1 / 60);
      dead ||= r.events.some((e) => e.type === 'dead');
      over = r.over;
    }
    expect(dead).toBe(true);
    expect(duel.view().blades.map((b) => b.on)).toEqual([false, false]);
    duel.dispose();
  });
});
