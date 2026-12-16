// Everything the Projects station says about the owner’s work, and where each
// stop and each of the deck’s consoles stands in it.
//
// The words are the site’s own, read from src/data and never typed again here,
// so the station cannot say something the rest of the site does not:
//   a project bay’s title, stack and lines   its project’s title, stack and bullets (src/data/projects.js)
//   a console’s company, title, place,       its role’s company, title, location, start and end,
//     dates, stack and lines                   stack and bullets (src/data/roles.js)
//   the name, the links, the degree,         profile, education and skills (src/data/profile.js)
//     the languages
// The counts in a sentence (how many bays, how many roles, the first year) are
// counted from the rows below. data.test.js holds all of it.
//
// What is written here is the room: ids, zones, labels, kickers, accents, the
// `here` lines, where the camera stands and looks, and the few words the
// site’s data has no field for, each marked where it is kept.

import { education, profile, skills } from '../../../../../../data/profile';
import { projectById } from '../../../../../../data/projects';
import { fmtMonth, parseMonth, roles } from '../../../../../../data/roles';

export const PROFILE = {
  name: profile.name,
  // (‘GitHub’ and ‘LinkedIn’ are kept here: the site’s data holds each link’s handle and address, not a name for it)
  links: [
    ['GitHub', profile.github.url],
    ['LinkedIn', profile.linkedin.url],
    [profile.site.replace(/^https?:\/\//, ''), profile.site],
  ],
};

// What a project bay says: the site’s record for that project. The lines are
// its bullets, or its summary where it has none.
function project(id) {
  const p = projectById(id);
  if (!p) throw new Error(`station: src/data/projects.js has no project “${id}”`);
  return { title: p.title, stack: [...p.stack], lines: p.bullets?.length ? [...p.bullets] : [p.summary] };
}
const SAYS = {
  gpu: project('gpu-checkpoint-restart'),
  gameboy: project('gameboy-emulator'),
  devspace: project('devspace'),
  oss: project('awesome-copilot'),
};
// (how many stars the repository has, as the site’s own line for it says: “39K-star”; the reference had typed a figure)
export const STARS = `${projectById('awesome-copilot')?.subtitle.match(/(\d+(?:\.\d+)?K)/)?.[1] ?? ''}+`;

// Deck stations sit on an arc around (87, 12); angle in degrees from +x toward +z.
// A row is where a console stands and its colour. They are oldest first, as
// they stand round the arc; the site’s list is newest first, and holds one
// part-time role the deck has no console for.
const CONSOLES = [
  { id: 'src', ang: 160, accent: '#8cffb0' },
  { id: 'pendar', ang: 125, accent: '#ff6a55' },
  { id: 'bose', ang: 90, accent: '#e8eef5' },
  { id: 'rtx', ang: 55, accent: '#6aa8ff' },
  { id: 'aws', ang: 20, accent: '#ffb454' },
];
function roleOf(id) {
  const r = roles.find((x) => x.id === id);
  if (!r) throw new Error(`station: src/data/roles.js has no role “${id}”`);
  return r;
}
export const ROLES = CONSOLES.map(({ id, ang, accent }) => {
  const r = roleOf(id);
  return {
    id,
    org: r.company,
    role: r.title,
    // (the months are the site’s; ‘to’ and ‘present’ are the station’s way of writing a span)
    when: `${fmtMonth(r.start)} to ${r.end ? fmtMonth(r.end) : 'present'}`,
    where: r.location,
    ang,
    accent,
    stack: [...r.stack],
    lines: [...r.bullets],
  };
});

// The numbers a sentence states, counted and not typed: how many project bays,
// how many roles, and the year the oldest of them began.
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const count = (n) => NUMBER[n] ?? String(n);
const Count = (n) => count(n).replace(/^./, (c) => c.toUpperCase());
const BAYS = Object.keys(SAYS).length;
const SINCE = Math.min(...CONSOLES.map(({ id }) => parseMonth(roleOf(id).start).y));

// The hangar, the deck and the exterior are rooms and not projects: their
// titles and their sentences about the station are their own, kept here.
export const STOPS = [
  {
    id: 'hangar',
    zone: 'hangar',
    label: 'Hangar',
    kicker: 'Orbital station TP-01',
    title: 'Hangar bay 01',
    accent: '#ffb454',
    stack: [...skills.find((g) => g.id === 'languages').items],
    lines: [
      `${profile.name}, ${education.degree} at ${education.school}, graduating ${fmtMonth(education.graduation)}.`,
      `${Count(BAYS)} project bays open off the promenade behind you. The observation deck at the far end holds the mission log: ${count(ROLES.length)} roles from ${SINCE} to now.`,
    ],
    here: 'An interceptor on pad 01, sunrise over the limb through the bay field.',
    p: [12, 2.2, 17.5],
    look: [-3, 3.0, -7],
    via: [
      [18.5, 1.9, 12.6],
      [25.5, 1.75, 12],
    ],
  },
  {
    id: 'gpu',
    zone: 'bayC',
    label: 'GPU research',
    kicker: 'Bay C · Research with Prof. Gene Cooperman',
    title: SAYS.gpu.title,
    accent: '#3ee6b0',
    stack: SAYS.gpu.stack,
    lines: SAYS.gpu.lines,
    here: 'Six GPU racks train, checkpoint into the vault, lose a node, and restart from the saved state.',
    p: [36, 1.75, 17.9],
    look: [36, 2.5, 24.5],
    via: [[36, 1.75, 12]],
  },
  {
    id: 'gameboy',
    zone: 'bayA',
    label: 'Game Boy',
    kicker: 'Bay A · Personal project',
    title: SAYS.gameboy.title,
    accent: '#9bbc0f',
    stack: SAYS.gameboy.stack,
    lines: SAYS.gameboy.lines,
    here: 'The handheld runs the CPU tests on its screen. The left panel walks the opcode matrix, the right one draws scanlines.',
    p: [37.4, 1.75, 6.3],
    look: [36, 2.5, -0.7],
    via: [[36, 1.75, 12]],
  },
  {
    id: 'devspace',
    zone: 'bayD',
    label: 'Devspace',
    kicker: 'Bay D · HackBeanpot, 1st place',
    title: SAYS.devspace.title,
    accent: '#6aa8ff',
    stack: SAYS.devspace.stack,
    lines: SAYS.devspace.lines,
    here: 'Three people edit one CUDA file above the Jetson board. The trophy is on the right.',
    p: [58, 1.75, 17.9],
    look: [58, 2.7, 24.6],
    via: [[58, 1.75, 12]],
  },
  {
    id: 'oss',
    zone: 'bayB',
    // (the short label is kept here: the site’s record has the repository’s name for a title and no shorter one)
    label: 'Open source',
    kicker: `Bay B · github/awesome-copilot, ${STARS} stars`,
    title: SAYS.oss.title,
    accent: '#ffc35a',
    stack: SAYS.oss.stack,
    lines: SAYS.oss.lines,
    here: 'A feature branch runs up the commit graph and merges into main, under a gold star for the repo.',
    p: [56.8, 1.75, 6.3],
    look: [58, 2.6, -0.4],
    via: [[58, 1.75, 12]],
  },
  {
    id: 'deck',
    zone: 'deck',
    label: 'Mission log',
    kicker: 'Observation deck',
    title: 'Mission log',
    accent: '#6fd6ff',
    stack: [`${SINCE} to present`],
    lines: [`${Count(ROLES.length)} roles in order around the arc, most recent on the right. Pick one to walk over to its station.`],
    here: '',
    roles: true,
    p: [75.8, 1.9, 10.4],
    look: [90, 2.4, 6.6],
    via: [[72.6, 1.75, 12]],
  },
  {
    id: 'ext',
    zone: 'ext',
    label: 'Exterior',
    kicker: 'Outside the hull',
    title: 'Station exterior',
    accent: '#c9d4e0',
    stack: ['Hangar', `${Count(BAYS)} project bays`, 'Observation deck'],
    lines: [
      'The hull is wrapped around the same rooms you walk through. The hangar field, the two bay windows and the deck glazing open onto the real interior, so what you see through them is what is inside.',
      'Drag to orbit the station. Scroll, or push the stick, to move in or out.',
    ],
    here: 'Sunlit side faces the hangar door. Swing round to the dark side to see the windows against the planet.',
    p: [-36, 37, -98],
    look: [34, 5, 0],
    via: [],
  },
];

export const DECK_C = [87, 12],
  DECK_R = 8.4;
export function rolePos(r) {
  const a = (r.ang * Math.PI) / 180;
  return [DECK_C[0] + Math.cos(a) * DECK_R, DECK_C[1] + Math.sin(a) * DECK_R];
}
