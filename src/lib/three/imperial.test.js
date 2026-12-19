import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { bankOf } from './engineBank';
import { applyImperialManeuver, DESTROYER_RCS_VENTS, exhaustColours, imperialHull, imperialEngines, imperialNozzles, lightImperial, maneuverDims, rcsStrengths } from './imperial';
import { exhaustOf } from '../flight/exhaustSpec';
import { lighterUrl } from './lighter';

const KINDS = ['destroyer', 'tie', 'interceptor', 'tiebomber', 'tieadvanced', 'tiestriker', 'tiedefender'];

// each embedded WebP's size, read from the file's own header (VP8X, lossy or lossless)
function inspect(file) {
  const b = readFileSync(file);
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  const bin = b.subarray(20 + b.readUInt32LE(12) + 8);
  const sizes = (json.images ?? []).map((im) => {
    const v = json.bufferViews[im.bufferView];
    const w = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    const kind = w.toString('latin1', 12, 16);
    if (kind === 'VP8X') return [1 + w.readUIntLE(24, 3), 1 + w.readUIntLE(27, 3)];
    if (kind === 'VP8L') return [1 + (w.readUInt32LE(21) & 0x3fff), 1 + ((w.readUInt32LE(21) >> 14) & 0x3fff)];
    return [w.readUInt16LE(26) & 0x3fff, w.readUInt16LE(28) & 0x3fff];
  });
  const size = (slot) => sizes[json.textures[slot.index].extensions.EXT_texture_webp.source];
  return { sizes, materials: json.materials, size };
}

describe('The Imperial fleet outside Battlefront', () => {
  it('uses one master for every close hull on High and Ultra and its own cut for distant glints', () => {
    for (const kind of KINDS) {
      const master = imperialHull(kind, 'near', 'ultra');
      expect(master.url).toMatch(/^\/models\/imperial\/[a-z-]+\.glb$/);
      expect(imperialHull(kind, 'near', 'high')).toEqual(master);
      for (const level of ['low', 'mid', 'high', 'ultra']) expect(imperialHull(kind, 'far', level).url).toBe(master.url.replace(/\.glb$/, '.far.glb'));
      expect(master.nose).toBe(kind === 'destroyer' ? Math.PI : 0);
    }
    expect(imperialHull('venator')).toBeNull();
    expect(imperialHull('constructor')).toBeNull();
  });

  it('keeps the masters from Low and Mid', () => {
    for (const kind of KINDS) {
      // (all fighters have a lighter cut: both levels name the master and are served its .lo.glb)
      if (kind !== 'destroyer') {
        const master = imperialHull(kind, 'near', 'ultra').url;
        for (const [level, cap] of [['low', 512], ['mid', 1024]]) expect(lighterUrl(imperialHull(kind, 'near', level).url, cap)).toBe(master.replace(/\.glb$/, '.lo.glb'));
        expect(lighterUrl(imperialHull(kind, 'near', 'high').url, 8192)).toBe(master);
        continue;
      }
      expect(imperialHull(kind, 'near', 'low')).toEqual(imperialHull(kind, 'far', 'low'));
    }
    // Mid names the destroyer’s plain file, and the shared loader fetches its 1,024-texel cut
    const mid = imperialHull('destroyer', 'near', 'mid').url;
    expect(lighterUrl(mid, 1024)).toBe('/models/imperial/star-destroyer.lo.glb');
    expect(lighterUrl(mid, 512)).toBe('/models/imperial/star-destroyer.lo.glb');
    expect(lighterUrl(mid, 8192)).toBe(mid);
  });

  it('binds the fine maps to the actual hulls, including the drive casings and gallery walls', () => {
    for (const kind of KINDS) {
      const file = new URL('../../../public' + imperialHull(kind, 'near', 'ultra').url, import.meta.url);
      const { materials, size } = inspect(file);
      const painted = materials.filter((m) => m.pbrMetallicRoughness?.baseColorTexture);
      expect(painted.length, kind).toBeGreaterThan(0);
      for (const m of painted) {
        const p = m.pbrMetallicRoughness;
        const gallery = m.name === 'Service galleries';
        const colour = kind !== 'destroyer' ? 4096 : gallery ? 1024 : 8192;
        const data = kind !== 'destroyer' ? 2048 : gallery ? 1024 : 4096;
        expect(size(p.baseColorTexture), kind).toEqual([colour, colour]);
        for (const slot of [m.normalTexture, p.metallicRoughnessTexture]) {
          expect(slot, kind).toBeDefined();
          expect(Math.min(...size(slot)), kind).toBeGreaterThanOrEqual(data);
        }
        if (kind === 'destroyer' || kind === 'tiestriker') expect(m.occlusionTexture?.index, kind).toBe(p.metallicRoughnessTexture.index);
      }
    }
  });

  it('puts the TIE fighter’s two ports where its hull has them', () => {
    expect(imperialEngines('tie')).toEqual([[-0.751, 0, -0.795, 0.06], [0.751, 0, -0.795, 0.06]]);
    // (and the four other remade hulls' on their rear faces, a pair each, mirrored, behind the hull's middle)
    for (const kind of ['interceptor', 'tiedefender', 'tieadvanced', 'tiebomber']) {
      const [left, right] = imperialEngines(kind);
      expect(left[0], kind).toBe(-right[0]);
      expect(left.slice(1), kind).toEqual(right.slice(1));
      expect(left[2], kind).toBeLessThan(-1.5);
    }
    expect(imperialEngines('tiestriker')[0][2]).toBe(-1.95); // (the first fleet's, still)
  });

  it('ships every file it names, none over 25 MiB, with maps that fit the level', async () => {
    for (const kind of KINDS) {
      for (const [range, level, cap] of [['near', 'ultra', 8192], ['near', 'mid', 1024], ['near', 'low', 1024], ['far', 'high', 0]]) {
        const file = new URL('../../../public' + lighterUrl(imperialHull(kind, range, level).url, cap || 8192, undefined, '/'), import.meta.url);
        expect(existsSync(file), file.pathname).toBe(true);
        expect(statSync(file).size).toBeLessThan(25 * 1024 * 1024);
        for (const [w, h] of inspect(file).sizes) expect(Math.max(w, h), file.pathname).toBeLessThanOrEqual(cap);
      }
    }
  });

  it('maps the Star Destroyer’s seven bells onto its own hull as a bank, found again on a clone', () => {
    const root = new Group();
    expect(lightImperial('destroyer', root)).toBeNull();
    root.name = 'Imperial_II';
    root.add(new Mesh(new BoxGeometry(970, 300, 1600), new MeshStandardMaterial({ name: 'Painted alloy' })));
    const driver = lightImperial('destroyer', root);
    expect(lightImperial('destroyer', root)).toBe(driver);
    expect(imperialEngines('destroyer')).toHaveLength(7);
    expect(root.children).toHaveLength(2);
    // (no shell, no card, no disc and no mesh at all: the bank's mark on the hull draws nothing)
    expect(driver.userData.imperialExhaust).toBe(true);
    expect(driver.isMesh ?? false).toBe(false);
    const bank = bankOf(root);
    expect(bank.nozzles).toHaveLength(7);
    expect(bank.lights()).toHaveLength(7);
    // the three great bells and the four small, where the file's rims are, their exhaust leaving aft (+z in the file)
    expect(bank.nozzles.map((n) => n.r)).toEqual([50, 50, 50, 29, 29, 29, 29]);
    for (const [i, n] of bank.nozzles.entries()) {
      expect(n.at).toEqual(imperialEngines('destroyer')[i].slice(0, 3));
      expect(n.aft).toEqual([0, 0, 1]);
    }
    expect(imperialNozzles('tie')[0].aft).toEqual([0, 0, -1]);
    const copy = root.clone();
    const mark = copy.children.find((o) => o.userData.imperialExhaust);
    expect(lightImperial('destroyer', copy)).toBe(mark);
    expect(bankOf(copy)).toBe(bank);
  });
  it('keeps a fighter’s shell, its animation retained on a clone, until the fighters move onto the bank', () => {
    const root = new Group();
    root.name = 'Imperial fighter';
    const light = lightImperial('tie', root);
    expect(light.name).toBe('Ion exhaust');
    expect(light.material.depthWrite).toBe(false);
    const copy = root.clone().children[0];
    expect(copy.onBeforeRender).toBe(light.onBeforeRender);
    expect(copy.userData.imperialExhaust).toBe(true);
    expect(copy.material).toBe(light.material);
    copy.flicker(0);
    const before = copy.material.map.offset.y;
    copy.flicker(0.25);
    expect(copy.material.map.offset.y).not.toBe(before);
  });
  it('burns in the exhaust spec’s colours: a Destroyer’s bells blue-white, a TIE’s red-orange, each middle whiter than its rim', () => {
    const sd = exhaustColours('destroyer');
    const tie = exhaustColours('tie');
    expect(sd.cold[2]).toBeGreaterThan(sd.cold[0]);
    expect(tie.cold[0]).toBeGreaterThan(tie.cold[2]);
    const spread = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
    for (const { cold, hot } of [sd, tie]) expect(spread(hot)).toBeLessThan(spread(cold));
    expect(sd.turbulence).toBe(exhaustOf('destroyer').turbulence);
  });
  it('flickers as turbulence, within its depth, and never twice the same over a second', () => {
    const root = new Group();
    root.name = 'Imperial_II';
    const light = lightImperial('tie', root);
    const seen = new Set();
    for (let t = 0; t < 1; t += 0.05) {
      light.flicker(t);
      const o = light.material.opacity;
      expect(o).toBeGreaterThan(0.9 * (1 - 1.6 * light.userData.turbulence) - 1e-9);
      expect(o).toBeLessThan(0.9 * (1 + 1.6 * light.userData.turbulence) + 1e-9);
      seen.add(o.toFixed(6));
    }
    expect(seen.size).toBe(20);
  });
  it('carries a fill in flight that the paint map shades, and only the viewer’s small one in its studio', () => {
    const hull = () => {
      const root = new Group();
      root.name = 'Imperial_II';
      const map = new Texture();
      const painted = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ map, name: 'Painted alloy' }));
      const plain = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ name: 'Painted alloy' }));
      const lamp = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ map, name: 'Warm lights' }));
      root.add(painted, plain, lamp);
      return { root, painted, plain, lamp, map };
    };
    const flight = hull();
    lightImperial('destroyer', flight.root);
    expect(flight.painted.material.emissiveMap).toBe(flight.map);
    expect(flight.painted.material.emissive.b).toBeCloseTo(0.12);
    expect(flight.plain.material.emissive.getHex()).toBe(0); // (no map to shade it: left alone)
    expect(flight.lamp.material.emissiveMap).toBeNull();
    // (on the universe map's one picture, the ship you fly and the map's fleet ask for none: lit by their star and sky alone)
    const own = hull();
    const exhaust = lightImperial('destroyer', own.root, { fill: false });
    expect(exhaust?.name).toBe('Engine bank');
    for (const m of [own.painted, own.plain, own.lamp].map((o) => o.material)) {
      expect(m.emissive.getHex(), m.name).toBe(0);
      expect(m.emissiveMap, m.name).toBeNull();
    }
    // (a hull with lights of its own on an emissive map keeps them, and an unnamed hull material is filled as the hull)
    const lit = hull();
    const glow = new Texture();
    lit.painted.material.emissiveMap = glow;
    lit.painted.material.name = 'hull';
    lit.lamp.material.name = '';
    lit.root.name = 'Imperial advanced';
    lightImperial('tieadvanced', lit.root);
    expect(lit.painted.material.emissiveMap).toBe(glow);
    expect(lit.lamp.material.emissiveMap).toBe(lit.map);
    const studio = hull();
    lightImperial('destroyer', studio.root, { studio: true });
    expect(studio.painted.material.emissive.b).toBeCloseTo(0.017);
    expect(studio.painted.material.emissive.b).toBeLessThan(flight.painted.material.emissive.b / 5);
  });

  it('modulates stern bells differentially and fires Newtonian RCS vent flares during capital maneuvers', () => {
    // Neutral returns full symmetric thrust across all 7 bells
    expect(maneuverDims('destroyer', {})).toEqual([1, 1, 1, 1, 1, 1, 1]);
    // Starboard strafe (+1) brightens port bells (1,3,5) and trims starboard bells (2,4,6) safely above 0.5
    const right = maneuverDims('destroyer', { strafe: 1 });
    expect(right[1]).toBeGreaterThan(right[2]);
    expect(right[3]).toBeGreaterThan(right[4]);
    expect(Math.min(...right)).toBeGreaterThanOrEqual(0.6);
    // Dorsal hover (+1) brightens ventral bells (5,6) and trims dorsal bells (3,4)
    const up = maneuverDims('destroyer', { hover: 1 });
    expect(up[5]).toBeGreaterThan(up[3]);
    expect(up[6]).toBeGreaterThan(up[4]);
    // RCS reaction force signs: strafe +1 fires port vents; hover +1 fires ventral vents
    const rcs = rcsStrengths('destroyer', { strafe: 1, hover: 1 });
    expect(rcs).toHaveLength(DESTROYER_RCS_VENTS.length);
    const byName = Object.fromEntries(DESTROYER_RCS_VENTS.map((v, i) => [v.name, rcs[i]]));
    expect(byName['rcs-bow-port']).toBe(1);
    expect(byName['rcs-aft-port']).toBe(1);
    expect(byName['rcs-bow-stbd']).toBe(0);
    expect(byName['rcs-bow-ventral']).toBe(1);
    expect(byName['rcs-bow-dorsal']).toBe(0);
    // Live applyImperialManeuver updates bank dims & additive MeshBasicMaterial RCS vent group on driver
    const root = new Group();
    root.name = 'Imperial_II';
    root.add(new Mesh(new BoxGeometry(970, 300, 1600), new MeshStandardMaterial({ name: 'Painted alloy' })));
    const driver = lightImperial('destroyer', root);
    const bank = bankOf(root);
    applyImperialManeuver(bank, { strafe: 1, hover: 0 }, 1, { lit: true });
    expect(bank.dims[1]).toBeGreaterThan(bank.dims[2]);
    const rcsGroup = driver.children.find((o) => o.userData?.rcsGroup);
    expect(rcsGroup.visible).toBe(true);
    expect(rcsGroup.children.find((m) => m.name === 'rcs-bow-port').visible).toBe(true);
    expect(rcsGroup.children.find((m) => m.name === 'rcs-bow-stbd').visible).toBe(false);
    // Powered down hides all RCS flares
    applyImperialManeuver(bank, { strafe: 1, hover: 1 }, 1, { lit: false });
    expect(rcsGroup.visible).toBe(false);
  });
});
