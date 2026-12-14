// Railway paving, dressed stone and boards run continuously across the merged set.
// Position-based UVs keep the real scale across the pierced walls, ramp and coping.
import * as THREE from 'three';
import { budget } from '../../../../lib/device';
import { abs, clamp, materialColor, materialRoughness, max, normalGeometry, positionGeometry, select, texture, vec2 } from 'three/tsl';

export function arrivalSurface(kit, maps, role, colour, metres, roughness, alongKeel = false) {
  const material = kit.paint(colour, { rough: roughness });
  if (typeof document === 'undefined') return material;
  if (!maps.has(role)) {
    const map = new THREE.TextureLoader().load(`/cc0/hogsmeade/${role}.webp`);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = budget().aniso; // (the tier's: 16 on a desktop, where a fixed 4 blurred boards at a slant)
    maps.set(role, map);
  }
  const p = positionGeometry.div(metres);
  const n = abs(normalGeometry);
  const at = select(n.x.greaterThan(max(n.y, n.z)), p.zy, select(n.y.greaterThan(n.z), p.xz, p.xy));
  // The photographed boards run along V. The bench and carriage boards run along the track, X.
  // A hull has its bow along local -Z. Keep its boards on the hull as the instances sail and rock.
  const hull = select(n.z.greaterThan(max(n.x, n.y)), p.xy, vec2(select(n.y.greaterThan(n.x), p.x, p.y), p.z));
  const grain = texture(maps.get(role), alongKeel ? hull : role === 'wood' ? at.yx : at);
  material.colorNode = materialColor.mul(grain);
  // Dark seams stay matte. Worn stone faces and varnished grain catch the moving lamps.
  material.roughnessNode = clamp(materialRoughness.add(grain.r.oneMinus().mul(0.24)).sub(0.14), 0.25, 1);
  return material;
}
