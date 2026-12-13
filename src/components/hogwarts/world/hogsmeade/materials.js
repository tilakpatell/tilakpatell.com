// The village’s surfaces (in a browser): the photo-scanned stone, plaster,
// oak and iron worn over each house’s own colours (lib/three/coreNodes’
// triplanar scans: the grain at its real size, with its relief), the
// painted slates, setts and flags with theirs, the leaded glass lit from
// inside as the light goes, the shop windows’ goods, the signs and the
// fascias; and the snow, laid by one number on everything that faces up
// (roofs, sills, the street, the ground), broken up so it lies in drifts
// and patches as it thins. On low, no scans.
//
//   createVillageMaterials({ tier, renderer, scans, atlases }) → {
//     mats, set({ snow, windows, lamps, sky: { low, high } (sRGB 0…1, what the glass shows) }), dispose() }
//   scans: { role: scan } (loadCore’s, those that loaded); atlases: { signs, fascia, goods } canvases

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, clamp, dot, float, materialEmissive, materialRoughness, mix, normalView, normalWorldGeometry, normalize, positionViewDirection, positionWorld, pow, reflectVector, smoothstep, texture, uniform, uv, vec3 } from 'three/tsl';
import { canvasTexture, hot } from '../../../../lib/three/canvasTexture';
import { wear } from '../../../../lib/three/coreNodes';
import { onColor } from '../../../../lib/three/hookNodes';
import { flagsCanvas, leadedCanvas, noiseCanvas, settsCanvas, slateCanvas } from './canvases';

const SNOW = new THREE.Color('#eef2f7');
const WHITE = new THREE.Color(1, 1, 1);

export function createVillageMaterials({ tier = 'high', renderer = null, scans = {}, atlases = {} } = {}) {
  const made = [];
  const textures = [];
  const T = (c, o = {}) => {
    const t = canvasTexture(c, renderer, o);
    textures.push(t);
    return t;
  };
  const snow = uniform(0);
  const noise = T(noiseCanvas());
  const noiseNode = texture(noise);
  const scanned = tier !== 'low';

  // the snow on a material: where the face looks up, in drifts that thin to patches
  const snowy = (m, { lo = 0.55, hi = 0.82, strength = 1 } = {}) => {
    onColor(
      m,
      (d) => {
        const up = smoothstep(lo, hi, normalize(normalWorldGeometry).y);
        const n = noiseNode.sample(positionWorld.xz.mul(0.11)).r;
        const fine = noiseNode.sample(positionWorld.xz.mul(0.9)).r;
        const cover = clamp(snow.mul(1.8).add(n.mul(0.6)).add(fine.mul(0.2)).sub(0.8), 0, 1);
        return mix(d.rgb, vec3(SNOW.r, SNOW.g, SNOW.b), up.mul(cover).mul(strength));
      },
      'village:snow',
      { snow },
    );
    return m;
  };
  // a surface's own unevenness over the scan, on mid and up: limewash dried patchy, paint worn thinner in places;
  // its colour a little lighter and darker in broad patches and finer ones (`tone`), its sheen rougher and smoother
  // with them (`sheen`), read from the noise the snow reads, twice, so it never repeats within a house
  const mottled = (m, { tone = 0.12, sheen = 0.2, metres = 1.6 } = {}) => {
    const broad = () => noiseNode.sample(positionWorld.xy.add(positionWorld.zz).div(metres * 3)).r;
    const fine = () => noiseNode.sample(positionWorld.zy.add(positionWorld.xx).div(metres * 0.5)).r;
    onColor(m, (d) => d.rgb.mul(float(1).add(broad().sub(0.5).mul(tone * 1.4)).add(fine().sub(0.5).mul(tone * 0.6))), 'village:mottle');
    m.roughnessNode = clamp(materialRoughness.add(broad().sub(0.5).mul(sheen)).add(fine().sub(0.5).mul(sheen * 0.5)), 0.05, 1);
    return m;
  };
  const make = (opts, { scan = null, metres = 2, strength = 0.55, snowOn = null, mottle = null } = {}) => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0, ...opts });
    made.push(m);
    if (scanned && scan && scans[scan]) wear(m, scans[scan], { metres, strength, normal: 0.85 });
    if (scanned && mottle) mottled(m, mottle);
    if (snowOn) snowy(m, snowOn);
    return m;
  };

  const slate = slateCanvas();
  const setts = settsCanvas();
  const flags = flagsCanvas();
  const rep = (c, srgb = true) => T(c, { srgb, wrap: true });
  const lead = leadedCanvas();
  const leaded = T(lead.map, { wrap: true });
  // (the quarries’ tilts and the cames’ round, on mid and up)
  const leadedN = scanned ? T(lead.normal, { srgb: false, wrap: true }) : null;
  const skyLow = uniform(new THREE.Color(0.3, 0.33, 0.4));
  const skyHigh = uniform(new THREE.Color(0.2, 0.25, 0.35));
  const signs = atlases.signs ? T(atlases.signs, { wrap: false }) : null;
  const fascia = atlases.fascia ? T(atlases.fascia, { wrap: false }) : null;
  const goods = atlases.goods ? T(atlases.goods, { wrap: false }) : null;

  const mats = {
    stone: make({ color: 0xffffff, vertexColors: true, roughness: 0.92 }, { scan: 'stone', metres: 1.5, strength: 0.75, snowOn: { lo: 0.6, hi: 0.85 } }),
    // (the plaster a touch less pale, the slates a grey-brown not the scan's blue, the setts warmer and wet:
    // at night under the lamps the street was blue-black between cream walls under blue roofs)
    plaster: make({ color: 0xe6ddd0, vertexColors: true, roughness: 0.9 }, { scan: 'adobe', metres: 1.4, strength: 0.62, mottle: { tone: 0.3, sheen: 0.22, metres: 0.8 } }),
    timber: make({ color: 0x3a2a1d, roughness: 0.85 }, { scan: 'wood', metres: 1.1, strength: 0.6, snowOn: { lo: 0.7, hi: 0.9, strength: 0.9 } }),
    paint: make({ color: 0xffffff, vertexColors: true, roughness: 0.55 }, { scan: 'wood', metres: 1.2, strength: 0.68, snowOn: { lo: 0.7, hi: 0.9 }, mottle: { tone: 0.18, sheen: 0.4, metres: 0.9 } }),
    shackwood: make({ color: 0xffffff, vertexColors: true, roughness: 0.95 }, { scan: 'wood', metres: 1.3, strength: 0.75, snowOn: { lo: 0.6, hi: 0.85 } }),
    slate: make({ color: 0xdcc8b2, vertexColors: true, map: rep(slate.map), normalMap: rep(slate.normal, false), normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.72 }, { snowOn: { lo: 0.35, hi: 0.6 } }),
    setts: make({ color: 0xfff0dc, map: rep(setts.map), normalMap: rep(setts.normal, false), roughness: 0.5 }, { snowOn: { lo: 0.6, hi: 0.9 } }),
    flags: make({ color: 0xffffff, map: rep(flags.map), normalMap: rep(flags.normal, false), roughness: 0.85 }, { snowOn: { lo: 0.6, hi: 0.9 } }),
    ground: make({ color: 0xffffff, vertexColors: true, roughness: 1 }, { scan: 'grass', metres: 2.5, strength: 0.6, snowOn: { lo: 0.2, hi: 0.6 } }),
    rock: make({ color: 0xffffff, vertexColors: true, roughness: 1 }, { scan: 'rock', metres: 9, strength: 0.6, snowOn: { lo: 0.45, hi: 0.75 } }),
    // (a metal’s colour is what it reflects: at 0x23211f the iron gave back under 2 % of the street it
    // wears, ./env.js, and read black; dark iron’s own grey, nearer the scan’s, gives back about 9 %)
    iron: make({ color: 0x5c5853, roughness: 0.45, metalness: 0.8 }, { scan: 'metal', metres: 0.8, strength: 0.4, snowOn: { lo: 0.75, hi: 0.95, strength: 0.8 } }),
    pot: make({ color: 0x9a5236, roughness: 0.8 }),
    // the glass: dark by day, warm from inside at night (the bloom finds it), each quarry tipped in its lead
    glassLit: make({ color: 0x3a4048, map: leaded, emissiveMap: leaded, emissive: hot(0xffa850, 1.8), emissiveIntensity: 0, roughness: 0.22, metalness: 0.1, ...(leadedN && { normalMap: leadedN, normalScale: new THREE.Vector2(0.55, 0.55) }) }),
    glassDark: make({ color: 0x2a3036, map: leaded, emissiveMap: leaded, emissive: hot(0xff9a48, 0.25), emissiveIntensity: 0, roughness: 0.22, metalness: 0.1, ...(leadedN && { normalMap: leadedN, normalScale: new THREE.Vector2(0.55, 0.55) }) }),
    goods: make({ color: 0x9a9088, map: goods, emissiveMap: goods, emissive: hot(0xffe8cc, 0.9), emissiveIntensity: 0.1, roughness: 0.2, metalness: 0.1 }),
    signs: make({ color: 0xffffff, map: signs, roughness: 0.7, side: THREE.DoubleSide }),
    // (the fascia catches the shop’s light at night)
    fascia: make({ color: 0xffffff, map: fascia, emissiveMap: fascia, emissive: new THREE.Color(0xffd8a0), emissiveIntensity: 0, roughness: 0.55 }, { mottle: { tone: 0.22, sheen: 0.35, metres: 0.45 } }),
    // what a shop shows behind its glass: each thing its own colour, lit by the shop as the light goes
    show: make({ color: 0xffffff, vertexColors: true, roughness: 0.6 }),
    // the glass over a display: clear, a little of the street on it
    pane: make({ color: 0xa8bcc4, transparent: true, opacity: 0.14, roughness: 0.05, depthWrite: false }),
    // the snow’s thickness (roofs, sills, drifts) and the icicles under the eaves: there once the snow is
    drift: make({ color: 0xeef2f7, roughness: 0.95 }),
    ice: make({ color: 0xcfe2f2, transparent: true, opacity: 0.72, roughness: 0.08, emissive: new THREE.Color(0x26323c) }),
    lamp: new MeshBasicNodeMaterial({ color: hot(0xffb460, 0.2), transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    mantle: new MeshBasicNodeMaterial({ color: hot(0xfff0c8, 0.2) }),
    // a warm pool of light on the ground, thrown by a window or a lamp: soft-edged, added on
    pool: new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }),
  };
  // the fascia's paint worn at its edges, on mid and up: thinner toward the board's ends and its top and
  // bottom (sixteen boards a row each in the atlas, the paint within 4 px of each row's 64), broken by the noise
  // so the grey oak shows through in flakes, not a frame, and a few chips across its face; rougher where it is gone
  if (scanned) {
    const u = uv();
    const v = u.y.mul(16).fract().sub(1 / 16).div(7 / 8).clamp(0, 1);
    const edge = smoothstep(0.04, 0, u.x.min(u.x.oneMinus())).max(smoothstep(0.3, 0, v.min(v.oneMinus())));
    const flake = () => noiseNode.sample(positionWorld.xy.add(positionWorld.zz).mul(2.2)).r;
    const chip = () => smoothstep(0.7, 0.78, noiseNode.sample(positionWorld.zy.add(positionWorld.xx).mul(3.1)).r);
    const worn = () => clamp(edge.mul(1.4).add(flake().sub(0.5).mul(1.4)).sub(0.5), 0, 1).max(chip().mul(0.7));
    onColor(mats.fascia, (d) => mix(d.rgb, vec3(0.46, 0.42, 0.36).mul(d.rgb.dot(vec3(0.3, 0.5, 0.2)).add(0.6)), worn().mul(0.85)), 'village:fasciaWear');
    mats.fascia.roughnessNode = clamp((mats.fascia.roughnessNode ?? materialRoughness).add(worn().mul(0.35)), 0.05, 1);
  }
  const poolK = uniform(0);
  const rr = uv().sub(0.5).mul(2).length();
  // (fainter than it was, and still added: the village has its day, and a pool that lit what is under it
  // times itself would lay a bright patch on the sunlit street)
  mats.pool.colorNode = vec3(1, 0.62, 0.3).mul(pow(smoothstep(0, 1, rr).oneMinus(), 2).mul(poolK).mul(0.4));
  const showK = uniform(0.1);
  mats.show.emissiveNode = attribute('color', 'vec3').mul(showK);
  for (const m of [mats.lamp, mats.mantle, mats.pool]) {
    m.userData.noHouse = true;
    made.push(m);
  }

  // the sky in the glass (the village has no environment to mirror): the street’s horizon low, its zenith
  // high, more of it the more glancing the look (old glass’s Fresnel), each quarry at its own tilt, so a
  // casement seen along the street glints pane by pane; none off the lead
  const glassOf = texture(leaded).r;
  for (const m of [mats.glassLit, mats.glassDark]) {
    const ndv = clamp(dot(normalView, positionViewDirection), 0, 1);
    // (a glancing reflection only: head on, the warmth inside is what the glass shows)
    const fresnel = pow(ndv.oneMinus(), 5).mul(0.6).add(0.012);
    const seen = mix(skyLow, skyHigh, clamp(reflectVector.y.mul(1.4).add(0.3), 0, 1));
    m.emissiveNode = materialEmissive.add(seen.mul(fresnel).mul(smoothstep(0.3, 0.6, glassOf)));
  }

  const lampBase = new THREE.Color(0xffb460);
  return {
    mats,
    snow,
    set({ snow: s = null, windows = null, lamps = null, sky = null } = {}) {
      if (s != null) snow.value = s;
      if (sky) {
        skyLow.value.setRGB(...sky.low, THREE.SRGBColorSpace);
        skyHigh.value.setRGB(...sky.high, THREE.SRGBColorSpace);
      }
      if (windows != null) {
        mats.glassLit.emissiveIntensity = windows;
        mats.glassDark.emissiveIntensity = windows * 0.25;
        mats.goods.emissiveIntensity = 0.1 + windows * 0.6;
        mats.fascia.emissiveIntensity = windows * 0.22;
        poolK.value = windows;
        showK.value = 0.06 + windows * 0.62;
      }
      if (lamps != null) {
        mats.lamp.color.copy(lampBase).multiplyScalar(0.25 + lamps * 1.6);
        mats.mantle.color.copy(lampBase).lerp(WHITE, 0.5).multiplyScalar(0.3 + lamps * 5);
      }
    },
    dispose() {
      for (const m of made) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
