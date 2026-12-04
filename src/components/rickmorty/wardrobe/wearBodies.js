// The wardrobe's bodies in a cast's table, and which body a look is: the
// part of wearing that puts nothing on (no colours, no gear), so it reaches
// no paint. ./wearCore.js lends it on with dressing; a cruiser built in
// another paint (../cruiserPlain.js) takes it from here.
//
// bodyKind(look) → the cast's kind for a look's body
// bodyAsset(look) → the model file's name
// whoOf(look) → whose a look is, by its body
// withWardrobe(opts) → a cast's options with every body of the wardrobe in its table

import { MESHY, RIGGED } from '../portal/meshyCastCore';
import { BODIES, bodyById, whoseBody } from './looks';

const ALL = Object.values(BODIES).flat();
export const bodyKind = (look) => `wd:${look.body}`;
export const bodyAsset = (look) => bodyById(look.body)?.asset ?? look.body;
// whose a look is, by its body (Rick’s when it’s nobody’s, as it always was)
export const whoOf = (look) => whoseBody(look.body) ?? 'rick';

export const withWardrobe = ({ kinds = MESHY, rigged = RIGGED, ...rest } = {}) => ({
  ...rest,
  kinds: { ...kinds, ...Object.fromEntries(ALL.map((b) => [`wd:${b.id}`, { a: b.asset, h: b.h }])) },
  rigged: new Set([...rigged, ...ALL.map((b) => b.asset)]),
});
