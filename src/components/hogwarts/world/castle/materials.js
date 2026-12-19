// The castle’s materials, one a kind so the whole castle near is a draw
// each: two stones (`ashlar`, the walls’ dressed blocks; `rubble`, the
// rough stacked stone of the plinths, the viaduct’s piers, the crag’s
// retaining walls and the Owlery), `slate` for the roofs and the cones,
// `lead` for the flats, the finials and the clock’s face rim, `glass` that
// glows warm at night, `timber` for the bridge and the doors, `iron` for the
// glasshouses’ frames and the clock’s hands, and `pane`, their glass.
//
// Each is the house’s Lambert (houseNodes, through `house`) with the part’s
// tone in its vertex colours (mesh.js); on mid and up the slate, the lead,
// the iron, the glass and the stones are physically based (the house’s
// `standard`: three’s standard material, its diffuse the same Lambert), each with
// a roughness and a metalness of its own, so each answers the sun and the
// moon as itself: glass a hard glint in a quarry and the sky at a glance,
// iron a tight one its rust puts out, lead a soft metal’s, slate a broad
// dull one off the scan’s own roughness, stone a matte one that rain turns
// to a film; and each gives back the sky by its roughness (`skyShine`: the
// sky along the mirrored ray, weighed by the split-sum’s fit, no picture
// fetched), so a wet roof holds the evening and a lead flat is not black in
// the shade. The timber stays matte. Low is all Lambert, as before. The stones and the slate wear
// a photo scan (public/cc0/galaxy/: ashlar, rubble, slate, Poly Haven, CC0):
// the stones triplanar in the world (coreNodes’ wear), the slate along the
// roof’s own metres so its courses run level round a cone. Every stone is
// weathered in the shader: a damp darkening at its foot, rain streaks down
// it, broad patches of grime; snow settles on what faces up (`snow`), rain
// darkens it (`wet`). The scans load in the background over stand-ins the
// shader was built with, so nothing is compiled twice. On low: no scans.
//
// Moss in the joints at a wall’s foot and on its ledges. The glass is leaded
// in diamond quarries, one window in four stained. The lanterns at the doors
// one goes in at and at the gates (plan.js’s LAMPS, POOLS below) throw a pool
// of light on the stone and the leaves round them after dusk, in the shader,
// not as a light. Timber, iron and lead have a relief worked out in the shader.
//
// The windows (glass) light by `night` (rules/clock.js’s windowsAt): each
// pane’s threshold (mesh.js’s aLit) says when, so they come on one at a
// time at dusk, warm, a candle’s colour, each a little different, a slow
// flicker in them. Their light is set against the eye (`eye`, the hour’s
// exposure: rules/clock.js’s light): the night opens the eye by four fifths,
// and a pane at a fixed strength was blown to one flat cream with no colour
// and no lead in it; divided by the eye it stays a candle’s amber, brighter
// low in the room than at the arch’s head, and the chain’s bloom (module.js)
// gives it its halo. A pane under a couple of pixels is tapered, as the far
// castle’s are, so a slit window far up a tower does not flash as you walk.
//
//   createCastleMaterials({ house, tier }) → { ashlar, dressed (the battlements’), rubble, slate, lead, glass, timber, iron, pane,
//     uniforms: { uNight, uSnow, uWet, uTime, uEye, uMoon, uZenith }, set({ night, snow, wet, eye (the hour’s exposure),
//     moon (how far the light is the moon’s, 0…1), zenith ([r, g, b], the sky overhead) }), update(dt), ready, fetch() (the scans, asked
//     for when the castle is first in reach), loaded, dispose() }
//   TONES: the parts’ colours (linear), by name, for parts.js and far.js

import * as THREE from 'three';
import { MeshLambertNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { abs, attribute, normalGeometry, positionGeometry, cameraPosition, diffuseColor, cameraViewMatrix, cross, dot, exp2, float, floor, fract, fwidth, max, min, mix, normalView, normalViewGeometry, normalWorld, normalize, positionLocal, positionViewDirection, positionWorld, pow, reflectVector, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { loadCore, wear } from '../../../../lib/three/coreNodes';
import { onColor, onNormal } from '../../../../lib/three/hookNodes';
import { bent } from './bump';
import { noiseWith } from '../../../../lib/three/noiseNodes';
import { CASTLE_FLOOR } from '../../rules/places';
import { LAMPS, LAMP_LIT } from './plan';
import { windowGlow } from './windowGlow';
import { armTriplanar, ashlarWeather, creviceShade, shingleHeight, slateRough as slateRoughness, slateTone } from './stoneNodes';

// The castle’s own scans (Poly Haven, CC0; public/cc0/castle/, fetched by
// scripts/galaxy-textures.mjs’s CASTLE_ROLES and credited in
// public/cc0/README.md): a folder of their own, not the galaxy’s surfaces,
// which a Star Wars world swaps role for role for the game’s own maps.
// Their sizes and centred brightness are index.json’s; these are what the
// loader asks (each has its packed map).
export const CASTLE_SCANS = { base: '/cc0/castle', index: { ashlar: { arm: true }, rubble: { arm: true }, slate: { arm: true } } };

// Where the lanterns’ light pools (castle/plan.js’s LAMPS): each that pools on its own, and a gate’s two
// brackets on a face as one, between them, twice as bright (a gate has four: four more terms on every stone
// fragment of the castle for light that falls on one arch). `k` its strength.
export const POOLS = [
  ...LAMPS.filter((l) => l.pool).map((l) => ({ at: l.at, k: 1 })),
  ...LAMPS.filter((l) => !l.pool && l.kind === 'bracket').flatMap((l, i, gates) => {
    const pair = gates[i + 1];
    if (i % 2 || !pair || pair.door !== l.door) return [];
    return [{ at: l.at.map((v, c) => (v + pair.at[c]) / 2), k: 1.8 }];
  }),
];

const lin = (hex) => new THREE.Color(hex).toArray();
// the castle’s palette (sRGB in, linear out): a pale grey stone warmed by
// lichen, the plinths and the piers darker, a few towers paler or older,
// the Highland slate’s blue-grey, weathered lead, old oak, black iron
export const TONES = {
  // (a shade warmer than a cold grey: by day on the lawn the castle stood a pale grey against the green, a
  // sandstone-tinted grey reads as stone in the sun)
  stone: lin(0xa8987e),
  pale: lin(0xb6a88e),
  old: lin(0x90826c),
  plinth: lin(0x6f6a62),
  pier: lin(0x7a7469),
  slate: lin(0x56585b),
  slateDark: lin(0x45474a),
  lead: lin(0x5a6068),
  timber: lin(0x5a3f2a),
  oak: lin(0x3e2a1c),
  iron: lin(0x1c1d20),
  glass: lin(0x1e2630),
  pane: lin(0xb8d0c0),
  // (the clock’s dial: a dark, weathered iron-grey stone, the gilt numerals painted on it by clockFace.js)
  face: lin(0x24221f),
  white: [1, 1, 1],
};

const blank = (r, g, b) => {
  const t = new THREE.DataTexture(Uint8Array.from([r, g, b, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  // (linear: a nearest-filtered texture is "unfilterable" to WGSLNodeBuilder, which then binds no
  // sampler, and the scatter's .grad() read names `<texture>_sampler`)
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};

// The projected width of a pixel, in cells of a procedural pattern. A random
// shade per cell settles to its mean as fewer than two pixels cover a cell.
const cellDetail = (footprint) => smoothstep(0.25, 0.75, footprint.length()).oneMinus();

// The lead occupies 9% of each run of glass. Integrate the repeating strip
// across a pixel on each diagonal, including when it crosses a cell boundary.
function leadCoverage(diagonal, footprint) {
  const width = 0.09;
  const span = footprint.clamp(0.035, 1);
  const centre = fract(diagonal.add(width / 2));
  const integral = (p) => floor(p).mul(width).add(fract(p).min(width));
  const halfSpan = span.mul(0.5);
  const lines = integral(centre.add(halfSpan)).sub(integral(centre.sub(halfSpan))).div(span);
  return lines.x.oneMinus().mul(lines.y.oneMinus()).oneMinus();
}

export function createCastleMaterials({ house = null, tier = 'high' } = {}) {
  const uniforms = {
    uNight: uniform(0),
    uSnow: uniform(0),
    uWet: uniform(0),
    uTime: uniform(0),
    uSeed: uniform(new THREE.Vector3(2.7, 8.1, 4.4)),
    uEye: uniform(1), // (the hour’s exposure: the windows’ light is set against it)
    uMoon: uniform(0), // (how far the light is the moon’s: the stone’s relief eased by it)
    uZenith: uniform(new THREE.Color(0.15, 0.32, 0.72)), // (the sky overhead, for what the roofs and the wet give back)
  };
  const { noise, hash13 } = noiseWith(uniforms.uSeed, { octaves: 2 });
  const made = [];
  const shines = new Map(); // (a stone → what it gives back of the sky, added to whatever else glows on it)
  const scans = tier !== 'low';
  // (a surface that answers the light as itself is physically based, a roughness and a metalness of its own:
  // mid and up only, low stays matte)
  const lambert = (opts, pbr = null) => {
    const own = scans ? pbr : null;
    const all = { vertexColors: true, ...opts };
    let m;
    if (house) m = house.material({ ...all, standard: own });
    else if (own) {
      m = new MeshStandardNodeMaterial(all);
      m.roughnessNode = own.roughness;
      m.metalnessNode = own.metalness;
    } else m = new MeshLambertNodeMaterial(all);
    made.push(m);
    return m;
  };
  // a roughness, as a node: wet lays a film on it, glossier
  const wetK = (dry, wet) => mix(float(dry), float(wet), uniforms.uWet);
  // The sky a surface gives back, with no picture fetched: the sky along the mirrored ray (the haze at the
  // horizon, the zenith overhead, the ground’s dark under it; the ray leaned toward the face’s own normal as the
  // surface roughens, which is what a blurred environment does), weighed by the split sum’s fit (Karis’s, for
  // mobile: how much of the sky a surface of that roughness and that reflectance at that angle returns).
  const horizon = house ? house.uniforms.uLookFogLow : vec3(0.72, 0.79, 0.86);
  const skyAlong = (d) => mix(horizon.mul(smoothstep(-0.35, 0.05, d.y).mul(0.55).add(0.45)), uniforms.uZenith, pow(max(d.y, 0), 0.38));
  const skyShine = (rough, f0) => {
    const nv = dot(normalize(normalView), positionViewDirection).clamp(0, 1);
    const r = vec4(-1, -0.0275, -0.572, 0.022).mul(rough).add(vec4(1, 0.0425, 1.04, -0.04));
    const a004 = min(r.x.mul(r.x), exp2(nv.mul(-9.28))).mul(r.x).add(r.y);
    const ab = vec2(-1.04, 1.04).mul(a004).add(r.zw);
    const along = normalize(mix(reflectVector, normalWorld, rough.mul(rough)));
    return skyAlong(along).mul(f0.mul(ab.x).add(ab.y).max(0));
  };

  // the weather on stone: a damp foot, streaks, grime, the snow on what faces up, the wet
  const weathered = (m, { streaks = 1, snowy = 1, blocks = 1, moss = blocks } = {}) => {
    onColor(
      m,
      (d) => {
        const p = positionWorld;
        // (the damp a metre or two up from wherever the wall stands is read off the castle’s floor and the lake’s;
        // the floor’s only a few metres down past it, or every wall that stands below the floor, the boathouse
        // stair, the bastions, the boathouse, was its foot from top to bottom and went one damp moss green)
        const underFloor = smoothstep(-4, -1, p.y.sub(CASTLE_FLOOR));
        const foot = smoothstep(2.5, 0, p.y.sub(CASTLE_FLOOR)).mul(underFloor).max(smoothstep(4, 0, p.y)).mul(0.22);
        const grime = noise(p.mul(vec3(0.05, 0.09, 0.05)), uniforms.uSeed).mul(0.5).add(0.5);
        const streak = noise(p.mul(vec3(0.9, 0.035, 0.9)), uniforms.uSeed).mul(0.5).add(0.5);
        // (each block a shade of its own, a block the size the ashlar’s are: from across the lake,
        // where the scan’s courses are a pixel, the wall still reads as built of stones)
        const courses = p.mul(vec3(0.8, 1.6, 0.8));
        const block = blocks ? hash13(floor(courses), uniforms.uSeed).sub(0.5).mul(0.16 * blocks).mul(cellDetail(fwidth(courses))) : float(0);
        // (and a mottle a few metres across, between the block and the grime: on a long curtain wall from the
        // lawn it is what keeps the scan’s rows from lining up into a repeat every two and a half metres)
        const mottle = noise(p.mul(vec3(0.31, 0.47, 0.31)).add(vec3(17.3, 0, 5.1)), uniforms.uSeed).mul(0.1 * blocks);
        const dark = float(1).sub(foot).sub(grime.mul(0.16)).sub(smoothstep(0.55, 0.9, streak).mul(0.14 * streaks)).add(block).add(mottle);
        let c = d.rgb.mul(dark).mul(mix(float(1), float(0.72), uniforms.uWet));
        // (dressed stone, not slate or lead: patches of warm sandstone, cool grey and lichen across the whole
        // castle by world position, the rain’s long dark runs under every ledge, the folds of a buttress shut in)
        if (blocks) {
          const w = ashlarWeather(p, normalWorld, { noise, seed: uniforms.uSeed });
          c = c.mul(w.tone).mul(float(1).sub(w.streak.mul(0.34 * streaks))).mul(float(1).sub(creviceShade(normalWorld).mul(0.5)));
        }
        // (where the wall meets the ground, and on what faces up and holds the wet: moss in the joints and in
        // patches, olive going to a dark green-black at the very foot, and a green stain run down under a ledge)
        if (moss) {
          const low = smoothstep(1.8, 0, p.y.sub(CASTLE_FLOOR)).mul(underFloor).max(smoothstep(2.6, 0, p.y));
          // (a ledge off the ground: the flags underfoot are walked clean)
          const ledge = smoothstep(0.6, 0.95, normalWorld.y).mul(smoothstep(0.4, 1.2, p.y.sub(CASTLE_FLOOR)).max(smoothstep(2, 3, p.y).mul(p.y.lessThan(CASTLE_FLOOR - 4).select(1, 0))));
          const patch = smoothstep(0.45, 0.8, noise(p.mul(vec3(0.7, 1.4, 0.7)).add(vec3(3.1, 0, 9.7)), uniforms.uSeed).mul(0.5).add(0.5).add(grime.mul(0.25)));
          const k = low.mul(smoothstep(0.6, 0.9, normalWorld.y).oneMinus()).mul(0.75).add(ledge.mul(0.55)).mul(patch).mul(0.85 * moss).min(0.85);
          const green = mix(vec3(0.16, 0.19, 0.08), vec3(0.06, 0.08, 0.04), low);
          c = mix(c, green.mul(dark), k);
        }
        const up = smoothstep(0.55, 0.85, normalWorld.y).mul(uniforms.uSnow).mul(snowy);
        return mix(c, vec3(0.86, 0.88, 0.92), up.mul(smoothstep(0.2, 0.5, grime.add(0.25))));
      },
      'castle:weather',
      uniforms,
    );
    return m;
  };

  // a stone, its scan triplanar over its tone (a stand-in until the scan is
  // in, at the brightness the scan is centred on, linear: so 1 times the tone)
  const STAND = { map: blank(146, 146, 146), normalMap: blank(128, 128, 255) };
  const stone = (role, { metres, strength, normal }) => {
    // (dry stone is matte, its highlight a broad faint one at a glance; rain lays a film on it that the sun,
    // the moon and the sky are caught in)
    // (and the scan's own roughness and occlusion, packed in its ARM map: bound once the scan is in; until then the
    // stand-in reads 0.85 rough and unoccluded, which changes nothing)
    const arm = texture(blank(255, 217, 0));
    const armAt = armTriplanar(arm, positionWorld.mul(1 / metres), normalWorld);
    const rough = wetK(0.9, 0.42).mul(armAt.g.div(0.85).clamp(0.7, 1.2)).clamp(0.25, 1);
    let m = lambert({ color: 0xffffff }, { roughness: rough, metalness: float(0) });
    if (scans) shines.set(m, skyShine(rough, vec3(0.04)));
    // Scatter irregular fieldstone. Keep dressed masonry in register so mortar
    // joints and their normals stay crisp across an entire course.
    if (scans) {
      m = wear(m, STAND, { metres, strength, normal, mean: role === 'rubble' ? 0.76 : 0.78, scatter: role === 'rubble' });
      // (and its relief eased within a few metres of the eye: at arm’s length in a half-lit porch the full
      // relief threw each block’s bevels either side of the look’s turn from light to shade, a harsh speckle;
      // from further off, where a block is a few pixels, the relief is all that reads it, so there it is whole)
      onNormal(
        m,
        (n) => {
          const near = smoothstep(2.5, 14, positionWorld.distance(cameraPosition));
          // (and by moonlight, where the eye is open and the lit side is barely over the shade: the same bevels
          // threw the whole wall into a salt-and-pepper of blue and black)
          return normalize(mix(normalViewGeometry, n, near.mul(0.45).add(0.55).mul(uniforms.uMoon.mul(0.45).oneMinus())));
        },
        'castle:relief',
      );
    }
    if (scans) onColor(m, (d) => d.rgb.mul(armAt.r.mul(0.65).add(0.35)), 'castle:stone:ao', { arm });
    weathered(m);
    return { m, role, strength, arm };
  };
  // (the relief a little under the scan’s own: the look turns a face from light to shade over a narrow band, and
  // in a half-lit place, a porch, a wall turned from the sun, a stronger relief threw each block’s bevels either
  // side of that band, a harsh speckle of light and shade; this much still reads every block at arm’s length)
  const ashlar = stone('ashlar', { metres: 2.5, strength: 0.85, normal: 0.95 });
  const rubble = stone('rubble', { metres: 2.5, strength: 0.9, normal: 1.1 });
  // (the battlements’ dressed stone: the ashlar’s own scan at a metre a repeat, not two and a half, so a merlon
  // or the walk behind it, seen at arm’s length off a broom, is built of stones its own size and not of one
  // or two of the wall’s great blocks; no byte more, the same picture)
  const dressed = stone('ashlar', { metres: 1, strength: 0.85, normal: 0.95 });

  // the slate along the roof’s own metres (mesh.js’s uv), its courses level
  const slateMap = texture(blank(131, 131, 131));
  const slateNormal = texture(blank(128, 128, 255));
  const drySlate = blank(255, 128, 0);
  const slateArm = texture(drySlate);
  const slateK = uniform(new THREE.Vector3(1 / 3, 0.74 ** 2.2, 0));
  // (slate: a faint broad sheen dry, a sky-bright one wet; its blue-grey in the highlight. Dry it is kept
  // faint: the slates’ relief is read off a scan that repeats every three metres, and a stronger highlight
  // showed each repeat as a band down the Great Hall’s roof)
  // (its roughness the scan’s own, read with the occlusion below in the one fetch: a slate’s face a little
  // smoother than the lip it lies under; kept rough dry, for the reason above)
  const slateArmAt = slateArm.sample(uv().mul(slateK.x));
  const slateRough = mix(slateRoughness(mix(float(0.42), float(0.5), slateArmAt.g), uv(), { hash: hash13, seed: uniforms.uSeed }), float(0.24), uniforms.uWet);
  const slate = lambert({ color: 0xffffff }, { roughness: slateRough, metalness: float(0) });
  if (scans) {
    onColor(
      slate,
      (d) => {
        const coords = uv().mul(slateK.x);
        const s = slateMap.sample(coords).rgb.div(slateK.y.max(0.05));
        // The scan's ambient occlusion follows each overlapping slate lip.
        const joints = slateArmAt.r;

        // (a slate here and there a little lighter or darker, by its course and its place in it)
        const tiles = uv().mul(vec2(3.2, 5.5));
        const one = hash13(vec3(floor(tiles), 1), uniforms.uSeed).sub(0.5).mul(0.22).mul(cellDetail(fwidth(tiles))).add(1);
        return d.rgb.mul(mix(vec3(1), s, 0.95)).mul(one).mul(slateTone(uv(), { hash: hash13, seed: uniforms.uSeed })).mul(joints.mul(0.55).add(0.45));
      },
      'castle:slate',
      { slateMap, slateArm, slateK },
    );
    // the slates’ relief along the roof: its normal map read in a frame whose across is level
    // (round a cone, along a gable’s eave) and whose up runs up the slope, as the courses do
    onNormal(
      slate,
      (normal) => {
        const n = normalize(normalWorld);
        const across = normalize(cross(vec3(0, 1, 0), n).add(vec3(1e-4, 0, 0)));
        const upSlope = cross(n, across);
        const t = slateNormal.sample(uv().mul(slateK.x)).xyz.mul(2).sub(1).mul(slateK.z).mul(1.2);
        const shift = across.mul(t.x).add(upSlope.mul(t.y));
        return bent(normalize(normal.add(cameraViewMatrix.mul(vec4(shift, 0)).xyz)), shingleHeight(uv()), 1);
      },
      'castle:slate:n',
      { slateNormal, slateK },
    );
  }
  weathered(slate, { streaks: 0.4, snowy: 1.4, blocks: 0 });

  // (lead: soft grey metal, a broad dull highlight; iron: a tighter one, which its rust puts out, below)
  const leadRough = wetK(0.52, 0.3);
  const lead = weathered(lambert({ color: 0xffffff }, { roughness: leadRough, metalness: float(0.6) }), { streaks: 0.6, blocks: 0 });
  const timber = lambert({ color: 0xffffff });
  const ironRust = smoothstep(0.6, 0.85, noise(positionWorld.mul(vec3(1.3, 2.2, 1.3)), uniforms.uSeed).mul(0.5).add(0.5));
  // (wrought iron: a metal where it is bare, a rough dull oxide where it has rusted)
  const ironRough = mix(wetK(0.46, 0.3), float(0.92), ironRust);
  const ironMetal = ironRust.mul(0.85).oneMinus().mul(0.7);
  const iron = lambert({ color: 0xffffff }, { roughness: ironRough, metalness: ironMetal });
  // (a joint between upright boards, 1 in it: across the face, along the part’s x on a face that looks down its
  // z and along its z on one that looks down its x, six boards a unit; read off the geometry’s own position, before
  // an instance’s matrix, as a leaf is instanced and its boards must turn and scale with it)
  const uprightJoint = () => smoothstep(0.4, 0.48, fract(abs(normalGeometry.z).greaterThan(abs(normalGeometry.x)).select(positionGeometry.x, positionGeometry.z).mul(6)).sub(0.5).abs());
  if (scans) {
    // oak’s grain, in the part’s own frame (a door’s leaf is a unit square, instanced: so the grain swings with
    // it and runs up its boards, whatever the door’s size): long streaks up the board, the growth rings’ figure
    // across it wandering with them, and a fine fleck; no texture fetched, so nothing added to the download
    onColor(
      timber,
      (d) => {
        const p = positionLocal;
        const wander = noise(p.mul(vec3(9, 0.35, 9)), uniforms.uSeed);
        const streak = noise(p.mul(vec3(60, 1.6, 60)), uniforms.uSeed).mul(0.5).add(0.5);
        const rings = sin(p.x.add(p.z).mul(46).add(wander.mul(6))).mul(0.5).add(0.5);
        const fleck = hash13(floor(p.mul(vec3(140, 9, 140))), uniforms.uSeed);
        const k = float(0.78).add(rings.pow(3).mul(0.2)).add(streak.mul(0.14)).add(fleck.sub(0.5).mul(0.06));
        // (a face that lies flat, a deck or the boarding under a roof, is boards along the part’s length, its x:
        // each board a hand and a half wide and a shade of its own, a dark joint between, its grain run along
        // it in fine streaks and the odd knot; the grain above was laid out for a door’s boards standing up)
        const across = p.z.div(0.24);
        const board = floor(across);
        const joint = smoothstep(0.44, 0.49, fract(across).sub(0.5).abs());
        const shade = hash13(vec3(board, 3.1, 7.7), uniforms.uSeed).sub(0.5).mul(0.24);
        const along = noise(vec3(p.x.mul(0.9), board.mul(1.7), fract(across).mul(9)), uniforms.uSeed).mul(0.5).add(0.5);
        const fine = noise(vec3(p.x.mul(2.2), board, p.z.mul(70)), uniforms.uSeed).mul(0.5).add(0.5);
        const knot = smoothstep(0.82, 0.9, noise(vec3(p.x.mul(1.3), board.mul(5.3), 0.5), uniforms.uSeed).mul(0.5).add(0.5));
        const plank = float(0.84).add(shade).add(along.mul(0.12)).add(fine.mul(0.1)).sub(knot.mul(0.25)).mul(float(1).sub(joint.mul(0.6)));
        const flat = smoothstep(0.55, 0.85, abs(normalize(normalWorld).y));
        // (and an upright face is boards standing side by side, a sixth of the part a board: a door's leaf is a
        // unit square, so its six; the castle's own timber is in metres, so boards a hand wide. The boxes the
        // leaf is built of are a hair apart, under a pixel from the porch: the joint is drawn, dark, and sunk)
        const k2 = k.mul(float(1).sub(uprightJoint().mul(0.55)));
        return d.rgb.mul(mix(k2, plank, flat)).mul(mix(float(1), float(0.7), uniforms.uWet));
      },
      'castle:timber',
      uniforms,
    );
    // wrought iron: hammered, a little rust in its hollows, never one flat black
    onColor(
      iron,
      (d) => {
        const p = positionWorld;
        const hammer = noise(p.mul(vec3(7, 7, 7)), uniforms.uSeed).mul(0.5).add(0.5);
        return mix(d.rgb.mul(float(0.8).add(hammer.mul(0.45))), vec3(0.09, 0.04, 0.02), ironRust.mul(0.45));
      },
      'castle:iron',
      uniforms,
    );
    // and their relief, none of it fetched: the oak's grain furrowed along the board and its growth rings a hair
    // proud (and a flat board's joint sunk), the iron's hammer blows and the rust's pits, the lead's sheets dished
    // between their rolls; eased out with distance, where a furrow is under a pixel and would only shimmer
    const fade = (far) => smoothstep(far, far * 0.4, positionWorld.distance(cameraPosition));
    onNormal(
      timber,
      (n) => {
        const p = positionLocal;
        const furrow = noise(p.mul(vec3(140, 2.4, 140)), uniforms.uSeed).abs();
        const rings = sin(p.x.add(p.z).mul(46).add(noise(p.mul(vec3(9, 0.35, 9)), uniforms.uSeed).mul(6))).mul(0.5).add(0.5);
        const across = p.z.div(0.24);
        const joint = smoothstep(0.42, 0.49, fract(across).sub(0.5).abs()).mul(smoothstep(0.55, 0.85, abs(normalize(normalWorld).y)));
        const up = float(1).sub(smoothstep(0.55, 0.85, abs(normalize(normalWorld).y)));
        const h = furrow.mul(-0.0025).add(rings.pow(3).mul(0.0012)).sub(joint.mul(0.004)).sub(uprightJoint().mul(up).mul(0.006));
        return bent(n, h.mul(fade(12)), 1);
      },
      'castle:timber:n',
      uniforms,
    );
    onNormal(
      iron,
      (n) => {
        const p = positionWorld;
        const blows = noise(p.mul(vec3(26, 26, 26)), uniforms.uSeed).mul(0.0012);
        return bent(n, blows.sub(ironRust.mul(0.0008)).mul(fade(8)), 1);
      },
      'castle:iron:n',
      uniforms,
    );
    onNormal(
      lead,
      (n) => {
        const p = positionWorld;
        const dish = noise(p.mul(vec3(1.4, 2.2, 1.4)), uniforms.uSeed).mul(0.012);
        const roll = smoothstep(0.46, 0.5, fract(p.x.add(p.z).mul(1.6)).sub(0.5).abs()).mul(0.01);
        return bent(n, dish.add(roll).mul(fade(30)), 1);
      },
      'castle:lead:n',
      uniforms,
    );
  }

  // the windows: dark by day, warm at night, each on its own threshold
  // (glass is the glossiest thing on the castle: the sun or the moon a hard bright point in a pane at the
  // right angle, and the sky in it at a glancing one, below)
  const aLit = attribute('aLit', 'float');
  // (each pane leaded in diamond quarries a little under a foot across, the cames dark in the light and against
  // it, each quarry’s old glass a shade of its own; and one window in four stained, its quarries jewel-coloured,
  // by a hash of its threshold, which is the window’s own. The pane’s uv is its outline’s metres: mesh.js)
  const g = uv().mul(1 / 0.26);
  const diag = vec2(g.x.add(g.y), g.y.sub(g.x)).mul(0.7071);
  const footprint = fwidth(diag);
  const detail = cellDetail(footprint);
  const came = leadCoverage(diag, footprint);
  const quarry = hash13(vec3(floor(diag), aLit.mul(173)), uniforms.uSeed);
  const stained = smoothstep(0.7, 0.72, fract(aLit.mul(631.7)));
  const jewel = mix(mix(vec3(0.9, 0.18, 0.12), vec3(0.2, 0.35, 1.0), smoothstep(0.3, 0.36, quarry)), mix(vec3(0.25, 0.8, 0.3), vec3(1.0, 0.75, 0.2), smoothstep(0.8, 0.86, quarry)), smoothstep(0.55, 0.6, quarry));
  // The mean of the four jewel colours, weighted by the widths of their bands above.
  const coloured = mix(vec3(0.58, 0.477, 0.395), jewel, detail);
  const clear = quarry.sub(0.5).mul(0.25).mul(detail).add(1);
  const tint = mix(vec3(clear), coloured.mul(1.25), stained.mul(0.85));
  const leaded = scans ? float(1).sub(came.mul(0.85)) : float(1);
  // (old glass is never flat: each quarry set a hair askew, so the sun glints in a few and never fills a pane)
  const askew = vec2(hash13(vec3(floor(diag), 5.3), uniforms.uSeed), hash13(vec3(floor(diag), 9.1), uniforms.uSeed)).sub(0.5).mul(0.16).mul(detail);
  const glitter = mix(float(0.325), smoothstep(0.55, 0.8, hash13(vec3(floor(diag), aLit.mul(57).add(2.2)), uniforms.uSeed)), detail);
  // (a quarry that glints is smooth old glass, one that does not a little clouded, and the cames are dull lead)
  const glass = lambert({ color: 0xffffff }, { roughness: mix(mix(float(0.36), float(0.15), glitter), float(0.85), leaded.oneMinus()), metalness: float(0) });
  if (scans)
    onNormal(glass, (n) => normalize(n.add(vec3(askew, 0))), 'castle:glass:n', uniforms);
  if (scans)
    onColor(
      glass,
      // (by day lighter than the house’s darkest, a smoky green-grey, so the quarries and their lead read from
      // across a court; at night the candle in it is what shows)
      (d) => d.rgb.mul(mix(vec3(1, 1, 1), tint, 0.55)).mul(mix(float(2.4), float(1), uniforms.uNight)).mul(leaded),
      'castle:glass',
      uniforms,
    );
  // (each window lit, dim or dark by a draw of its own, an amber of 1900–2600 K at 2.5–5.5× by night, and a trace by
  // day: windowGlow.js)
  // (set against the eye, so it is a candle’s amber at any hour and not one flat cream at night; a pane under a
  // couple of pixels tapered, its uv being its outline’s metres; and the room behind it brighter low down, where
  // the candles and the fire are, than up under the arch, in slow patches no two windows share)
  const paneWide = fwidth(uv());
  const taper = scans ? float(1).div(max(paneWide.x, paneWide.y).mul(1.6).pow(2).add(1)) : float(1);
  const room = scans ? noise(vec3(uv().mul(vec2(0.45, 0.3)), aLit.mul(37)), uniforms.uSeed).mul(0.22).add(0.92) : float(1);
  const glow = windowGlow({ aLit, uv: uv(), night: uniforms.uNight, eye: uniforms.uEye, time: uniforms.uTime, hash: (v) => hash13(v, uniforms.uSeed), taper, room });
  const { on, candle } = glow;
  // (by day the sky in the glass, more at a glancing look, Schlick’s: a dark window from square on, pale off the side)
  const facing = abs(dot(normalize(normalView), positionViewDirection)).clamp(0, 1);
  const glance = pow(float(1).sub(facing), 5).mul(0.55).add(0.1);
  const skyIn = house ? mix(house.uniforms.uLookFogLow, house.uniforms.uLookFogHigh, 0.6) : vec3(0.55, 0.65, 0.8);
  // (each quarry gives back a little more or less of the sky than the next, which is what shows a leaded
  // window as leaded from thirty metres; the cames give back nothing)
  const ripple = hash13(vec3(floor(diag), 1.9), uniforms.uSeed).sub(0.5).mul(0.7).mul(detail).add(1);
  const reflect = scans ? skyIn.mul(glance).mul(ripple).mul(float(1).sub(on)).mul(0.5).mul(leaded) : vec3(0, 0, 0);
  glass.emissiveNode = (scans ? candle.mul(tint).mul(leaded.mul(0.85).add(0.15)) : candle).add(reflect);
  // (and what a lit window throws on its own stone: the reveal and the sill that carry its threshold
  // warm with it, a part of the pane’s light; stone with none is 0)
  const spill = glow.spill;
  // (and the lanterns at the doors you go in at (plan.js’s LAMPS, `pool`): their light on the stone, the steps
  // and the leaves round them after dusk, falling off over a few metres, on what faces them; a pool of light
  // in the shader, not a light, so nothing else on the castle pays for it. Mid and up.)
  const lampOn = smoothstep(LAMP_LIT - 0.02, LAMP_LIT + 0.02, uniforms.uNight);
  let pool = float(0);
  if (scans)
    for (const { at, k } of POOLS) {
      const to = vec3(...at).sub(positionWorld);
      const d2 = dot(to, to);
      const facing = dot(normalize(normalWorld), normalize(to)).mul(0.6).add(0.4).clamp(0, 1);
      pool = pool.add(facing.div(d2.mul(0.22).add(1)).mul(smoothstep(81, 4, d2)).mul(k));
    }
  const lampLight = scans ? vec3(1.0, 0.56, 0.24).mul(lampOn).mul(pool).mul(1.3) : null;
  const lampOnto = (base) => (lampLight ? (base ? base.add(lampLight.mul(diffuseColor.rgb)) : lampLight.mul(diffuseColor.rgb)) : base);
  // (with what each gives back of the sky: the stones’ faint, a film when wet)
  const shone = (m, base) => (shines.has(m) ? (base ? base.add(shines.get(m)) : shines.get(m)) : base);
  ashlar.m.emissiveNode = shone(ashlar.m, lampOnto(spill));
  if (scans) {
    dressed.m.emissiveNode = shone(dressed.m, null);
    slate.emissiveNode = skyShine(slateRough, vec3(0.04));
    // (a metal’s own colour is what it reflects by)
    lead.emissiveNode = skyShine(leadRough, mix(vec3(0.04), diffuseColor.rgb, 0.6));
    iron.emissiveNode = skyShine(ironRough, mix(vec3(0.04), diffuseColor.rgb, ironMetal));
  }
  if (lampLight) {
    rubble.m.emissiveNode = shone(rubble.m, lampOnto(null));
    // (and the timber the light thrown up off what is under it: a covered bridge’s roof and braces look down on
    // its sunlit deck and the grass, which the look’s shade, the albedo times the shade’s colour, never sees, so
    // they were one black; a share of the day’s full light by how far the face looks down, gone at night with it)
    const ref = house ? house.uniforms.uLookRef : vec3(1, 1, 1);
    const down = normalize(normalWorld).y.negate().max(0).mul(0.7).add(0.3);
    timber.emissiveNode = lampOnto(diffuseColor.rgb.mul(ref).mul(down).mul(0.3));
  }

  // the glasshouses’ glass: pale green, thin, the sky through it
  const pane = lambert({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });

  // the scans in, over their stand-ins
  // The scans are fetched when the castle is first in reach (castle.js asks, and the landmarks that wear its
  // stone), not when the world opens: a first visit begins at the station, far below the grounds, and
  // paid a megabyte and a half for stone it could not see. Until they are in, the stand-ins the shader
  // was built with show, and castle.js keeps the far cut up.
  let fetching = null;
  let loaded = !scans;
  const fetch = () =>
    (fetching ??= scans
      ? Promise.all(
          [ashlar, rubble, dressed].map(({ m, role, arm }) =>
            loadCore(role, CASTLE_SCANS).then((got) => {
              const u = m.userData.core;
              if (!got || !u) return;
              u.uCoreMap.value = got.map;
              if (got.normalMap) u.uCoreNormal.value = got.normalMap;
              if (got.arm) arm.value = got.arm;
            }),
          ),
        )
          .then(() => loadCore('slate', CASTLE_SCANS))
          .then((got) => {
            if (got?.map) slateMap.value = got.map;
            if (got?.arm) slateArm.value = got.arm;
            if (got?.normalMap) {
              slateNormal.value = got.normalMap;
              slateK.value.z = 1;
            }
          })
          .catch(() => {})
          .then(() => {
            loaded = true;
          })
      : Promise.resolve());


  return {
    fetch,
    get loaded() {
      return loaded;
    },
    ashlar: ashlar.m,
    dressed: dressed.m,
    rubble: rubble.m,
    slate,
    lead,
    glass,
    timber,
    iron,
    pane,
    uniforms,
    // (nothing waits on the scans: `fetch()` returns their promise to whoever wants it)
    ready: Promise.resolve(),
    set({ night = null, snow = null, wet = null, eye = null, moon = null, zenith = null } = {}) {
      if (night != null) uniforms.uNight.value = night;
      if (snow != null) uniforms.uSnow.value = snow;
      if (wet != null) uniforms.uWet.value = wet;
      if (eye != null) uniforms.uEye.value = eye;
      if (moon != null) {
        uniforms.uMoon.value = moon;
        // (and the scan’s own grain, its light and dark crystals: under the open eye of a moonlit night they
        // stood out of the wall as a coarse speckle at arm’s length; eased with the relief)
        for (const s of [ashlar, dressed, rubble]) if (s.m.userData.core) s.m.userData.core.uCoreStrength.value = s.strength * (1 - 0.3 * moon);
      }
      if (zenith) uniforms.uZenith.value.setRGB(zenith[0], zenith[1], zenith[2]);
    },
    update(dt) {
      uniforms.uTime.value += dt;
    },
    dispose() {
      drySlate.dispose();
      for (const m of made) m.dispose();
    },
  };
}
