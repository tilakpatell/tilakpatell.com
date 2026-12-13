// The incursion's look (components/worlds/looks.js): its own. Two Earths
// drawn by their own shaders (./nodes.js: the day and night maps, the air's
// scatter, the clouds, the melt), linear and over one where they glow; the
// runtime's chain blooms the melt and tone maps the frame once, at its end.

export const LOOK = {
  art: 'own',
  tone: 'house',
  bloom: { threshold: 1, strength: 0.55, radius: 0.5 },
  why: {
    art: 'the Earths’ own shaders: the Earth world’s maps, the air, the clouds, the melt in the crust',
  },
};
