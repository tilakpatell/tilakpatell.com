import { describe, expect, it } from 'vitest';
import { MISSIONS, missionById } from './areas';
import { segmentClear } from './rules';
import { createSim } from './sim';

const still = { moveX: 0, moveZ: 0, run: false, jump: false, throttle: 0, steer: 0, boost: false, fire: false, transform: false, use: false, aimYaw: 0, aimPitch: 0 };
const tick = (sim, input = {}, seconds = 0.1) => {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) out.push(...sim.step({ ...still, ...input }, 1 / 60));
  return out;
};
const goTo = (sim, x, z) => {
  sim.player.x = x;
  sim.player.z = z;
  tick(sim);
};

describe('the world, played', () => {
  it('starts in Iacon with nobody hostile about', () => {
    const sim = createSim();
    expect(sim.area.id).toBe('iacon');
    expect(sim.enemies).toHaveLength(0);
    expect(sim.hud().offers.length).toBeGreaterThan(0);
  });

  it('hands out a mission when you talk to its giver, and its Decepticons come', () => {
    const sim = createSim();
    const grim = sim.area.people.find((p) => p.id === 'grimlock');
    goTo(sim, grim.x - 4, grim.z);
    const out = sim.use();
    expect(out).toContainEqual(expect.objectContaining({ type: 'start', id: 'hold-gates' }));
    expect(sim.talk.name).toBe('Grimlock');
    // the first step was talking to him: on to the barricades
    expect(sim.missions.step).toBe(1);
    goTo(sim, 0, 300);
    expect(sim.missions.step).toBe(2);
    expect(sim.enemies.length).toBe(4);
  });

  it('lets a challenged giver withhold a mission and accept an apology', () => {
    const sim = createSim();
    const grim = sim.area.people.find((p) => p.id === 'grimlock');
    goTo(sim, grim.x - 4, grim.z);
    expect(sim.use('challenge', 'bumblebee')).toEqual([]);
    sim.use('challenge', grim.id);
    expect(sim.use().some((event) => event.type === 'start')).toBe(false);
    expect(sim.missions.active).toBeFalsy();
    tick(sim, {}, 5);
    sim.use('greet', grim.id);
    expect(sim.use('talk', grim.id)).toContainEqual(expect.objectContaining({ type: 'start', id: 'hold-gates' }));
  });

  it('counts the kills toward the wave', () => {
    const sim = createSim();
    const grim = sim.area.people.find((p) => p.id === 'grimlock');
    goTo(sim, grim.x - 4, grim.z);
    sim.use();
    goTo(sim, 0, 300);
    for (const e of sim.enemies) {
      e.hp = 1;
      e.x = sim.player.x;
      e.z = sim.player.z + 30;
    }
    let out = [];
    for (let k = 0; k < 200 && sim.missions.step === 2; k++) out = out.concat(tick(sim, { fire: true, aimYaw: 0, aimPitch: -0.05 }, 1 / 30));
    expect(out.some((e) => e.type === 'kill')).toBe(true);
    expect(sim.missions.step).toBe(3);
  });

  it('takes you through the space bridge and keeps the mission going', () => {
    const sim = createSim();
    const bee = sim.area.people.find((p) => p.id === 'bumblebee');
    goTo(sim, bee.x - 4, bee.z);
    sim.use();
    expect(sim.missions.active).toBe('energon-run');
    const bridge = sim.area.exits[0];
    goTo(sim, bridge.x + 3, bridge.z);
    const out = sim.use();
    expect(out).toContainEqual(expect.objectContaining({ type: 'exit', to: 'base' }));
    sim.enter(sim.exit.to, sim.exit.at);
    expect(sim.area.id).toBe('base');
    expect(sim.missions.active).toBe('energon-run');
    // the way back is shown
    expect(sim.hud().target.label).toMatch(/Iacon/);
  });

  it('won’t talk from the truck, and says to transform', () => {
    const sim = createSim();
    const bee = sim.area.people.find((p) => p.id === 'bumblebee');
    goTo(sim, bee.x - 4, bee.z);
    tick(sim, { transform: true }, 0.05);
    tick(sim, {}, 1.2);
    expect(sim.player.mode).toBe('vehicle');
    expect(sim.hud().near).toEqual(expect.objectContaining({ type: 'shift', label: 'Bumblebee' }));
    expect(sim.use()).toEqual([]);
    expect(sim.missions.active).toBeFalsy();
  });

  it('brings Optimus through a bridge on his feet even if he went down just before', () => {
    const sim = createSim();
    sim.player.hp = 1;
    sim.shots.push({ from: 'enemy', x: sim.player.x, y: sim.player.y + 5, z: sim.player.z - 3, vx: 0, vy: 0, vz: 60, ttl: 1, damage: 20 });
    tick(sim, {}, 0.2);
    expect(sim.player.dead).toBe(true);
    sim.enter('base');
    expect(sim.player.dead).toBe(false);
    expect(sim.player.hp).toBe(sim.player.maxHp);
    // (and the respawn that was coming doesn't come later, in the wrong place)
    const later = tick(sim, {}, 3.5);
    expect(later.some((e) => e.type === 'respawn')).toBe(false);
  });

  it('picks energon up and counts it', () => {
    const sim = createSim();
    const k = sim.pickups[0];
    goTo(sim, k.x, k.z);
    expect(sim.player.energon).toBe(1);
    expect(sim.pickups[0].taken).toBe(true);
  });

  it('mends Optimus a little with every energon cube', () => {
    const sim = createSim();
    sim.player.hp = 50;
    const k = sim.pickups[0];
    goTo(sim, k.x, k.z);
    expect(sim.player.hp).toBeGreaterThanOrEqual(50 + 15);
  });

  it('gets Optimus back up after he goes down', () => {
    const sim = createSim();
    sim.player.hp = 1;
    sim.enemies.push({ id: 'x', kind: 'trooper', x: 0, y: 0, z: 0, hp: 40, r: 1, h: 7, dead: false, state: 'advance', t: 0, cooldown: 0, dir: 1, yaw: 0 });
    sim.shots.push({ from: 'enemy', x: sim.player.x, y: sim.player.y + 5, z: sim.player.z - 3, vx: 0, vy: 0, vz: 60, ttl: 1, damage: 20 });
    const out = tick(sim, {}, 0.2);
    expect(out.some((e) => e.type === 'dead')).toBe(true);
    const back = tick(sim, {}, 3.2);
    expect(back.some((e) => e.type === 'respawn')).toBe(true);
    expect(sim.player.hp).toBe(100);
  });

  // A player who does what the HUD says, start to finish: every mission in
  // the order they open up, across the bridges, the way the page plays it
  // (Optimus can't be hurt here; it's the missions being tested, not him)
  it('plays every mission through by going where the HUD points', () => {
    const sim = createSim({ rand: () => 0.5 });
    const p = () => sim.player;
    const near = (x, z) => goTo(sim, x - 4, z);
    const cross = () => {
      if (sim.exit) sim.enter(sim.exit.to, sim.exit.at);
    };
    const robot = () => {
      if (p().mode === 'robot') return;
      tick(sim, { transform: true }, 0.05);
      tick(sim, {}, 1.2);
    };
    const finished = [];
    for (const m of MISSIONS) {
      for (let turn = 0; turn < 600 && !sim.missions.done.includes(m.id); turn++) {
        p().hp = p().maxHp;
        if (p().dead) tick(sim, {}, 3.2);
        // not on yet: to whoever gives it, where they are
        if (!sim.missions.active) {
          robot();
          if (sim.area.id !== m.from) {
            const x = sim.area.exits.find((e) => e.to === m.from);
            // (the other side's capital: no bridge goes there, you pick it)
            if (!x) {
              sim.enter(m.from);
              continue;
            }
            goTo(sim, x.x + 3, x.z);
            sim.use();
            cross();
            continue;
          }
          const giver = sim.area.people.find((q) => q.id === m.giver);
          near(giver.x, giver.z);
          sim.use();
          expect(sim.missions.active, `${m.id} from ${giver.name}`).toBe(m.id);
          continue;
        }
        const active = missionById(sim.missions.active);
        const step = active.steps[sim.missions.step];
        const target = sim.hud().target;
        // somewhere else, or a bridge to take: the HUD points at the bridge
        if ((step.area ?? active.area) !== sim.area.id || step.type === 'exit') {
          expect(target, `${active.id}: the way to ${step.area ?? active.area}`).toBeTruthy();
          robot();
          goTo(sim, target.x + 3, target.z);
          sim.use();
          cross();
          continue;
        }
        if (step.type === 'talk') {
          robot();
          near(target.x, target.z);
          sim.use();
        } else if (step.type === 'transform') {
          tick(sim, { transform: true }, 0.05);
          tick(sim, {}, 1.2);
        } else if (step.type === 'clear' || step.type === 'defeat') {
          // the nearest of them, brought in front and shot down
          const e = sim.enemies.filter((x) => !x.dead).sort((a, b) => Math.hypot(a.x - p().x, a.z - p().z) - Math.hypot(b.x - p().x, b.z - p().z))[0];
          expect(e, `${active.id}: someone to fight`).toBeTruthy();
          expect(target.x).toBeCloseTo(e.x);
          robot();
          // (brought round in front of him, somewhere open he can see)
          e.hp = 1;
          const spot = Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8)
            .flatMap((a) => [26, 16, 40].map((r) => [p().x + Math.sin(a) * r, p().z + Math.cos(a) * r]))
            .find(([x, z]) => Math.abs(sim.world.floorAt(x, z, 50, 60) - p().y) < 1.5 && segmentClear(sim.world, p().x, p().y + 6, p().z, x, p().y + 3.5, z));
          expect(spot, `${active.id}: somewhere to fight ${e.kind}`).toBeTruthy();
          Object.assign(e, { x: spot[0], z: spot[1], y: sim.world.floorAt(spot[0], spot[1], 50, 60) });
          for (let k = 0; k < 60 && !e.dead; k++) tick(sim, { fire: true, aimYaw: Math.atan2(e.x - p().x, e.z - p().z), aimPitch: -0.05 }, 1 / 30);
        } else goTo(sim, target.x, target.z); // reach, collect, drive: where it points
      }
      expect(sim.missions.done, m.id).toContain(m.id);
      finished.push(m.id);
    }
    expect(finished).toHaveLength(MISSIONS.length);
  });
});

// What a visitor trips over, each found by playing it (the audit of
// 2026-12-06): a step that could not be finished, a pointer at nothing, a
// death or a bridge that cost the mission its place.
describe('what a player trips over', () => {
  const take = (sim, id) => {
    const g = sim.area.people.find((q) => q.id === id);
    goTo(sim, g.x - 4, g.z);
    return sim.use();
  };
  // the nearest of them, stood in front of him and shot down
  const shoot = (sim, e) => {
    const p = sim.player;
    Object.assign(e, { hp: 1, x: p.x, z: p.z + 24, y: p.y });
    for (let k = 0; k < 90 && !e.dead; k++) tick(sim, { fire: true, aimYaw: 0, aimPitch: -0.05 }, 1 / 30);
    expect(e.dead).toBe(true);
  };
  const alive = (sim) => sim.enemies.filter((e) => !e.dead);
  const clearAll = (sim) => {
    for (let k = 0; k < 40 && alive(sim).length; k++) {
      sim.player.hp = sim.player.maxHp;
      shoot(sim, alive(sim)[0]);
    }
  };

  it('leaves the Matrix where it lies until it is the step to take it', () => {
    const sim = createSim({ done: ['hold-gates', 'energon-run', 'wake-metroplex', 'defend-pad'] });
    take(sim, 'zeta');
    expect(sim.missions.active).toBe('matrix');
    const matrix = sim.pickups.find((k) => k.kind === 'matrix');
    // (over it on the way to Shockwave, and again in the fight)
    goTo(sim, matrix.x, matrix.z);
    expect(missionById('matrix').steps[sim.missions.step].type).toBe('defeat');
    tick(sim, {}, 0.5);
    expect(matrix.taken).toBe(false);
    goTo(sim, 0, -300);
    shoot(sim, sim.enemies.find((e) => e.id === 'shockwave'));
    expect(missionById('matrix').steps[sim.missions.step].type).toBe('collect');
    expect(sim.hud().target.label).toBe('The Matrix');
    goTo(sim, matrix.x, matrix.z);
    expect(missionById('matrix').steps[sim.missions.step].type).toBe('talk');
  });

  it('puts the mine’s crystals back for the step that takes them', () => {
    const sim = createSim({ area: 'base', done: ['report'] });
    take(sim, 'ratchet');
    expect(sim.missions.active).toBe('mine');
    // (there, however he came: the step that was to get there is done)
    sim.enter('jasper', 'bridge');
    expect(missionById('mine').steps[sim.missions.step].type).toBe('reach');
    // (through the mine in the fight, over every crystal there is)
    for (const k of sim.area.pickups.filter((q) => q.kind === 'crystal')) goTo(sim, k.x, k.z);
    clearAll(sim);
    clearAll(sim);
    const step = missionById('mine').steps[sim.missions.step];
    expect(step.type).toBe('collect');
    for (let k = 0; k < step.count; k++) {
      const t = sim.hud().target;
      expect(t, `crystal ${k + 1} of ${step.count}`).toBeTruthy();
      goTo(sim, t.x, t.z);
    }
    expect(missionById('mine').steps[sim.missions.step].type).toBe('exit');
  });

  it('puts the energon back when the run is out of time', () => {
    const sim = createSim();
    take(sim, 'bumblebee');
    for (const k of sim.pickups.filter((q) => q.kind === 'energon').slice(0, 7)) goTo(sim, k.x, k.z);
    expect(sim.missions.count).toBe(7);
    goTo(sim, 0, -200); // (off the last of them)
    const out = tick(sim, {}, 151);
    expect(out.some((e) => e.type === 'failed')).toBe(true);
    expect(sim.missions.count).toBe(0);
    expect(sim.pickups.filter((k) => k.kind === 'energon' && !k.taken).length).toBe(12);
  });

  it('brings back only the Decepticons still to fight after a trip through a bridge', () => {
    const sim = createSim();
    take(sim, 'grimlock');
    goTo(sim, 0, 300);
    expect(alive(sim)).toHaveLength(4);
    for (let k = 0; k < 3; k++) shoot(sim, alive(sim)[0]);
    expect(sim.missions.count).toBe(3);
    sim.enter('base', 'bridge');
    sim.enter('iacon', 'bridge');
    expect(alive(sim)).toHaveLength(1);
  });

  it('is not driven through a bridge in the middle of a fight on it', () => {
    const sim = createSim({ done: ['hold-gates', 'energon-run', 'wake-metroplex'] });
    take(sim, 'zeta');
    const pad = sim.area.exits[0];
    goTo(sim, pad.x + 40, pad.z);
    expect(missionById('defend-pad').steps[sim.missions.step].type).toBe('clear');
    tick(sim, { transform: true }, 0.05);
    tick(sim, {}, 1.2);
    expect(sim.player.mode).toBe('vehicle');
    sim.player.hp = sim.player.maxHp;
    goTo(sim, pad.x, pad.z);
    expect(sim.exit).toBe(null);
    // (the fight over, the bridge takes the truck again)
    sim.missions.active = null;
    goTo(sim, pad.x, pad.z + 2);
    expect(sim.exit).toEqual({ to: 'base', at: 'bridge' });
  });

  it('points at whoever has a mission while none is on, the nearest first', () => {
    const sim = createSim();
    const h = sim.hud();
    expect(h.target).toMatchObject({ label: 'Bumblebee', offer: true });
    expect(h.offers[0].giver).toBe('Bumblebee');
    goTo(sim, 20, 290);
    expect(sim.hud().target.label).toBe('Grimlock');
  });

  it('calls Megatron’s foes Autobots, and Optimus’s Decepticons', () => {
    const kaon = createSim({ area: 'kaon' });
    take(kaon, 'soundwave');
    goTo(kaon, 0, 20);
    expect(kaon.hud().target).toMatchObject({ label: 'Autobot', foe: true });
    const iacon = createSim();
    take(iacon, 'grimlock');
    goTo(iacon, 0, 300);
    expect(iacon.hud().target).toMatchObject({ label: 'Decepticon', foe: true });
  });

  it('points at the bridge when everything here is done and there is more through it', () => {
    const sim = createSim({ done: MISSIONS.filter((m) => m.from === 'iacon').map((m) => m.id) });
    expect(sim.hud().offers).toHaveLength(0);
    expect(sim.hud().target.label).toMatch(/Earth/);
  });

  it('finds the way to a mission two bridges off, and says where it is when no bridge goes', () => {
    const sim = createSim({ area: 'jasper', active: 'hold-gates', step: 1 });
    expect(sim.hud().target.label).toMatch(/base/);
    expect(sim.hud().mission.place).toBe('Iacon');
    sim.enter('base', 'tunnel');
    expect(sim.hud().target.label).toMatch(/Iacon/);
    sim.enter('kaon');
    expect(sim.hud().target).toBe(null);
    expect(sim.hud().mission.place).toBe('Iacon');
    sim.enter('iacon');
    expect(sim.hud().mission.place).toBe(null);
  });

  it('keeps the mission, its step and the energon between visits', () => {
    const sim = createSim();
    goTo(sim, sim.pickups[0].x, sim.pickups[0].z);
    take(sim, 'grimlock');
    goTo(sim, 0, 300);
    const kept = JSON.parse(JSON.stringify(sim.keep()));
    expect(kept).toMatchObject({ area: 'iacon', done: [], active: 'hold-gates', step: 2, energon: 1 });
    const back = createSim(kept);
    expect(back.missions).toMatchObject({ active: 'hold-gates', step: 2, count: 0 });
    expect(back.player.energon).toBe(1);
    expect(alive(back)).toHaveLength(4);
    // (what was kept by a visit before this, or made up: taken as nothing)
    for (const bad of [{ active: 'nope', step: 2 }, { active: 'hold-gates', step: 99 }, { active: 'hold-gates', step: -1 }, { active: 'hold-gates', step: 'x' }, { energon: -4 }, { energon: 'lots' }]) {
      const s = createSim({ area: 'iacon', done: ['hold-gates'], ...bad });
      expect(s.missions.active).toBe(null);
      expect(s.player.energon).toBe(0);
    }
  });

  it('gets him up where the step began, not back at the start of the place', () => {
    const sim = createSim();
    take(sim, 'grimlock');
    goTo(sim, 0, 300);
    const e = alive(sim)[0];
    sim.player.hp = 1;
    sim.shots.push({ from: 'enemy', by: e.id, x: sim.player.x, y: sim.player.y + 5, z: sim.player.z - 3, vx: 0, vy: 0, vz: 60, ttl: 1, damage: 20 });
    expect(tick(sim, {}, 0.2).some((x) => x.type === 'dead')).toBe(true);
    tick(sim, {}, 3.2);
    expect(sim.player.dead).toBe(false);
    expect(Math.hypot(sim.player.x - 0, sim.player.z - 300)).toBeLessThan(50);
    expect(sim.missions).toMatchObject({ active: 'hold-gates', step: 2 });
    // (and a moment to find his feet: got up among the same guns, he went
    // straight down again, and again)
    sim.shots.push({ from: 'enemy', by: e.id, x: sim.player.x, y: sim.player.y + 5, z: sim.player.z - 3, vx: 0, vy: 0, vz: 60, ttl: 1, damage: 20 });
    tick(sim, {}, 0.2);
    expect(sim.player.hp).toBe(sim.player.maxHp);
    sim.enemies.length = 0;
    tick(sim, {}, 3);
    sim.shots.push({ from: 'enemy', by: e.id, x: sim.player.x, y: sim.player.y + 5, z: sim.player.z - 3, vx: 0, vy: 0, vz: 60, ttl: 1, damage: 20 });
    tick(sim, {}, 0.2);
    expect(sim.player.hp).toBeLessThan(sim.player.maxHp);
  });
});

describe('the HUD’s gauge, read every frame', () => {
  const take = (sim, id) => {
    const g = sim.area.people.find((q) => q.id === id);
    goTo(sim, g.x - 4, g.z);
    return sim.use();
  };

  it('hands back the same object, and the same pointer on it, every time', () => {
    const sim = createSim();
    const g = sim.gauge();
    const t = g.target;
    tick(sim, { moveZ: 1 }, 1);
    expect(sim.gauge()).toBe(g);
    expect(sim.gauge().target).toBe(t);
  });

  it('keeps its lists from frame to frame: the shots in the air and who is about are the same two lists', () => {
    const sim = createSim();
    const { shots, enemies } = sim;
    tick(sim, { fire: true, moveZ: 1 }, 1);
    expect(sim.shots).toBe(shots);
    expect(sim.shots.length).toBeGreaterThan(0);
    expect(sim.enemies).toBe(enemies);
  });

  it('says what the whole HUD says', () => {
    const sim = createSim();
    take(sim, 'grimlock');
    goTo(sim, 0, 300);
    sim.player.hp = 40;
    const g = sim.gauge();
    const h = sim.hud();
    expect(g).toMatchObject({ hp: h.hp, boost: h.boost, energon: h.energon, count: 0, of: 4, timer: -1, boss: -1 });
    expect(g.target).toMatchObject({ on: true, x: h.target.x, z: h.target.z, label: h.target.label, foe: true });
    expect(g.dist).toBeCloseTo(Math.hypot(h.target.x - sim.player.x, h.target.z - sim.player.z));
  });

  it('counts a step against the clock down, and a boss’s health', () => {
    const sim = createSim();
    take(sim, 'bumblebee');
    tick(sim, {}, 2);
    expect(sim.gauge().timer).toBeCloseTo(148, 0);
    expect(sim.gauge()).toMatchObject({ count: 0, of: 8 });
    const boss = createSim({ done: ['hold-gates', 'energon-run', 'wake-metroplex', 'defend-pad'], active: 'matrix', step: 2 });
    expect(boss.gauge().boss).toBe(1);
    boss.enemies[0].hp /= 2;
    expect(boss.gauge().boss).toBe(0.5);
    expect(boss.hud().boss).toMatchObject({ name: 'Shockwave', hp: 0.5 });
  });

  it('moves its rev only when the HUD’s words would change', () => {
    const sim = createSim();
    let rev = sim.gauge().rev;
    const moved = () => {
      const now = sim.gauge().rev;
      const yes = now !== rev;
      rev = now;
      return yes;
    };
    // (walking about, being hurt, the numbers moving: the same words)
    tick(sim, { moveZ: 1, run: true }, 2);
    sim.player.hp = 60;
    expect(moved()).toBe(false);
    // someone near to talk to; a mission taken; its step on; a form changed
    const g = sim.area.people.find((q) => q.id === 'grimlock');
    goTo(sim, g.x - 4, g.z);
    expect(moved()).toBe(true);
    sim.use();
    expect(moved()).toBe(true);
    goTo(sim, 0, 300);
    expect(moved()).toBe(true);
    tick(sim, {}, 0.5);
    expect(moved()).toBe(false);
    tick(sim, { transform: true }, 0.05);
    expect(moved()).toBe(true);
  });
});

describe('the missions, as a list', () => {
  it('puts the side being played first, and says where each is given, its step, or what it waits for', () => {
    const sim = createSim({ done: ['energon-run'], active: 'hold-gates', step: 2 });
    const rows = sim.list();
    expect(rows).toHaveLength(MISSIONS.length);
    expect(rows.map((r) => r.side).join(' ')).toMatch(/^(autobot )+(decepticon ?)+$/);
    expect(rows.find((r) => r.id === 'energon-run')).toMatchObject({ done: true, open: true, blurb: 'Done', where: 'Iacon, from Bumblebee' });
    expect(rows.find((r) => r.id === 'hold-gates')).toMatchObject({ on: true, open: true, blurb: 'Step 3 of 6: Hold the gate: the first wave' });
    expect(rows.find((r) => r.id === 'defend-pad')).toMatchObject({ open: false, locked: 'After Hold the gates, Wake Metroplex' });
    expect(rows.find((r) => r.id === 'mine')).toMatchObject({ open: false, locked: 'After Report to Ratchet', where: 'Autobot base, Jasper, from Ratchet' });
    // Megatron's, from Kaon: his own first
    expect(createSim({ area: 'kaon' }).list()[0].side).toBe('decepticon');
  });
});
