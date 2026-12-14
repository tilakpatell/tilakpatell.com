// The Falcon explorer’s look (components/worlds/looks.js): a film-model
// study in a document of its own (falcon/index.html), opened from the
// Shipyard. The hull wears its two deck maps through its own shader and the
// two sets their scans, under lamps set by hand for ACES, on a canvas with
// no post, so no bloom: the glows are sprites.

export const LOOK = {
  art: 'own',
  tone: 'none',
  bloom: false,
  why: {
    art: 'a viewer of one ship, not a world: the hull’s paint, wear and cavities are mixed in its own shader from the model’s baked data, and the cockpit and hold are sets built for it',
    tone: 'ACES on its own canvas, not the house mapper: its key, rim and practical lamps were set for that curve, and a saved still must match the screen',
  },
};
