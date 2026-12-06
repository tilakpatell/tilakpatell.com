// The party's one light for its moments: the boom's fireball, the flame
// jets on a drop and the strobe each used to be a point light of their own,
// at nothing nearly all night but still paid for on every lit pixel of every
// frame (a forward renderer shades each light whether it's on or not). Now
// each says what it wants each frame, and the one light the party keeps for
// them is whichever wants most. Pure, tested; ./heroset.js keeps the light
// (none on low detail, where they glow and light nothing).
//
// createWants() → { want(id, w), loudest() }
//   w: { intensity, hex, at: [x, y, z], distance, decay } (intensity 0, or
//   no w, for nothing wanted); loudest() → the w with the most intensity
//   this frame, or null when none wants any

export function createWants() {
  const wants = new Map();
  return {
    want(id, w) {
      if (w && w.intensity > 0) wants.set(id, w);
      else wants.delete(id);
    },
    loudest() {
      let best = null;
      for (const w of wants.values()) if (!best || w.intensity > best.intensity) best = w;
      return best;
    },
  };
}
