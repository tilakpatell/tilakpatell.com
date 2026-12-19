// What Hogwarts’s people say aloud (the arrival, the Sorting Hat, the castle’s
// staff, ghosts and portraits, Peeves, the lessons, Malfoy’s duels and Lee
// Jordan’s Quidditch commentary), for scripts/voices to make in each speaker’s
// own voice. HogwartsWorld.jsx passes hogwartsVoice(who, name) to the kit’s
// Bubble so every spoken line plays here once recorded, while books, stars,
// spellbook pages and third-person narration stay read on screen.

import { SAYS as BUCKBEAK } from './rules/buckbeak';
import { SAYS as CHARMS } from './rules/charms';
import { PEEVES_LINES } from './rules/curfew';
import { SHAPES } from './rules/divination';
import { FOE_LINES } from './rules/duel';
import { HOOCH } from './rules/flight';
import { SAYS as HERBOLOGY } from './rules/herbology';
import { HEADS, hintFor } from './rules/houses';
import { LINES, NAMES } from './rules/lines';
import { FAT_LADY, SUBJECTS } from './rules/portraits';
import { SNAPE } from './rules/potions';
import { LINES as QUIDDITCH } from './rules/quidditch';
import { VOICED as REMEMBER } from './rules/remember';
import { KNOCKER, RIDDLES } from './rules/riddles';
import { HOUSE_IDS, HOUSES, sort } from './rules/sorting';
import { SAYS as TRANSFIGURATION } from './rules/transfiguration';

const PORTRAIT_VOICE = Object.freeze({
  cadogan: 'cadogan',
  violet: 'portraitlady',
  teague: 'portraitlady',
  ash: 'portraitlady',
  gorse: 'portraitlady',
  monks: 'portraitgent',
  quill: 'portraitgent',
  thwaite: 'portraitgent',
  tufts: 'portraitgent',
  sleeper: 'portraitgent',
  fenwick: 'portraitgent',
  spaniel: null,
});

const HEAD_VOICE = Object.freeze({
  'head-gryffindor': 'mcgonagall',
  'head-slytherin': 'snape',
  'head-ravenclaw': 'flitwick',
  'head-hufflepuff': 'sprout',
});

const BY_NAME = Object.freeze({
  ...Object.fromEntries(Object.entries(NAMES).filter(([k]) => k !== 'baron').map(([k, v]) => [v, k])),
  Malfoy: 'malfoy',
  'Lee Jordan': 'leejordan',
  [FAT_LADY.name]: 'fatlady',
  [KNOCKER.name]: 'knocker',
  ...Object.fromEntries(SUBJECTS.filter((s) => PORTRAIT_VOICE[s.id]).map((s) => [s.name, PORTRAIT_VOICE[s.id]])),
});

const SILENT_WHO = new Set(['baron', 'stars', 'book', 'portrait:spaniel']);

// The canonical voice id for a Hogwarts line’s speaker, or null for non-spoken
// bubbles (stars, library books, spellbook pages, the Bloody Baron’s chains).
export function hogwartsVoice(who, name) {
  if (who) {
    if (SILENT_WHO.has(who)) return null;
    if (Object.hasOwn(HEAD_VOICE, who)) return HEAD_VOICE[who];
    if (who.startsWith('portrait:')) {
      const id = who.slice('portrait:'.length);
      return Object.hasOwn(PORTRAIT_VOICE, id) ? PORTRAIT_VOICE[id] : null;
    }
    if (who === 'fatlady' || who === 'knocker' || who === 'malfoy' || who === 'leejordan' || Object.hasOwn(NAMES, who)) return who;
  }
  return name && Object.hasOwn(BY_NAME, name) ? BY_NAME[name] : null;
}

const dedupe = (rows) => {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    if (!row.who || !row.text) continue;
    const key = `${row.who}|${row.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
};

const HOUSE_NAMES = HOUSE_IDS.map((id) => HOUSES[id].name);

// Every Sorting Hat verdict (THOUGHT, NEARLY, CALL) reachable from the three questions
const sortingLines = () => {
  const texts = new Set();
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      for (let c = 0; c < 4; c++) {
        for (const text of sort([a, b, c]).said) texts.add(text);
      }
    }
  }
  return [...texts].map((text) => ({ who: 'hat', text }));
};

const quidditchLines = () => {
  const out = [];
  for (const set of Object.values(QUIDDITCH)) {
    for (const template of set) {
      if (template.includes('{us}') || template.includes('{them}')) {
        for (const us of HOUSE_NAMES) {
          for (const them of HOUSE_NAMES) {
            if (us === them) continue;
            out.push({ who: 'leejordan', text: template.replaceAll('{us}', us).replaceAll('{them}', them) });
          }
        }
      } else {
        out.push({ who: 'leejordan', text: template });
      }
    }
  }
  return out;
};

const divinationLines = () => {
  const out = [{ who: 'trelawney', text: 'Swirl, turn it over, and turn it back. Now. Tell me what you see. Do not be afraid. Be a little afraid.' }];
  for (const { doom } of Object.values(SHAPES)) {
    out.push({ who: 'trelawney', text: doom });
    out.push({ who: 'trelawney', text: `${doom} You have the Sight, my dear, or something like it.` });
    out.push({ who: 'trelawney', text: `${doom} The Inner Eye is shy in you. It will come, or it will not.` });
  }
  return out;
};

export const VOICELINES = Object.freeze(
  dedupe([
    // Malfoy’s living-cast callbacks and duel lines
    ...REMEMBER,
    ...Object.values(FOE_LINES).map((text) => ({ who: 'malfoy', text })),
    // Staff, ghosts, Hat, Peeves, prefect, house-elf (excluding the Bloody Baron’s narration)
    ...Object.entries(LINES)
      .filter(([who]) => who !== 'baron')
      .flatMap(([who, map]) => Object.values(map).map((text) => ({ who, text }))),
    // Sorting Hat verdicts
    ...sortingLines(),
    // Heads of house reacting to points
    ...Object.entries(HEADS).flatMap(([house, head]) => [
      { who: HEAD_VOICE[`head-${house}`], text: head.won },
      { who: HEAD_VOICE[`head-${house}`], text: head.lost },
    ]),
    // Curfew Peeves lines
    ...[...PEEVES_LINES.open, ...PEEVES_LINES.cloaked].map((text) => ({ who: 'peeves', text })),
    // Kitchens (Hufflepuff house-elf greetings)
    { who: 'elf', text: 'You’re from next door! Sit, sit. Pie, and a treacle tart for later, and some for your friends.' },
    { who: 'elf', text: 'Another? Of course. Take two, and the custard.' },
    // Flying lesson (Madam Hooch)
    ...Object.values(HOOCH).map((text) => ({ who: 'hooch', text })),
    // Potions lesson (Professor Snape)
    { who: 'snape', text: 'There will be no foolish wand-waving here. Read the board.' },
    ...HOUSE_NAMES.flatMap((house) => [
      { who: 'snape', text: SNAPE.melted.replace('{house}', house) },
      { who: 'snape', text: SNAPE.done.replace('{house}', house) },
    ]),
    // Charms lesson (Professor Flitwick; skipping third-person done narration)
    { who: 'flitwick', text: 'Swish and flick. Hold it for the swish, let go for the flick, and mind the beat.' },
    ...[CHARMS.perfect, CHARMS.good, CHARMS.miss, `${CHARMS.jab} ${CHARMS.burnt}`, CHARMS.burnt].map((text) => ({ who: 'flitwick', text })),
    // Transfiguration lesson (Professor McGonagall; skipping third-person done narration)
    { who: 'mcgonagall', text: 'Look at the match until you know it. Then see the needle, and let go when you can.' },
    ...[TRANSFIGURATION.good, TRANSFIGURATION.close, TRANSFIGURATION.early, 'Too long. It slipped back. You can’t hold a change by force.'].map((text) => ({ who: 'mcgonagall', text })),
    // Herbology lesson (Professor Sprout; skipping third-person narration)
    { who: 'sprout', text: 'Earmuffs on, everyone. And I mean on. Firmly.' },
    ...[HERBOLOGY.muffsOff, HERBOLOGY.done].map((text) => ({ who: 'sprout', text })),
    // Buckbeak lesson (Hagrid; skipping third-person bowing/home narration)
    { who: 'hagrid', text: 'Hippogriffs are proud. Never insult one. Walk up slow, bow, and wait for him to bow back.' },
    ...[BUCKBEAK.close, BUCKBEAK.bowed, BUCKBEAK.rear, BUCKBEAK.wary, BUCKBEAK.ride].map((text) => ({ who: 'hagrid', text })),
    // Divination lesson (Professor Trelawney)
    ...divinationLines(),
    // Quidditch commentary (Lee Jordan)
    ...quidditchLines(),
    // The Fat Lady, the eagle knocker and the speaking staircase portraits
    ...[FAT_LADY.ask, FAT_LADY.right, ...FAT_LADY.wrong, FAT_LADY.sulk, FAT_LADY.back, 'Not your tower, dear. Unless you know the password, of course.'].map((text) => ({ who: 'fatlady', text })),
    ...[KNOCKER.right, KNOCKER.wrong, KNOCKER.third, ...RIDDLES.map((r) => r.ask), ...RIDDLES.map((r) => hintFor('ravenclaw', r, 1)).filter(Boolean)].map((text) => ({ who: 'knocker', text })),
    ...SUBJECTS.filter((s) => PORTRAIT_VOICE[s.id]).map((s) => ({ who: PORTRAIT_VOICE[s.id], text: s.line })),
  ]),
);
