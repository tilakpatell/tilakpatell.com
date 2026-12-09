// Which of the films’ recordings plays for what (public/audio/clips, credited
// in the README there): Artoo’s own phrases for his lines on the comms, and
// the guns, each ship’s cannon and the hunters’ by the ships their faction
// flies. Pure: sounds.js and fightSounds.js play them.

// Artoo’s phrases, all in one file (r2-phrases.mp3), each [where it starts,
// how long it runs] in seconds, sorted by the sound they make. Each has 0.4 s
// of silence after it, so the fade a clip ends on falls there.
export const ARTOO = {
  whistle: [
    [0.4, 1.35],
    [2.15, 1.4],
    [3.95, 1.26],
    [5.61, 1.35],
  ],
  beep: [
    [7.36, 0.49],
    [8.25, 0.51],
    [9.16, 0.46],
    [10.02, 0.38],
  ],
  warble: [
    [10.8, 1.19],
    [12.39, 1.59],
    [14.38, 1.11],
    [15.89, 0.81],
  ],
  low: [[17.1, 2.96]],
  chatter: [
    [20.46, 1.05],
    [21.91, 1.08],
    [23.39, 0.88],
    [24.67, 1.09],
    [26.16, 1.01],
  ],
};
export const ARTOO_LENGTH = 27.57; // (the file, in seconds)

// The words a line of his uses for the sound he makes, by mood. A scream is
// his recorded scream (clips.js’s r2Scream); a line that names none is babble.
const MOODS = [
  ['scream', /shriek|scream|screech|squeal|yelp/i],
  ['low', /\blow\b|\bsad\b|mutter|moan|groan|sigh/i],
  ['beep', /beep|bleep|blip|boop|bloop/i],
  ['warble', /warbl|trill|burble|chirp|buzz/i],
  ['whistle', /whistl|whoop|hoot|\bcoo\b|tweet|razz/i],
];

// the same line, the same phrase: a sum of its letters picks it
const pick = (list, text) => {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
};

// The phrase for a line of his: the mood the line names first (“a nervous
// beep, then a whistle” beeps), { mood, offset, length } into the sprite, or
// { mood: 'scream', clip } for a scream.
export function artooPhrase(text = '') {
  let mood = 'chatter';
  let first = Infinity;
  for (const [m, re] of MOODS) {
    const i = text.search(re);
    if (i >= 0 && i < first) [mood, first] = [m, i];
  }
  if (mood === 'scream') return { mood, clip: 'r2Scream' };
  const [offset, length] = pick(ARTOO[mood], text);
  return { mood, offset, length };
}

// Each crew ship’s cannon, where the films have one (the cruiser and the RV
// keep theirs: the portal gun, the cork)
export const CANNON = { xwing: 'xwingCannon', falcon: 'falconCannon' };

// A hunter’s shot: the cannon of the ships its faction flies, TIEs’ or
// X-wings’; null for the rest (another show’s, a bounty hunter’s, the
// capital ship’s volley, a trooper on foot), who keep the made zap
const FIRE = {
  empire: 'tieCannon',
  navy: 'tieCannon',
  remnant: 'tieCannon',
  rebellion: 'xwingCannon',
  rebelnavy: 'xwingCannon',
  newrepublic: 'xwingCannon',
};
export const hunterFire = (faction) => FIRE[faction] ?? null;
