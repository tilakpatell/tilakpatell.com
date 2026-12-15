/* global window */
// The shared world in two browsers (online-check.mjs --fly): Alpha and Bravo
// on /fly/hoth, the room heard by cell and the durable world faked in Node
// (./fake-durable.mjs, one store both reach). Alpha at cell 0,0 and Bravo at
// 5,5 hear no pose of each other; Bravo flies to 1,1 and Alpha hears them
// (how long it took, printed); how many poses a second Alpha takes with two
// pilots, and (on the fake relays) with ten, eight of them sent from here;
// Alpha builds a turret and Bravo has it (how long, printed); both reload
// and both still have it; Bravo shoots it to nothing and it leaves both.
//
// flyCheck({ a, b, relays, durable, base, check, waitFor }) → the numbers measured

export const FLY_WORLD = '/fly/hoth';
// Navigation only needs the new document. The online check below waits
// for the actual flight room, including after a reload. The page load
// event can wait on unrelated resources beyond Playwright's 30 s default.
const navigation = { waitUntil: 'commit' };
const CELL = 2048;
// The room's leg, Bravo's change of cell to Alpha hearing the pose. A change of
// cell sends the pose at once (online.js's lastPose cut short, POSE_MS 100) in a
// bundle sent at once too (nostr.js's HURRY_MS: at most once a second, so within
// a second of the last it waits FLUSH_MS, 0.1 s, as any bundle does); then the
// signing and the relay's hop. Measured: CI's 48 runs to 14 December 0.1 to 0.4 s
// (median 0.2, p90 0.3); here, one check at a time, 20 runs 0.29 to 0.83 s (p90
// 0.58), Bravo to the relay at most 0.27 s and the relay to Alpha at most 0.68.
// So FLUSH_MS (0.1 s), the hop's p90 here (0.6 s) and a margin of 0.8 s, for a
// slower runner than both: heard within 1.5 s, or the room is late. (Three checks
// at once on four cores took it to 2.2 s: that box is not CI's, nor a player's.)
const NET_S = 1.5;
// to Alpha's frame drawing them, both pages' clocks
const SEEN_S = 2.5;
// the turret shot to nothing in this much of Bravo's clock, Space held: its
// thirteen hits are 3.25 s of fire (below) and a bolt's flight to it under
// 0.1 s; the rest is a margin. (The old 120 s of the wall was, at 1.4 s a
// frame here, 4.3 s of Bravo's: the same bar, held in the right clock.)
const DOWN_S = 8;
const ROOM_TOPIC = 'tilakpatel-portfolio-flight/fly-v1:hoth';
const hex = (n) => [...Array(n)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the ship put at (x, z), `up` metres over the ground there, nose to −z, slow
const hold = (page, x, z, up = 40) =>
  page.evaluate(
    ([x, z, up]) => {
      const w = window.__FLIGHT__;
      w.ship = { x, z, pitch: 0, roll: 0, yaw: 0, speed: 40 };
      const g = w.groundUnder();
      w.ship = { y: (Number.isFinite(g) ? g : 0) + up };
      return Number.isFinite(g);
    },
    [x, z, up],
  );
const stats = (page) => page.evaluate(() => window.__FLIGHT__?.shared?.stats() ?? null);
const ready = (page) => page.waitForFunction(() => window.__FLIGHT__?.shared?.stats().online === 'online', null, { timeout: 240000 });

// poses Alpha took a second, over `ms`, while both are held where they are
async function rate(page, other, at, ms, extra = () => {}) {
  const before = (await stats(page)).room.poses;
  const t = Date.now();
  while (Date.now() - t < ms) {
    await hold(page, ...at.a);
    await hold(other, ...at.b);
    extra();
    await sleep(100);
  }
  return ((await stats(page)).room.poses - before) / ((Date.now() - t) / 1000);
}

export async function flyCheck({ a, b, relays, durable, base, check, waitFor }) {
  await durable.attach(a.context(), 'alpha-uid');
  await durable.attach(b.context(), 'bravo-uid');
  await Promise.all([a.goto(base + FLY_WORLD, navigation), b.goto(base + FLY_WORLD, navigation)]);
  await Promise.all([ready(a), ready(b)]);
  console.log('ok   both in the planet’s room');
  const numbers = {};

  // far apart: nothing crosses
  const A = [1000, 1000];
  const FAR = [5 * CELL + 1000, 5 * CELL + 1000];
  const NEAR = [CELL + 1000, CELL + 1000];
  // (both start at the planet's spawn, so a pose may cross before they're
  // apart: counted from once each has said its far cell, and the stale ship gone)
  const apart = async (ms) => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      await hold(a, ...A);
      await hold(b, ...FAR);
      await sleep(250);
    }
  };
  await apart(4000);
  const [ba, bb] = [await stats(a), await stats(b)];
  await apart(6000);
  const [sa, sb] = [await stats(a), await stats(b)];
  const took = [sa.room.poses - ba.room.poses, sb.room.poses - bb.room.poses];
  check(sa.cell === 'hoth/0,0' && sb.cell === 'hoth/5,5', `cells: Alpha ${sa.cell}, Bravo ${sb.cell}`);
  check(took[0] === 0 && took[1] === 0 && sa.peers === 0, `five cells apart for 6 s, no pose crosses (Alpha took ${took[0]}, Bravo ${took[1]})`);

  // Bravo comes within a cell. Timed in a loop of its own, a tenth of a second a step:
  // waitFor's steps are a second, so the time read was the steps taken, and two of
  // them slowed by a busy runner's evaluations read 2.6 s for a crossing of 1.3. The
  // first two stages are read off the pages' own clocks (the room's stats: Bravo's
  // change of cell, Alpha first hearing their ship), not the step that saw them: a step waits
  // on both pages' frames, and a runner drawing a frame a second made a crossing of a
  // moment's poses read as two steps. The last, Alpha's frame first drawing their
  // ship, is read off Alpha's clock too (the shared world's stats().drawnAt, peers.js):
  // read by the step instead, CI's slowest of 46 runs from 13 December heard the pose
  // in half a second and read the ship seen two seconds later, Alpha's frame and the
  // harness's polling between them, not to be told apart. Each leg has its bound:
  // the room's (Bravo's change of cell to Alpha hearing their pose) NET_S, and the
  // whole, to Alpha's frame drawing them, SEEN_S; the frame's leg between is said
  const heard0 = (await stats(a)).room.poses;
  const t1 = Date.now();
  const since = (ms) => (ms - t1) / 1000;
  const at = { cell: null, heard: null, seen: null };
  while (at.seen == null) {
    if (Date.now() - t1 > 60000) throw new Error('timed out: Alpha sees Bravo a cell away');
    await Promise.all([hold(a, ...A), hold(b, ...NEAR)]);
    const [sa1, sb1] = await Promise.all([stats(a), stats(b)]);
    if (at.cell == null && sb1.cell === 'hoth/1,1') at.cell = since(sb1.room.crossed);
    if (at.heard == null && sa1.room.poses > heard0) at.heard = since(sa1.room.met);
    if (sa1.peers > 0 && sa1.drawnAt != null && sa1.drawnAt >= t1) at.seen = since(sa1.drawnAt);
    else await sleep(100);
  }
  numbers.crossed = at.seen;
  numbers.stages = at;
  const stage = (v) => (v == null ? '–' : `${v.toFixed(1)} s`);
  const net = at.cell != null && at.heard != null ? at.heard - at.cell : null;
  // (on the fake relays, the room's leg split where the relay passed Bravo's first word on to Alpha)
  const relayAt = at.cell != null ? (relays?.firstPass?.({ from: b.context(), to: a.context(), after: t1 + at.cell * 1000 }) ?? null) : null;
  const split = relayAt != null && at.heard != null ? `: Bravo to the relay ${(since(relayAt) - at.cell).toFixed(2)} s, the relay to Alpha ${(at.heard - since(relayAt)).toFixed(2)} s` : '';
  numbers.legs = { net, frame: at.heard != null ? at.seen - at.heard : null, toRelay: relayAt != null ? since(relayAt) - at.cell : null, fromRelay: relayAt != null && at.heard != null ? at.heard - since(relayAt) : null };
  check(net != null && net <= NET_S, `Bravo at 1,1: Alpha hears their pose ${net == null ? '–' : `${net.toFixed(2)} s`} after Bravo’s change of cell (of ${NET_S} s)${split}`);
  check(at.seen <= SEEN_S, `Bravo at 1,1: Alpha’s frame draws their ship ${stage(at.seen)} after (of ${SEEN_S} s; the frame’s leg ${stage(at.heard != null ? at.seen - at.heard : null)}; Bravo says its cell at ${stage(at.cell)}, Alpha hears its pose at ${stage(at.heard)})`);

  numbers.two = await rate(a, b, { a: A, b: NEAR }, 5000);
  console.log(`ok   poses a second Alpha takes, two pilots: ${numbers.two.toFixed(1)}`);
  if (relays) {
    // eight more pilots in Bravo's cell, ten poses a second each, sent from here
    const fakes = [...Array(8)].map(() => ({ pubkey: hex(64), visit: hex(16) }));
    let last = 0;
    const send = () => {
      if (Date.now() - last < 100) return;
      last = Date.now();
      for (const f of fakes)
        relays.publish({
          id: hex(64),
          pubkey: f.pubkey,
          sig: hex(128),
          kind: 22742,
          created_at: Math.floor(Date.now() / 1000),
          tags: [['x', ROOM_TOPIC], ['visit', f.visit], ['g', 'hoth/1,1']],
          content: JSON.stringify([['pose', [NEAR[0], 300, NEAR[1], 0, 0, 0, 100, 0]]]),
        });
    };
    const timer = setInterval(send, 100);
    numbers.ten = await rate(a, b, { a: A, b: NEAR }, 5000);
    clearInterval(timer);
    console.log(`ok   poses a second Alpha takes, ten pilots: ${numbers.ten.toFixed(1)}`);
  }

  // Alpha builds; Bravo has it
  await waitFor(() => hold(a, ...A, 20), 60000, 'the ground under Alpha');
  // timed in the pages, not round the harness: two software-drawn pages hold
  // an evaluate for a long frame or two, which the old wall clock counted
  await hold(b, ...NEAR);
  const builtAt = await a.evaluate(() => {
    const at = Date.now();
    window.__FLIGHT__.shared.build(window.__FLIGHT__.ship);
    return at;
  });
  const [heldAt] = await Promise.all([
    b.waitForFunction(() => window.__FLIGHT__?.shared?.stats().held > 0 && Date.now(), null, { polling: 100, timeout: 30000 }).then((h) => h.jsonValue()),
    waitFor(async () => (await stats(a)).held > 0, 20000, 'Alpha holds the turret built'),
  ]);
  numbers.built = (heldAt - builtAt) / 1000;
  check(numbers.built <= 3, `a turret built by Alpha is in Bravo’s world in ${numbers.built.toFixed(1)} s`);
  const turret = [...durable.store.rows.values()][0];

  // both reload: still there
  await Promise.all([a.reload(navigation), b.reload(navigation)]);
  await Promise.all([ready(a), ready(b)]);
  await waitFor(async () => {
    await hold(a, ...A);
    await hold(b, ...NEAR);
    const [x, y] = [await stats(a), await stats(b)];
    return x.held > 0 && y.held > 0;
  }, 60000, 'the turret after both reload');
  console.log('ok   after both reload, both still have the turret');

  // Bravo shoots it to nothing: from a spot 80 m off and over it whose line
  // to the turret's head the ground doesn't cut (Hoth's ridges can rise
  // 200 m in 150), nose on the head, Space held
  const spot = await b.evaluate(async ([tx, ty, tz]) => {
    const { planetField } = await import('/src/lib/land/flight/field.js');
    const { planetSpecOf } = await import('/src/lib/land/flight/planetSpec.js');
    const f = planetField(planetSpecOf('hoth'));
    const head = ty + 6;
    let best = null;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      const y = Math.max(head + 25, f.heightAt(tx + dx * 80, tz + dz * 80) + 15);
      // the least room between the line of fire and the ground under it
      let room = Infinity;
      for (let s = 10; s <= 80; s += 5) room = Math.min(room, head + ((y - head) * s) / 80 - f.heightAt(tx + dx * s, tz + dz * s));
      if (!best || room > best.room) best = { x: tx + dx * 80, y, z: tz + dz * 80, yaw: Math.atan2(dx, dz), pitch: Math.atan2(head - y, 80), room };
    }
    return best;
  }, [turret.x, turret.y, turret.z]);
  // Timed in Bravo's own seconds (the flight's clock, `weather.t`, which
  // the guns' dt moves too), not round the harness: the runtime steps a
  // frame 0.05 s at most (runtime.js's MAX_DT) and the guns fire a bolt each
  // 0.25 s of those (shared.js's FIRE_EVERY), so the thirteen hits a turret
  // takes (100 hp at 8, turretRules.js) are 3.25 s of Bravo's, 65 frames; in
  // software at 2.5 s a frame (CI, run 49445953107) that was 160 s of the
  // wall's, past the 120 it had, and red on a turret going down as it should.
  // The wall's limit stays only for a page that stops drawing at all.
  const clock = () => b.evaluate(() => window.__FLIGHT__.weather.t);
  await b.bringToFront();
  await b.keyboard.down('Space');
  const t3 = await clock();
  try {
    await waitFor(async () => {
      await b.evaluate((s) => (window.__FLIGHT__.ship = { x: s.x, y: s.y, z: s.z, pitch: s.pitch, roll: 0, yaw: s.yaw, speed: 40 }), spot);
      await hold(a, ...A);
      const [x, y] = [await stats(a), await stats(b)];
      if (x.held === 0 && y.held === 0) return true;
      if ((await clock()) - t3 > DOWN_S) throw new Error(`timed out: the turret shot to nothing leaves both (${DOWN_S} s of Bravo's fire; Alpha holds ${x.held}, Bravo ${y.held}, the store ${durable.store.rows.size})`);
      return false;
    }, 600000, 'the turret shot to nothing leaves both (Bravo stopped drawing)');
  } finally {
    await b.keyboard.up('Space');
  }
  numbers.down = (await clock()) - t3;
  check(!durable.store.rows.size, `Bravo shot the turret to nothing in ${numbers.down.toFixed(1)} s of Bravo’s (of ${DOWN_S}); it left both worlds and the store`);
  return numbers;
}
