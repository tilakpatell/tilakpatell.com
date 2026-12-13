import { describe, expect, it, vi } from 'vitest';
import { MAX, QUIET_MS, createTravellers, readStep, writeStep } from './travellers';

// a room in memory: what one sends, the rest get
function fakeRelay(onSend = () => {}) {
  const members = new Set();
  let n = 0;
  const joinRoom = () => {
    const id = `t${++n}`;
    const acts = {};
    const m = {
      selfId: id,
      ready: Promise.resolve(),
      makeAction(ns) {
        const a = {
          onMessage: null,
          send(data) {
            onSend(ns, id);
            members.forEach((o) => o !== m && o.deliver(ns, JSON.parse(JSON.stringify(data)), id));
          },
        };
        acts[ns] = a;
        return a;
      },
      deliver: (ns, data, from) => acts[ns]?.onMessage?.(data, { peerId: from }),
      leave() {
        members.delete(m);
        members.forEach((o) => o.onPeerLeave?.(id));
      },
    };
    members.add(m);
    return m;
  };
  return () => Promise.resolve(joinRoom);
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('steps', () => {
  it('go and come back, kept in bounds', () => {
    expect(readStep(writeStep({ x: 3.456, z: -2, face: 1, speed: 3 }, { ring: true }))).toEqual({ x: 3.46, z: -2, face: 1, moving: true, inside: false, ring: true, ride: false });
    expect(readStep([1e9, 0, 0], 50).x).toBe(50);
    expect(readStep(['a', 0, 0])).toBe(null);
  });

  it('carry how fast and how high, for a world where people run and jump, and not otherwise', () => {
    const step = readStep(writeStep({ x: 220, z: 170, face: 1, speed: 9.46, y: 1.234 }, { motion: true }), 260);
    expect(step).toMatchObject({ x: 220, z: 170, speed: 9.5, y: 1.23, moving: true });
    expect(writeStep({ x: 0, z: 0, face: 0, speed: 3 })).toHaveLength(5);
    expect(readStep(writeStep({ x: 0, z: 0, face: 0, speed: 3 }))).not.toHaveProperty('speed');
    expect(readStep([0, 0, 0, 1, 0, 999, -5]).speed).toBe(45);
    expect(readStep([0, 0, 0, 1, 0, 2, 999]).y).toBe(80);
    expect(readStep([0, 0, 0, 1, 0, 2, -5]).y).toBe(0);
  });
});

describe('travellers', () => {
  it('comes online after an initial relay timeout and announces itself again on reconnect', async () => {
    const send = vi.fn();
    let timeout;
    const ready = new Promise((_, reject) => { timeout = reject; });
    const room = { ready, makeAction: () => ({ send }), leave: vi.fn() };
    const a = createTravellers({ town: 'bree', name: 'Rosie', now: () => 1000, load: async () => () => room });
    await settle();
    timeout(new Error('no relay answered'));
    await settle();
    try {
      expect(a.status).toBe('failed');
      room.onStatus('online');
      expect(a.status).toBe('online');
      const walker = { x: 2, z: 1, face: 0 };
      a.pose(walker);
      room.onStatus('connecting');
      a.pose(walker);
      room.onStatus('online');
      a.pose(walker);
      expect(send.mock.calls.map(([data]) => data)).toEqual(['Rosie', writeStep(walker), 'Rosie', writeStep(walker)]);
      a.leave();
      room.onStatus('online');
      expect(a.status).toBe('left');
    } finally {
      a.leave();
    }
  });

  it.each([[true, 5], [false, 49]])('bounds packet builds across 60 frames in one second (walking: %s)', async (walking, budget) => {
    let t = 0;
    let samples = 0;
    // Facing is sampled once by writeStep. near() still tracks position on every frame.
    const walker = {
      x: 0, z: 1, speed: walking ? 2 : 0,
      get face() {
        samples++;
        return 0;
      },
    };
    let sent = 0;
    const load = fakeRelay((ns, id) => { if (ns === 'p' && id === 't1') sent++; });
    const now = () => t;
    const a = createTravellers({ town: 'bree', name: 'Rosie', load, now });
    const b = createTravellers({ town: 'bree', name: 'Sam', load, now });
    await settle();
    try {
      b.pose({ x: 0, z: 1, face: 0 });
      for (let frame = 0; frame < 60; frame++) {
        t = Math.round(frame * 1000 / 60);
        walker.x = walking ? frame : 0;
        a.pose(walker);
        expect(a.near('t2')).toBe(walker.x);
      }
      expect(samples).toBeGreaterThan(0);
      expect(samples).toBeLessThanOrEqual(budget);
      expect(sent).toBe(walking ? 5 : 1);
    } finally {
      a.leave();
      b.leave();
    }
  });

  it('in a bigger town, are seen out as far as it goes (Albuquerque’s, out to its fence)', async () => {
    const load = fakeRelay();
    const now = () => 1000;
    const a = createTravellers({ town: 'abq', name: 'Heisenberg', load, now, bound: 440 });
    const b = createTravellers({ town: 'abq', name: 'Cap’n Cook', load, now, bound: 440 });
    await settle();
    await settle();
    a.pose({ x: 405.5, z: -390, face: -3, speed: 20 });
    expect(b.list()[0]).toMatchObject({ name: 'Heisenberg', x: 405.5, z: -390, moving: true });
  });

  it('see each other, by name, and lose those who go quiet or leave', async () => {
    const load = fakeRelay();
    let t = 1000;
    const now = () => t;
    const a = createTravellers({ town: 'bree', name: 'Rosie', load, now });
    const b = createTravellers({ town: 'bree', name: 'Fatty', load, now });
    await settle();
    await settle();
    a.pose({ x: 1, z: 2, face: 0, speed: 3 });
    b.pose({ x: -4, z: 5, face: 1, speed: 0 }, { inside: true });
    expect(b.list().map((p) => [p.name, p.x, p.z, p.moving])).toEqual([['Rosie', 1, 2, true]]);
    expect(a.list()[0]).toMatchObject({ name: 'Fatty', inside: true });
    // walking: a new pose a fifth of a second later
    t += 100;
    a.pose({ x: 1.5, z: 2, face: 0, speed: 3 });
    expect(b.list()[0].x).toBe(1);
    t += 150;
    a.pose({ x: 1.5, z: 2, face: 0, speed: 3 });
    expect(b.list()[0].x).toBe(1.5);
    // quiet: gone
    t += QUIET_MS + 10;
    expect(b.list()).toEqual([]);
    a.pose({ x: 2, z: 2, face: 0, speed: 0 });
    expect(b.list()).toHaveLength(1);
    a.leave();
    expect(b.list()).toEqual([]);
    b.leave();
  });

  it('send a pose at once when asked (going indoors), and run and jump in a wide world', async () => {
    const load = fakeRelay();
    let t = 1000;
    const now = () => t;
    const a = createTravellers({ town: 'avengers', name: 'Peter', load, now, bound: 260, motion: true });
    const b = createTravellers({ town: 'avengers', name: 'Ned', load, now, bound: 260, motion: true });
    await settle();
    await settle();
    a.pose({ x: 230, z: 175, face: 0, speed: 9.5, y: 1.5 });
    expect(b.list()[0]).toMatchObject({ x: 230, z: 175, speed: 9.5, y: 1.5 });
    t += 20;
    a.pose({ x: 230, z: 175, face: 0, speed: 0, y: 0 }, { inside: true });
    expect(b.list()[0].inside).toBe(false);
    a.pose({ x: 230, z: 175, face: 0, speed: 0, y: 0 }, { inside: true }, { force: true });
    expect(b.list()[0].inside).toBe(true);
    a.leave();
    b.leave();
  });

  it('leave out anyone the roster has blocked, and bring them back once they’re not', async () => {
    const load = fakeRelay();
    const now = () => 1000;
    const blocked = new Set();
    const a = createTravellers({ town: 'bree', name: 'Rosie', load, now });
    const b = createTravellers({ town: 'bree', name: 'Fatty', load, now, hidden: (id) => blocked.has(id) });
    await settle();
    await settle();
    a.pose({ x: 1, z: 2, face: 0, speed: 3 });
    const [rosie] = b.list();
    expect(rosie.name).toBe('Rosie');
    blocked.add(rosie.id);
    expect(b.list()).toEqual([]);
    blocked.delete(rosie.id);
    expect(b.list()).toHaveLength(1);
    a.leave();
    b.leave();
  });

  it('an ally of yours (the roster’s, by the same key) is marked in list()', async () => {
    const load = fakeRelay();
    const now = () => 1000;
    const allies = new Set();
    const a = createTravellers({ town: 'bree', name: 'Rosie', load, now });
    const b = createTravellers({ town: 'bree', name: 'Fatty', load, now, ally: (id) => allies.has(id) });
    await settle();
    await settle();
    a.pose({ x: 1, z: 2, face: 0, speed: 3 });
    const [rosie] = b.list();
    expect(rosie.ally).toBe(false);
    allies.add(rosie.id);
    expect(b.list()[0].ally).toBe(true);
    // (a world without the site's link: no one's an ally)
    const c = createTravellers({ town: 'bree', name: 'Nob', load, now });
    await settle();
    a.pose({ x: 1, z: 2, face: 0, speed: 3 }, {}, { force: true });
    expect(c.list()[0].ally).toBe(false);
    a.leave();
    b.leave();
    c.leave();
  });

  it('a quick-chat line of theirs (the site’s, by the same key) rides on list()’s rows while it shows', async () => {
    const load = fakeRelay();
    const now = () => 1000;
    const said = new Map();
    const a = createTravellers({ town: 'bree', name: 'Rosie', load, now });
    const b = createTravellers({ town: 'bree', name: 'Fatty', load, now, quip: (id) => said.get(id) ?? null });
    await settle();
    await settle();
    a.pose({ x: 1, z: 2, face: 0, speed: 3 });
    const [rosie] = b.list();
    expect(rosie.quip).toBeNull();
    said.set(rosie.id, 'On my way');
    expect(b.list()[0].quip).toBe('On my way');
    // (asked each time: once it's old, the site says null, and so does the row)
    said.delete(rosie.id);
    expect(b.list()[0].quip).toBeNull();
    // (only a line is a line)
    said.set(rosie.id, 7);
    expect(b.list()[0].quip).toBeNull();
    said.set(rosie.id, '');
    expect(b.list()[0].quip).toBeNull();
    // (a world without the site's link: no one says anything)
    const c = createTravellers({ town: 'bree', name: 'Nob', load, now });
    await settle();
    a.pose({ x: 1, z: 2, face: 0, speed: 3 }, {}, { force: true });
    expect(c.list()[0].quip).toBeNull();
    a.leave();
    b.leave();
    c.leave();
  });

  it('a hidden traveller takes no place', async () => {
    const load = fakeRelay();
    const now = () => 1000;
    // (the room names them t1, t2, … as they join: Rosie first, then the crowd, then Fatty)
    const hidden = new Set(Array.from({ length: MAX }, (_, i) => `t${i + 2}`));
    const rosie = createTravellers({ town: 'bree', name: 'Rosie', load, now, hidden: (id) => hidden.has(id) });
    const crowd = Array.from({ length: MAX }, (_, i) => createTravellers({ town: 'bree', name: `Orc ${i}`, load, now }));
    await settle();
    await settle();
    for (const t of crowd) t.pose({ x: 1, z: 1, face: 0, speed: 3 });
    const fatty = createTravellers({ town: 'bree', name: 'Fatty', load, now });
    await settle();
    await settle();
    fatty.pose({ x: 2, z: 2, face: 0, speed: 3 });
    expect(rosie.list().map((p) => p.name)).toEqual(['Fatty']);
    for (const t of [rosie, fatty, ...crowd]) t.leave();
  });

  it('see only those in the same area of a world, each area its own ground', async () => {
    const load = fakeRelay();
    let t = 1000;
    const now = () => t;
    const a = createTravellers({ town: 'c-137', name: 'Morty', load, now });
    const b = createTravellers({ town: 'c-137', name: 'Summer', load, now });
    await settle();
    await settle();
    a.pose({ x: 1, z: 2, face: 0, speed: 0 }, { area: 'street' });
    b.pose({ x: 5, z: 5, face: 0, speed: 0 }, { area: 'street' });
    expect(b.list().map((p) => p.name)).toEqual(['Morty']);
    expect(a.list().map((p) => p.name)).toEqual(['Summer']);
    // Morty goes in: a new area goes out at once, and the street loses him
    t += 10;
    a.pose({ x: 1, z: 2, face: 0, speed: 0 }, { area: 'arcade' });
    expect(b.list()).toEqual([]);
    expect(a.list()).toEqual([]);
    // and a world without areas sees everyone without one
    t += 2000;
    a.pose({ x: 1, z: 2, face: 0, speed: 0 });
    b.pose({ x: 5, z: 5, face: 0, speed: 0 });
    expect(b.list()).toHaveLength(1);
    a.leave();
    b.leave();
  });
});

describe('how far off a traveller stands', () => {
  it('is metres from where you last said you were, by the id they have in the room', async () => {
    const load = fakeRelay();
    let t = 1000;
    const now = () => t;
    const a = createTravellers({ town: 'bree', name: 'Rosie', load, now });
    const b = createTravellers({ town: 'bree', name: 'Fatty', load, now });
    await settle();
    await settle();
    expect(a.near('t2')).toBe(Infinity); // (you haven't said where you are)
    a.pose({ x: 0, z: 0, face: 0, speed: 0 });
    expect(a.near('t2')).toBe(Infinity); // (nor have they)
    b.pose({ x: 3, z: 4, face: 0, speed: 0 });
    expect(a.near('t2')).toBe(5);
    expect(b.near('t1')).toBe(5);
    expect(a.near('nobody')).toBe(Infinity);
    a.leave();
    b.leave();
  });

  it('is out of reach indoors, in another area, and for anyone hidden', async () => {
    const load = fakeRelay();
    let t = 1000;
    const now = () => t;
    const blocked = new Set();
    const a = createTravellers({ town: 'c-137', name: 'Morty', load, now, hidden: (id) => blocked.has(id) });
    const b = createTravellers({ town: 'c-137', name: 'Summer', load, now });
    await settle();
    await settle();
    a.pose({ x: 0, z: 0, face: 0, speed: 0 }, { area: 'street' });
    b.pose({ x: 1, z: 0, face: 0, speed: 0 }, { area: 'street' });
    expect(a.near('t2')).toBe(1);
    t += 2000;
    b.pose({ x: 1, z: 0, face: 0, speed: 0 }, { area: 'arcade' });
    expect(a.near('t2')).toBe(Infinity);
    t += 2000;
    b.pose({ x: 1, z: 0, face: 0, speed: 0 }, { area: 'street', inside: true });
    expect(a.near('t2')).toBe(Infinity);
    t += 2000;
    b.pose({ x: 1, z: 0, face: 0, speed: 0 }, { area: 'street' });
    expect(a.near('t2')).toBe(1);
    t += 2000;
    a.pose({ x: 0, z: 0, face: 0, speed: 0 }, { area: 'street', inside: true });
    expect(a.near('t2')).toBe(Infinity);
    t += 2000;
    a.pose({ x: 0, z: 0, face: 0, speed: 0 }, { area: 'street' });
    blocked.add('t2');
    expect(a.near('t2')).toBe(Infinity);
    a.leave();
    b.leave();
  });

  it('counts the height between you where people jump and fly', async () => {
    const load = fakeRelay();
    const a = createTravellers({ town: 'hq', name: 'Peter', load, motion: true });
    const b = createTravellers({ town: 'hq', name: 'Tony', load, motion: true });
    await settle();
    await settle();
    a.pose({ x: 0, z: 0, y: 0, face: 0, speed: 0 });
    b.pose({ x: 0, z: 3, y: 4, face: 0, speed: 0 });
    expect(a.near('t2')).toBe(5);
    a.leave();
    b.leave();
  });
});

describe('steps riding something', () => {
  it('say so (a car, a ship, a cruiser in the air), apart from the Ring', () => {
    expect(readStep(writeStep({ x: 0, z: 0, face: 0 }, { ride: true }))).toMatchObject({ ride: true, ring: false, inside: false });
    expect(readStep(writeStep({ x: 0, z: 0, face: 0 }, { ring: true }))).toMatchObject({ ride: false, ring: true });
  });
});

describe('steps with an area', () => {
  it('carry it, cleaned, and leave a step without one as it was', () => {
    expect(readStep(writeStep({ x: 1, z: 2, face: 0, speed: 0 }, { area: 'arcade' }))).toMatchObject({ x: 1, z: 2, area: 'arcade' });
    expect(readStep(writeStep({ x: 1, z: 2, face: 0, speed: 3, y: 4 }, { motion: true, area: 'sky' }))).toMatchObject({ speed: 3, y: 4, area: 'sky' });
    expect(readStep([0, 0, 0, 0, 0, 0, 0, '<script>'])).not.toHaveProperty('area');
    expect(readStep([0, 0, 0, 0, 0, 0, 0, 'x'.repeat(40)])).not.toHaveProperty('area');
    expect(writeStep({ x: 0, z: 0, face: 0 })).toHaveLength(5);
  });
});

describe('steps with an emote and how you move', () => {
  // the reader before them, as an older client still has it
  const oldRead = (data) => {
    const step = { x: data[0], z: data[1], face: data[2], moving: data[3] === 1 };
    if (data.length >= 7) Object.assign(step, { speed: data[5], y: data[6] });
    if (typeof data[7] === 'string') step.area = data[7];
    return step;
  };

  it('carry them, cleaned, in every kind of step, and an older reader reads the rest as before', () => {
    const flags = { emote: ['wave', 1.3], move: { speed: 3.04, side: -0.26, turn: 1.23 } };
    for (const more of [{}, { motion: true }, { area: 'arcade' }, { motion: true, area: 'sky' }]) {
      const h = { x: 1, z: 2, face: 0.5, speed: 3, y: 1 };
      const sent = JSON.parse(JSON.stringify(writeStep(h, { ...flags, ...more })));
      const step = readStep(sent);
      expect(step.emote).toEqual({ id: 'wave', age: 1.3 });
      expect(step.motion).toEqual({ speed: 3, side: -0.3, turn: 1.2 });
      const plain = readStep(writeStep(h, more));
      expect(step).toEqual({ ...plain, emote: step.emote, motion: step.motion });
      expect(oldRead(sent)).toEqual(oldRead(writeStep(h, more)));
    }
  });

  it('leave a step without them as it was, and drop what isn’t one', () => {
    expect(writeStep({ x: 0, z: 0, face: 0 }, { emote: null, move: null })).toHaveLength(5);
    expect(writeStep({ x: 0, z: 0, face: 0 }, { emote: ['moonwalk', 1] })).toHaveLength(5);
    expect(readStep([0, 0, 0, 0, 0])).not.toHaveProperty('emote');
    const bad = readStep([0, 0, 0, 0, 0, { e: ['moonwalk', 1], m: 'fast' }]);
    expect(bad).not.toHaveProperty('emote');
    expect(bad).not.toHaveProperty('motion');
    expect(readStep([0, 0, 0, 0, 0, { e: ['taunt', 2] }]).emote).toEqual({ id: 'taunt', age: 2 });
  });

  it('reach the others, and go when the emote does', async () => {
    const load = fakeRelay();
    let t = 1000;
    const now = () => t;
    const a = createTravellers({ town: 'c137', name: 'Morty', load, now });
    const b = createTravellers({ town: 'c137', name: 'Summer', load, now });
    await settle();
    await settle();
    a.pose({ x: 1, z: 2, face: 0, speed: 0 }, { move: { speed: 0, side: 0, turn: 0 } });
    expect(b.list()[0].emote).toBeNull();
    expect(b.list()[0].motion).toEqual({ speed: 0, side: 0, turn: 0 });
    // standing still, an emote struck goes out at the walking pace, not a second later
    t += 250;
    a.pose({ x: 1, z: 2, face: 0, speed: 0 }, { emote: ['cheer', 0], move: { speed: 0, side: 0, turn: 0 } });
    expect(b.list()[0].emote).toEqual({ id: 'cheer', age: 0 });
    // the same one going on: at the standing pace
    t += 250;
    a.pose({ x: 1, z: 2, face: 0, speed: 0 }, { emote: ['cheer', 0.3], move: { speed: 0, side: 0, turn: 0 } });
    expect(b.list()[0].emote).toEqual({ id: 'cheer', age: 0 });
    // over: gone with the next step
    t += 1000;
    a.pose({ x: 1, z: 2, face: 0, speed: 0 });
    expect(b.list()[0].emote).toBeNull();
    expect(b.list()[0].motion).toBeNull();
    a.leave();
    b.leave();
  });
});

describe('who they fly as', () => {
  it('rides in the trailing object as a short id, and an older reader passes it over', () => {
    const step = writeStep({ x: 1, z: 2, face: 0, speed: 50, y: 30 }, { motion: true, area: 'city', hero: 'omniman' });
    expect(step[step.length - 1]).toEqual({ h: 'omniman' });
    expect(readStep(step, 4000).hero).toBe('omniman');
    expect(readStep(writeStep({ x: 1, z: 2, face: 0 }, { hero: 'Not An Id!' }))).not.toHaveProperty('hero');
    expect(readStep(writeStep({ x: 1, z: 2, face: 0 }))).not.toHaveProperty('hero');
  });
});
