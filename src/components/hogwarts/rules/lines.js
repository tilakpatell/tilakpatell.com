// What the castle’s people say, in the site’s own words (the design’s §5:
// the Hat, Snape and Peeves each have a voice, written here before the rest
// so it holds). Said in the kit’s Bubble over the speaker’s head, or as the
// arrival’s subtitles. Pure.
//
//   NAMES: { who: the name shown over a line }
//   LINES: { who: { key: text } }
//   say(who, key) → { who, name, text }  (throws on a line not written: a
//     typo in a beat is found by its test, not by a silent bubble)
//   linesOf(who) → [text]
//
// The voices, so the next line written keeps them:
//   the Hat: old, vain of its judgement, thinks aloud; a little theatrical.
//   McGonagall: brisk, exact, kind underneath and never out loud.
//   Hagrid: warm and broad, the dropped letters as he says them.
//   Snape: cold, few words, every one a small cut; never shouts.
//   Peeves: sing-song and spiteful, a poltergeist enjoying himself.
//   The rest of the staff, as you meet them: Sprout earthy and cheerful;
//   Hooch clipped, a games mistress; Pomfrey fussing and firm; Lupin tired,
//   gentle, a little wry; Sinistra cool and exact about the sky; Trelawney
//   misty, sure of doom, unsure of the time; Binns droning, not quite aware
//   he is dead; Babbling brisk, fond of a good carving; Vector precise, a
//   dry joke now and then; Burbage delighted by the ordinary.

export const NAMES = {
  hat: 'The Sorting Hat',
  mcgonagall: 'Professor McGonagall',
  hagrid: 'Hagrid',
  snape: 'Professor Snape',
  peeves: 'Peeves',
  dumbledore: 'Professor Dumbledore',
  flitwick: 'Professor Flitwick',
  pince: 'Madam Pince',
  filch: 'Mr Filch',
  nick: 'Nearly Headless Nick',
  friar: 'The Fat Friar',
  greylady: 'The Grey Lady',
  baron: 'The Bloody Baron',
  elf: 'A house-elf',
  prefect: 'A prefect',
  sprout: 'Professor Sprout',
  hooch: 'Madam Hooch',
  pomfrey: 'Madam Pomfrey',
  lupin: 'Professor Lupin',
  sinistra: 'Professor Sinistra',
  trelawney: 'Professor Trelawney',
  binns: 'Professor Binns',
  babbling: 'Professor Babbling',
  vector: 'Professor Vector',
  burbage: 'Professor Burbage',
};

export const LINES = {
  hat: {
    greet: 'Hmm. I have sat on a thousand heads and never once found an empty one. Let us see what is in yours.',
    fidget: 'Do stop fidgeting. I cannot think with you fidgeting, and I have been thinking for a very long time.',
    silent: 'Nothing to say? Then I shall read it off you. I usually do.',
    again: 'Back again? I remember every head. Yours was warm.',
  },
  mcgonagall: {
    robes: 'Straighten your robes. The whole school is about to look at you, and the whole school remembers.',
    wait: 'Wait here. When you go through, you will be sorted. Your house is your family here, and your family can lose points as well as win them.',
    stool: 'When I call your name, come forward and sit on the stool. The Hat does the rest.',
    welcome: 'Well. Go on, then. Your table is waiting, and so is the pudding.',
    hello: 'If this is about the essay, it is due on Tuesday. If it is about anything else, sit down.',
    office: 'My door is open in the hour before supper. That is not an invitation to bring the whole tower.',
  },
  hagrid: {
    firsties: 'Firs’ years! This way, an’ stick together. Lose sight o’ the lantern an’ yeh’ve lost me.',
    boats: 'Four to a boat, an’ sit in the middle. Mind the step. She rocks, but she’s never lost one yet.',
    castle: 'There she is. Never gets old, that. Not once in all the years.',
    ivy: 'Duck yer heads under the ivy. It’s low under the cliff, an’ it’s cold.',
    steps: 'Up yeh go. Professor McGonagall’ll be at the top, an’ she don’t like waitin’.',
  },
  snape: {
    soup: 'Your cauldron is not a soup pot. Stop stirring it as though it were.',
    see: 'I did not ask what the book says. I asked what you see.',
    points: 'Five points. You know why. If you do not, that is another five.',
    hello: 'You are in my office. I do not recall asking you into it.',
  },
  peeves: {
    new: 'Oooh, a new one. Up the stairs and down the stairs, and which step bites? Guess.',
    sing: 'I saw you. I saw you, and I am going to sing about it all the way to Filch.',
    stairs: 'Wrong way, wrong way, the stair went away. Ha.',
  },
  dumbledore: {
    welcome: 'Welcome. A new year, a full hall and, I am told, a great deal of pudding. Let us not keep it waiting.',
    ceiling: 'The ceiling is only the sky, borrowed. It gives it back every morning, more or less as it found it.',
    hello: 'Ah, a visitor. Do sit; the chair is quite safe. The one by the window is a cushion on Thursdays.',
  },
  flitwick: {
    feather: 'Gently, gently. A feather is not a brick, and it will not thank you for being treated like one.',
    hello: 'Hello, hello. Wand out? No? Quite right, quite right: not in the corridors.',
  },
  pince: {
    breathe: 'Books are for reading. Not for breathing on, not for bending, and not for talking over.',
    rope: 'The Restricted Section is restricted. The word is not there for decoration.',
  },
  filch: {
    caught: 'Out of bed. Out of bed, at this hour. Oh, the trouble you are in.',
    hello: 'Wipe your feet. I polished that this morning and I will know whose boots it was.',
  },
  sprout: {
    hello: 'Mind the tentacula, dear, it’s been nippy all week. Gloves on before you touch anything green.',
    soil: 'Good soil is the whole of it. Everything else in this greenhouse is just showing off.',
  },
  hooch: {
    hello: 'Brooms are not toys and the sky is not a playground. Feet together, eyes front.',
  },
  pomfrey: {
    hello: 'Sit. No, on the bed. I don’t care what it was, I care what it did to you.',
    quiet: 'This is a hospital wing. If you can talk that loudly, you can walk back to your dormitory.',
  },
  lupin: {
    hello: 'Come in. Mind the tank; the grindylow is shy, and it bites when it’s shy.',
    tea: 'There’s tea in the pot, if you don’t mind it stewed. Most of what I own is a little worn.',
  },
  sinistra: {
    hello: 'The sky is the only textbook that rewrites itself every night. Learn to read it in the dark.',
  },
  trelawney: {
    hello: 'You have come at last. I saw it in the tea leaves this morning, or possibly yesterday.',
    doom: 'Something will be lost before the term is out. Do not ask me what. The Inner Eye does not do lists.',
  },
  binns: {
    hello: 'Ah. Miss, or Mister, ah, quite. We were discussing the goblin treaties. We always are.',
    drone: 'The third clause of the fourth article, which we shall come to after the second clause, is…',
  },
  babbling: {
    hello: 'Every rune is a word somebody once cut into a stone because it mattered. Treat them that way.',
  },
  vector: {
    hello: 'Seven is a good number. Most numbers are, once you have been properly introduced.',
  },
  burbage: {
    hello: 'Have you ever used a telephone? You speak into one end and somebody far away hears you. Marvellous.',
    plug: 'This is a plug. It goes in the wall. Nobody quite knows why, and that is what makes it a mystery.',
  },
  nick: {
    hello: 'Good evening. Do mind the draught; I seem to be causing it.',
    neck: 'Nearly headless, yes. The nearly is doing a great deal of work, and I thank it daily.',
  },
  friar: {
    hello: 'Welcome, welcome. Any house would be lucky to have you, though one of them is warmer.',
  },
  greylady: {
    hello: 'Ask your question and go. The tower is quieter without one.',
  },
  baron: {
    hello: 'The Baron says nothing. His chains say it for him.',
  },
  elf: {
    pie: 'Pie? There is always pie. The pie is never finished, and nobody is ever too full for pie.',
    shy: 'The kitchens are glad of visitors. The kitchens are not supposed to say so.',
  },
  prefect: {
    follow: 'First years, with me. Stay on the step that isn’t moving.',
  },
};

export function say(who, key) {
  const text = LINES[who]?.[key];
  if (!text) throw new Error(`no line ${who}.${key}`);
  return { who, name: NAMES[who] ?? who, text };
}

export const linesOf = (who) => Object.values(LINES[who] ?? {});
