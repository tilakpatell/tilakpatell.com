import { shadowAt } from './worldShadow';

// Generated lights are reused only for the lifetime of a nearby system.
// Never retain an address or a reference to its solids across sector changes.
export function lensStar(light, named, moving) {
  if (!light?.id) return null;
  const star = named[light.id] ?? moving.find(s => s.id === light.id);
  return star?.r > 0 && !star.glow ? star : null;
}

export function createLensCover(fixed, generated) {
  const bodies = [];
  return (eye, star, radius = star.r) => {
    bodies.length = 0;
    for (const s of fixed) if (s && s.id !== star.id && s.r > 0) bodies.push(s);
    for (const b of generated()) if (!b.gone && b.solid) bodies.push(b.solid);
    // Use the same angular overlap as the ship's shadow. A small moon can
    // transit the centre of a large star without switching off its glare.
    const disc = radius === star.r ? star : { ...star, r: radius };
    return shadowAt({ eye, star: disc, bodies, least: 0 })?.k ?? 0;
  };
}
