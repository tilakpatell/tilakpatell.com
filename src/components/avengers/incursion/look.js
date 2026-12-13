// The incursion's look (components/worlds/looks.js): its own. Two Earths
// drawn by their own shaders (./nodes.js: the day and night maps, the air's
// scatter, the clouds, the melt), linear and over one where they glow; the
// runtime's chain blooms the melt and tone maps the frame once, at its end, filmic.

export const LOOK = {
  art: 'own',
  tone: 'none',
  bloom: { threshold: 1, strength: 0.8, radius: 0.55 },
  why: {
    art: 'the Earths’ own shaders: the Earth world’s maps, the air, the clouds, the melt in the crust',
    tone: 'not the house’s Neutral but a filmic one (ACES, set in ./scene.js, applied by the chain’s output): the contact’s white-hot core clips to white while the planets keep their colour',
  },
};
