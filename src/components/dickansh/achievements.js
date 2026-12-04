// The world's achievements. Most are earned by going somewhere in it, and
// kept on this device (EARNED). The last two are his alone: nobody visiting
// can earn them for him, so they stay locked here until he does.
//
// earn(have, what, exhibits) → the ids earned so far with `what` added: the
// world tells it each place the camera goes ('universe' for crossing over,
// an exhibit's index, 'doc', 'friends', a terrace's name, 'pc' for the
// net centre's computer used)

export const EARNED = 'tp-dickansh-earned';

export const ACHIEVEMENTS = [
  { id: 'universe', name: 'Stepped through', how: 'Cross the portal.' },
  { id: 'tour', name: 'Museum regular', how: 'Stand at every exhibit.' },
  { id: 'doc', name: 'Read the fine print', how: 'Open the list.' },
  { id: 'towels', name: 'Never dropped it', how: 'Find the towel area.' },
  { id: 'talkies', name: 'First day, first show', how: 'Take a seat at the picture hall.' },
  { id: 'pc', name: '₹20 well spent', how: 'Use the net centre’s computer.' },
  { id: 'friends', name: 'Why you’re here', how: 'Reach the wall over the island.' },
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
  return got.size === new Set(have).size ? have : [...got];
}

// how many of the ones a visitor can earn are earned
export const count = (have) => ({ got: have.filter((id) => mine.has(id)).length, of: mine.size });
