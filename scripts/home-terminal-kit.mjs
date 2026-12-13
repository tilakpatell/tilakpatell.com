// The Terminal station’s own pieces (the core chamber, the hot aisles, the
// cooling plant), cut from Quaternius’s Modular Sci-Fi MegaKit (CC0;
// docs/assets/quaternius.md) by scripts/inside-megakit.mjs’s builder, in the
// universe’s own colours, so they share the look of the walls they stand
// against: one GLB, a node a piece, each turned as home/terminalScene.js
// places it (partsOf: its foot’s middle at the origin).
//
//   fan, blade   a cooling fan’s housing and its propeller (the scene turns the blade)
//   vent, grille a floor vent, and a wide grille for a wall
//   pipes        a column of pipes, 5 m
//   pipeRun      a run of pipes on its holders, 4 m, along x
//   column       a round column, 5 m; hollow: a hollow one, 5 m (the core’s cage)
//   truss        a metal truss, 4 m along z, lying flat (a cable tray, a bridge’s beam)
//   arch         a truss’s quarter curve, 4.5 m
//   disc         a round platform, 6 m across
//   glass        a floor tile with a window in it, 4 m (the bridge’s deck)
//   rail, bend   a rail, 4 m along x, and a quarter of a round one, 4 m radius
//   cable, coil  cables on the floor: a long run and a short tangle
//   hang         cables hanging from a wall’s top, 4 m
//   barrel       a coolant drum
//   access       an access point (a wall’s socket)
//   desk         the kit’s standing computer
//   lamp         a floor lamp; strip: a ceiling strip
//
//   node scripts/home-terminal-kit.mjs [--from <the kit’s glTF folder>] [--dry]
//
// Two cuts into public/models/universe/home/terminal/: kit.glb with the
// sheets at 1,024 (mid and up: the pieces are small, and the station’s own kit
// already holds the same sheets at 2,048 for its walls, so a third of the
// bytes buys what the eye can see), kitlo.glb at 512 for low. The kit is
// fetched as scripts/inside-megakit.mjs says, its maps linked beside its
// models.
import { existsSync } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildKit } from './inside-megakit.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FROM = join(ROOT, 'lab/assets/scifi-megakit/Modular SciFi MegaKit[Standard]/glTF');
const OUT = join(ROOT, 'public/models/universe/home/terminal');
const QUARTER = Math.PI / 2;
export const CUTS = Object.freeze({ '': 1024, lo: 512 });

export const PIECES = Object.freeze({
  fan: [{ model: 'Prop_Fan_Small' }],
  blade: [{ model: 'Prop_Fan_Small_Propeller' }],
  vent: [{ model: 'Prop_Vent_Big' }],
  grille: [{ model: 'Prop_Vent_Wide' }],
  pipes: [{ model: 'Column_Pipes' }],
  pipeRun: [{ model: 'Prop_PipeHolder' }],
  column: [{ model: 'Column_Round' }],
  hollow: [{ model: 'Column_Hollow' }],
  truss: [{ model: 'Column_MetalSupport' }],
  arch: [{ model: 'Column_MetalSupport_Curve' }],
  disc: [{ model: 'Platform_Round1' }],
  glass: [{ model: 'Platform_Window_Wide' }],
  rail: [{ model: 'Prop_Rail_4', turn: -QUARTER }],
  bend: [{ model: 'Prop_Rail_Round_Big' }],
  cable: [{ model: 'Prop_Cable_3' }],
  coil: [{ model: 'Prop_Cable_1' }],
  hang: [{ model: 'TopCables_Straight_Hanging', turn: -QUARTER }],
  barrel: [{ model: 'Prop_Barrel_Large' }],
  access: [{ model: 'Prop_AccessPoint' }],
  desk: [{ model: 'Prop_Computer' }],
  lamp: [{ model: 'Prop_Light_Floor' }],
  strip: [{ model: 'Prop_Light_Wide' }],
});

async function main() {
  const args = process.argv.slice(2);
  const from = args.includes('--from') ? args[args.indexOf('--from') + 1] : FROM;
  if (!existsSync(from)) throw new Error(`the kit isn't at ${from}: fetch it (docs/assets/quaternius.md)`);
  await mkdir(OUT, { recursive: true });
  for (const [cut, size] of Object.entries(CUTS)) {
    const { doc, io } = await buildKit({ from, family: 'own', size, pieces: PIECES, name: `terminal/kit${cut}` });
    if (args.includes('--dry')) continue;
    const file = join(OUT, `kit${cut}.glb`);
    await io.write(file, doc);
    console.log(`${file}: ${((await stat(file)).size / 1048576).toFixed(2)} MiB`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
