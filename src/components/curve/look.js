// The Curve's look (components/worlds/looks.js): its own. Space as the show
// draws it: flat colour, crisp stars, shapes with clean edges and no glow
// past their own, so the renderer maps no tone and nothing blooms. The worlds
// are the universe map's own (universe/planets.js), in their flat bands.

export const LOOK = {
  art: 'own',
  tone: 'none',
  bloom: false,
  why: {
    art: 'space as the show draws it: a layered aurora, pin stars and depth-shifting landscapes in the Curve’s luminous boundary, the worlds the universe map’s own shaders',
    tone: 'flat colours drawn as they are meant: no tone mapper rounds them off',
  },
};
