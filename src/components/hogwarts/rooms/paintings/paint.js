// One picture painted into a rectangle of a canvas (an atlas’s cell, ./atlas.js):
// the context scaled so the picture is a thousand units wide whatever the
// tier paints it at, the kind’s painter called (a portrait, a landscape, a
// still life, a hunt, a feast, a map, a star chart, a plate of a plant or a
// beast, a tapestry), and the years laid over it as befits what it is (an
// oil gets varnish and cracks, a print on paper gets foxing and no cracks,
// a tapestry its weave).
//
//   paintSubject(g, subject, { x, y, w, h }) (subject: rules/paintings.js’s, with its seed)

import { age, rand } from './brush';
import { portrait } from './sitters';
import { feast, hunt, landscape, stillLife } from './scenes';
import { botany, creature, map, stars } from './plates';
import { tapestry } from './tapestry';

const PAINTERS = { portrait, landscape, stilllife: stillLife, hunt, feast, map, stars, botany, creature, tapestry };
// (what the years do to each: oils yellow and crack, paper foxes, wool fades)
const AGE = {
  oil: { varnish: 0.16, cracks: 70, weave: 0.045, dirt: 0.5 },
  paper: { varnish: 0.04, cracks: 0, weave: 0, dirt: 0.25 },
  wool: { varnish: 0.05, cracks: 0, weave: 0, dirt: 0.35, tone: '#806040' },
};
const MEDIUM = { map: 'paper', stars: 'paper', botany: 'paper', creature: 'paper', tapestry: 'wool' };

export function paintSubject(g, subject, { x = 0, y = 0, w, h }) {
  const rnd = rand(subject.seed ?? 1);
  const U = 1000;
  const k = w / U;
  const H = h / k;
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.scale(k, k);
  g.lineJoin = 'round';
  const painter = PAINTERS[subject.kind] ?? portrait;
  painter(g, rnd, U, H, subject);
  const medium = MEDIUM[subject.kind] ?? 'oil';
  age(g, rnd, U, H, { ...AGE[medium], px: 1 / k, ...(subject.wear ?? {}) });
  g.restore();
}
