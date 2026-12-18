// The HUD's scale a hand starts at (the game UI's design, §3.5, A27): 1.25 with a controller in the hand and 1 by keys
// and by touch; once changed, the setting is the visitor's and is kept. Pure.
//
//   HAND_SCALE: { pad, keys, touch };  isPad(hand): a controller's family (letters, shapes, diamond)
//   scaleFor({ hand, kept }) → the scale: the visitor's kept one, else the hand's

export const HAND_SCALE = Object.freeze({ pad: 1.25, keys: 1, touch: 1 });

export const isPad = (hand) => hand !== 'keys' && hand !== 'touch';

export const scaleFor = ({ hand = 'keys', kept = null } = {}) => kept ?? (isPad(hand) ? HAND_SCALE.pad : HAND_SCALE[hand] ?? 1);
