// The stations' measure: how big each station is and what it holds, read from the site's own modules (not pure: it
// imports src/; size.mjs does the sums). `node scripts/stations-measure.mjs --size` prints it; `--out <dir>` writes
// its data and the true-size sheet (an SVG, and a PNG of it with --png).

import { join } from 'node:path';
import { FALCON, DESTROYER, DENSITY, inShips, floorOf, volumeOf, holds, sheetSvg } from './size.mjs';
import { pxPerMetre } from './texel.mjs';

const U = 'src/components/universe';
const HOME_IDS = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
const NAME = { home: 'Home', experience: 'Experience', projects: 'Projects', resume: 'Résumé', contact: 'Contact', terminal: 'Terminal' };

export async function readSize(root) {
  const imp = (p) => import(join(root, p));
  const { MAP_METRE, HULLS } = await imp('src/data/hulls.js');
  const { byId } = await imp(`${U}/universes.js`);
  const { LENGTH } = await imp(`${U}/scale.js`);
  const { homeInteriorOf } = await imp(`${U}/places/homePlan.js`);
  const { stationOf } = await imp(`${U}/places/home/index.js`);
  const { ownBay, BAY } = await imp(`${U}/places/homeBays.js`);
  const { LIVE, castRows, thin, FOLK } = await imp(`${U}/places/homeCast.js`);
  const { interiorOf } = await imp(`${U}/places/interior.js`);
  const { PLANS, TILE } = await imp(`${U}/places/stationPlans.js`);
  const { createHull } = await imp('src/lib/three/hull/build.js');
  const { SPAN } = await imp(`${U}/places/stationKit.js`);
  const { STATION_SIZE } = await imp('src/components/expanse/gen/stations.js');
  const { PLACE_KINDS } = await imp('src/components/galaxy/places.js');
  const { EARTH_R } = await imp('src/lib/space/milkyway.js');
  const { bodiesOf } = await import('./bodies.mjs');
  const m = (units) => units / MAP_METRE;
  const longest = (s) => Math.max(...s);
  const row = (what, where, size, note = '') => {
    const l = longest(size);
    return { what, where, size, longest: l, ...inShips(l), note };
  };

  // 1. every station against what visits it
  const bodies = await bodiesOf(root, HOME_IDS);
  const stations = [];
  for (const id of HOME_IDS) {
    const own = ownBay(id);
    const body = bodies[id].size.map(m);
    if (own) {
      const s = own.hull.solid;
      const box = ['x', 'y', 'z'].map((k) => Math.max(...s.map((b) => b[`${k}1`])) - Math.min(...s.map((b) => b[`${k}0`])));
      stations.push(row(`${NAME[id]}, on main: its own hull`, `${U}/places/home/station/${id}/plan.js (HULL), drawn in metres by homeHull.js`, box));
      stations.push(row(`${NAME[id]}, on #3268: the old body again, its hull hung ${Math.round(m(BAY.drop * byId(id).size))} m under it`, `${U}/stations.js, built headless; homeBays.js BAY.drop × size`, body));
    } else stations.push(row(`${NAME[id]}: its body`, `${U}/stations.js, built headless (main and #3268 alike)`, body));
  }
  const [S0, S1] = STATION_SIZE;
  const planMouths = {};
  const plans = Object.keys(PLANS).map((model) => {
    const hull = createHull({ detail: 1, texel: 1 / TILE, seed: model, dry: true });
    planMouths[model] = PLANS[model](hull).mouth;
    const { bounds } = hull.done();
    return [0, 1, 2].map((i) => bounds.max[i] - bounds.min[i]);
  });
  for (const S of [S0, S1]) {
    const perPlan = plans.map((sz) => sz.map((n) => (n * SPAN * S) / Math.max(...sz) / MAP_METRE));
    stations.push(row(`a generated station at size ${S} (each of the ${plans.length} plans)`, `${U}/places/stationKit.js SPAN × size, fitted to the plan’s longest side`, perPlan[0], `every plan’s longest side is the same; the others ${Math.round(Math.min(...perPlan.map((p) => [...p].sort((a, b) => a - b)[1])))}–${Math.round(Math.max(...perPlan.map((p) => [...p].sort((a, b) => a - b)[1])))} m`));
  }
  stations.push(row('a galaxy outpost (flown to, not docked at)', 'src/components/galaxy/nodes/placesDraw.js outpost(); places.js PLACE_KINDS.outpost', [m(8.9), m(10), m(2 * PLACE_KINDS.outpost.r)]));
  // what universes.js says the stations were drawn to be: “117 to 142 ship lengths”, the ship 0.26 units then
  const meant = [117, 142].map((n) => n * LENGTH);
  const intent = {
    words: 'universes.js: “the stations dwarfing it too (117 to 142 ship lengths)”, the ship 0.26 map units long (scale.js LENGTH)',
    mapUnits: meant,
    metres: meant.map(m),
    asFalcons: [117, 142],
    whenFalconsMetres: [117, 142].map((n) => n * FALCON),
    history: [
      'e02af1e72, 2026-12-09: STATION = 7 × 3 × (110 / 75), the comment “117 to 142 ship lengths”: every ship was then 0.26 map units long, whatever its kind (SHIP_SIZE 1 for the four)',
      '81356d7be, 2026-12-15: “Size the crews’ ships from one table of true hull lengths”: SHIP_SIZE becomes each hull’s true length (the Falcon 3.6 lengths of 0.26, 34.75 m); STATION is not changed',
    ],
  };

  // 2. what a visitor can walk, and who it would hold
  const walked = [];
  for (const id of HOME_IDS) {
    const rooms = homeInteriorOf(id).rooms;
    const f = floorOf(rooms);
    const cast = castRows(stationOf(id), homeInteriorOf(id));
    const people = Object.fromEntries(['low', 'mid', 'high', 'ultra'].map((t) => {
      const n = thin(cast, t).length;
      return [t, { stood: n, alive: Math.min(n, LIVE[t]) }];
    }));
    const tall = cast.map((c) => FOLK[c.who]?.tall).filter(Number.isFinite);
    walked.push({ station: NAME[id], rooms: rooms.length, floor: f.total, largest: f.largest, volume: volumeOf(rooms), cast: cast.length, core: cast.filter((c) => c.core).length, people, tall: tall.length ? [Math.min(...tall), Math.max(...tall)] : null, busy: holds(f.total, DENSITY.busy.m2), free: holds(f.total, DENSITY.free.m2) });
  }
  for (const family of ['own', 'rm', 'sw']) {
    for (const size of ['small', 'middle']) {
      let lo = null;
      let hi = null;
      for (let seed = 0; seed < 300; seed++) {
        const rooms = interiorOf({ seed, type: 'frontier', family, size }).rooms;
        const f = floorOf(rooms);
        const r = { floor: f.total, largest: f.largest, volume: volumeOf(rooms), rooms: rooms.length };
        if (!lo || r.floor < lo.floor) lo = r;
        if (!hi || r.floor > hi.floor) hi = r;
      }
      walked.push({ station: `generated inside, ${family} ${size} (over 300 seeds)`, rooms: `${lo.rooms}–${hi.rooms}`, floor: [lo.floor, hi.floor], largest: hi.largest, volume: [lo.volume, hi.volume], cast: 0, core: 0, people: null, tall: null, busy: [holds(lo.floor, DENSITY.busy.m2), holds(hi.floor, DENSITY.busy.m2)], free: [holds(lo.floor, DENSITY.free.m2), holds(hi.floor, DENSITY.free.m2)] });
    }
  }
  const gross = stations
    .filter((s) => !/outpost/.test(s.what))
    .map((s) => ({ what: s.what, volume: s.size[0] * s.size[1] * s.size[2] }))
    .sort((a, b) => a.volume - b.volume);

  // the same plan under three rulers (the manager's review, item 1): each part in the plan's own units, then in
  // metres as drawn at the least and the most size, and if one window row were one storey of 3.5 m
  const SP = `${U}/places/stationParts.js`;
  const STOREY = 3.5;
  const PITCH = 0.62; // habBlock: rows = belt × 0.6 ÷ 0.62
  const rulers = Object.keys(PLANS).map((model, i) => {
    const L = Math.max(...plans[i]);
    const sigma = planMouths[model].r / 10; // the bay's own scale: bayHousing's half width is 10 units
    const parts = [
      ['the station, its longest side', L, 'the plan’s bounds (createHull dry, as frameOf)'],
      ['its hangar’s mouth, wide (bayHousing w 20)', 20 * sigma, `${SP}: bayHousing w 20, its mouth r = w / 2 × the bay’s scale`],
      ['its hangar’s mouth, high (bayHousing hgt 9)', 9 * sigma, `${SP}: bayHousing hgt 9`],
      ['the bay’s back door, wide (0.34 w)', 0.34 * 20 * sigma, `${SP}: bayHousing’s door [w × 0.34, hgt × 0.72]`],
      ['the bay’s back door, high (0.72 hgt)', 0.72 * 9 * sigma, `${SP}: the same`],
      ['the bay’s deck pad (w × 0.5)', 0.5 * 20 * sigma, `${SP}: bayHousing’s pad pw = w × 0.5`],
      ['a window row’s pitch (habBlock)', PITCH, `${SP}: habBlock, rows = belt × 0.6 ÷ 0.62`],
      ['a hull plate (habBlock plate)', 3.2, `${SP}: habBlock plate = 3.2`],
      ['an approach boom, long', 17, `${U}/places/stationPlans.js: approach(q, 17, …)`],
      ['a boom’s lamp', 0.3, `${SP}: approach’s blink box 0.3`],
    ];
    return {
      model,
      parts: parts.map(([what, u, where]) => ({ what, units: u, at18: (u * SPAN * S0) / L / MAP_METRE, at36: (u * SPAN * S1) / L / MAP_METRE, ifStorey: (u * STOREY) / PITCH, where })),
    };
  });
  // the spine stations' hung bays, in the station's size s: as drawn, and if the bay walked (homePlan.js's 40 m)
  // were the hung bay (s = 40 ÷ BAY.w metres)
  const sMetres = 40 / BAY.w;
  const { TUNNEL } = await imp(`${U}/places/homeBays.js`);
  const bayParts = [
    ['the hung bay, across (BAY.w)', BAY.w],
    ['its mouth, wide (TUNNEL.half × 2)', 2 * TUNNEL.half],
    ['its mouth, high (TUNNEL.high − TUNNEL.low)', TUNNEL.high - TUNNEL.low],
    ['its reach, the mouth’s radius (BAY.r)', BAY.r],
    ['its depth (BAY.depth)', BAY.depth],
  ];
  const hungBays = {
    ifWalked: { sMetres, why: `homePlan.js’s walked bay is 40 m wide: s = 40 ÷ BAY.w (${BAY.w}) = ${sMetres.toFixed(1)} m` },
    parts: bayParts.map(([what, k]) => ({ what, inSize: k, drawn: Object.fromEntries(HOME_IDS.filter((id) => !ownBay(id)).map((id) => [NAME[id], m(k * byId(id).size)])), ifWalked: k * sMetres, where: `${U}/places/homeBays.js:63-68` })),
  };

  // what tells the eye the size on the old bodies (the manager's review, item 3): the plating's pixels a metre, the
  // map 1,024 on high and ultra and its 512 copy on mid and low (planetMaps.js), and the metres one repeat covers
  const texel = HOME_IDS.map((id) => {
    const a = { world: bodies[id].mapped.world / (MAP_METRE * MAP_METRE), uv: bodies[id].mapped.uv };
    const hi = pxPerMetre(1024, a);
    return { station: NAME[id], drawnOnMain: !ownBay(id), mappedM2: a.world, pxHigh: hi, pxLow: hi / 2, metresARepeat: 1024 / hi, where: `${U}/kit.js hull() (its repeat), ${U}/planetMaps.js (plates, 1,024 and -sm 512)` };
  });

  // the landing in metres and seconds (the manager's review, 7798846735, item 2): every speed and time the dock states
  const dr = await imp(`${U}/places/dockRun.js`);
  const be = await imp(`${U}/places/bayEntry.js`);
  const ds = await imp(`${U}/places/dockStates.js`);
  const hr = await imp(`${U}/places/hangarRun.js`);
  const { SHAFT } = await imp(`${U}/places/liftShaft.js`);
  const PLs = `${U}/places`;
  const ms = (u) => m(u); // map units a second → metres a second
  const clearAt = (r) => {
    let t = 0;
    while (!dr.launchClear({ r }, t) && t < 120) t += 0.01;
    return Number(t.toFixed(2));
  };
  const homeBerth = stationOf('home').berth;
  const mouths = [
    ...HOME_IDS.filter((id) => !ownBay(id)).map((id) => ({ what: `${NAME[id]}’s hung bay`, r: BAY.r * byId(id).size })),
    ...[S0, S1].map((S) => ({ what: `a generated station at size ${S} (st-own-mining)`, r: null, S })),
  ];
  const { planMouth } = await imp(`${U}/places/stationPlans.js`);
  for (const mo of mouths) if (mo.S) mo.r = planMouth('st-own-mining').r * SPAN * mo.S;
  const landing = {
    speeds: [
      { what: 'the run in’s pace (RUN.speed)', value: dr.RUN.speed, unit: 'map units a second', ms: ms(dr.RUN.speed), where: `${PLs}/dockRun.js:98` },
      { what: 'a way in is fast from (ENTRY.fast)', value: be.ENTRY.fast, unit: 'map units a second', ms: ms(be.ENTRY.fast), where: `${PLs}/bayEntry.js:63` },
      { what: 'a way in is hot (a crash) from (ENTRY.hot)', value: be.ENTRY.hot, unit: 'map units a second', ms: ms(be.ENTRY.hot), where: `${PLs}/bayEntry.js:63` },
      ...Object.entries(be.LAUNCH_WAYS).map(([k, w]) => ({ what: `a launch, ${k}: top speed (accel ${w.accel} u/s², ${Math.round(ms(w.accel))} m/s²; off the deck in ${w.rise} s)`, value: w.speed, unit: 'map units a second', ms: ms(w.speed), where: `${PLs}/bayEntry.js:73` })),
      ...Object.entries(homeBerth.speeds).map(([k, v]) => ({ what: `Home’s and Projects’ hangar: a way in, ${k}`, value: v, unit: 'metres a second', ms: v, where: `${PLs}/home/station/home/plan.js (BERTH.speeds)` })),
      ...Object.entries(homeBerth.launch).map(([k, w]) => ({ what: `Home’s and Projects’ hangar: a launch, ${k}: top speed (accel ${w.accel} m/s²; off the deck in ${w.rise} s)`, value: w.speed, unit: 'metres a second', ms: w.speed, where: `${PLs}/home/station/home/plan.js (BERTH.launch)` })),
      { what: 'the lift shaft’s ride (SHAFT.speed)', value: SHAFT.speed, unit: 'metres a second', ms: SHAFT.speed, where: `${PLs}/liftShaft.js:32` },
    ],
    phases: {
      inward: [
        { phase: 'run in to the mouth (distance ÷ RUN.speed, held to RUN.min … RUN.max)', s: [dr.RUN.min, dr.RUN.max], where: `${PLs}/dockRun.js:98` },
        { phase: 'settle in the bay (RUN.settle)', s: [dr.RUN.settle, dr.RUN.settle], where: `${PLs}/dockRun.js:98` },
        { phase: 'seal: the doors shut, the air, the hoist (SEAL.time)', s: [ds.SEAL.time, ds.SEAL.time], where: `${PLs}/dockStates.js:103` },
        { phase: 'the lift down (LIFT, small … big)', s: [ds.LIFT.small, ds.LIFT.big], where: `${PLs}/dockStates.js:102` },
      ],
      outward: [
        { phase: 'the lift up (LIFT, small … big)', s: [ds.LIFT.small, ds.LIFT.big], where: `${PLs}/dockStates.js:102` },
        { phase: 'vent: lowered, the air out, the doors open (VENT.time)', s: [ds.VENT.time, ds.VENT.time], where: `${PLs}/dockStates.js:104` },
        { phase: 'the launch, until clear of the mouth’s field (launchClear, by the mouth)', s: [Math.min(...mouths.map((x) => clearAt(x.r))), Math.max(...mouths.map((x) => clearAt(x.r)))], where: `${PLs}/dockRun.js:306` },
      ],
    },
    mouths: mouths.map((x) => ({ what: x.what, r: x.r, metres: m(x.r), field: m(dr.fieldOf({ r: x.r })), clear: clearAt(x.r), stops: Object.fromEntries(Object.entries(be.SETTLE).map(([k, v]) => [k, m(v.reach * x.r)])) })),
    secondRuler: { what: 'hangarRun.js keeps its own table of hull lengths beside src/data/hulls.js', where: `${PLs}/hangarRun.js:45`, table: hr.HULLS },
  };
  const sum = (list, i) => list.reduce((n, p) => n + p.s[i], 0);
  landing.eToWalking = [sum(landing.phases.inward, 0), sum(landing.phases.inward, 1)];
  landing.boardToFlying = [sum(landing.phases.outward, 0), sum(landing.phases.outward, 1)];

  // 3. the sheet at true size
  const earth = 2 * EARTH_R; // map units: the home system's Earth as the map draws it (lib/space/milkyway.js EARTH_R, a radius)
  const homeHull = stations.find((s) => /^Home, on main/.test(s.what));
  const spine = stations.find((s) => /^Experience/.test(s.what));
  const g18 = stations.find((s) => /size 18/.test(s.what));
  const g36 = stations.find((s) => /size 36/.test(s.what));
  const sheet = sheetSvg({
    title: 'The stations at their true size, on the one ruler (MAP_METRE: 0.027 map units a metre), 2026-12-17',
    panels: [
      {
        title: 'A person to a hangar',
        max: 160,
        bars: [
          { label: 'a person', metres: 1.8 },
          { label: 'a door (the door class’s middle)', metres: 2.1 },
          { label: 'an X-wing', metres: HULLS.xwing.metres },
          { label: 'the Millennium Falcon', metres: FALCON },
          { label: 'the spine stations’ walked bay (homePlan.js)', metres: 40 },
          { label: 'Home’s hangar, walked (72 × 104 m)', metres: 104 },
          { label: 'Home’s hull, as main draws it on the map', metres: homeHull.longest },
        ],
      },
      {
        title: 'A hangar to a planet',
        max: 20000,
        bars: [
          { label: 'Home’s hull, as main draws it on the map', metres: homeHull.longest },
          { label: 'a galaxy outpost', metres: stations.find((s) => /outpost/.test(s.what)).longest },
          { label: 'Experience’s body (the largest spine station)', metres: spine.longest },
          { label: 'a generated station at size 18', metres: g18.longest },
          { label: 'a Star Destroyer', metres: DESTROYER },
          { label: 'a generated station at size 36', metres: g36.longest },
          { label: `Earth, as the map draws it (${earth} units across)`, metres: m(earth) },
          { label: 'the Executor, its true length (galaxy/battles.js:47; drawn at 160 units, 5,926 m)', metres: 19000 },
        ],
        outlines: [1000, 2500, 4500, 8000],
      },
    ],
  });
  return { stations, intent, walked, texel, rulers, hungBays, landing, density: DENSITY, gross: { smallest: gross[0], largest: gross[gross.length - 1] }, sheet };
}
