import { UNIVERSES } from '../universe/universes';
import { classicPathFor, homeView, readStart, universePathFor } from '../../lib/view';
import { WORDS } from '../../lib/words';

// The hidden worlds, one per fandom, each a page of its own (the universes
// on the map that have one, and the pages inside them: Star Wars has the
// galaxy, and the Death Star in it), in map order.
export const WORLDS = UNIVERSES.filter((u) => u.world).flatMap((u) => [{ to: u.to, label: u.world, from: u.label }, ...(u.pages ?? []).map((p) => ({ to: p.to, label: p.world, from: u.label }))]);

// What each world downloads when it opens (models, textures, skies,
// sound), in MB, measured on a phone-sized screen and rounded up: a phone
// asks before loading the heavy ones (WorldGate, lib/device's worldCheck).
// A world on the world runtime (src/runtime) says the same in its module's
// `mb` (its test checks they agree).
// Include the largest playable Falcon in the flight estimates below. High
// adds 10 MB over the previous 5.5 MB hull on the map, 13 MB over the
// Galaxy’s 2 MB one, and 9.5 MB over the 5.5 MB one Hogwarts’ landing drew.
// A pack lists both sizes and an install takes its level’s alone
// (lib/packLevels.js): Mid and Low fetch the 2.5 MB cut and the far copy.
// The optional inspector fetches its own rooms only when opened.
export const WORLD_MB = {
  '/universe': 43, // not a world (nothing gates it), but the map's own download and the most a home station adds as you dock, for lib/device's worldCheck on a tablet or a computer (a phone never opens the map: Classic only): measured whole by scripts/home-inside-check.mjs's `bytes` at mid on a 1280 × 800 screen, 2026-12-14 (lane Z; docs/superpowers/evidence/home-six-together/README.md), the map's own 11.93 MB before the press and Contact's visit 20.42 MB after it, the largest of the six (the inside kit, the clips and the lead's figure in it as well as its own), rounded up. It was 21: the map's own at a phone's size, 5.7 MB (2026-10-21, lane C2), and Contact's own files summed at mid (2026-12-13)
  '/caribbean': 16, // Dead Man's Tide's ships and sea creatures
  '/invincible': 1, // drawn in code: the page, its sky on a 2D canvas and the lettering's font, well under an MB (the 3D city it was, 17 MB, went on 2026-12-07)
  '/hogwarts': 49, // its entry cutscene's films as a visit plays them at 1080p, 4.2 MB (the first clip, a branch, the hold and an outro: public/films/cutscenes/hogwarts/, 2026-12-11), and the install's pack as built: Lane D's 21.2 MB (the Middle-earth figures standing in for the castle's people until Lane B's land, 8.6; the physics' wasm the broom and the knockables bring, 6.4; the page) and the grounds' (the castle's three scans and the ground's four, 2.9, the weather's sheets; the MegaKit's grounds files were already in it); Lane G measures it from a walk; and the models as a visit on high fetches them (the grounds' hut, Willow, greenhouses, stones, boathouse, boats, station, Express and towers, 10.2, each when first come near; the Great Hall's, 1.6); the `hq` cuts are ultra's alone
  '/cybertron': 46, // measured (scripts/cybertron-cost.mjs, 2026-12-06): 16.6 MB by the first frame in Iacon on a computer with a graphics chip (11.4 MB the world's models, the rest the page under it), 28.1 MB once all four areas have been seen, Rapier's 1.7 MB for the loose crates in it; a tablet or a weaker computer takes the lighter cuts, 9.2 MB and 17.7 MB. On High and Ultra each area's light is its 2,048 sky (public/games/hdri/*-hq.hdr, 2026-12-14): 6.1 MB more by Iacon's first frame (22.7), 17.6 MB more once all four are seen (45.7); Mid and Low are as they were
  '/avengers': 5, // the Doomsday page: its masthead two Earths in 3D (components/avengers/incursion/) on the Earth world's maps, the stars and the universe map's asteroid: 4.5 MB on High (the 8K day map, the 4K clouds, relief and seas, the 4K sky, the 0.2 MB rock), 1.5 MB on Mid and Low with the -sm maps (measured from the files, 2026-12-13; it was 1, drawn in code on a 2D canvas); the archive's clips and photos come as they are opened
  '/avengers/citadel': 45, // the Citadel at the End of Time's first stretch (lane M4): its 22 Meshy models' top cuts, 43 MB, which High and Ultra load (the owner's word, docs/decisions/2026-12-13-the-citadel-loads-its-top-cuts-on-high.md; Mid's plain cuts are 21, Low's light ones 5), Spider-Man and his clips, 1.6, and the galaxy's rock scan, 0.6 (measured from the files, 2026-12-13); the sky and the asteroid are made in code. The study's, the clock's and the ruin's models come with their lanes (M5, M6), fetched as they are reached
  '/avengers/compound': 18, // (13 until 2026-12-14, when High and Ultra took the airfield sky's 2,048 light, public/hq/sky/airfield/env-hq.hdr, 4.7 MB more than its 512) the walkable compound's sky, scanned ground and trees, Spider-Man and the people from Sketchfab (each building's game more as you go in); and Rapier (1.7 MB) for the lawn's props, on a computer that loads it (never a phone)
  // Both worlds use the 15.5 MiB cruiser (3.9 MiB on low and mid) and 2 MiB of exhaust geometry.
  // C-137 includes the Smiths' street, the rooms, the Citadel, the cast and
  // up to 3.8 MB of scenery. Mortytown adds about 11 MB on the lift ride down.
  '/c-137': 42,
  '/curve': 24, // the crewed cruiser, the ten worlds' maps, the Citadel and the Gazorpians' ship
  '/albuquerque': 24, // the town's buildings, cars, the RV and the cast, and Metherria's cast and lab; and Rapier (1.7 MB) for the street's props, on a computer that loads it (never a phone); on High and Ultra the kit's trees (1.4 MB) and the desert's scan (0.66 MB)
  '/scranton': 5, // the office cast and set (the walkable office and the one from above share them)
  '/galaxy': 37, // (35 until the shared hull plates added up to 1.84 MB at Mid on the first ships that need them, docs/assets/fleet-panels.md. 34 until the remade interceptor the same day: an arrival at mid gains its 931 KB lower level and 178 KB far mesh; 32 until 2026-12-14's Imperial fleet: an arrival at mid is 5.36 MB where it was 3.76, the Star Destroyer the site's own mesh with 1,024 maps, public/models/imperial/star-destroyer.lo.glb, galaxy/models.test.js's sum; 17 until the 2017 cast, phase 2: Hoth's models at a phone's level went from 18.1 to 19.3 MB with its troopers', pilots', droids' and tauntauns' light cuts and their packs, galaxy-check's measure; 10 until the 2017 heroes: a world with Luke and Vader adds their light cuts and the game's clip packs, 7 MB at mid, measured on Hoth when the light cuts carried 1024 maps; at 512 they are 0.6 and 0.7 MB, so the true figure is lower and 17 holds; at high their plain files, 1.9 and 2.4 MB) drawn in code (its planets, most of its ships), but for the big ships, the Death Star and its trench, Slave I and the Falcon; and down on a world, its models (its people, walkers, landmarks: a few MB a world); and Rapier (1.7 MB) for the loose crates by a site's stacks, on a computer that loads it (never a phone)
  '/deathstar': 5, // drawn in code, but for the X-wing (a third of an MB) and the trench run's TIEs, Cristianolop's TIE fighter and Mimmus's TIE Advanced (public/models/imperial/: 7.7 MB of masters on a desktop; at low and mid their lower levels, 1.8 and 2.0 MB, and far meshes, 0.4 MB: 2 until 2026-12-14, when the first fighters were 0.1 MB there)
  // planet flight: begin (scripts/flight-island.mjs removes this block)
  // the ground is made in a worker from the planet's seed and wears the galaxy's scans (a few at a planet, under 2 MB); Coruscant adds its film-made Senate, Temple and tower (2.2 MB);
  // the POIs' buildings and the kit clutter round where it starts add the heaviest planet's 16.8 MB at mid (Naboo, its AAT, MTT, N-1 and droidekas
  // the game's own, natively, at their light cut since lane V; Middle-earth 11.2, Geonosis 10.8, Mustafar 7.8, Yavin 7.5, Lothal 7.4, Tatooine 5.9,
  // the rest 5.2 or less, an Expanse planet 1.5 at most: expanse/flight/landmarkFiles.test.js); and its wonders' models, 2.4 MB if a planet had all five (expanse/flight/wonderModels.js)
  // The 4K strata pair adds at most 11.93 MB for close rocks and landmarks on High and Ultra.
  // Planets already using it on the ground share those files. Mid and touch draw the same pair at 1024 (1.11 to 1.31 MB),
  // in place of the galaxy's scan it wore, and Low at 512 (0.27 to 0.31 MB): scripts/astra-ground-copies.mjs.
  '/fly': 24,
  // planet flight: end
  '/deathstar/inside': 6, // aboard the station: the first room's kit and textures at phone size, and the cast it starts with (people, guns, the borrowed clips) (3.8 MB measured 2026-10-21 at a phone's mid, lane C3, the cast on the game's bodies: 2.7 before; a Rebel's story start, the Falcon's crew on the heroes' light cuts, fetches 16.7 MB of models where it was 5.4, past this row's first room)
  '/middle-earth/road': 27, // the Road ridden end to end on high, every file once: 26.1 MB, the boot 7.1 (lab/road/measure-ride.mjs, 2026-10-25)
  '/middle-earth': 1, // the Red Book is drawn in code; Gandalf through its window is the cast’s model and its three clips, 0.52 MB, fetched the first time the window is looked through (the map hub’s two places are under a tenth of an MB)
  '/music': 7, // the music planet's courtyard: its instruments, chhatri, lamps and gaddi (Meshy models) and sandstone; its skies, dressing, jal tarang and codex are drawn in code
  '/dot-matrix': 1, // drawn in code
  '/dot-matrix/64': 19, // the castle's and Bob-omb Ridge's texture sets at phone size, two skies, and Mario, the cast and the props (fan-made Sketchfab models, 2 MB): 7 MB; on High and Ultra the two skies' 2,048 light (public/hq/sky/{noon,hall}/env-hq.hdr, 2026-12-14) adds 11.2 MB
  '/earth': 6, // Globe, sky and plane on disk, 2026-12-14. Ultra's 8K day, night and sky and 4K clouds, water and relief total 5.72 MB with the plane. High takes 4.56 MB and the small set 1.69 MB.
  '/dot-matrix/minecraft': 2, // drawn in code from the pack's tiles: the block strip, the skins and the sky's and HUD's sprites (under a tenth of an MB today)
  '/battlefront': 0, // bf2-web's engine: its own page and build, from the private bucket (cloudflare/play.js), not the site's files
};

// The worlds that need a real GPU (lib/fit's starWarsFit): the Star Wars
// worlds, drawn from the 2017 game's own levels, cast and ships, the
// heaviest assets on the site (the owner's word, 2026-10-13). A device
// without one is shown WorldGate's card instead. The trench run, /deathstar,
// is drawn in code (a third of an MB) and plays anywhere.
export const NEEDS_GPU = ['/galaxy', '/battlefront', '/deathstar/inside'];
export const needsGpu = (pathname) => NEEDS_GPU.some((to) => pathname === to || pathname.startsWith(`${to}/`));

// The world a path is in: '/middle-earth/moria' is Middle-earth. Some
// worlds sit inside another's address ('/dot-matrix/64' inside
// '/dot-matrix'), so the longest match wins: each gets its own download size
// and its own phone gate, not its parent's.
export const worldAt = (pathname) =>
  WORLDS.filter((w) => pathname === w.to || pathname.startsWith(`${w.to}/`)).reduce((best, w) => (best && best.to.length >= w.to.length ? best : w), null);

// Where the visitor flies or walks in 3D with the instruments at the
// screen's foot: every world, and the universe map (the front door and
// /universe/…), flown as the galaxy is. What the shell says over one (its
// toast, the graphics note) goes in one place on all of them.
export const flownAt = (pathname) => Boolean(worldAt(pathname)) || pathname === '/' || pathname === '/universe' || pathname.startsWith('/universe/');

// The way out of a world, to the view the visitor kept (lib/view's homeView;
// a world is in neither): "Universe map", back to this world's place on the
// map, or "Classic site", to the pages, for one who reads the site as pages. For a
// world's HUD Menu (runtime/hud's Menu takes it as it is).
export const wayOut = (pathname, start = readStart()) =>
  homeView(start) === 'classic' ? { label: WORDS.classicSite, to: classicPathFor(pathname) } : { label: WORDS.universeMap, to: universePathFor(pathname) };
