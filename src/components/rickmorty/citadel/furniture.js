// The plants from Planet Squanch and the station's furniture share one
// set of meshes per model across the concourse, wherever Rick walks.
import * as THREE from 'three';
import { createModels } from '../../../lib/models';
import { toonify } from '../portal/toon';
import { BENCHES, DESKS, PLANTERS, benchSpots } from './layout';

export async function dressConcourse(parent, station) {
  const plants = createModels({ base: '/models/c137/rm/sm' });
  const [suckulent, chair, computer] = await Promise.all([
    plants.load('suckulent'),
    station?.load('station-chair'),
    station?.load('station-computer-wide'),
  ]);
  const furniture = new THREE.Group();
  furniture.name = 'concourse-furniture';
  const pose = new THREE.Object3D();
  const stand = (library, model, tall, places) => {
    if (!model) return;
    const copies = library.instanced(model, places.length, { scale: tall / model.size.y });
    places.forEach(([x, y, z, turn], i) => {
      pose.position.set(x, y, z);
      pose.rotation.y = turn;
      pose.updateMatrix();
      copies.setMatrixAt(i, pose.matrix);
    });
    copies.commit();
    copies.addTo(furniture);
  };
  stand(plants, suckulent, 2.12, PLANTERS.map(([x, z], i) => [x, 0.85, z, i * 1.9]));
  // The crowd sits at these spots and faces the core.
  const seats = BENCHES.flatMap((b) => benchSpots(b).map(([x, z]) => [x, 0, z, Math.atan2(-b.x, -b.z)]));
  stand(station, chair, 0.9, seats);
  const desk = DESKS.customs;
  stand(station, computer, 0.68, [-0.8, 0.8].map((dx) => [desk.x + dx, 1.16, desk.z, Math.PI]));
  toonify(furniture);
  parent.add(furniture);

  return {
    seats: Boolean(chair),
    computers: Boolean(computer),
    dispose() {
      furniture.removeFromParent();
      // Each batch owns its toon material and instance buffers. The model
      // libraries own the textures and geometry shared by the instances.
      const materials = new Set();
      furniture.traverse((o) => {
        if (!o.isInstancedMesh) return;
        o.dispose();
        for (const m of [o.material].flat()) materials.add(m);
      });
      for (const m of materials) m.dispose();
      plants.dispose();
    },
  };
}
