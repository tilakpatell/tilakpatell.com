// Everything the Home station says, by the names his runner’s content.js
// gave it (PROFILE, EDUCATION, SKILLS, FOCUS, ROLES, PAGES, WORLDS), read
// from the site’s own data and never typed again here, so the concourse
// cannot say something the rest of the site does not:
//   the name, who, what now, the focus, off the clock,   the profile (src/data/profile.js)
//     the links
//   the school, its place, the degree, the grade, the     education (src/data/profile.js)
//     month he graduates, the coursework
//   the three rows of skills, the focus areas            skills, focusAreas (src/data/profile.js)
//   each role’s company, short title and months          roles (src/data/roles.js)
//   the six stations, their names, lines and colours,    the universe’s own stations and worlds
//     and the worlds beyond, their names and places        (universes.js: what the map and the pages say)
// data.test.js holds each to its record. What is written here is the room’s:
// a role’s colour on the screen, and the postcards’ colours (their words are
// the concourse’s own, as the site’s Home has always had them).

import { education, focusAreas, profile, skills } from '../../../../../../data/profile';
import { fmtMonth, fmtRange, roles } from '../../../../../../data/roles';
import { UNIVERSES } from '../../../../universes';
import { homeCards } from '../../../homeWords';

export const PROFILE = Object.freeze({
  name: profile.name,
  identity: profile.identity,
  lead: profile.lead,
  focus: profile.focus,
  offClock: profile.offClock,
  // (‘GitHub’ and ‘LinkedIn’ are kept here: the site’s data holds each link’s handle and address, not a name for it)
  links: Object.freeze([
    ['GitHub', profile.github.url],
    ['LinkedIn', profile.linkedin.url],
    [profile.site.replace(/^https?:\/\//, ''), profile.site],
  ]),
});
export const EDUCATION = Object.freeze({
  school: education.school,
  where: education.location,
  degree: education.degree,
  gpa: `GPA ${education.gpa}`,
  grad: fmtMonth(education.graduation),
  coursework: Object.freeze([...education.coursework]),
});
export const SKILLS = Object.freeze(skills.map((s) => Object.freeze({ label: s.label, items: Object.freeze([...s.items]) })));
export const FOCUS = Object.freeze(focusAreas.map((f) => Object.freeze({ title: f.title, body: f.body })));

// (a role’s colour on the screen room’s slide: the room’s, his; the site’s data has none)
export const ROLE_ACCENT = Object.freeze({ aws: '#ff9900', rtx: '#6aa8ff', bose: '#e6e6e6', pendar: '#ff5a4a', empowerreg: '#5fe0d0', src: '#b98cff' });
/** Newest first, as the site lists them. */
export const ROLES = Object.freeze(roles.map((r) => Object.freeze({ id: r.id, org: r.company, shortTitle: r.shortTitle, when: fmtRange(r), accent: ROLE_ACCENT[r.id] ?? '#ffd27a' })));

/** The site’s six pages: one station each, with its sign’s line and its colour on the ring. */
export const PAGES = Object.freeze(UNIVERSES.filter((u) => u.kind === 'core').map((u) => Object.freeze({ id: u.id, label: u.label, line: u.sign[1], accent: u.accent })));
/** The worlds beyond the home system, as the map labels them: [its name, its place, its colour]. */
export const WORLDS = Object.freeze(UNIVERSES.filter((u) => u.kind === 'fandom').map((u) => Object.freeze([u.label, u.world, u.accent])));

// The orrery’s words: its panel’s line and foot and what turning it says are its card’s (places/homeWords.js), so
// the wall and the card E opens there say the same thing of what the stations go round.
const ORRERY_CARD = homeCards('home').orrery;
export const ORRERY = Object.freeze({ line: ORRERY_CARD.panel.lines[0], foot: ORRERY_CARD.panel.foot, said: ORRERY_CARD.card.lines[0] });
/** What a look through the gallery’s telescope says: his line, the worlds the map’s. */
export const SCOPE_SAYS = `The planet turns below the station. Beyond the home system lie ${WORLDS.length} worlds: ${WORLDS.map((w) => w[1]).join(', ')}.`;

// The six postcards: the concourse’s own words (the site’s Home has had them since its postcards were put out),
// each from a world: [id, its world (places/homeCast.js’s WORLDS), the card’s face, what it says, its colour]
export const POSTCARDS = Object.freeze(
  [
    ['c137', 'c137', 'From the Citadel', 'The gift shop sells portal guns. Do not buy the portal gun.', '#ff5a5a'],
    ['shire', 'middleearth', 'From the Shire', 'Second breakfast was excellent. Elevenses, better.', '#8fb56a'],
    ['castle', 'hogwarts', 'From the castle', 'The stairs moved twice before lunch. The owls send their regards.', '#f6c343'],
    ['rim', 'galaxy', 'From the Outer Rim', 'Two suns, sand everywhere. Wish you were here. Bring water.', '#ffe81f'],
    ['scranton', 'office', 'From Scranton', 'The paper is very good. Ask anyone. Ask everyone.', '#e9e4d6'],
    ['desert', 'albuquerque', 'From the desert', 'The sky at dawn is something else. Call before you visit.', '#5fe0d0'],
  ].map(([id, world, title, text, colour]) => Object.freeze({ id: `postcard-${id}`, world, title, text, colour, line: `${title}: ${text[0].toLowerCase()}${text.slice(1)}` })),
);
