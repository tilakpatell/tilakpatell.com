// What each crew says about the odd things near the two great gates
// (sectorOddities.js has the things; oddityScene.js makes them happen and
// sends each as an event, `riftodd` or `gateodd`, with which one as its
// `sub`; crews.js's linesFor reads these after the crew's own). The lines
// are the site's own. A line is [speaker, text] as crews.js has them;
// 'comms' is a voice on the radio that isn't the crew's, named by a fourth
// element.
//
// ODDITY_LINES[crew id][event][kind] → an exchange

const CABLE = { name: 'Interdimensional cable', color: '#9dff8a' };
const MEESEEKS = { name: 'Mr. Meeseeks', color: '#7cc8ec' };
const BUGS = { name: 'Federation patrol', color: '#d9b25f' };
const ZIGERION = { name: 'A Zigerion', color: '#c3a8f0' };
const PICKET = { name: 'Imperial picket', color: '#9fb0d0' };
const LANE = { name: 'Up the lane', color: '#8fc3ff' };
const radio = (who, text) => ['comms', text, undefined, who];

const HALT = 'Unlicensed portal detected. Remain where you are.';
const PRIZE = 'Congratulations, you are our one millionth visitor. Just tell us your hyperdrive codes to claim your prize.';
const WINGS = '…all wings report in…';

export const ODDITY_LINES = {
  cruiser: {
    riftodd: {
      burp: [
        ['morty', 'Rick, the portal’s throwing up. There’s furniture coming out of it.'],
        ['rick', 'It’s a leak, Morty. Every dimension’s junk drawer empties out right here. Don’t touch any of it.'],
      ],
      couch: [
        ['morty', 'Is that a couch?'],
        ['rick', 'That’s our couch, Morty. From a timeline where we never got off it. Show some respect.'],
      ],
      telly: [
        radio(CABLE, '…and every door at Doors, Doors and One Window comes with a second, smaller door. Call now.'),
        ['morty', 'Rick, that TV’s still on.'],
        ['rick', 'Interdimensional cable, Morty. Infinite channels, and that’s one of the good ones. Leave it.'],
      ],
      pickle: [
        ['morty', 'Rick, a giant pickle just came out of the portal.'],
        ['rick', 'Don’t make eye contact with it, Morty. Long story. Solid story, though.'],
      ],
      meeseeks: [
        ['meeseeks', 'I’m Mr. Meeseeks, look at me!'],
        ['morty', 'Who asked for a Meeseeks all the way out here?'],
        ['rick', 'Somebody on the other side with a very small problem, Morty. Not ours.'],
      ],
      bugs: [
        radio(BUGS, HALT),
        ['rick', 'Bugs, Morty. The Federation sticks its feelers through every hole it finds.'],
        ['morty', 'A-are they here for us?'],
        ['rick', 'They’re always here for us.'],
      ],
      zigerion: [
        radio(ZIGERION, 'Congratulations, you are our one millionth visitor. Just read us your portal fluid recipe to claim your prize.'),
        ['rick', 'Zigerions, Morty. The worst con artists in the galaxy. Hang up.'],
        ['morty', 'I didn’t pick up!'],
      ],
      portals: [
        ['morty', 'Rick, there’s little portals opening all around us!'],
        ['rick', 'Reality’s thin here, Morty. It leaks. Keep your arms inside the dimension.'],
      ],
    },
    gateodd: {
      hail: [
        radio(PICKET, 'Unidentified vessel, this lane is under Imperial control. State your business.'),
        ['rick', 'My business is none of yours. That’s my business.'],
        ['morty', 'Rick, they’ve got, like, five of those things.'],
      ],
      scan: [
        ['morty', 'Rick, something just went through the whole ship.'],
        ['rick', 'They’re scanning us, Morty. Let them. Everything illegal on this ship is in a dimension they can’t see.'],
      ],
      echo: [radio(LANE, WINGS), ['morty', 'Who’s that?'], ['rick', 'Somebody else’s war, Morty, coming up the pipe. A long time ago and far away. Not our problem.']],
      tide: [
        ['morty', 'The stars are stretching, Rick. They’re all going into it.'],
        ['rick', 'That’s a hyperspace mouth, Morty. Somebody propped it open and parked a navy on it. Subtle.'],
      ],
    },
  },
  xwing: {
    riftodd: {
      burp: [
        ['luke', 'Artoo, are you seeing this? It’s throwing things out.'],
        ['r2', '[a long falling whistle]'],
        ['luke', 'No, I don’t think it’s a trash compactor. I hope not.'],
      ],
      couch: [
        ['luke', 'That’s a sofa. Out here.'],
        ['r2', '[two flat beeps]'],
        ['luke', 'I know it isn’t on the scanner. I can see it.'],
      ],
      telly: [radio(CABLE, 'You’re watching the channel where everyone is a hat. Stay tuned for more hats.'), ['luke', 'Artoo, are we picking up a transmission from that box?'], ['r2', '[an amused trill]']],
      pickle: [
        ['luke', 'A vegetable. In space.'],
        ['r2', '[a rising, questioning beep]'],
        ['luke', 'I don’t know what kind. Aunt Beru would have known.'],
      ],
      meeseeks: [radio(MEESEEKS, 'I’m Mr. Meeseeks, look at me!'), ['luke', 'It’s blue. And it seems very pleased to be here.'], ['r2', '[a nervous whistle]']],
      bugs: [radio(BUGS, HALT), ['luke', 'That’s no Imperial design. Artoo, who are they?'], ['r2', '[a low, worried warble]']],
      zigerion: [radio(ZIGERION, PRIZE), ['luke', 'I don’t think we’ve won anything, Artoo.'], ['r2', '[a rude buzz]']],
      portals: [
        ['luke', 'They’re opening all around us. Artoo, hold on.'],
        ['r2', '[a shriek, then a string of beeps]'],
        ['luke', 'Easy. They’re closing again.'],
      ],
    },
    gateodd: {
      hail: [radio(PICKET, 'Unidentified fighter, this lane is under Imperial control. Transmit your clearance code.'), ['luke', 'Artoo, tell me we still have that old code.'], ['r2', '[a long, unconvincing whistle]']],
      scan: [
        ['r2', '[an alarmed double beep]'],
        ['luke', 'I felt it too. They’ve scanned us. Keep the S-foils closed and look harmless.'],
      ],
      echo: [radio(LANE, WINGS), ['luke', 'That came through the gate. From home.'], ['r2', '[a soft, low whistle]']],
      tide: [
        ['luke', 'Look at the stars round it. They’re being drawn right in.'],
        ['r2', '[a slow, awed warble]'],
        ['luke', 'That’s the way home, Artoo.'],
      ],
    },
  },
  falcon: {
    riftodd: {
      burp: [
        ['han', 'It’s spitting out junk. Chewie, keep us clear, I just had the hull patched.'],
        ['chewie', '[a wary growl]'],
      ],
      couch: [
        ['han', 'A couch. Somebody’s whole living room is coming through that thing.'],
        ['chewie', '[a hopeful rumble]'],
        ['han', 'No, we are not taking it. Where would it go?'],
      ],
      telly: [radio(CABLE, 'Tonight on Cooking With Gravity: nothing stays in the pan.'), ['han', 'Somebody shut that thing off.'], ['chewie', '[a laugh, the long kind]']],
      pickle: [
        ['han', 'Is that a pickle?'],
        ['chewie', '[a hungry growl]'],
        ['han', 'It came out of a hole in space, pal. You don’t eat what comes out of a hole in space.'],
      ],
      meeseeks: [radio(MEESEEKS, 'I’m Mr. Meeseeks! Can do!'), ['han', 'Nobody asked you to do anything, pal.'], ['chewie', '[a baffled bark]']],
      bugs: [radio(BUGS, HALT), ['han', 'Great. Bugs with badges.'], ['chewie', '[a growl]'], ['han', 'I’m not remaining anywhere.']],
      zigerion: [radio(ZIGERION, PRIZE), ['han', 'Nice try. I’ve run that one myself.'], ['chewie', '[a short laugh]']],
      portals: [
        ['han', 'Holes. There are holes opening off the port side. And the other port side.'],
        ['chewie', '[a roar]'],
        ['han', 'I see them, I see them.'],
      ],
    },
    gateodd: {
      hail: [radio(PICKET, 'Freighter, this lane is under Imperial control. Transmit your clearance code.'), ['han', 'Sure. It’s on its way. Chewie, don’t send anything.'], ['chewie', '[an agreeing grunt]']],
      scan: [
        ['han', 'They’re scanning us. Good thing the compartments are empty this trip.'],
        ['chewie', '[a doubtful growl]'],
        ['han', 'Mostly empty.'],
      ],
      echo: [radio(LANE, WINGS), ['han', 'That’s fleet chatter, coming up the lane. Somebody’s having a bad day in there.'], ['chewie', '[a low moan]']],
      tide: [
        ['han', 'See the starlines? That’s a jump that never finished. The whole lane’s held open.'],
        ['chewie', '[an impressed rumble]'],
      ],
    },
  },
  rv: {
    riftodd: {
      burp: [
        ['jesse', 'Yo, Mr. White, the green hole’s puking up, like, yard sale stuff.'],
        ['walt', 'Debris, Jesse. From somewhere else entirely. Keep your hands inside the vehicle.'],
      ],
      couch: [
        ['jesse', 'Dude. Free couch.'],
        ['walt', 'We are not stopping for a couch, Jesse.'],
        ['jesse', 'It’s in, like, really good condition.'],
      ],
      telly: [radio(CABLE, 'Lawyers. In. Space. Call the number that is every number.'), ['jesse', 'Yo, is that TV getting channels out here?'], ['walt', 'From everywhere at once, apparently. Do not call the number.']],
      pickle: [
        ['jesse', 'That’s a pickle, Mr. White. That’s, like, a hundred-foot pickle.'],
        ['walt', 'Brined in what, I wonder.'],
        ['jesse', 'That’s your question?'],
      ],
      meeseeks: [
        ['meeseeks', 'I’m Mr. Meeseeks, look at me!'],
        ['jesse', 'Yo, it’s one of those blue dudes again.'],
        ['walt', 'Do not ask it for anything, Jesse. Not one thing.'],
      ],
      bugs: [radio(BUGS, HALT), ['jesse', 'Is that, like, space cops? Giant bug space cops?'], ['walt', 'Drive normally, Jesse. We are tourists.']],
      zigerion: [radio(ZIGERION, 'Congratulations, you are our one millionth visitor. Just read us your recipe to claim your prize.'), ['walt', 'No.'], ['jesse', 'He didn’t even say which recipe, yo.'], ['walt', 'He knew which recipe.']],
      portals: [
        ['jesse', 'Mr. White. Mr. White. The green holes are having babies.'],
        ['walt', 'Steady, Jesse. Do not drive into anything green.'],
      ],
    },
    gateodd: {
      hail: [radio(PICKET, 'Unidentified vessel, this lane is under Imperial control. State your business.'), ['walt', 'We are a recreational vehicle.'], ['jesse', 'Yeah. We’re recreating.']],
      scan: [
        ['jesse', 'Yo, the dash just lit up.'],
        ['walt', 'A sensor sweep. They will find a camper van and two men. That is all there is to find.'],
      ],
      echo: [radio(LANE, WINGS), ['jesse', 'Who’s that talking?'], ['walt', 'A signal from the other side. Whatever is in there, Jesse, it is at war.']],
      tide: [
        ['jesse', 'Yo, the stars are, like, smearing.'],
        ['walt', 'Light, bent toward that opening. Remarkable. Stay out of its way.'],
      ],
    },
  },
  // (the Star Destroyer: Vader, and Admiral Piett beside him)
  destroyer: {
    riftodd: {
      burp: [
        ['piett', 'The portal is ejecting debris, my lord. Furniture, chiefly.'],
        ['vader', 'Another dimension’s refuse. Keep the hull clear of it.'],
      ],
      couch: [
        ['piett', 'A sofa, my lord. It is not on the scope, and yet there it is.'],
        ['vader', 'Log it. Do not ask me what it means.'],
      ],
      telly: [radio(CABLE, 'You’re watching the channel where everyone is a hat. Stay tuned for more hats.'), ['piett', 'A transmission from that box, my lord. I cannot say it is hostile.'], ['vader', 'Turn it off.']],
      pickle: [
        ['piett', 'A vegetable, my lord. Adrift. It appears to have a face.'],
        ['vader', 'I sense a great deal of anger in it.'],
      ],
      meeseeks: [radio(MEESEEKS, 'I’m Mr. Meeseeks, look at me!'), ['piett', 'It is blue, my lord, and it wishes to be looked at.'], ['vader', 'I am not looking at it.']],
      bugs: [radio(BUGS, HALT), ['piett', 'They are ordering us to remain where we are, my lord.'], ['vader', 'No one orders this ship.']],
      zigerion: [radio(ZIGERION, PRIZE), ['piett', 'We appear to have won a prize, my lord. They want the hyperdrive codes.'], ['vader', 'They will not live to regret asking.']],
      portals: [
        ['piett', 'Small portals, my lord, opening on every side of us.'],
        ['vader', 'This place has no discipline. Take us out of it.'],
      ],
    },
    gateodd: {
      hail: [radio(PICKET, 'Unidentified vessel, this lane is under Imperial control. Transmit your clearance code.'), ['vader', 'This is Lord Vader. You have my clearance.'], ['piett', 'They have gone very quiet, my lord.']],
      scan: [
        ['piett', 'We have been scanned, my lord. By our own picket.'],
        ['vader', 'They are thorough. I will remember which of them it was.'],
      ],
      echo: [radio(LANE, WINGS), ['piett', 'That came through the gate, my lord. Rebel squadrons, calling the roll.'], ['vader', 'Then they are all in one place. Good.']],
      tide: [
        ['piett', 'The stars are being drawn into it, my lord.'],
        ['vader', 'That is the way home. The fleet is waiting on the other side.'],
      ],
    },
  },
};
