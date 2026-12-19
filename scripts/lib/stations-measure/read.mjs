// The stations' measure: what each station states about its size, read from the site's own modules, as things for
// table.mjs to judge. Not pure (it imports src/ and reads files for line numbers); the judging is. Every number here
// is read where the site states it: no figure is typed in that a module could give. Where a figure exists only in a
// comment or a built scene, the row says so (`how`).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { trueBox, against, shipsMd } from './ships.mjs';
import { insideRows, outsideFit } from './insides.mjs';
import { readGltf, boundsOf } from '../../scale/glb.mjs';

const SRC = 'src/components/universe';
const PL = `${SRC}/places`;
const HOME_IDS = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
const NAME = { home: 'Home', experience: 'Experience', projects: 'Projects', resume: 'Résumé', contact: 'Contact', terminal: 'Terminal' };

export async function readStations(root, { branch = 'main' } = {}) {
  const at = makeLineOf(root);
  const imp = (p) => import(join(root, p));
  const { MAP_METRE, HULLS } = await imp('src/data/hulls.js');
  const { byId } = await imp(`${SRC}/universes.js`);
  const { homeInteriorOf, homeThingsOf, SCREEN } = await imp(`${PL}/homePlan.js`);
  const { stationOf } = await imp(`${PL}/home/index.js`);
  const bays = await imp(`${PL}/homeBays.js`);
  const { interiorOf } = await imp(`${PL}/interior.js`);
  const kit = await imp(`${PL}/insideKit.js`);
  const { PLANS, PLAN_UNIT, TILE, lengthOf, planMouth } = await imp(`${PL}/stationPlans.js`);
  const { createHull } = await imp('src/lib/three/hull/build.js');
  const { STATION_SIZE } = await imp('src/components/expanse/gen/stations.js');
  const { ARCHIVE } = await imp(`${PL}/home/resume.js`);
  const walker = await imp('src/lib/rooms/walker.js');
  const foot = await imp(`${SRC}/foot.js`);
  // (resumeScene.js does not export its railing's height: read from its line)
  const RAIL_H = Number(readFileSync(join(root, `${PL}/home/resumeScene.js`), 'utf8').match(/const RAIL_H = ([\d.]+)/)?.[1]);
  const { bodiesOf } = await import('./bodies.mjs');
  const metres = (mapUnits) => mapUnits / MAP_METRE;
  const things = [];
  const openings = [];
  const notes = [];

  // ── the six home stations ──
  const bodies = await bodiesOf(root, HOME_IDS);
  for (const id of HOME_IDS) {
    const st = NAME[id];
    const u = byId(id);
    const own = bays.ownBay(id);
    // from outside: its size on the map (universes.js: CORE's size × STATION, a radius), and the body drawn
    things.push({ station: st, thing: 'across on the map (universes.js size × STATION, × 2)', is: 'station', metres: metres(2 * u.size), where: at(`${SRC}/universes.js`, new RegExp(`id: '${id}'`)), how: 'u.size is the radius the flight meets; metres = 2 × size ÷ MAP_METRE' });
    const b = bodies[id];
    if (b) {
      things.push({ station: st, thing: `its body as built (stations.js)${own ? ', not drawn on main' : ''}`, is: 'station', size: b.size.map(metres), where: at(`${SRC}/stations.js`, new RegExp(`^  ${id}\\(p`)), how: 'stations.js’s builder run headless in Node: the box of its visible meshes, map units ÷ MAP_METRE' });
    }
    if (own) {
      const box = hullBox(own.hull.solid);
      things.push({ station: st, thing: 'its own hull (homeHull.js, drawn 1 unit a metre)', is: 'station', size: [box.x, box.y, box.z], where: at(`${PL}/home/station/${id}/plan.js`, /^export const HULL/), how: 'the min and max of HULL.solid, metres (homeHull.js scales it by METRE)' });
      const plan = await imp(`${PL}/home/station/${id}/plan.js`);
      const H = plan.HANGAR;
      openings.push({ station: st, what: 'its hangar’s mouth', width: 2 * H.door.half, height: H.door.h, where: at(`${PL}/home/station/${id}/plan.js`, /door: Object.freeze\(\{ half/) });
      for (const p of H.pads) openings.push({ station: st, what: `pad ${p.id} (r ${p.r} m: takes a hull up to r ÷ 0.55)`, diameter: p.r / 0.55, where: at(`${PL}/hangarRun.js`, /FIT = /) });
      things.push({ station: st, thing: 'its hangar’s mouth, high', proposed: 'mouth', metres: H.door.h, where: at(`${PL}/home/station/${id}/plan.js`, /door: Object.freeze\(\{ half/), how: 'HANGAR.door.h, metres' });
      const fit = outsideFit(homeInteriorOf(id).rooms, { across: box.x, along: box.z, high: box.y });
      notes.push(`**${st}, outside against inside:** its rooms laid out are ${f1(fit.footprint.x)} × ${f1(fit.footprint.z)} m under ${f1(fit.footprint.y)} m; its hull ${f1(box.x)} × ${f1(box.z)} × ${f1(box.y)} m: ${fit.fits ? 'they fit inside it' : 'they do not fit inside it'} (\`${PL}/home/station/${id}/plan.js\`).`);
    } else {
      // the bay hung under it (homeBays.js: BAY, TUNNEL, in the station's size)
      const s = u.size;
      const mouth = { width: metres(2 * bays.TUNNEL.half * s), height: metres((bays.TUNNEL.high - bays.TUNNEL.low) * s) };
      openings.push({ station: st, what: 'the hung bay’s mouth, outside (TUNNEL × size)', ...mouth, where: at(`${PL}/homeBays.js`, /^export const TUNNEL/) });
      things.push({ station: st, thing: 'the hung bay, across (BAY.w × size)', proposed: 'hangar', metres: metres(bays.BAY.w * s), where: at(`${PL}/homeBays.js`, /^export const BAY/), how: 'BAY.w × u.size ÷ MAP_METRE: the model is fitted to it (homeBay.js)' });
      things.push({ station: st, thing: 'the hung bay’s mouth, high (TUNNEL × size)', proposed: 'mouth', metres: mouth.height, where: at(`${PL}/homeBays.js`, /^export const TUNNEL/), how: '(TUNNEL.high − TUNNEL.low) × u.size ÷ MAP_METRE' });
      const walked = homeInteriorOf(id).rooms.find((r) => r.id === 'bay');
      notes.push(`**${st}, outside against inside:** the bay hung under it is ${f0(metres(bays.BAY.w * s))} m across with a mouth ${f0(mouth.width)} × ${f0(mouth.height)} m (\`${PL}/homeBays.js\`); the bay you walk out into is ${walked.w} × ${walked.d} m under ${walked.h} m (\`${PL}/homePlan.js\`): ${f1(metres(bays.BAY.w * s) / walked.w)} times narrower than the one flown into. The ship there is lent at its true length (\`dockScene.js\`, scale 1 ÷ METRE) and set on a lift of radius ${kit.PAD / 2} m.`);
      openings.push({ station: st, what: 'the walked bay’s lift (radius 9 m)', diameter: 18, where: at(`${PL}/insideScene.js`, /radius: 9/) });
      openings.push({ station: st, what: 'the walked bay’s door field (BAY 40 × 14)', width: walked.w, height: walked.h, where: at(`${PL}/homePlan.js`, /^const BAY/) });
    }
    // inside: every room, door, prop and panel the plan states
    const plan = homeInteriorOf(id);
    const t = homeThingsOf(id, plan, stationOf(id));
    const file = own ? `${PL}/home/station/${id}/plan.js` : `${PL}/home/${id}.js`;
    const where = {
      room: (r) => (own ? at(file, new RegExp(`^  ${r.id}: |'${r.id}'`)) : ['bay', 'lobby', 'screen'].includes(r.id) ? at(`${PL}/homePlan.js`, new RegExp(`^const ${r.id === 'screen' ? 'ROOM' : r.id.toUpperCase()} `)) : at(file, r.id === 'hall' ? /hall: Object.freeze|const HALL/ : new RegExp(`'${r.id}'`))),
      door: (d) => (own ? at(file, new RegExp(`\\['${d.id}'|'${d.id}'`)) : at(file, new RegExp(`'${d.id}'`), () => at(`${PL}/homePlan.js`, /^const DOOR/))),
      prop: (p) => at(file, new RegExp(`'${p.piece}'`), () => at(`${PL}/homePlan.js`, /const prop = /)),
      panel: (p) => at(file, new RegExp(`'${String(p.id).split('-').slice(-1)[0]}'`), () => at(`${PL}/homePlan.js`, /panels.push/)),
    };
    things.push(...insideRows(st, plan, t, where));
    things.push({ station: st, thing: 'the page’s screen (SCREEN)', is: 'furnishing', size: [SCREEN.w, SCREEN.h, 0.1], where: at(`${PL}/homePlan.js`, /^export const SCREEN/), how: 'SCREEN w × h, metres' });
  }
  // Résumé's stairs and railings, the one home station with decks
  things.push({ station: 'Résumé', thing: 'the archive’s stairs: rise a step (DECK ÷ RISERS)', proposed: 'riser', metres: ARCHIVE.DECK / ARCHIVE.RISERS, where: at(`${PL}/home/resume.js`, /^export const ARCHIVE/), how: `${ARCHIVE.DECK} m ÷ ${ARCHIVE.RISERS} risers` });
  things.push({ station: 'Résumé', thing: 'the archive’s stairs: going a step (TREAD)', proposed: 'going', metres: ARCHIVE.TREAD, where: at(`${PL}/home/resume.js`, /^export const ARCHIVE/), how: 'ARCHIVE.TREAD, metres' });
  things.push({ station: 'Résumé', thing: 'the archive’s stairs: width (STAIR)', proposed: 'corridor', metres: ARCHIVE.STAIR, where: at(`${PL}/home/resume.js`, /^export const ARCHIVE/), how: 'ARCHIVE.STAIR, metres' });
  if (RAIL_H) things.push({ station: 'Résumé', thing: 'the decks’ railing (RAIL_H)', proposed: 'railing', metres: RAIL_H, where: at(`${PL}/home/resumeScene.js`, /RAIL_H =/), how: 'RAIL_H, metres (a constant of resumeScene.js, read from its line: not exported)' });

  // ── what a person uses (the manager's review, item 4): what the plans and the built library state ──
  const homePlanMod = await imp(`${PL}/home/station/home/plan.js`);
  const hp = `${PL}/home/station/home/plan.js`;
  const tops = { 0.462: 'lowTable', 0.522: 'lowTable', 0.742: 'desk' };
  for (const [i, [, y]] of homePlanMod.POSTCARD_AT.entries()) things.push({ station: 'Home', thing: `a postcard’s table, its top (POSTCARD_AT ${i})`, proposed: tops[y] ?? 'desk', metres: y, where: at(hp, /^export const POSTCARD_AT/), how: 'POSTCARD_AT’s y, the table’s top' });
  const props = 'src/lib/three/built/props.js';
  const propsSrc = readFileSync(join(root, props), 'utf8');
  const defaultOf = (fn) => Number(propsSrc.slice(propsSrc.indexOf(`export function ${fn}(`)).match(/h = o\.h \|\| ([\d.]+)/)?.[1]);
  things.push({ station: 'Home and Projects (built library)', thing: 'a round table, its top (roundTable h)', proposed: 'desk', metres: defaultOf('roundTable'), where: at(props, /h = o\.h \|\| 0\.72/), how: 'props.js roundTable’s default h, a literal read from its line' });
  things.push({ station: 'Home and Projects (built library)', thing: 'a stool, its seat (stool h)', proposed: 'barStool', metres: defaultOf('stool'), where: at(props, /h = o\.h \|\| 0\.76/), how: 'props.js stool’s default h, a literal read from its line' });
  const cantina = `${PL}/home/station/home/cantina.js`;
  const slate = readFileSync(join(root, cantina), 'utf8').match(/box\(M\.slate, 5\.5, ([\d.]+), [\d.]+, 0, ([\d.]+),/);
  if (slate) things.push({ station: 'Home', thing: 'the cantina’s bar, its counter top', proposed: 'counter', metres: Number(slate[2]) + Number(slate[1]) / 2, where: at(cantina, /box\(M\.slate, 5\.5/), how: 'the slate top’s box: its middle’s height plus half its thickness, literals read from the line' });
  const lowStool = readFileSync(join(root, cantina), 'utf8').match(/P\.stool\(.*\{ h: ([\d.]+)/);
  if (lowStool) things.push({ station: 'Home', thing: 'a stool at the cantina’s tables, its seat', proposed: 'seat', metres: Number(lowStool[1]), where: at(cantina, /P\.stool\(.*\{ h: /), how: 'the stool’s h, a literal read from the line' });
  const term = await imp(`${PL}/home/terminal.js`).catch(() => ({}));
  if (term.RACK) things.push({ station: 'Terminal', thing: 'a server rack (RACK)', is: 'furnishing', size: [term.RACK.w, term.RACK.h, term.RACK.d], where: at(`${PL}/home/terminal.js`, /RACK = /), how: 'RACK w × h × d, metres (a 42U rack is 0.6 × 2.0 × 1.07 m)' });
  things.push({ station: 'every walked station', thing: 'a sign’s letters, their height', proposed: 'letters', metres: null, unstated: 'homeDress.js draws a panel’s words on a canvas the panel’s size, in pixels; no module says a letter’s height in metres (a font size over the panel’s pixels a metre would)', where: `${PL}/homeDress.js`, how: '—' });
  // the cast, every body a station stands, by its stated height
  const { castRows, FOLK } = await imp(`${PL}/homeCast.js`);
  for (const id of HOME_IDS) {
    const seen = new Set();
    for (const c of castRows(stationOf(id), homeInteriorOf(id))) {
      if (seen.has(c.who)) continue;
      seen.add(c.who);
      const tall = FOLK[c.who]?.tall;
      things.push({ station: NAME[id], thing: `cast: ${c.who} (${FOLK[c.who]?.name ?? c.who})`, is: tall >= 1.5 && tall <= 2.1 ? 'person' : 'creature', metres: tall, where: at(`${PL}/homeCast.js`, new RegExp(`^  ${c.who}: `)), how: 'homeCast.js FOLK’s tall: the height the body is fitted to (homeFolk.js, k = tall ÷ the model’s height)' });
    }
  }

  // ── the walker, in every walked station ──
  const B = walker.BODY;
  const W = 'every walked station';
  const wl = (re) => at('src/lib/rooms/walker.js', re);
  things.push({ station: W, thing: 'the walker’s height (BODY.h)', is: 'person', metres: B.h, where: wl(/h: /), how: 'src/lib/rooms/walker.js BODY' });
  things.push({ station: W, thing: 'the walker’s eyes (BODY.eyes)', proposed: 'eye', metres: B.eyes, where: wl(/eyes: /), how: 'BODY.eyes' });
  things.push({ station: W, thing: 'the first-person camera (eyes × 0.9, dockScene.js)', proposed: 'eye', metres: B.eyes * 0.9, where: at(`${PL}/dockScene.js`, /tall \* 0\.9|\* 0\.9/), how: 'head = body.y + tall × 0.9, tall = eyes in first person' });
  things.push({ station: W, thing: 'walking speed (BODY.walk)', proposed: 'walk', metres: B.walk, where: wl(/walk: /), how: 'm/s' });
  things.push({ station: W, thing: 'running speed (BODY.run)', proposed: 'run', metres: B.run, where: wl(/run: /), how: 'm/s' });
  things.push({ station: W, thing: 'a step the walker climbs (BODY.step)', proposed: 'riser', metres: B.step, where: wl(/step: /), how: 'the rise the walker takes without a stair' });
  things.push({ station: 'on foot on the map', thing: 'walking speed (FOOT.walk ÷ METRE)', proposed: 'walk', metres: foot.FOOT.walk / foot.METRE, where: at(`${SRC}/foot.js`, /walk: /), how: 'foot.js FOOT, map units ÷ METRE' });
  things.push({ station: 'on foot on the map', thing: 'running speed (FOOT.run ÷ METRE)', proposed: 'run', metres: foot.FOOT.run / foot.METRE, where: at(`${SRC}/foot.js`, /run: 6/), how: 'foot.js FOOT, map units ÷ METRE' });
  notes.push(`**The lens on foot:** ${foot.FOOT_FOV}° (\`${at(`${SRC}/foot.js`, /FOOT_FOV =/)}\`), the chase camera ${foot.CAM.dist} m back and ${foot.CAM.up} m up (\`${at(`${SRC}/foot.js`, /^export const CAM/)}\`). A field of view is not a size: listed, not judged.`);

  // ── the twenty generated stations: outside, planned in metres (stationPlans.js's PLAN_UNIT), their parts PART's ──
  const { PART } = await imp(`${PL}/stationKitSizes.js`);
  for (const model of Object.keys(PLANS)) {
    // (the plan run as buildStation runs it, for its bounds alone: its hull in metres, its massing in PLAN_UNITs)
    const hull = createHull({ detail: 1, texel: 1 / TILE, seed: model, dry: true });
    hull.metric = true;
    hull.lamps = [];
    hull.at([0, 0, 0], null, (q) => PLANS[model](q), PLAN_UNIT);
    const { bounds } = hull.done();
    const size = [0, 1, 2].map((i) => bounds.max[i] - bounds.min[i]);
    const mouth = planMouth(model);
    const fam = model.split('-')[1];
    const famFile = fam === 'sw' ? `${PL}/stationPlansWeathered.js` : fam === 'rm' ? `${PL}/stationPlansCurve.js` : `${PL}/stationPlans.js`;
    const st = model;
    const kit = `${PL}/stationKitSizes.js`;
    things.push({ station: st, thing: 'its body, longest side', is: 'station', size, where: at(famFile, new RegExp(`'${model}'|${model.split('-')[2]}`), () => famFile), how: `its plan's bounds in metres (lengthOf: ${f1(lengthOf(model))} m), drawn at MAP_METRE whatever its size` });
    openings.push({ station: st, what: 'its freighter’s mouth (PART.mouthFreighter)', width: 2 * mouth.r, height: PART.mouthFreighter.mouth[1], where: at(kit, /mouthFreighter: part/) });
    things.push({ station: st, thing: 'its hangar’s mouth, high', proposed: 'mouth', metres: PART.mouthFreighter.mouth[1], where: at(kit, /mouthFreighter: part/), how: 'PART.mouthFreighter.mouth, the stations’ table’s, metres' });
    things.push({ station: st, thing: 'the pitch of its window rows (PART.windowBand’s cell)', proposed: 'window', metres: PART.windowBand.cell[1], where: at(kit, /windowBand: part/), how: 'a band’s cells a storey high, metres' });
    things.push({ station: st, thing: 'a lamp on its approach boom (PART.navLight)', is: 'prop', metres: PART.navLight.box[0], where: at(kit, /navLight: part/), how: 'the running light’s box, metres' });
    things.push({ station: st, thing: 'a hull plate (the plating’s repeat ÷ its three courses)', is: 'furnishing', metres: TILE / 3, where: at(`${PL}/stationPlans.js`, /^export const TILE/), how: 'TILE metres a repeat, three courses of plates a repeat (docs/assets/space-hull.md); held at 468 m until the hull kit’s platings' });
  }
  notes.push(`**A generated station's unit:** a plan's massing is written in PLAN_UNIT, ${PLAN_UNIT} m (\`${at(`${PL}/stationPlans.js`, /^export const PLAN_UNIT/)}\`), the same for every plan and every size, and drawn at MAP_METRE whatever its size; its parts are true, each a named box in metres (\`${PL}/stationKitSizes.js\`'s PART), and never grow with it. Its plating still repeats every ${f1(TILE)} m: held for the hull kit's platings.`);

  // ── the generated stations' walked insides: every family, every skeleton a generated station can have ──
  const fams = ['own', 'rm', 'sw'];
  for (const family of fams) {
    for (const size of ['small', 'middle']) {
      const ext = {};
      for (let seed = 0; seed < 300; seed++) {
        const s = interiorOf({ seed, type: 'frontier', family, size });
        for (const r of s.rooms) {
          const e = (ext[r.kind] ??= { w: [Infinity, 0], d: [Infinity, 0], h: r.h, name: r.name });
          e.w = [Math.min(e.w[0], r.w), Math.max(e.w[1], r.w)];
          e.d = [Math.min(e.d[0], r.d), Math.max(e.d[1], r.d)];
        }
        for (const d of s.doors) ext[`door ${d.w} × ${d.h}`] = { door: d };
      }
      const st = `generated insides, ${family} ${size}`;
      for (const [k, e] of Object.entries(ext)) {
        if (e.door) {
          things.push({ station: st, thing: `door ${e.door.w} × ${e.door.h} m`, is: 'door', size: [e.door.w, e.door.h, 0.2], where: at(`${PL}/interior.js`, /^const DOOR/), how: 'interiorOf’s doors over 300 seeds' });
          continue;
        }
        things.push({ station: st, thing: `room: ${e.name ?? k}, largest`, is: 'room', size: [e.w[1], e.h, e.d[1]], where: at(`${PL}/interior.js`, /^const PLAN/), how: `interiorOf over 300 seeds: ${e.w[0]}–${e.w[1]} wide, ${e.d[0]}–${e.d[1]} deep` });
        things.push({ station: st, thing: `ceiling: ${e.name ?? k}`, proposed: 'ceiling', metres: e.h, where: at(`${PL}/interior.js`, /^const BIAS/), how: 'PLAN’s h × its family’s BIAS.h, rounded' });
      }
    }
  }
  notes.push(`**The big skeleton is never built:** \`sizeOfStation\` gives 'big' above size 36 (\`${at(`${PL}/interior.js`, /export function sizeOfStation/)}\`), and a generated station's size is ${STATION_SIZE[0]} to ${STATION_SIZE[1]} (it is drawn below ${STATION_SIZE[1]}); so no generated station has its observation deck.`);
  const ksrc = `${PL}/insideKit.js`;
  const K = 'generated insides, every family';
  things.push({ station: K, thing: 'a railing (1.1 m)', proposed: 'railing', metres: 1.1, where: at(ksrc, /h: 1\.1/), how: 'insideKit.js’s rail, a literal 1.1 m' });
  things.push({ station: K, thing: 'a doorway’s frame for a 2 m door (× OPENING)', is: 'door', size: [2 / kit.OPENING[0], 3 / kit.OPENING[1], 0.5], where: at(ksrc, /^export const OPENING/), how: 'the kit’s doorway is stretched to door ÷ OPENING' });
  openings.push({ station: K, what: 'the pad, a side (PAD)', diameter: kit.PAD, where: at(ksrc, /^export const PAD /) });
  things.push({ station: K, thing: 'a wall unit, high (BASE + UPPER)', is: 'storey', metres: kit.BASE + kit.UPPER, where: at(ksrc, /^export const BASE/), how: 'BASE + UPPER, metres' });

  // ── the Star Wars galaxy: nothing there is docked at or walked; its outposts are flown to (places.js) ──
  const { PLACE_KINDS } = await imp('src/components/galaxy/places.js');
  const drawSrc = readFileSync(join(root, 'src/components/galaxy/nodes/placesDraw.js'), 'utf8');
  const outpostSrc = drawSrc.slice(drawSrc.indexOf('  outpost('), drawSrc.indexOf('  nebula('));
  const ring = outpostSrc.match(/TorusGeometry\(([\d.]+), ([\d.]+)/);
  const spar = outpostSrc.match(/CylinderGeometry\([\d.]+, [\d.]+, ([\d.]+)/);
  const G = 'galaxy outpost';
  const gw = (re) => at('src/components/galaxy/nodes/placesDraw.js', re);
  things.push({ station: G, thing: 'its rings, across (the larger torus)', is: 'station', metres: metres(2 * (Number(ring[1]) + Number(ring[2]))), where: gw(/TorusGeometry\(4, /), how: 'placesDraw.js’s outpost(): a literal in the geometry, map units ÷ MAP_METRE (the galaxy is on the one metre: systems.js’s mapLength)' });
  things.push({ station: G, thing: 'its spar, long', is: 'station', metres: metres(Number(spar[1])), where: gw(/CylinderGeometry\(0\.28/), how: 'placesDraw.js’s outpost(), a literal' });
  things.push({ station: G, thing: 'its solid ball, across (PLACE_KINDS.outpost.r × 2)', is: 'station', metres: metres(2 * PLACE_KINDS.outpost.r), where: at('src/components/galaxy/places.js', /^ {2}outpost: /), how: 'places.js PLACE_KINDS, map units ÷ MAP_METRE' });
  notes.push(`**The Star Wars galaxy has no station a visitor docks at or walks in.** Its places are flown to and found (\`${at('src/components/galaxy/places.js', /^export const PLACE_KINDS/)}\`); the dry docks of Fondor are a Battlefront level's backdrop (\`SPACE_LEVELS\`); a Star Destroyer's hangar run is the capital ships'. Its outpost, “a platform the size of a small station”, is measured above. \`places.js\`'s sizes are written to an older ruler (“a Star Destroyer's 1,600 m being 16”, \`${at('src/components/galaxy/places.js', /1,600 m being 16/)}\`: 100 m a unit), but the galaxy now draws on the one metre, where a Star Destroyer is ${f1(1600 * MAP_METRE)} units (\`systems.js\`'s \`mapLength\`): every place sized on that comment is drawn ${f1(100 * MAP_METRE)} times smaller than it meant (its “frigate's hull is 3 or 4 long”, meant as 300 to 400 m, is ${f0(metres(3))} to ${f0(metres(4))} m on the one metre).`);

  // ── ships against every mouth and pad ──
  const flyable = await shipsOf(root, HULLS, at);
  const pairs = against(flyable.filter((s) => s.id !== 'destroyer'), openings);
  const shipLines = flyable.map((s) => `- **${s.id}**: ${f1(s.box.length)} × ${f1(s.box.width)} × ${f1(s.box.height)} m (its row of HULLS; width and height from \`public${s.file}\` at that length)`);
  shipLines.push(`- The Star Destroyer docks at none of them, by design: the dock refuses a hull longer than its largest pad takes (\`${at(`${PL}/dockScene.js`, /refuses/)}\`), and the map sends a shuttle (\`bayOf\`, \`${at('src/data/hulls.js', /^export const bayOf/)}\`). Its row is left out of the table.`);
  const ships = { list: flyable, rows: pairs, md: `${shipLines.join('\n')}\n\n${shipsMd(pairs)}`, text: `${shipLines.join('\n')}\n${pairs.filter((p) => !p.goes).length} of ${pairs.length} ship-and-opening pairs do not go` };

  return { things, ships, notes, branch };
}

// the flyable ships (scale.js's SHIP_SIZE keys), each its row of HULLS long, its width and height its model's
async function shipsOf(root, HULLS, at) {
  const FILES = { xwing: '/models/galaxy/hero/xwing.glb', falcon: '/models/universe/arrivals/falcon-sm.glb', rv: '/models/universe/rv-wings.glb', cruiser: '/games/meshy/cruiser.glb' };
  const out = [];
  for (const [id, file] of Object.entries(FILES)) {
    const b = boundsOf(readGltf(join(root, 'public', file)));
    out.push({ id, file, box: trueBox(b.size, HULLS[id].metres), where: at('src/data/hulls.js', new RegExp(`^  ${id}: row`)) });
  }
  // the Star Destroyer's model box is stated in shipModelsCore.js (its README's): 1,600 long, 970 across, 141 + 347 high
  out.push({ id: 'destroyer', file: ' (shipModelsCore.js’s stated box)', box: { length: HULLS.destroyer.metres, width: 970, height: 141 + 347 }, where: at('src/components/universe/shipModelsCore.js', /1,600 long/) });
  return out;
}

function hullBox(solid) {
  const lo = (k) => Math.min(...solid.map((b) => b[k]));
  const hi = (k) => Math.max(...solid.map((b) => b[k]));
  return { x: hi('x1') - lo('x0'), y: hi('y1') - lo('y0'), z: hi('z1') - lo('z0') };
}

function makeLineOf(root) {
  const cache = new Map();
  return (file, re, orElse) => {
    if (!cache.has(file)) cache.set(file, readFileSync(join(root, file), 'utf8').split('\n'));
    const i = cache.get(file).findIndex((l) => re.test(l));
    if (i < 0) return orElse ? orElse() : file;
    return `${file}:${i + 1}`;
  };
}

const f0 = (n) => Math.round(n).toLocaleString('en-GB');
const f1 = (n) => n.toFixed(1);
