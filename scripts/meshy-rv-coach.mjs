// The RV's coach's fittings (src/components/universe/aboard/rooms/rv.js), made with Meshy (meshy.ai, the site
// owner's account) in place of the shapes built in code. The owner, 2026-12-16, by the orchestrator: "no polygons and
// low models and handmade bullshit everything has to be proper meshy and sketchfab highest quality textures and
// models for AAA. We are not doing cartoon stuff."
//
// A 1987 27 ft Class A coach's own kind of fitting, at its measured sizes (docs/research/2026-12-16-real-ship-
// interiors.md: inside 2.30 × 1.98 m; wood-grain cabinets with rounded corners and recessed hardware, velvet-like
// upholstery, almond appliances, vinyl and carpet). The look is the coach's own: the prompts name no show or film.
// Each is drawn from words, a concept image then a textured model, by scripts/meshy-galaxy-buildings.mjs in its
// format (that script's header has the fields), with 4k textures squeezed to 2,048 (`tex`), into
// public/models/universe/aboard/rv-<piece>.glb, and a light cut beside it (rv-<piece>lo.glb, 1,024 maps, three-fifths
// the triangles) from the same tasks, so nothing is paid twice.
//
//   MESHY_TASKS=scripts/meshy-rv-coach-tasks.json MESHY_VIA_PROXY=1 node scripts/meshy-galaxy-buildings.mjs <step> <name …>
//
// RV_PIECES → { [name]: piece }, the names as the scripts know them (rv-<piece>)

const LOOK = 'Photorealistic highly detailed 3D game asset, AAA quality, real-world proportions: the interior fittings of a 1980s American motorhome, warm medium-brown wood-grain laminate cabinetry with rounded corners and recessed brass-tone pulls, rust and tan velour upholstery with piping and tufted seams, almond enamel appliances, chrome and brushed steel trim, gently used, believable physically based materials, no cartoon styling.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no floor, nothing else.';

// piece → [the words, `metres` along its widest side ('w') or height ('h'), triangles]
const PIECES = {
  galley: ['A motorhome galley unit: a long low base cabinet run with four cabinet doors and two drawers, a laminate countertop with a stainless steel sink and mixer tap, a built-in two-burner gas hob with knobs, a backsplash.', 1.6, 'w', 40000],
  dinette: ['A motorhome dinette booth: two facing upholstered bench seats with high padded backs on wooden bases, and a rectangular wood-grain table between them on a single chrome pedestal leg.', 1.7, 'w', 40000],
  sofa: ['A motorhome sofa: a low three-seat upholstered couch with a wooden base and storage drawer, loose back cushions, rounded arms, piped seams.', 1.3, 'w', 30000],
  bed: ['A motorhome rear bedroom bed: a short double mattress on a wooden platform base with a drawer, made up with a patterned quilted bedspread folded back, two pillows, a padded headboard.', 1.9, 'w', 40000],
  fridge: ['A tall narrow almond-coloured 1980s motorhome refrigerator with two doors, recessed handles and a vent grille, built into a wood-grain cabinet surround.', 1.82, 'h', 15000],
  vanity: ['A compact motorhome bathroom vanity: a small wood-grain cabinet with a moulded almond basin and chrome tap, a mirror cabinet above it, a towel ring.', 1.0, 'w', 20000],
  overhead: ['A run of motorhome overhead wall cabinets: three wood-grain cabinet doors with rounded corners and recessed pulls in one long unit with a flat back, meant to hang high on a wall.', 1.6, 'w', 20000],
};

export const BUILDINGS = {};
export const RV_PIECES = {};
for (const [piece, [prompt, metres, along, tris]] of Object.entries(PIECES)) {
  const name = `rv-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot: OBJECT, metres, along, tris, tex: 2048, texture: '4k', split: true, lod: false, out: `models/universe/aboard/rv-${piece}.glb` };
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * 0.6), tex: 1024, out: `models/universe/aboard/rv-${piece}lo.glb` };
  RV_PIECES[name] = piece;
}
