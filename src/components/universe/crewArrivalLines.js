// Words at the foot of the ramp. Each entry uses the speaker ids from crews.js
// (the X-wing's astromech is "r2" on the radio and "artoo" on foot).
import { crewById } from './crews';

const AFTER = {
  falcon: {
    smooth: [['chewie', '[a happy roar: solid ground]'], ['han', 'Hear that, Chewie? Not a loose bolt.']],
    crash: [['chewie', '[a long, accusing growl]'], ['han', 'Yeah, I heard it too. Get the hydrospanner.']],
  },
  cruiser: {
    smooth: [['rick', 'Fresh air, Morty! Well, air.'], ['morty', 'It kinda smells like feet, Rick.']],
    crash: [['rick', 'Step over the hot part, Morty.'], ['morty', 'Rick, the whole thing is the hot part!']],
  },
  xwing: {
    smooth: [['luke', 'Let’s have a look around, Artoo.'], ['r2', '[a bright, rising whistle]']],
    crash: [['luke', 'We’re okay, Artoo. How’s the port wing?'], ['r2', '[a low beep, then a much lower beep]']],
  },
  destroyer: {
    smooth: [['piett', 'The ramp is down, my lord.'], ['vader', 'Follow me.']],
    crash: [['piett', 'We are down, my lord. Not gracefully.'], ['vader', 'See to the ship. Then see to the helmsman.']],
  },
  rv: {
    smooth: [['walt', 'Stay close, Jesse.'], ['jesse', 'Solid ground, yo!']],
    crash: [['walt', 'Jesse, shut off the propane.'], ['jesse', 'Already did, Mr. White. You okay?']],
  },
};

// Timed from the first step off the ship. A new crew can use its existing
// out-on-foot/crash exchange until it has its own lines for the ramp.
export function crewArrivalLines(kind, mode) {
  const crew = crewById(kind);
  if (!crew) return [];
  const crash = mode === 'crash';
  const exchange = AFTER[kind]?.[crash ? 'crash' : 'smooth'] ?? (crash ? crew.crash : crew.foot?.out) ?? [];
  let start = 0;
  return exchange.filter(([id]) => crew.speakers[id]).map(([id, text, clip]) => {
    const end = start + Math.max(2.05, Math.min(3, 1.05 + text.length * .042));
    const { name: speaker, color } = crew.speakers[id];
    const line = { id, speaker, text, color, start, end, ...(clip && { clip }) };
    start = end + .17;
    return line;
  });
}

export const arrivalLineAt = (lines, seconds) => lines.find(line => seconds >= line.start && seconds < line.end) ?? null;
