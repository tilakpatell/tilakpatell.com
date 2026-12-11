// The authored cast determines who exists here. Walking residents and
// hunters must also have a current position from their simulation.
export function residentFocus(morty, cast, live, preferred = null, canSee = () => true) {
  let best = null, bestDistance = Infinity;
  for (const person of cast) {
    const pose = live?.find(p => p.id === person.id);
    if ((!pose && (person.roams || person.ai?.hunt || person.ai?.wander)) || pose?.dead || pose?.hunting || pose?.visible === false) continue;
    const at = pose ?? person;
    if (Math.abs((at.y ?? person.y ?? 0) - (morty.y ?? 0)) > 2) continue;
    const dx = at.x - morty.x, dz = at.z - morty.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 3.2 || (distance > 0.6 && dx * Math.cos(morty.face) - dz * Math.sin(morty.face) < 0.35 * distance)) continue;
    if (person.id !== preferred && distance >= bestDistance) continue;
    if (!canSee(morty, at)) continue;
    best = { ...person, x: at.x, z: at.z };
    bestDistance = distance;
    if (person.id === preferred) break;
  }
  return best;
}
