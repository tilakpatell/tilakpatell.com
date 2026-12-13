import { Vector3 } from 'three';

function shown(group) {
  if (!group?.parent) return false;
  for (let node = group; node; node = node.parent) if (!node.visible) return false;
  return true;
}

// These chapters stage the same character in several places and costumes.
// Ask the drawn cast, including its parent set and elevation, every time.
export function chapterCast(people) {
  const from = new Vector3(), to = new Vector3();
  return (avatar) => {
    if (!shown(avatar?.group)) return null;
    avatar.group.getWorldPosition(from);
    let best = null, distance = 2.8 ** 2;
    for (const [name, actor] of people) {
      if (actor === avatar || !shown(actor?.group)) continue;
      actor.group.getWorldPosition(to);
      const d = from.distanceToSquared(to);
      if (d < distance) { distance = d; best = name; }
    }
    return best;
  };
}
