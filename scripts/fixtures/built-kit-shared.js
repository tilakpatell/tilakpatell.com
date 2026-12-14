// What the test bay’s two renderers share besides the bay: the picture’s
// one exposure, the bloom’s and the occlusion’s numbers, the pool of real
// lights and how it is handed to a room.
export const EXPOSURE = 1;
export const BLOOM = { strength: 0.22, radius: 0.6, threshold: 1.25 };
export const OCCLUSION = { radius: 0.7, intensity: 0.95, thickness: 1.4, falloff: 1.3 };
export const POOL = { spots: 4, points: 2 };

// the pool set for a room’s lamps: a light with no lamp at nought
export function aim(spots, points, lamps) {
  spots.forEach((l, i) => {
    const r = lamps.spots[i];
    l.intensity = r ? r.strength : 0;
    if (!r) return;
    l.position.fromArray(r.at);
    l.target.position.fromArray(r.to);
    l.target.updateMatrixWorld();
    l.color.set(r.colour);
    l.angle = r.angle;
    l.penumbra = r.soft;
    l.distance = r.reach;
    l.shadow.camera.far = r.reach;
    l.shadow.camera.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
  });
  points.forEach((l, i) => {
    const r = lamps.points[i];
    l.intensity = r ? r.strength : 0;
    if (!r) return;
    l.position.fromArray(r.at);
    l.color.set(r.colour);
    l.distance = r.reach;
  });
}

export const roomAt = (rooms, p) => rooms.find((r) => r.contains(p)) ?? null;
