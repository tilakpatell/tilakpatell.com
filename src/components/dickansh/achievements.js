// The world's achievements. Most are earned by going somewhere in it, and
// kept on this device (EARNED). The last two are his alone: nobody visiting
// can earn them for him, so they stay locked here until he does.
//
// earn(have, what, exhibits) → the ids earned so far with `what` added: the
// world tells it each place the camera goes ('universe' for crossing over,
// an exhibit's index, 'doc', 'friends', a terrace's name, 'pc' for the
// net centre's computer used), and what's done in the hall and at the
// computer ('seat' for sitting down, 'party' for a video on while sat,
// 'crash' for the computer falling over) and at the Tiffin House on the
// court (./tiffin/run.js: 'tiffin' for a meal eaten and paid for, 'cook'
// for a day worked in its kitchen, 'dosa' for a day graded S or A, 'usual'
// for a regular served their usual well, 'streak' for five in a row at the
// pass, 'owner' for the last rank; 'entry' for
// the hero's entry watched through, 'granby' for getting there, 'afoot' for
// walking it, 'rounds' for every one of its places, 'mass' for the mass
// meter filled: ./mass.js, 'mela' for the fair down the street, and the
// mela's games' three, ./melagames/MelaGames.jsx: 'games' for playing every
// one, 'metre' for a metre of coffee kept, 'meter' for the auto gone by the
// meter; and 'at:<place>' for each place at the party arrived at, for his
// trail: ./trail.js, whose stamps it keeps here too, with 'trail' once
// they're all)

import { nameOf } from './names';
import { progress, stampNews, stampsFor } from './trail';

export const EARNED = 'tp-dickansh-earned';

export const ACHIEVEMENTS = [
  { id: 'universe', name: 'Stepped through', how: 'Cross the portal.' },
  { id: 'tour', name: 'Museum regular', how: 'Stand at every exhibit.' },
  { id: 'doc', name: 'Read the fine print', how: 'Open the list.' },
  { id: 'towels', name: 'Never dropped it', how: 'Find the towel area.' },
  { id: 'talkies', name: 'First day, first show', how: 'Find the picture hall.' },
  { id: 'seat', name: 'House full, seat found', how: 'Walk into the picture hall and sit down.' },
  { id: 'party', name: 'Watch party', how: 'Put a video on from your seat.' },
  { id: 'pc', name: '₹20 well spent', how: 'Use the net centre’s computer.' },
  { id: 'crash', name: 'Have you tried turning it off', how: 'Shut the net centre’s computer down.' },
  { id: 'friends', name: 'Why you’re here', how: 'Reach the wall over the island.' },
  { id: 'tiffin', name: 'Tiffin ayyinda?', how: 'Sit down at the Tiffin Room, eat everything and pay the bill.' },
  { id: 'cook', name: 'Apron on', how: 'Work a whole day in the Tiffin Room kitchen.' },
  { id: 'dosa', name: 'Tawa master', how: 'Work a day at the Tiffin Room and earn an S or an A.' },
  { id: 'usual', name: 'Just the usual', how: 'Serve a regular at the Tiffin Room their usual and earn four stars.' },
  { id: 'streak', name: 'On a roll', how: 'Serve five guests in a row at the Tiffin Room, each with four stars or more.' },
  {
    id: 'owner',
    get name() {
      return `${nameOf('family')}’s own`; // (./names.js's, read when it's shown)
    },
    how: 'Rise to Owner of the Tiffin Room.',
  },
  { id: 'entry', name: 'Mass entry', how: 'Watch the hero’s entry through to his throne.' },
  { id: 'granby', name: 'On the guest list', how: 'Get to the party at Granby Ct.' },
  { id: 'afoot', name: 'Working the room', how: 'Walk round the party on foot.' },
  { id: 'rounds', name: 'Everywhere at once', how: 'Go to every place at the party.' },
  { id: 'mass', name: 'Full mass', how: 'Fill the party’s mass meter by setting things off.' },
  { id: 'mela', name: 'Round and round', how: 'Find the mela at the end of the street.' },
  { id: 'games', name: 'Jatara regular', how: 'Play every one of the mela’s games.' },
  { id: 'metre', name: 'A full metre', how: 'Pull a metre of filter coffee at the mela and keep it in the tumbler.' },
  { id: 'meter', name: 'Meter pe chalo', how: 'Get the mela’s auto to go by the meter.' },
  { id: 'trail', name: 'All of him', how: 'Follow his trail to every stop: the menu’s His trail.' },
  { id: 'chopped', name: 'Not looking super chopped', how: 'His to earn.', his: true },
  { id: 'cruise', name: 'Finally coming on a double cruise with friends', how: 'His to earn.', his: true },
];

const mine = new Set(ACHIEVEMENTS.filter((a) => !a.his).map((a) => a.id));

export function earn(have, what, exhibits = 0) {
  const got = new Set(have);
  if (typeof what === 'number') {
    if (what >= 0) got.add(`x${what}`);
    let all = exhibits > 0;
    for (let i = 0; i < exhibits; i++) all = all && got.has(`x${i}`);
    if (all) got.add('tour');
  } else if (mine.has(what)) got.add(what);
  // his trail's stamps, kept with the rest (./trail.js), and the trail done once every stop is
  for (const s of stampsFor(what)) got.add(s);
  if (progress([...got]).done) got.add('trail');
  return got.size === new Set(have).size ? have : [...got];
}

// what the world says as `have` becomes `next`: an achievement first, else a
// stamp on his trail; null for nothing new
export function newsOf(have, next) {
  const fresh = ACHIEVEMENTS.find((a) => next.includes(a.id) && !have.includes(a.id));
  if (fresh) return { id: fresh.id, text: `Achievement earned · ${fresh.name}` };
  const said = stampNews(have, next);
  return said ? { id: 'trail-stamp', text: said } : null;
}

// how many of the ones a visitor can earn are earned
export const count = (have) => ({ got: have.filter((id) => mine.has(id)).length, of: mine.size });
