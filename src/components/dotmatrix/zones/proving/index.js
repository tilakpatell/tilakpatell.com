// The proving ground: an empty plaza and the path to it, the zone the ground
// and the registry were built against (the design: docs/superpowers/specs/
// 2026-12-15-dot-matrix-gaming-world-design.md, "The order of work"). It
// draws one marker stone at its centre so a visit can find it; the real zones
// take its place, and it goes once the first of them is on the ground.

import { defineZone } from '../registry.js';

export default defineZone({
  id: 'proving',
  name: 'The proving ground',
  centre: [0, 0],
  plaza: { shape: 'disc', radius: 60, level: 0, edge: 30 },
  paths: [{ points: [[0, 0], [260, -180], [520, -240]], width: 6 }],
  water: [{ shape: 'line', points: [[-1500, -900], [-700, -400], [-300, 300], [400, 900], [1500, 1300]], width: 14, depth: 2.5 }],
  surface: { plaza: 'gravel', path: 'gravel' },
  async build({ THREE, heightAt, material }) {
    const group = new THREE.Group();
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 2.2, 7), material({ color: 0x8a857c, roughness: 0.9 }));
    stone.position.set(0, heightAt(0, 0) + 1.1, 0);
    stone.castShadow = stone.receiveShadow = true;
    group.add(stone);
    return { group, update() {}, dispose: () => stone.geometry.dispose() };
  },
});
