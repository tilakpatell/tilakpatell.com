// What Rick and Morty say in the Curve: the site's own words, a line at a
// time in the HUD's one toast. `arrive` coming out by the Citadel, `wall`
// the first time the ship meets the Curve, `portal` as the gun opens one,
// `home` on the way back out, `land` as a place's landing comes up; the
// Gazorpians' hunt (hunt.js): `hunt-come` as they come out round you, `hunt-lost`
// as you shake them, `hunt-gave` as they give up.
//
// LINES: { [kind]: [[who, text]] }; lineFor(kind, n) → [who, text] | null (round the kind)

export const LINES = Object.freeze({
  arrive: [
    ['rick', 'Welcome to the Curve, Morty. Every reality in here, I’m the smartest guy in it. Feels like home.'],
    ['morty', 'So everything in here is… a reality where you’re the smartest one? That’s kind of terrifying, Rick.'],
    ['rick', 'The Citadel, Morty. A whole space station of me. Try not to wave, they all wave back.'],
  ],
  wall: [
    ['rick', 'That’s the Curve, Morty. Past it are the realities where I’m not the smartest. We walled those off. On purpose.'],
    ['morty', 'Rick, the wall’s all wobbly. Are those other worlds in the bubbles?'],
    ['rick', 'Don’t touch the wall, Morty. It’s a few trillion realities thick and it does not care about us.'],
  ],
  portal: [
    ['rick', 'Portal’s open. In you go, Morty, before it closes on half the ship.'],
    ['morty', 'Aw geez, I’m never gonna get used to the goo.'],
  ],
  home: [
    ['rick', 'Back out of the Curve. Hold on, the other side’s got a lot less of me in it.'],
    ['morty', 'Home, okay. Home’s good. Home doesn’t have a hundred of you.'],
  ],
  land: [
    ['rick', 'Set her down, Morty. Gently. Like you’ve flown a ship before.'],
    ['morty', 'I-I think I can land it. Probably. Mostly.'],
  ],
  'hunt-come': [
    ['morty', 'Rick! Gazorpians, all round us! Are they still mad about the baby thing?'],
    ['rick', 'Gazorpian patrol, Morty. Open her up, they can’t keep up with a boost. Nobody can.'],
  ],
  'hunt-lost': [
    ['rick', 'And that’s how you lose a tail, Morty. Speed. And not stopping to apologise.'],
    ['morty', 'We lost them! Oh man, my heart’s going a mile a minute.'],
  ],
  'hunt-gave': [
    ['morty', 'They’re going! They just… gave up, Rick?'],
    ['rick', 'Gazorpians, Morty. Big on chasing, short on stamina. Like your dad on a treadmill.'],
  ],
});

export const lineFor = (kind, n = 0) => {
  const rows = LINES[kind];
  return rows ? rows[((n % rows.length) + rows.length) % rows.length] : null;
};
