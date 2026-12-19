// The green portal is Rick's alone (the owner, 2026-12-14): only Rick and
// what is his (his gun, his cruiser, the Citadel's Ricks) make one. This holds
// the list of files that draw it, each with whose portal it draws, so a new
// caller is a choice somebody made and wrote down here, not a habit: a
// traveller who is not Rick gets a way of their own (the Curve's traffic
// folds in, src/components/curve/foldDraw.js).
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CARRY } from '../arms/carry';


const SRC = fileURLToPath(new URL('../../', import.meta.url));
// (the one portal, lib/three/portal/: its faces and tunnels on either renderer, wherever they are drawn)
const DRAWS = /from '[^']*\/(rickPortal|rickPortalMaterial|rickPortalFaceNodes|portalFx|portalFxNodes|PortalSwirl|PortalJump|portal\/(?:face|faceNodes|tunnel|tunnelNodes))'|import\('[^']*\/PortalJump'\)/;

// whose portal each file draws
const OWNERS = {
  'App.jsx': 'the crews’ jumps: PortalJump is the cruiser’s (jumps/styles.js says which crew)',
  'components/ThemeTransition.jsx': 'the change to a Rick and Morty theme (Rick’s, and his family’s)',
  'components/ambience/scenes/rickmorty.js': 'the Rick and Morty theme’s backdrop',
  'components/cockpit/vehicles/cruiserFlume.js': 'the cruiser’s cockpit: its portal fluid',
  'components/cockpit/vehicles/cruiserNodesFlume.js': 'the same, on WebGPU',
  'components/cockpit/vehicles/cruiserNodesParts.js': 'the cruiser’s cockpit: Rick’s gun on its dash',
  'components/curve/fleet.js': 'the Council of Ricks’ saucers alone (traffic.js’s wayOf)',
  'components/curve/portalDraw.js': 'Rick’s gun and his portal home, in the Curve',
  'components/curve/portalTunnel.js': 'the tunnel behind his portal home',
  'components/expanse/flight/walkerArms.js': 'Rick’s gun on a flown planet, fired by Rick alone (lib/arms/carry.js: only his weapon is the portal; Morty’s laser makes none)', // planet flight
  'components/galaxy/surface/looks/nodes.js': 'the kills of Rick’s guns on the ground (portalFx)',
  'components/hyperspace3d/crossingRift.js': 'the Curve Rift’s crossing, Rick’s portal',
  'components/interests/cards.jsx': 'the Rick and Morty card: his gun, fired',
  'components/jumps/PortalJump.jsx': 'the cruiser’s jump across the map',
  'components/jumps/styles.js': 'the crews’ jumps: the portal is the cruiser’s',
  'components/rickmorty/CruiserFlight.jsx': 'the cruiser on the Classic page',
  'components/rickmorty/PortalHero.jsx': 'the Classic page’s portal',
  'components/rickmorty/PortalSwirl.jsx': 'the portal as a page draws it (the theme’s change, the card)',
  'components/rickmorty/citadel/concourse.js': 'the Citadel of Ricks’ own portals',
  'components/rickmorty/portal/Portal3D.js': 'Portal panic: Rick’s gun',
  'components/rickmorty/world/fx.js': 'C-137: the garage portal and the gun’s',
  'components/universe/citadelSiege.js': 'the Citadel’s own rebuild portal',
  'components/universe/crash.js': 'the cruiser back after a crash (the others come out of hyperspace)',
  'components/universe/crashNodes.js': 'the same, on WebGPU',
  'components/universe/deepspaceShaders.js': 'the Council of Ricks’ portals (setpieces.js)',
  'components/universe/footScene.js': 'the kills of Rick’s guns on foot (portalFx)',
  'components/universe/gunPortalFx.js': 'Rick’s gun fired from the cruiser (scene.js lets no other ship fire it)',
  'components/universe/landings/rickmorty.js': 'the portal standing open on the Smiths’ lawn, at the Rick and Morty planet’s landing',
  'components/universe/planets.js': 'the portal on the cruiser’s orbit round the Rick and Morty planet',
  'components/universe/sectorPortals.js': 'the Curve Rift and Rick’s portal home',
  'components/universe/setpieces.js': 'the Council of Ricks arriving',
  'components/universe/setpiecesNodes.js': 'the same, on WebGPU',
  'lib/three/portalFx.js': 'the portal’s own drawing',
  'lib/three/portalFxNodes.js': 'the portal’s own drawing, on WebGPU',
  'lib/three/swirl.js': 'the portal’s own drawing',
  'lib/three/rickPortalMaterial.js': 'the portal’s own drawing',
};

function files(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) files(path, out);
    else if (/\.(js|jsx)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(path);
  }
  return out;
}

describe('the green portal is Rick’s alone', () => {
  const drawing = files(SRC)
    .filter((f) => DRAWS.test(readFileSync(f, 'utf8')))
    .map((f) => relative(SRC, f).replaceAll('\\', '/'))
    .sort();

  it('is drawn only by the files that draw one of his', () => {
    expect(drawing.filter((f) => !OWNERS[f])).toEqual([]);
  });

  it('keeps no name on the list that draws none any more', () => {
    expect(Object.keys(OWNERS).filter((f) => !drawing.includes(f))).toEqual([]);
  });

  it('lets no ship but the cruiser fire the gun on the map, and only Rick fire it on foot', () => {
    expect(readFileSync(join(SRC, 'components/universe/scene.js'), 'utf8')).toMatch(/state\.core\?\.signature !== 'cruiser'/);
    // (every character carries their own weapon, lib/arms/carry.js; the portal gun is Rick's alone, and only it opens one)
    expect(Object.entries(CARRY).filter(([, r]) => r.weapon === 'portal').map(([id]) => id)).toEqual(['rick']);
    expect(readFileSync(join(SRC, 'components/expanse/flight/walkerArms.js'), 'utf8')).toMatch(/portal: kind === 'portal'/); // planet flight
  });

  it('opens Rick’s portal in the Curve for his cruiser alone: any other ship goes by its own drive', () => {
    const scene = readFileSync(join(SRC, 'components/curve/scene.js'), 'utf8');
    expect(scene).toMatch(/const GUN = KIND === RICKS;/);
    // (J and U: a ship not Rick's leaves before a portal is opened, by its own drive)
    const jump = scene.slice(scene.indexOf('    jump(id) {'), scene.indexOf('    land() {'));
    expect(jump.match(/if \(!GUN\) return byDrive\([^)]*\);/g)).toHaveLength(2);
    expect(jump.indexOf("if (!GUN) return byDrive(p.id);")).toBeLessThan(jump.indexOf('openPortal(state.ship, p.id'));
    expect(jump.indexOf("if (!GUN) return byDrive('home');")).toBeLessThan(jump.indexOf("openPortal(state.ship, 'home'"));
    // (and the page plays that ship's own jump, not Rick's portal ride)
    const page = readFileSync(join(SRC, 'pages/Curve.jsx'), 'utf8');
    expect(page).toMatch(/e\.type === 'drive' && e\.home && !homeTrip\.current/);
    expect(page).toMatch(/jumpOut\(\{ style: crew\?\.jump, to: e\.home/);
    expect(page).toMatch(/jumpEvent\(crew\?\.jump, \{ onPeak: e\.arrive \}\)/);
  });
});
