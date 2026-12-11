// Dimension C-137's keys, touch controls and tips, as the guide's /c-137
// page shows them (./pages.js): a file of its own, as ./cybertron.js is, so
// the page's list of every world stays under 800 lines as each episode of
// the Rick and Morty adventure adds its game's keys and its tip. Rows as the
// guide writes them ([keys, what they do], ./keys.js; [title, text] a tip).

import { SEAT_ROW, VIEW_ROW } from '../../lib/viewMode';

export const C137 = {
  keys: [
    { label: 'Walking', rows: [['W A S D / ← ↑ ↓ →', 'Walk'], ['Shift', 'Run'], ['Space', 'Jump'], ['Click, then the mouse', 'Look round (Esc lets go)'], ['E', 'Doors, the cruiser, the games, the portal gun on Rick’s bench'], ['P', 'The portal gun, from anywhere'], VIEW_ROW, ['M', 'Things to do'], ['N', 'The town map: every game in C-137, and where it is'], ['H', 'The Hangar: the crew’s looks, and the cruiser’s arms, powers, skills and shipyard'], ['C', 'The Hangar, on the crew']] },
    { label: 'In the cruiser', rows: [['W A S D', 'Fly'], ['Space', 'Climb'], ['Shift', 'Drop'], ['F', 'Fire (held, it keeps firing): the guns turn onto the Federation patrol, which fights back once it’s hit'], ['R / Shift+R', 'Next or last weapon'], ['1 2 3', 'Pick a weapon'], ['G', 'Power: the portal gun (or the one picked in the Hangar)'], ['X', 'The big one, once your hits have charged it'], SEAT_ROW, ['E', 'Land (slow, over open ground)']] },
    { label: 'Portal panic', rows: [['W A S D', 'Move'], ['Mouse', 'Aim: the gun fires on its own'], ['F', 'Auto-fire off (then hold the mouse to fire)'], ['Space / Shift', 'Portal-dash'], ['1 2 3', 'Take a gadget'], ['P', 'Pause']] },
    { label: 'Total Rickall', rows: [['Mouse', 'Aim (click first to hold the pointer)'], ['E', 'Remember the one in the crosshair'], ['F / Click', 'Shoot them'], ['Tab', 'Lock on: the crosshair stays on them as you move'], ['Esc', 'Stop the game']] },
    { label: 'Through the portal', rows: [['E', 'Talk, take, look, free: whatever the prompt says'], ['F', 'Fire, in a fight (Evil Rick’s lair, the Blood Dome)'], ['Tab', 'Lock on, in a fight: Morty turns to face them'], ['Run', 'From whoever’s after you: the map shows them red']] },
    { label: 'Plumbus Smash', rows: [['← ↓ → / A S D', 'Smash the left, middle or right chute'], ['P / Esc', 'Pause']] },
    { label: 'Space Mortyball', rows: [['← → / A D', 'Steer the cruiser'], ['Space / ↑ / W', 'Serve Morty’s head'], ['P / Esc', 'Pause']] },
    { label: 'Cronenberg Crush', rows: [['Q W E / A S D / Z X C', 'Zap the portal in that place (or 7 to 3 on the number pad)'], ['P / Esc', 'Pause']] },
    { label: 'Get Schwifty', rows: [['← ↓ ↑ → / D F J K', 'Hit the first, second, third or fourth lane'], ['P / Esc', 'Pause']] },
    { label: 'Pickle Rick’s sewer run', rows: [['← → / A D', 'Change lanes'], ['Space / ↑ / W', 'Hop'], ['F / Enter', 'Fire, once three screws make the laser'], ['P / Esc', 'Pause']] },
  ],
  touch: [
    { rows: [['Stick', 'Walk, or fly'], ['Swipe', 'Look round'], ['Tap', 'Jump, climb, drop and act, on their buttons'], ['Portal gun', 'Its button at the top: pick where the garage portal goes'], ['Eye', 'Its button at the top: out of Morty’s eyes or from the cruiser’s seat, and back'], ['Map', 'Tap the corner map for the town map']] },
    { label: 'Total Rickall', rows: [['Swipe', 'Aim'], ['Tap', 'Shoot the one in the crosshair (or Remember and Shoot, on their buttons)'], ['Lock', 'The crosshair stays on them as you move']] },
    { label: 'Through the portal', rows: [['Tap', 'The star fires, in a fight'], ['Lock', 'Face whoever you’re fighting (on by itself when they come close)']] },
    { label: 'Plumbus Smash', rows: [['Tap', 'Smash a chute']] },
    { label: 'Space Mortyball', rows: [['Drag', 'Steer the cruiser'], ['Tap', 'Serve Morty’s head']] },
    { label: 'Cronenberg Crush', rows: [['Tap', 'Zap a portal']] },
    { label: 'Get Schwifty', rows: [['Tap', 'Hit a lane'], ['Pause', 'Its button beside Leave, while the song plays']] },
    { label: 'Pickle Rick’s sewer run', rows: [['Tap', 'Left, Hop, Fire and Right, on their buttons']] },
  ],
  tips: [
    ['The portal gun', 'It’s on Rick’s bench in the garage: E there, or P (its button on a phone) anywhere, and pick a place. Then step through the portal on the garage’s west wall: thirty-two places, Blips and Chitz, twenty-six more from the show, the Citadel and four of the sector’s planets, opened an episode at a time (Free roam, in Things to do, opens them all). Everyone in them does something; some of them come for you, and caught, you’re back at the door. Three slips to spot, a ticket to find, a cell to open, a ring to step into.'],
    ['The planets', 'Gazorpazorp, Planet Squanch, Bird World and the rest of the show’s planets are on the universe map, in the Rick and Morty sector (through the green portal beside the Rick and Morty planet): land on one and you’re in it. After episode 10, Bird World, Gear World, Pluto and Planet Squanch are on the portal gun too. What you do on the ones you walk into counts on this list (M) too; Gazorpazorp keeps its own (M there).'],
    ['The story', 'The Federation came through the garage and wiped the portal gun, and thirteen episodes win its coordinates back: from Shoney’s up the street to Evil Rick’s lair, and Rick’s bench at the end. The line at the top says what’s next. Things to do (M) has the Story tab, and its Free roam switch opens every place at once.'],
    ['A controller', 'Walk with the left stick and hold either bumper to run. A uses, X jumps and Y opens Things to do. Press the left stick (L3) to open the wardrobe. D-pad left opens the portal dial: turn it with the D-pad, set it with A and put it away with B. In a fight, RT fires and LT locks on. X fires from the cruiser. In the sewer run, A hops, B fires and Start pauses.'],
    ['Portal panic', 'Three waves in each of four dimensions; a gadget from Rick’s bench after each, and a boss to portal on. Rick, Morty or Pickle Rick. A controller works too.'],
    ['Total Rickall', 'Pick up the egg on the living-room bookcase. A parasite only ever leaves good memories of itself, so shoot the ones nobody remembers a bad day with, and nobody else.'],
    ['The Meeseeks box', 'Press the button and give him a task. Give him one he can’t do and he gets help.'],
    ['Interdimensional cable', 'Turn the dial.'],
    ['A look through', 'Past the street, the page’s Fire the portal gun button shows you another dimension. It’s only a look: the gun that takes you is Rick’s, on his bench (P).'],
    ['The Smiths', 'Four of them are site colours. Jerry can ask.'],
    ['Plumbus Smash', 'The walkway cabinet at Blips and Chitz. Smash each plumbus at the foot of its chute; a swing at an empty chute sticks the stick. Somebody’s high score is all nines.'],
    ['Space Mortyball', 'The first walkway cabinet at Blips and Chitz. Keep Morty’s head bouncing off the cruiser and knock out the Gromflomites: where it lands on the cruiser sets the way it goes. Officers take two hits, and a Mega Seed widens the cruiser for a while.'],
    ['Cronenberg Crush', 'The third walkway cabinet. Zap each Cronenberg before it gets back through its portal, and spare the Smiths (the heart over them). A Meeseeks is glad to go, and worth more; zaps in a row multiply the score.'],
    ['The Mega Seed rush', 'A Mr. Meeseeks at the park’s gate, north of the Smiths’ back yard, wants Rick’s ten Mega Seeds back. Talk to him and the clock starts: walk over every seed round town before it runs out. The shafts of light show where they are, and the map points at the nearest.'],
    ['The town map', 'N, or a tap on the corner map, opens Rick’s scanner over the whole town: every street and shop named, and every game in C-137 on a list beside it, ticked as you win them.'],
    ['Pickle Rick’s sewer run', 'The hole in the agency’s floor. Roll down the drain to the agency: hop the grates, hop onto the rats, and three screws make the rat-suit’s laser. Three bites and you’re a snack.'],
    ['The Microverse', 'Inside the car’s battery. Carry Zeep’s cells from his console to the gooble boxes, one at a time, before the world’s charge runs down; it runs from the first cell you take.'],
    ['Anatomy Park', 'Inside Ruben. Find the four pieces of the park map while the diseases hunt you, then get back through the portal before the clock runs out; caught, the pieces blow back where they were.'],
    ['The cruiser’s chase', 'Fly through the six rings over the street, in order, with the Federation ship shooting at you: three hits and it’s back to the first ring, and it can’t be shot down while it chases you.'],
    ['Needful Things', 'Everything in Mr. Needful’s shop is free, and all but one of the free things are cursed. Look them over first, three looks at most, then take the one with no curse on it; take a cursed one and you’re back at the door.'],
    ['The vat of acid', 'Rick’s fake death, sold to two Gromflomites. Move while their backs are turned and keep still while they look; jump in behind their backs, then play dead while they peer in. Seen moving, you’re back at the door.'],
    ['The Jerryboree', 'A daycare for Jerrys, and one of them is ours. Talk to them: ours offers you an apple, as he does at home, and talking to him again takes him. A wrong pick costs time, and when the clock runs out you’re back at the door.'],
    ['St. Gloopy Noops', 'The hospital in space, where the doctors want something of Jerry’s. Get past them to the theatre at the end of the ward, visit Shrimply Pibbles and take back Jerry’s things, then get out through the portal before the clock runs out; caught, you’re back at the door.'],
    ['The cable studio', 'Every channel’s set on one floor, and the studio about to go live. Start the countdown at the control booth, then switch the sets on in the running order the meter gives; a wrong set turns them all dark, and when the clock runs out you’re back at the door.'],
    ['Get Schwifty', 'Take the mic and the heads want a song. Hit each note as it reaches the line, on the beat; a miss or a wild swing costs the heads’ meter, and if it empties before the end of the song you’re disqualified.'],
    ['Fantasy World', 'The Stair Goblins by the tavern are the way up the beanstalk. Go up one while it keeps still: one that shivers is about to bite, and a bite puts you back at the portal. A fall only costs you the height. The giants are on the cloud at the top.'],
    ['Bird World', 'Five crystals to pick up round Birdperson’s house: three in the grass, and one on top of each clay tower. Go up a tower’s drums a hop at a time; the cracked ones crumble by turns, so get off one while it’s cracking. On one when it crumbles and you’re back at the portal, every crystal back where it grew.'],
    ['Gear World', 'The first cog you wind starts the city’s clock and sets the gear police on you. Wind four of the city’s cogs in the order the meter gives: a wrong one jams them all, and caught or out of time, you’re back at the portal.'],
    ['Pluto', 'Four claims on the king’s banners, and two of them are lies. Weigh one up and the meter says whether it’s true, two checks at most; once more tells the king. Tell him both true ones; tell him a lie and Scroopy calls it out, back to the portal.'],
    ['Heist-Con', 'Miles Knightly won’t start the job without a crew: take a badge at the table by the door, then recruit a muscle and a cat burglar. Start the job at Heistotron’s plan by the stage and lift from the four booths in the order the meter gives; at a wrong booth the Zigerions take it all back. Heistotron never plays it straight, so watch your crew: caught or out of time, you’re back at the door to find a crew again.'],
    ['The Blood Dome', 'Step into the ring and Hemorrhage comes down to fight. F fires the way Morty faces, so keep Hemorrhage in front of you and out of his reach: Tab turns Morty to face him, and on a phone the star fires and Lock comes on by itself as he nears. His hits take your health, and with none left you’re back at the portal, the ring there to try again.'],
    ['Evil Rick’s lair', 'Free the three Mortys from the pods on the west wall and Evil Rick leaves his console to come for you: fight him as you fight Hemorrhage. With no health left you’re back at the door, every Morty plugged in again. Once he’s down, the Morty with the eyepatch in the chair at the back will talk.'],
  ],
};
