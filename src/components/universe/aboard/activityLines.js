// What the crew say at the things you work aboard (./activities.js), as captions on the line under the picture: the
// site's own words, unvoiced until the owner asks for them (the living cast's hand-off: a world's fixed lines in a file
// of their own). By the thing, then by what just happened; each a list taken in turn, so a line is not said twice
// running.
//
//   LINES: { [thing]: { [what]: [[who, words], …] } }
//   lineFor(thing, what, n) → 'Who: words' | null, the n-th of them round the list
//   createLines() → next(thing, what) → the next line of that list, or null

export const LINES = Object.freeze({
  table: Object.freeze({
    open: [['Han', 'Go on, pick one. He’s been waiting all trip.'], ['Han', 'Your move. Don’t take all day.']],
    take: [['Han', 'Nice. He won’t like that.'], ['Chewie', '[a wounded grumble]'], ['Han', 'Ha. That’s one.']],
    taken: [['Chewie', '[a pleased, rumbling growl]'], ['Han', 'Told you he plays rough.'], ['Chewie', '[drums his fingers on the rim]']],
    won: [['Chewie', '[a long howl that rattles the panels]'], ['Han', 'I’d stand back from him for a minute.']],
    lost: [['Han', 'Let the Wookiee win.'], ['Chewie', '[a smug, satisfied rumble]']],
    even: [['Han', 'A draw. Everybody keeps their arms.']],
    again: [['Han', 'Again? All right, set ’em up.']],
  }),
  station: Object.freeze({
    open: [['Han', 'Coolant, then power, then the motivator. Same as always.']],
    locked: [['Chewie', '[a short, approving bark]'], ['Han', 'That’s holding.'], ['Chewie', '[a low hum of agreement]']],
    fault: [['Han', 'Easy! You want to blow a coupling?'], ['Chewie', '[an alarmed yowl]']],
    done: [['Han', 'Shields are coming back up. Nice work.'], ['Han', 'She’s purring. Don’t tell her I said so.']],
  }),
  galley: Object.freeze({
    lit: [['Jesse', 'Okay, burner’s on. Watch the gauge.'], ['Walt', 'Low and steady. Watch the needle.']],
    early: [['Walt', 'Not yet. Patience.'], ['Walt', 'It is not in the green. Wait.']],
    ready: [['Walt', 'There. It’s in the green.']],
    done: [['Walt', 'Exactly on the mark. That is how it is done.'], ['Jesse', 'Smells right, Mr. White.']],
    late: [['Walt', 'Late. Sloppy.'], ['Jesse', 'Close enough, right?']],
    blown: [['Jesse', 'Whoa! The valve popped!'], ['Walt', 'You let it run past the red.']],
  }),
  radio: Object.freeze({
    open: [['Jesse', 'Scanner’s on. Let’s see who’s out there.'], ['Walt', 'Run the band. Slowly.']],
    none: [['Walt', 'Nothing on the band. We’re alone out here.']],
  }),
});

export function lineFor(thing, what, n = 0) {
  const list = LINES[thing]?.[what];
  if (!list?.length) return null;
  const [who, words] = list[((n % list.length) + list.length) % list.length];
  return `${who}: ${words}`;
}

export function createLines() {
  const said = new Map();
  return (thing, what) => {
    const key = `${thing}.${what}`;
    const n = said.get(key) ?? 0;
    said.set(key, n + 1);
    return lineFor(thing, what, n);
  };
}
