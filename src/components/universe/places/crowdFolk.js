// Who a station's crowd is drawn from: extras, each a body already in the
// repository on Meshy's 24-bone skeleton (lib/three/crowd.js bakes them), by
// the family of the place. A crowd has no names, no memories and no lines
// (the living cast's, docs/superpowers/HANDOFF-living-cast.md): so nobody
// named is in it (Rick, Han, Gandalf are cast rows, never twice in a room),
// only kinds of people. Heights as the cast's own tables state them
// (homeCast.js's FOLK, lib/cast/bodies.js's BODIES), never resized to fit. Pure.
//
//   BODIES: { [id]: { family, url, lo?, walk?, tall, from } }
//     family: 'own' (the universe's eight), 'sw' (Star Wars' species), 'rm' (Rick and Morty's kinds)
//     lo: a far cut on the same skeleton, where one was made; walk: a walk of the body's own (a clip file)
//     from: where its height is stated
//   MIX: { [place family]: { [body family]: share } }   who turns up where: a home station has visitors from
//     every family; a generated station is its family's own, with a few from the other two
//   bodiesOf(family) → [id …] the bodies a family has, in a stable order
//   pickBody(rand, place) → a body id for one person at a place of that family (`rand` a seeded () → 0…1)

import { BODIES as CAST, fileOf } from '../../../lib/cast/bodies';
import { FOLK } from './homeCast';

const own = (id) => Object.freeze({ family: 'own', url: FOLK[id].url, lo: FOLK[id].lo, walk: FOLK[id].clips?.walk, tall: FOLK[id].tall, from: 'homeCast.js FOLK' });
// (Star Wars' species: their heights the cast table's; the Mon Calamari is the table's `ackbar` row, a species body)
const sw = (id) => Object.freeze({ family: 'sw', url: fileOf(CAST[id]), tall: CAST[id].tall, from: 'lib/cast/bodies.js BODIES' });
// (Rick and Morty's kinds, rigged in public/games/meshy/: Meeseeks' height homeCast.js
// states; the rest are said here, against Rick's 1.83 m there, as the show draws them beside him)
const rm = (id, tall, from = 'as the show draws it beside Rick (1.83 m, homeCast.js)') => Object.freeze({ family: 'rm', url: `/games/meshy/${id}.glb`, tall, from });

export const BODIES = Object.freeze({
  brakk: own('brakk'),
  lumen: own('lumen'),
  mossa: own('mossa'),
  orrin: own('orrin'),
  quill: own('quill'),
  sable: own('sable'),
  tikk: own('tikk'),
  vex: own('vex'),
  moncal: sw('ackbar'),
  twilek: sw('twilek'),
  rodian: sw('rodian'),
  bith: sw('bith'),
  aqualish: sw('aqualish'),
  ugnaught: sw('ugnaught'),
  tusken: sw('tusken'),
  mustafarian: sw('mustafarian'),
  neimoidian: sw('neimoidian'),
  aide: sw('lobot'),
  meeseeks: rm('meeseeks', FOLK.meeseeks.tall, 'homeCast.js FOLK'),
  gromflomite: rm('gromflomite', 1.8),
  gazorpian: rm('gazorpian', 2.2),
  glipglop: rm('glipglop', 1.5),
  crocubot: rm('crocubot', 2.0),
  atlantean: rm('atlantean', 1.85),
  amishcyborg: rm('amishcyborg', 1.78),
});

export const MIX = Object.freeze({
  home: Object.freeze({ own: 3 / 8, sw: 3 / 8, rm: 2 / 8 }),
  own: Object.freeze({ own: 0.8, sw: 0.1, rm: 0.1 }),
  sw: Object.freeze({ own: 0.1, sw: 0.8, rm: 0.1 }),
  rm: Object.freeze({ own: 0.1, sw: 0.1, rm: 0.8 }),
});

const BY = Object.freeze(Object.fromEntries(['own', 'sw', 'rm'].map((f) => [f, Object.freeze(Object.keys(BODIES).filter((id) => BODIES[id].family === f))])));
export const bodiesOf = (family) => BY[family] ?? [];

export function pickBody(rand, place) {
  const mix = MIX[place] ?? MIX.home;
  let r = rand();
  let family = 'own';
  for (const [f, k] of Object.entries(mix)) {
    family = f;
    if ((r -= k) < 0) break;
  }
  const ids = BY[family];
  return ids[Math.min(ids.length - 1, Math.floor(rand() * ids.length))];
}
