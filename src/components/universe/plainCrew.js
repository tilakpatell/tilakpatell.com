// The crews' figures for a world of another art: who steps out of each ship
// (footFigures.js's PARTY), each in their own model and in the body the
// wardrobe has them in, as a landing on the map loads them
// (crewFigures.js), but plainly lit. The Meshy cast's two (the cruiser's
// Rick and Morty) come from the cast in its plain paint (rickmorty's face,
// shared/plain.js) where the map's come down a toon ramp, and nothing of the
// wardrobe is put on: its gear is painted in that ramp. So the planet
// flight's walker is the figure the map's landing walks, in the flight's
// own light, and the flight stays one art (docs/health/RULES.md).
//
// loadCrewFigure(spec, { cast, make, load }) → Promise<a figure (footFigures.js's) | null>:
//   one of a crew alone. A cast made for it goes with the figure (its dispose).

import { MESHY, bodyAsset, bodyKind, createPlainCast, withWardrobe } from '../rickmorty/shared/plain';
import { figuresWith } from './footFigures';

const unworn = () => () => {};
const plain = figuresWith({ bodyAsset, bodyKind, dress: unworn });

export async function loadCrewFigure(spec, { cast = null, make = () => createPlainCast(withWardrobe()), load = plain.loadParty } = {}) {
  const meshy = spec?.src?.meshy ?? null;
  const own = meshy && !cast ? make() : null;
  const from = cast ?? own;
  try {
    // (the cast loads by asset: a kind that is another's body is that one's file)
    if (meshy) await from.load(null, [MESHY[meshy]?.a ?? meshy]);
    const fig = await load(spec, from);
    if (!fig?.model) {
      own?.dispose?.();
      return null;
    }
    if (own) {
      const end = fig.dispose;
      fig.dispose = () => {
        end?.();
        own.dispose?.();
      };
    }
    return fig;
  } catch (e) {
    own?.dispose?.();
    throw e;
  }
}
