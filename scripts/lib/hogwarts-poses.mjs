/* global window */
// The poses scripts/hogwarts-check.mjs stands at, the design’s budget for
// each (§2’s table, docs/superpowers/specs/2026-10-21-hogwarts-world-
// design.md) and the arithmetic of its report, pure and tested beside.
//
//   POSES: [{ id, name, where: 'outside' | 'room', visit: 'first' | 'sorted',
//     go (run in the page: put the world there), until? (waited for in the
//     page), hold? (run once it has settled: the camera fixed) }]
//   BUDGET: { outside: { high, low, … }, room: { … } }, each { draws, tris }
//   budgetFor(where, tier) → { draws, tris }
//   rowOf({ tier, pose, row, held, … }) → a run’s record
//   overBudget(run) → what is over, as sentences (none: [])
//   DOWNLOAD: { boot, walked } MB; downloadOf({ tier, boot, walked }) → its MB and what is over; downloadTable(rows)
//   leftBehind(runs) → what two more visits to the Great Hall left held, over the design’s 12 %, as sentences
//   tableOf(runs) → the evidence README’s table, Markdown
//
// A pose’s `go`, `until` and `hold` are put in the page whole, so each
// reads nothing but the page’s own __HOGWARTS__ (module.js’s development hook).

export const BUDGET = {
  outside: { high: { draws: 400, tris: 1400000 }, low: { draws: 220, tris: 450000 } },
  room: { high: { draws: 300, tris: 800000 }, low: { draws: 300, tris: 800000 } },
};
// (mid has no row in the design’s table: held to high’s, as ultra is)
export const budgetFor = (where, tier) => BUDGET[where]?.[tier] ?? BUDGET[where]?.high ?? null;

export const POSES = [
  // the arrival, a first visit: the platform at night as the train stands in it
  { id: 'station', name: 'the arrival’s station', where: 'outside', visit: 'first', go: () => window.__HOGWARTS__.arrive('station') },
  // (the boats a little way out from the strand, the castle ahead across the water)
  { id: 'boats', name: 'the shore in the boat', where: 'outside', visit: 'first', go: () => window.__HOGWARTS__.arrive('boats') },
  {
    id: 'lawn',
    name: 'the lawn, mid-afternoon',
    where: 'outside',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(15);
      H.go('lawn');
    },
    // (looking up the slope at the castle’s east front, the walk held)
    hold: () => window.__HOGWARTS__.view([196, window.__HOGWARTS__.world.grounds.groundAt(196, -14) + 1.7, -14], [40, 70, -30]),
  },
  {
    id: 'lawnNight',
    name: 'the lawn, the first night',
    where: 'outside',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(21.5);
      H.view([196, H.world.grounds.groundAt(196, -14) + 1.7, -14], [40, 70, -30]);
    },
  },
  // (the Black Lake from its south shore, the castle across the water: the lake’s own cost, the arrival’s sets away)
  {
    id: 'shore',
    name: 'the south shore, dusk',
    where: 'outside',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(19.2);
      H.place(30, 445, 0);
      H.view([30, H.world.grounds.groundAt(30, 445) + 1.7, 445], [-6, 70, -40]);
    },
  },
  {
    id: 'hogsmeade',
    name: 'Hogsmeade’s street',
    where: 'outside',
    visit: 'sorted',
    // (the village is gone into as a room is, rooms/hogsmeade.js, and stood in at its own named view of the street)
    go: () => {
      const H = window.__HOGWARTS__;
      H.view(null);
      H.time(16);
      return H.room('hogsmeade').then(() => {
        H.view('street');
        return true;
      });
    },
    until: () => window.__HOGWARTS__.state().room === 'hogsmeade',
  },
  {
    id: 'pitch',
    name: 'the pitch in a match',
    where: 'outside',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      // (out of the village first)
      if (H.state().room) H.world.out();
      H.view(null);
      H.time(14);
      H.go('pitch');
      H.match(1);
    },
  },
  {
    id: 'greatHall',
    name: 'the Great Hall',
    where: 'room',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      // (the match called off: the stands are put away with it)
      H.world.quidditch?.stop?.();
      H.view(null);
      return H.room('greatHall').then(() => true);
    },
    until: () => window.__HOGWARTS__.state().room === 'greatHall',
  },
  {
    id: 'staircase',
    name: 'the Grand Staircase',
    where: 'room',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.world.out();
      return H.room('staircase').then(() => true);
    },
    until: () => window.__HOGWARTS__.state().room === 'staircase',
  },
  // out again: what the two rooms left on the graphics chip is this row’s textures and geometries against the lawn’s
  {
    id: 'lawnAfter',
    name: 'the lawn again, the rooms left',
    where: 'outside',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.world.out();
      H.time(15);
      H.go('lawn');
      H.view([196, H.world.grounds.groundAt(196, -14) + 1.7, -14], [40, 70, -30]);
    },
  },
  // the Great Hall gone into and come out of twice more, its people sat in it each time: what a
  // visit leaves on the graphics chip is this row against the one before it (`leftBehind`)
  {
    id: 'lawnTwice',
    name: 'the lawn, the Great Hall twice more',
    where: 'outside',
    visit: 'sorted',
    go: async () => {
      const H = window.__HOGWARTS__;
      const wait = (s) => new Promise((r) => window.setTimeout(r, s * 1000));
      for (let i = 0; i < 2; i++) {
        H.view(null);
        await H.room('greatHall');
        // (long enough for the staff to load and the crowd’s first bodies to be drawn)
        await wait(25);
        H.world.out();
        await wait(5);
      }
      H.time(15);
      H.go('lawn');
      H.view([196, H.world.grounds.groundAt(196, -14) + 1.7, -14], [40, 70, -30]);
    },
  },
  // from the air (play/air.js): a broom’s eye over the castle’s roofs, along the lake toward its cliff, and
  // up the arm over the station to the village’s field, each where a walk never puts the camera
  {
    id: 'airCastle',
    name: 'over the castle, from a broom',
    where: 'outside',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(15);
      H.go('lawn');
      H.view([60, 140, 60], [-40, 60, -60]);
    },
  },
  {
    id: 'airLake',
    name: 'along the lake, from a broom',
    where: 'outside',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(15);
      H.view([-60, 40, 330], [-20, 60, -40]);
    },
  },
  {
    id: 'airVillage',
    name: 'up the arm to the village, from a broom',
    where: 'outside',
    visit: 'sorted',
    go: () => {
      const H = window.__HOGWARTS__;
      H.time(15);
      H.view([430, 120, -300], [665, 40, -625]);
    },
  },
];

// The design’s download (§2), in MB: the boot slice (the arrival, the grounds round the castle,
// the three friends and Hagrid) and the whole world walked.
export const DOWNLOAD = { boot: 10, walked: 48 };
const mb = (bytes) => Math.round((bytes / 1048576) * 10) / 10;
// what a tier fetched, against the design’s: { tier, boot, walked } in bytes (null: not walked
// this run) → { tier, bootMB, walkedMB, over: sentences }
export function downloadOf({ tier, boot = null, walked = null }) {
  const over = [];
  if (boot != null && boot > DOWNLOAD.boot * 1048576) over.push(`${tier}: the boot slice fetched ${mb(boot)} MB, over ${DOWNLOAD.boot}`);
  if (walked != null && walked > DOWNLOAD.walked * 1048576) over.push(`${tier}: the poses walked fetched ${mb(walked)} MB, over ${DOWNLOAD.walked}`);
  return { tier, bootMB: boot == null ? null : mb(boot), walkedMB: walked == null ? null : mb(walked), over };
}
export function downloadTable(rows) {
  const lines = ['| tier | the boot slice, MB | of | every pose walked, MB | of |', '| --- | ---: | ---: | ---: | ---: |'];
  for (const r of rows) lines.push(`| ${r.tier} | ${r.bootMB ?? '–'} | ${DOWNLOAD.boot} | ${r.walkedMB ?? '–'} | ${DOWNLOAD.walked} |`);
  return lines.join('\n');
}

// The design’s memory target (§2): after a tour, within 12 % of what was held before it.
export const KEPT = 0.12;
// what going into a room and out again left behind: the row after the visits against the row
// before them, on each tier, as sentences (none: [])
export function leftBehind(runs, { before = 'lawnAfter', after = 'lawnTwice', kept = KEPT } = {}) {
  const out = [];
  for (const b of runs.filter((r) => r.pose === before)) {
    const a = runs.find((r) => r.pose === after && r.tier === b.tier);
    if (!a) continue;
    for (const [key, word] of [['kept', 'programs'], ['textures', 'textures'], ['geometries', 'geometries']]) {
      if (b[key] == null || a[key] == null || b[key] <= 0) continue;
      if (a[key] > b[key] * (1 + kept)) out.push(`${b.tier}: ${a[key]} ${word} after two more visits to the Great Hall, ${b[key]} before (over ${Math.round(kept * 100)} % more)`);
    }
  }
  return out;
}

const r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);

export function rowOf({ tier, pose, row = null, held = null, readyS = null, slips = 0, failed = null, errors = [] }) {
  return {
    tier,
    pose: pose.id,
    name: pose.name,
    where: pose.where,
    readyS,
    draws: row?.draws ?? null,
    ktris: row?.ktris ?? null,
    progs: row?.progs ?? null,
    // (the programs three itself still holds: `progs` is the GL calls’ created less deleted, and on
    // WebGL 2 three drops a program without deleting it, so that count only ever grows)
    kept: held?.programs ?? null,
    textures: held?.textures ?? null,
    geometries: held?.geometries ?? null,
    heapMB: held?.heapMB ?? null,
    fps: row?.fps ?? null,
    p50: r1(row?.p50),
    p95: r1(row?.p95),
    w1: r1(row?.w1),
    max: r1(row?.max),
    over50: row?.over50 ?? null,
    over100: row?.over100 ?? null,
    main: r1(row?.main),
    links: row?.links ?? null,
    mid: slips,
    texMB: row?.texMB ?? null,
    ratio: held?.ratio ?? null,
    level: held?.level ?? null,
    backend: held?.backend ?? null,
    hour: held?.hour ?? null,
    failed,
    errors,
  };
}

export function overBudget(run) {
  const b = budgetFor(run.where, run.tier);
  const out = [];
  if (!b || run.draws == null) return out;
  if (run.draws > b.draws) out.push(`${run.draws} draws, over ${b.draws}`);
  if (run.ktris * 1000 > b.tris) out.push(`${run.ktris}k triangles, over ${Math.round(b.tris / 1000)}k`);
  return out;
}

const cell = (v) => (v == null ? '–' : String(v));
export function tableOf(runs) {
  const head = ['tier', 'pose', 'draws', 'k tris', 'programs', 'held', 'textures', 'geometries', 'p50 ms', 'p95 ms', 'worst 1 % ms', 'max ms', 'over 50 ms', 'linked', 'mid-frame', 'main ms', 'ready s'];
  const lines = [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`];
  for (const r of runs) lines.push(`| ${[r.tier, r.name, r.draws, r.ktris, r.progs, r.kept, r.textures, r.geometries, r.p50, r.p95, r.w1, r.max, r.over50, r.links, r.mid, r.main, r.readyS].map(cell).join(' | ')} |`);
  return lines.join('\n');
}
