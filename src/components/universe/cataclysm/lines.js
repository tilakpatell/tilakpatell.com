// What each crew says about its planet power (arms.js): on using it, when a
// use comes back, when it won't go (no world in range, none left, one on
// already), and on the big things it sets off (a world broken, boiled away,
// taken by its star, or a crater). Comms.jsx says them (its `cataclysm`
// event), with no recordings: the crew's blips carry them. Lines are
// [speaker, text], as crews.js's are.
//
//   PLANET_LINES: { [crew]: { use, ready, refuse: { none, empty, active }, big: { shatter, vapour, swallow, crater }, aim } }
//   (Rick's vaporiser blows stars too: his `big` has `nova` and `supernova` as well; every crew's `aim` is
//   said as the attack sight opens: sight.js)
//   planetLinesFor(crew, what, why) → the lines, or null (what: 'use' | 'ready' | 'refuse' | 'big')

export const PLANET_LINES = Object.freeze({
  cruiser: {
    use: [
      ['rick', 'Planet vaporiser, Morty. Point it at the round thing and hold the button.'],
      ['morty', 'Rick, there could be people on that!'],
      ['rick', 'Statistically, Morty, there’s mostly rocks.'],
    ],
    ready: [['rick', 'Vaporiser’s charged. Somebody’s planet is having a bad day.']],
    refuse: {
      none: [['rick', 'I’m not wasting a planet vaporiser on empty space, Morty. Point us at a planet.']],
      empty: [['rick', 'It’s recharging, Morty. You don’t microwave a planet twice in ten minutes.']],
      active: [['rick', 'One planet at a time, Morty.']],
    },
    big: {
      vapour: [
        ['morty', 'It’s… it’s just gas now, Rick.'],
        ['rick', 'Gas and a really bad smell. That’s science, Morty.'],
      ],
      shatter: [['rick', 'And that’s why you don’t build a planet out of rocks, Morty.']],
      swallow: [['rick', 'Into the sun! Ha! It had that coming, Morty.']],
      crater: [['morty', 'Rick, we put a hole in it!']],
      nova: [
        ['morty', 'Rick! Rick, you blew up the sun!'],
        ['rick', 'It’s a star, Morty. There’s, like, a hundred billion of them. Look at all the planets go.'],
      ],
      supernova: [
        ['morty', 'Oh geez, Rick, the whole system’s on fire!'],
        ['rick', 'That’s a supernova, Morty. Big ones don’t go quietly. Hold onto something.'],
      ],
    },
    aim: [['rick', 'Pick something, Morty. Planet, moon, the sun, I don’t care.']],
  },
  xwing: {
    use: [
      ['luke', 'It’s just bigger. Size doesn’t matter.'],
      ['r2', '[a long, doubtful whistle]'],
    ],
    ready: [['r2', '[a slow rising whistle: he’s ready to try again]']],
    refuse: {
      none: [['luke', 'There’s nothing out there to reach for, Artoo.']],
      empty: [
        ['luke', 'I can’t. Not again. Not yet.'],
        ['r2', '[a soft, worried warble]'],
      ],
      active: [['luke', 'I’ve already got one, Artoo.']],
    },
    big: {
      shatter: [
        ['luke', 'I didn’t mean to—'],
        ['r2', '[a horrified screech]'],
      ],
      swallow: [['luke', 'It fell into its sun. I felt it go.']],
      crater: [['r2', '[an impressed burble]']],
      vapour: [['luke', 'Gone. All of it.']],
    },
    aim: [['r2', '[a quick run of beeps: the targeting computer is up]']],
  },
  falcon: {
    use: [
      ['han', 'Chewie, drop the baradium. Let’s see what this rock’s made of.'],
      ['chewie', '[an uneasy rumble]'],
    ],
    ready: [['chewie', '[a short bark: another payload’s armed]']],
    refuse: {
      none: [['han', 'I’m not dropping a payload on nothing, Chewie. Get us closer to a planet.']],
      empty: [['han', 'We’re out. That stuff doesn’t grow on trees, pal.']],
      active: [['han', 'One’s already on its way. Give it a second.']],
    },
    big: {
      shatter: [
        ['han', 'Huh. That’s more than I paid for.'],
        ['chewie', '[a long, impressed howl]'],
      ],
      swallow: [['han', 'Sent it right into its sun. Didn’t plan that, but I’ll take it.']],
      crater: [['han', 'Direct hit! See, Chewie? Easy.']],
      vapour: [['han', 'Well, it was a nice planet.']],
    },
    aim: [['han', 'Payload’s armed. Just point us at a rock, Chewie.']],
  },
  rv: {
    use: [
      ['walt', 'Planet magnet. Polarity reversed, field at maximum. Hold on, Jesse.'],
      ['jesse', 'We’re towing a planet? With the RV?'],
    ],
    ready: [['jesse', 'Mr. White, the big magnet’s charged up again. The planet one.']],
    refuse: {
      none: [['walt', 'There’s nothing in range, Jesse. Even magnetism has limits.']],
      empty: [['walt', 'The coils need time, Jesse. Respect the chemistry.']],
      active: [['jesse', 'Yo, we already got one on the hook!']],
    },
    big: {
      shatter: [
        ['jesse', 'Mr. White, did we just break a planet?'],
        ['walt', 'We applied a force, Jesse. The planet broke itself.'],
      ],
      swallow: [['jesse', 'It went into the sun! Yeah, science!']],
      crater: [['walt', 'Mass times velocity, Jesse.']],
      vapour: [['jesse', 'It’s gone, yo. Like, all the way gone.']],
    },
    aim: [['walt', 'The magnet’s live, Jesse. Choose the planet.']],
  },
});

export function planetLinesFor(crew, what, why) {
  const c = PLANET_LINES[crew];
  if (!c) return null;
  const f = c[what];
  if (!f) return null;
  return Array.isArray(f) ? f : (f[why] ?? null);
}
