// The crowd's read-only face: what the characters in the open world lane
// asks of a station's crowd (its manager's shape, comment 7801089684 on
// #3001), the same face for every ground. Rows are plain data in metres,
// the station's own frame, Y up, facing in radians (0 looks along +z);
// `take`'s `figure` is the one drawn thing that crosses. Nothing is made
// each frame: `near` writes into rows it is handed. Pure but for what it
// is given (the crowd, a maker of figures, a legality test).
//
//   TAKE_MOST: how many that lane holds at once
//   ASIDE: metres past two bodies' touching that a walker stepping round the visitor counts as stepping aside
//   contactOf(d, rSum) → 'bumped' (they touch), 'aside' (within ASIDE of it) or null
//   waysOf(segments, doors, room) → { nodes: [{ id, at }], edges: [[a, b, width]], doors: [{ id, at, width,
//     height, to }] }: a room's clear ways (crowdPlace.js's, segments [{ x, z }, { x, z }] kept WAY over a body's
//     width either side) and its doors (the rooms library's: { id, a, b, x, z, y?, w?, y1? })
//   rowInto(row, e) → row: a crowd entry ({ id, body, room, x, y, z, yaw, tall, r, does, group, seat, live }) as
//     the face's row, written into `row`
//   nearInto(entries, point, radius, out) → how many: the entries within `radius` (metres, on the floor) of
//     `point` ([x, y, z]), nearest first, written as rows into out[0 … n−1] (rows already there are reused)
//   createCrowdFace({ crowd, figureOf, legal, ways, doors, scatterOk }) → { near, take, giveBack, ways,
//     scatter, notice, on, off, emit, version }
//     crowd: stationCrowd.js's (entries(), release, restore, scatter, notice?); figureOf(row) → a figure with its
//     skeleton (homeBody.templateOf and cloneSkinned) or null; legal(room, x, z, r) → whether a body may stand there
//     (crowdPlace.js's clear); ways: { [room]: segments }; doors: the plan's; scatterOk: false in a home station
//     take(id) → { figure, at, facing, doing, seat } | { figure: null, reason: 'gone' | 'taken' | 'far' }
//     giveBack(id, { at, facing, doing }?) → { ok: true } | { ok: false, reason: 'not taken' | 'not legal' }
//     scatter(from, { radius, to }) → how many went (0, and never called, where scatterOk is false)
//     notice(point, { radius, seconds, weight }) → how many turned: the nearest standing still (not walking, not
//       taken) made live by `live` ({ add(row, figure, { point, seconds, weight }) → whether, count(), most }), LIVE_MOST
//       at once, each turning head and neck to `point` (headTurn, glanceAt) and given back after `seconds`
//   headTurn(facing, dx, dz, weight, k) → radians; glanceAt(t, seconds) → 0 … 1
//     on('aside' | 'bumped', fn) → fn({ id, by, speed }); version: grows when anyone comes, goes or is taken

export const TAKE_MOST = 6;
export const LIVE_MOST = 6; // live at once for a glance
export const HEAD_MOST = 1.2; // radians a head and neck turn from the shoulders at a stare (weight 1)
export const EASE = 0.35; // seconds a turn takes to come and to go
export const ASIDE = 0.6;
const WAY_WIDE = 1.4; // crowdPlace.js's WAY either side

// how far a head turns, radians from its facing, to look at a point (dx, dz from it), at `weight`, `k` of the way
// into its turn (0 … 1): the shortest way round, no further than HEAD_MOST × weight
export function headTurn(facing, dx, dz, weight = 1, k = 1) {
  const want = Math.atan2(dx, dz) - facing;
  const d = Math.atan2(Math.sin(want), Math.cos(want));
  const most = HEAD_MOST * Math.max(0, Math.min(1, weight));
  return Math.max(-most, Math.min(most, d)) * Math.max(0, Math.min(1, k));
}
// how far into its turn a glance is, `t` seconds into `seconds`: eased up over EASE, held, eased back over EASE
export function glanceAt(t, seconds) {
  if (t <= 0 || t >= seconds) return 0;
  const k = Math.min(1, t / EASE, (seconds - t) / EASE);
  return k * k * (3 - 2 * k);
}

export const contactOf = (d, rSum) => (d < rSum ? 'bumped' : d < rSum + ASIDE ? 'aside' : null);

export function waysOf(segments = [], doors = [], room) {
  const nodes = [];
  const key = new Map();
  const node = (p) => {
    const k = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
    if (!key.has(k)) {
      key.set(k, `${room}:${nodes.length}`);
      nodes.push({ id: key.get(k), at: [p.x, 0, p.z] });
    }
    return key.get(k);
  };
  const edges = segments.map(([a, b]) => [node(a), node(b), WAY_WIDE]);
  const out = doors
    .filter((d) => d.a === room || d.b === room)
    .map((d) => ({ id: d.id, at: [d.x, d.y ?? 0, d.z], width: d.w ?? null, height: d.y1 ?? null, to: d.a === room ? d.b : d.a }));
  return { nodes, edges, doors: out };
}

export function rowInto(row, e) {
  row.id = e.id;
  row.at ??= [0, 0, 0];
  row.at[0] = e.x;
  row.at[1] = e.y ?? 0;
  row.at[2] = e.z;
  row.facing = e.yaw;
  row.height = e.tall;
  row.radius = e.r;
  row.body = e.body;
  row.doing = e.does;
  row.live = Boolean(e.live);
  row.room = e.room;
  row.group = e.group ?? null;
  row.seat = e.seat ?? null;
  return row;
}

export function nearInto(entries, point, radius, out) {
  let n = 0;
  const r2 = radius * radius;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.held) continue;
    const dx = e.x - point[0];
    const dz = e.z - point[2];
    const d2 = dx * dx + dz * dz;
    if (d2 > r2) continue;
    // (insert in order of distance: the rows are few, and kept)
    let k = n++;
    out[k] ??= {};
    const row = out[k];
    while (k > 0 && out[k - 1]._d2 > d2) {
      out[k] = out[k - 1];
      k--;
    }
    out[k] = row;
    rowInto(row, e);
    row._d2 = d2;
  }
  return n;
}

export function createCrowdFace({ crowd, figureOf = () => null, legal = () => true, ways = {}, doors = [], scatterOk = false, live = null } = {}) {
  const taken = new Map();
  const fns = { aside: new Set(), bumped: new Set() };
  let version = 0;
  const entryOf = (id) => crowd.entries().find((e) => e.id === id) ?? null;
  return {
    get version() {
      return version;
    },
    near: (point, radius, out) => nearInto(crowd.entries(), point, radius, out),
    ways: (room) => waysOf(ways[room] ?? [], doors, room),
    take(id) {
      if (taken.has(id)) return { figure: null, reason: 'taken' };
      const e = entryOf(id);
      if (!e) return { figure: null, reason: 'gone' };
      if (taken.size >= TAKE_MOST) return { figure: null, reason: 'taken' };
      const row = rowInto({}, e);
      const figure = figureOf(row);
      if (!figure) return { figure: null, reason: 'far' };
      crowd.release(id);
      taken.set(id, row);
      version++;
      return { figure, at: [...row.at], facing: row.facing, doing: row.doing, seat: row.seat };
    },
    giveBack(id, { at = null, facing, doing } = {}) {
      const row = taken.get(id);
      if (!row) return { ok: false, reason: 'not taken' };
      if (at && !legal(row.room, at[0], at[2], row.radius)) return { ok: false, reason: 'not legal' };
      crowd.restore(id, at ? { x: at[0], z: at[2], yaw: facing ?? row.facing, does: doing } : null);
      taken.delete(id);
      version++;
      return { ok: true };
    },
    scatter(from, { radius = 8, to = [] } = {}) {
      if (!scatterOk) return 0;
      const n = crowd.scatter({ x: from[0], z: from[2] }, to, { r: radius });
      if (n) version++;
      return n;
    },
    // (a glance: the nearest who are not taken, made live (`live`: { add(row, figure) → whether, count, most }), turn)
    notice(point, { radius = 6, seconds = 2, weight = 0.5 } = {}) {
      if (!live) return 0;
      const rows = [];
      const n = nearInto(crowd.entries(), point, radius, rows);
      let turned = 0;
      for (let i = 0; i < n && live.count() < live.most; i++) {
        const row = rows[i];
        if (row.doing === 'walk' || taken.has(row.id)) continue;
        const figure = figureOf(row);
        if (!figure) continue;
        if (live.add(row, figure, { point, seconds, weight })) turned++;
      }
      return turned;
    },
    on(type, fn) {
      fns[type]?.add(fn);
      return () => fns[type]?.delete(fn);
    },
    emit(type, ev) {
      for (const fn of fns[type] ?? []) fn(ev);
    },
  };
}
