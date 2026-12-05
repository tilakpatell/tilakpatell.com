// The exhibits' props: each a group about a metre across, standing on y = 0,
// for its glass case. They are modelled in ./props/ by what they are (./props/kit.js
// is what they're built with): Exhibit Zero's square glasses, the snacks
// never eaten, a film reel, a speech bubble, a bowl of hot cereal, a laptop
// on its blue screen, the shoe a toe came through, a clapperboard, a
// briefcase, a red shopping bag at 4 a.m., a broken heart, a television and
// a question mark.
//
// makeProp(kind, exhibit) → Promise<Group>: the prop for an exhibit's `prop`
// (the snacks, for a kind there is no model of)

import { bag, glasses, shoe } from './props/wear';
import { cereal, snacks } from './props/food';
import { clapper, reel, tv } from './props/film';
import { briefcase, laptop } from './props/desk';
import { heart, question, speech } from './props/signs';

const MAKERS = { glasses, snacks, reel, speech, cereal, laptop, shoe, clapper, briefcase, bag, heart, tv, question };

export async function makeProp(kind, ex) {
  const make = MAKERS[kind] ?? snacks;
  return make(ex);
}
