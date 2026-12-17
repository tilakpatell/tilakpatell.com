// Every screen a visitor meets at a station, in every state it can be in, shot and counted by one script: the space
// stations lane’s UX audit (the owner, 17 December 2026: “the UX for space stations suck”; the evidence:
// docs/superpowers/evidence/space-stations/README.md). Each surface opens its station through the hooks and helpers
// the stations’ own checks use and walks a fixed, named list of states (scripts/lib/stations-ux/plan.mjs). Each state
// is shot twice with no frame drawn between: as a visitor sees it, and as a plate with the interface hidden, for a
// design to be laid over; each picture is counted, and what the page said is written beside it, word for word.
//
// It changes nothing in the site and re-implements no journey. A state that cannot be reached here, or does not
// exist on main, is written as absent with its reason; nothing is staged to look like a state it is not.
//
// Here, against a dev server already up (software GL shows layout, flow, words and counts; never looks or frame times):
//   npx vite --port 5173 --host 127.0.0.1
//   node scripts/stations-ux-shots.mjs [--surfaces home-approach,home-inside,dock-approach,dock-inside,galaxy-port,menus,refused,phones]
//     [--stations home,experience,projects,resume,contact,terminal] [--sizes 1920x1080,1366x768,1180x820t,820x1180t]
//     [--quality low] [--out lab/stations-ux-shots] [--tag before] [--port 5173] [--serve] [--patience 1]
//   node scripts/stations-ux-shots.mjs --plan    (the surfaces and their states, and what is known absent; nothing opened)
//
// On the owner’s desktop (its RTX 5090; the lane’s manager starts it, scripts/desktop/README.md; the runner serves the
// dev server on 5173 and sets OUT):
//   node scripts/desktop/proof.mjs script --ref claude/stations-ux-shots --script stations-ux-shots --args "--quality ultra --sizes 3840x2160,1920x1080"
//   node scripts/desktop/proof.mjs script --ref claude/stations-ux-shots --script stations-ux-shots --args "--quality low --sizes 3840x2160,1920x1080"
//
// Exit 1 only if a surface failed to open or a run threw; an absent state is not a failure.
import { SURFACES, absentAtStart, parseArgs } from './lib/stations-ux/plan.mjs';

const argv = process.argv.slice(2);
if (argv.includes('--plan')) {
  for (const s of SURFACES) {
    console.log(`\n${s.id}: ${s.what} (hands: ${s.hands.join(', ')})`);
    for (const t of s.states) console.log(`  ${t.id}${t.each ? ` (each ${t.each})` : ''}: ${t.what}`);
  }
  console.log('\nknown absent:');
  for (const a of absentAtStart()) console.log(`  ${a.surface} ${a.state}: ${a.why}`);
  process.exit(0);
}
const opts = parseArgs(argv, process.env);
// (the drivers, a module a surface under scripts/lib/stations-ux/surfaces/, come as each surface is shot)
console.log(`stations-ux-shots: ${opts.surfaces.join(', ')} at ${opts.sizes.join(', ')}, ${opts.quality.join(', ')}: the surfaces’ drivers are not written yet; --plan lists what each will shoot`);
process.exit(0);
