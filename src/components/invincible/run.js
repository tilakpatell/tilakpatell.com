// The comic's run, #1 to #144, as the page's scrubber reads it: the
// twenty-five trades it was collected in (most named after a sitcom) and
// the turning points, each at the issue it happens in. Nothing here touches
// the DOM.
//
// Checked against Wikipedia's Invincible (comics), Omni-Man, Atom Eve,
// Debbie Grayson and Conquest pages, Image Comics' own issue pages (#1,
// #60, #140, #144) and Goodreads' list of the trades; the words are the
// page's own.

export const FIRST = 1;
export const LAST = 144;

// vol, title, the issues in it; sitcom: named after one
export const TRADES = [
  { vol: 1, title: 'Family Matters', from: 1, to: 4, sitcom: true },
  { vol: 2, title: 'Eight Is Enough', from: 5, to: 8, sitcom: true },
  { vol: 3, title: 'Perfect Strangers', from: 9, to: 13, sitcom: true },
  { vol: 4, title: 'Head of the Class', from: 14, to: 19, sitcom: true },
  { vol: 5, title: 'The Facts of Life', from: 20, to: 24, sitcom: true, also: '#0' },
  { vol: 6, title: 'A Different World', from: 25, to: 30, sitcom: true },
  { vol: 7, title: 'Three’s Company', from: 31, to: 35, sitcom: true },
  { vol: 8, title: 'My Favorite Martian', from: 36, to: 41, sitcom: true },
  { vol: 9, title: 'Out of This World', from: 42, to: 47, sitcom: true },
  { vol: 10, title: 'Who’s the Boss?', from: 48, to: 53, sitcom: true },
  { vol: 11, title: 'Happy Days', from: 54, to: 59, sitcom: true },
  { vol: 12, title: 'Still Standing', from: 60, to: 65, sitcom: true },
  { vol: 13, title: 'Growing Pains', from: 66, to: 70, sitcom: true },
  { vol: 14, title: 'The Viltrumite War', from: 71, to: 78, sitcom: false },
  { vol: 15, title: 'Get Smart', from: 79, to: 84, sitcom: true },
  { vol: 16, title: 'Family Ties', from: 85, to: 90, sitcom: true },
  { vol: 17, title: 'What’s Happening', from: 91, to: 96, sitcom: true },
  { vol: 18, title: 'The Death of Everyone', from: 97, to: 102, sitcom: false },
  { vol: 19, title: 'The War at Home', from: 103, to: 108, sitcom: true },
  { vol: 20, title: 'Friends', from: 109, to: 114, sitcom: true },
  { vol: 21, title: 'Modern Family', from: 115, to: 120, sitcom: true },
  { vol: 22, title: 'Reboot?', from: 121, to: 126, sitcom: false },
  { vol: 23, title: 'Full House', from: 127, to: 132, sitcom: true },
  { vol: 24, title: 'The End of All Things, Part One', from: 133, to: 138, sitcom: false },
  { vol: 25, title: 'The End of All Things, Part Two', from: 139, to: 144, sitcom: false },
];

// The turning points, in order; who: a file's id, for its figure
export const MOMENTS = [
  { issue: 1, who: 'mark', text: '22 January 2003. Mark Grayson is seventeen, and his father’s powers finally turn up in him.' },
  { issue: 2, who: 'eve', text: 'Atom Eve’s first appearance, with the Teen Team.' },
  { issue: 7, who: 'nolan', text: 'The Guardians of the Globe are killed, all of them, by Omni-Man.' },
  { issue: 8, who: 'mark', text: 'Ryan Ottley takes the art over from Cory Walker. He draws 127 of the 144 issues.' },
  { issue: 11, who: 'nolan', text: 'What Nolan is comes out, and so does what he came for. The fight that follows nearly kills Mark.' },
  { issue: 50, who: 'cecil', text: 'Five years in: Mark faces down Cecil, and the back pages tell where Cecil came from.' },
  { issue: 60, who: 'mark', text: 'The Invincible War: Angstrom Levy brings evil Invincibles from other worlds, and Rex Splode dies stopping them.' },
  { issue: 61, who: 'eve', text: 'Conquest, another Viltrumite, comes for Mark. Four issues of it, and Eve barely survives them.' },
  { issue: 71, who: 'allen', text: 'The Viltrumite War: eight issues of the Coalition of Planets against the empire.' },
  { issue: 127, who: 'mark', text: 'Cory Walker, who drew the first seven issues, comes back for six more.' },
  { issue: 140, who: 'thragg', text: 'Thragg, Grand Regent of the Viltrumites, finally falls, to Mark.' },
  { issue: 141, who: 'nolan', text: 'Nolan dies of the fight with Thragg, and leaves the empire to his son.' },
  { issue: 144, who: 'mark', text: '14 February 2018, double-sized: centuries on, Mark rules a changed empire, and Eve finds she can’t die of old age.' },
];

export const tradeOf = (issue) => TRADES.find((t) => issue >= t.from && issue <= t.to) ?? null;

export const momentsIn = (trade) => (trade ? MOMENTS.filter((m) => m.issue >= trade.from && m.issue <= trade.to) : []);
