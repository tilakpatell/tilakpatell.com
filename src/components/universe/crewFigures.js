// The crews' figures, dressed by the classic wardrobe: who steps out of each
// ship (footFigures.js's PARTY), each one loaded in their looks (loadParty,
// and partyUrl, the file it loads), and the cast a Meshy figure comes from,
// the wardrobe's bodies in it for the cruiser's two (crewCast, MESHY its
// kinds). footScene.js takes them from here; so do the galaxy's worlds, as
// footScene's loadPartyFigure, and the planet flight's walk, through
// shared/crew.js, without the rest of footScene.

import { MESHY, createMeshyCast } from '../rickmorty/portal/meshyCast';
import { bodyAsset, bodyKind, dress, withWardrobe } from '../rickmorty/wardrobe/wear';
import { PARTY, figuresWith } from './footFigures';

export { MESHY, PARTY };
export const { loadParty, partyUrl } = figuresWith({ bodyAsset, bodyKind, dress });
export const crewCast = () => createMeshyCast(withWardrobe());
