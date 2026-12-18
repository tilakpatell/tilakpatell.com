// Recorded clips the site plays at its big moments. They live in
// public/audio/clips/ (see the README there for where each came from), are
// decoded once, and play through the site's master volume, so the sound
// setting mutes them like everything else. Call this from a click or key press.
//
// A clip with a `voice` is that speaker's own line in the films: wherever a
// world has them say those words, it's played in place of their made voice
// (filmSrc, and lib/voiced.js).
//
// A clip belongs to the page that played it and stops when the visitor leaves
// (App calls stopPageClips on every route change). `keep` lets one run on
// across pages: the theme switches, the jump to lightspeed, "say my name".

import { audioContext, loadBuffer, output, voiceOutput, whenRunning } from './audio';
import { speech } from './speech';

export const CLIPS = {
  vader: { src: '/audio/clips/i-am-your-father.mp3', line: 'No, I am your father.', by: 'Darth Vader', voice: 'vader' },
  starWars: { src: '/audio/clips/star-wars-theme.mp3', line: 'Main Title', by: 'John Williams' },
  binarySunset: { src: '/audio/clips/binary-sunset.mp3', line: 'Binary Sunset', by: 'John Williams' },
  hyperspaceEnter: { src: '/audio/clips/hyperspace-enter.mp3' },
  hyperspaceExit: { src: '/audio/clips/hyperspace-exit.mp3' },
  useTheForce: { src: '/audio/clips/use-the-force-luke.mp3', line: 'Use the Force, Luke.', by: 'Obi-Wan Kenobi', voice: 'ben' },
  transform: { src: '/audio/clips/transform.mp3' },
  freedom: { src: '/audio/clips/freedom.mp3', line: 'Freedom', by: 'Transformers' },
  soUnwise: { src: '/audio/clips/so-unwise.mp3', line: 'So unwise', by: 'Transformers' },
  die: { src: '/audio/clips/die.mp3', line: 'Die', by: 'Transformers' },
  sayMyName: { src: '/audio/clips/say-my-name.mp3', line: 'Say my name.', by: 'Walter White', voice: 'walt' },
  bbIntro: { src: '/audio/clips/breaking-bad-intro.mp3', line: 'Breaking Bad, the opening', by: 'Breaking Bad' },
  hectorBell: { src: '/audio/clips/hector-bell.mp3', line: 'Ding.', by: 'Hector Salamanca' },
  faceOff: { src: '/audio/clips/face-off.mp3', line: 'Face Off', by: 'Breaking Bad' },
  gusHello: { src: '/audio/clips/gus-hello.mp3', line: 'Hello, and welcome to the Los Pollos Hermanos family. My name is Gustavo, but you can call me Gus.', by: 'Gus Fring', voice: 'gus' },
  jesseRing: { src: '/audio/clips/jesse-ringtone.mp3', line: 'Yo, one four eight three to the three to the six to the nine, representin’ the ABQ.', by: 'Jesse Pinkman', voice: 'jesse' },
  saulHi: { src: '/audio/clips/hi-im-saul.mp3', line: 'Hi, I’m Saul Goodman. Did you know that you have rights?', by: 'Saul Goodman', voice: 'saul' },
  tight: { src: '/audio/clips/tuco-tight.mp3', line: 'Tight, tight, tight!', by: 'Tuco Salamanca', voice: 'tuco' },
  hankRing: { src: '/audio/clips/hank-ringtone.mp3', line: 'Hank’s phone', by: 'Hank Schrader' },
  callSaul: { src: '/audio/clips/better-call-saul.mp3', line: 'Better call Saul!', by: 'Saul Goodman', voice: 'saul' },
  twss: { src: '/audio/clips/thats-what-she-said.mp3', line: 'That’s what she said.', by: 'Michael Scott', voice: 'michael' },
  snap: { src: '/audio/clips/snap.mp3' },
  marvel: { src: '/audio/clips/marvel-opening.mp3', line: 'The Marvel Studios opening', by: 'Marvel Studios' },
  lotr: { src: '/audio/clips/lotr-theme.mp3', line: 'The Lord of the Rings', by: 'Howard Shore' },
  kingsArrival: { src: '/audio/clips/kings-arrival.mp3', line: 'The Return of the King', by: 'Howard Shore' },
  pirates: { src: '/audio/clips/pirates-theme.mp3', line: 'Pirates of the Caribbean, the theme', by: 'Pirates of the Caribbean' },
  officeTheme: { src: '/audio/clips/office-theme.mp3', line: 'The Office, the theme', by: 'The Office' },
  thankYou: { src: '/audio/clips/thank-you.mp3', line: 'Thank you.', by: 'Michael Scott', voice: 'michael' },
  noGod: { src: '/audio/clips/no-god.mp3', line: 'No, God! No, God, please, no!', by: 'Michael Scott', voice: 'michael' },
  tanpura: { src: '/audio/tanpura-pluck.mp3' }, // the music room's own (freely licensed, credited there)
  // the universe map's boosts (public/audio/engines, credited there)
  xwingPass: { src: '/audio/engines/xwing-pass.mp3' },
  falconPass: { src: '/audio/engines/falcon-pass.mp3' },
  thruster: { src: '/audio/engines/thruster.mp3' },
  // the universe map's crews and ships
  wubba: { src: '/audio/clips/wubba-lubba-dub-dub.mp3', line: 'Wubba lubba dub dub!', by: 'Rick Sanchez', voice: 'rick' },
  pickleRick: { src: '/audio/clips/pickle-rick.mp3', line: 'I’m Pickle Rick!', by: 'Rick Sanchez', voice: 'rick' },
  riggity: { src: '/audio/clips/riggity-wrecked-son.mp3', line: 'Riggity riggity wrecked, son!', by: 'Rick Sanchez', voice: 'rick' },
  meeseeks: { src: '/audio/clips/im-mr-meeseeks.mp3', line: 'I’m Mr. Meeseeks! Look at me!', by: 'Mr. Meeseeks', voice: 'meeseeks' },
  portalGun: { src: '/audio/clips/portal-gun.mp3' },
  cool: { src: '/audio/clips/cool.mp3', line: 'Coool.' },
  cantTakeIt: { src: '/audio/clips/cant-take-it-anymore.mp3', line: 'I can’t take it anymore. I just wanna die.' },
  lickLick: { src: '/audio/clips/lick-lick.mp3', line: 'Lick, lick, lick my balls! Ha ha! Yeah! Say that all the time!', by: 'Rick Sanchez', voice: 'rick' },
  chewieRoar: { src: '/audio/clips/chewie-roar.mp3' },
  chewieLaugh: { src: '/audio/clips/chewie-laugh.mp3' },
  dl44: { src: '/audio/clips/dl-44.mp3' },
  ohShit: { src: '/audio/clips/oh-shit.mp3', line: 'Oh shit, mother—' },
  // Star Wars: the Death Star's readout, the trench run, the X-wing and the Falcon
  lackOfFaith: { src: '/audio/clips/lack-of-faith.mp3', line: 'I find your lack of faith disturbing.', by: 'Darth Vader', voice: 'vader' },
  fireWhenReady: { src: '/audio/clips/fire-when-ready.mp3', line: 'You may fire when ready.', by: 'Grand Moff Tarkin', voice: 'tarkin' },
  noMoon: { src: '/audio/clips/thats-no-moon.mp3', line: 'That’s no moon. It’s a space station.', by: 'Obi-Wan Kenobi', voice: 'ben' },
  forceAlways: { src: '/audio/clips/the-force-will-be-with-you.mp3', line: 'The Force will be with you. Always.', by: 'Obi-Wan Kenobi', voice: 'ben' },
  shortStormtrooper: { src: '/audio/clips/short-for-a-stormtrooper.mp3', line: 'Aren’t you a little short for a stormtrooper?', by: 'Princess Leia', voice: 'leia' },
  stayOnTarget: { src: '/audio/clips/stay-on-target.mp3', line: 'Stay on target.', by: 'Gold Five', voice: 'goldfive' },
  mayTheForce: { src: '/audio/clips/may-the-force-be-with-you.mp3', line: 'May the Force be with you.', by: 'Han Solo', voice: 'han' },
  dontGetCocky: { src: '/audio/clips/dont-get-cocky.mp3', line: 'Great, kid! Don’t get cocky!', by: 'Han Solo', voice: 'han' },
  helpMeObiWan: { src: '/audio/clips/help-me-obi-wan-kenobi.mp3', line: 'Help me, Obi-Wan Kenobi. You’re my only hope.', by: 'Princess Leia', voice: 'leia' },
  forceIsStrong: { src: '/audio/clips/force-is-strong.mp3', line: 'The Force is strong with this one.', by: 'Darth Vader', voice: 'vader' },
  almostThere: { src: '/audio/clips/almost-there.mp3', line: 'Almost there.', by: 'Red Leader', voice: 'redleader' },
  itsATrap: { src: '/audio/clips/its-a-trap.mp3', line: 'It’s a trap!', by: 'Admiral Ackbar', voice: 'ackbar' },
  neverTellOdds: { src: '/audio/clips/never-tell-me-the-odds.mp3', line: 'Never tell me the odds.', by: 'Han Solo', voice: 'han' },
  badFeelingLuke: { src: '/audio/clips/bad-feeling-luke.mp3', line: 'I have a very bad feeling about this.', by: 'Luke Skywalker', voice: 'luke' },
  badFeelingHan: { src: '/audio/clips/bad-feeling-han.mp3', line: 'I got a bad feeling about this.', by: 'Han Solo', voice: 'han' },
  notTheDroids: { src: '/audio/clips/not-the-droids.mp3', line: 'These aren’t the droids you’re looking for.', by: 'Obi-Wan Kenobi', voice: 'ben' },
  doOrDoNot: { src: '/audio/clips/do-or-do-not.mp3', line: 'Do. Or do not. There is no try.', by: 'Yoda', voice: 'yoda' },
  r2Whistle: { src: '/audio/clips/r2-whistle.mp3', by: 'R2-D2' },
  r2Scream: { src: '/audio/clips/r2-scream.mp3', by: 'R2-D2' },
  saberOn: { src: '/audio/clips/lightsaber-on.mp3' },
  tieScream: { src: '/audio/clips/tie-fighter.mp3' },
  // the fight in space, from the films (the Star Wars SFX Archive’s, credited in the README)
  xwingCannon: { src: '/audio/clips/xwing-cannon.mp3' },
  falconCannon: { src: '/audio/clips/falcon-cannon.mp3' },
  tieCannon: { src: '/audio/clips/tie-cannon.mp3' },
  blasterHit: { src: '/audio/clips/blaster-hit.mp3' },
  shipExplosion: { src: '/audio/clips/ship-explosion.mp3' },
  explosionBig: { src: '/audio/clips/explosion-big.mp3' },
  r2Phrases: { src: '/audio/clips/r2-phrases.mp3', by: 'R2-D2' }, // (all his phrases in one: universe/recordings.js’s ARTOO)
  // each hunter its own (universe/recordings.js’s GUN, VOLLEY and FLYBY)
  vultureCannon: { src: '/audio/clips/vulture-cannon.mp3' },
  arcCannon: { src: '/audio/clips/arc170-cannon.mp3' },
  ywingCannon: { src: '/audio/clips/ywing-cannon.mp3' },
  turbolaser: { src: '/audio/clips/turbolaser.mp3' },
  interceptorScream: { src: '/audio/clips/interceptor-scream.mp3' },
  // the shows' own (universe/sounds.js's portalSound and respawnSound, the RV's cockpit)
  portalOpen: { src: '/audio/clips/portal-open.mp3' },
  rvStart: { src: '/audio/clips/rv-start.mp3' },
  imperialMarch: { src: '/audio/clips/imperial-march.mp3', line: 'The Imperial March', by: 'John Williams' },
  // Dimension C-137
  canDo: { src: '/audio/clips/can-do.mp3', line: 'Ooh, yeah! Can do!', by: 'Mr. Meeseeks', voice: 'meeseeks' },
  showMe: { src: '/audio/clips/show-me-what-you-got.mp3', line: 'Show me what you got!', by: 'The Cromulon', voice: 'cromulon' },
  disqualified: { src: '/audio/clips/disqualified.mp3', line: 'Disqualified!', by: 'The Cromulon', voice: 'cromulon' },
  likeWhatYouGot: { src: '/audio/clips/i-like-what-you-got.mp3', line: 'I like what you got!', by: 'The Cromulon', voice: 'cromulon' },
  purpose: { src: '/audio/clips/what-is-my-purpose.mp3', line: 'What is my purpose?', by: 'The butter robot', voice: 'butterrobot' },
  myMan: { src: '/audio/clips/my-man.mp3', line: 'My man.', by: 'Rick Sanchez' },
  birdCulture: { src: '/audio/clips/bird-culture.mp3', line: 'In bird culture, this is considered a dick move.', by: 'Birdperson', voice: 'birdperson' },
  imIn: { src: '/audio/clips/im-in.mp3', line: 'You son of a bitch. I’m in.', by: 'Rick Sanchez', voice: 'rick' },
  krombopulos: { src: '/audio/clips/here-i-go-killing-again.mp3', line: 'Oh boy, here I go killin’ again.', by: 'Krombopulos Michael', voice: 'krombopulos' },
  oooWee: { src: '/audio/clips/ooo-wee.mp3', line: 'Ooo-wee!', by: 'Mr. Poopybutthole', voice: 'poopybutthole' },
  scaryTerry: { src: '/audio/clips/scary-terry.mp3', line: 'You can run, but you can’t hide, bitch!', by: 'Scary Terry', voice: 'scaryterry' },
  schwifty: { src: '/audio/clips/get-schwifty.mp3', line: 'Oh yeah, you gotta get schwifty, you gotta get schwifty in here', by: 'Rick and Morty' },
  // Middle-earth
  youShallNotPass: { src: '/audio/clips/you-shall-not-pass.mp3', line: 'You shall not pass!', by: 'Gandalf', voice: 'gandalf' },
  flyYouFools: { src: '/audio/clips/fly-you-fools.mp3', line: 'Fly, you fools!', by: 'Gandalf', voice: 'gandalf' },
  wizardLate: { src: '/audio/clips/wizard-is-never-late.mp3', line: 'A wizard is never late, Frodo Baggins. Nor is he early. He arrives precisely when he means to.', by: 'Gandalf', voice: 'gandalf' },
  gandalfRun: { src: '/audio/clips/this-foe-is-beyond-any-of-you.mp3', line: 'This foe is beyond any of you. Run!', by: 'Gandalf', voice: 'gandalf' },
  secondBreakfast: { src: '/audio/clips/second-breakfast.mp3', line: 'What about second breakfast?', by: 'Pippin', voice: 'pippin' },
  oneRing: { src: '/audio/clips/one-ring.mp3', line: 'One Ring to rule them all.', by: 'The prologue' },
  myPrecious: { src: '/audio/clips/my-precious.mp3', line: 'My precious!', by: 'Gollum', voice: 'gollum' },
  nobodyLikesYou: { src: '/audio/clips/nobody-likes-you.mp3', line: 'Master’s my friend. You don’t have any friends. Nobody likes you.', by: 'Sméagol and Gollum', voice: 'gollum' },
  andMyAxe: { src: '/audio/clips/and-my-axe.mp3', line: 'And my axe!', by: 'Gimli', voice: 'gimli' },
  findYouABox: { src: '/audio/clips/find-you-a-box.mp3', line: 'Shall I describe it to you? Or would you like me to find you a box?', by: 'Legolas', voice: 'legolas' },
  meatsBack: { src: '/audio/clips/meats-back-on-the-menu.mp3', line: 'Looks like meat’s back on the menu, boys!', by: 'Uglúk', voice: 'ugluk' },
  taskAppointed: { src: '/audio/clips/task-appointed-to-you.mp3', line: 'This task was appointed to you. And if you do not find a way, no one will.', by: 'Galadriel', voice: 'galadriel' },
  worldIsChanged: { src: '/audio/clips/the-world-is-changed.mp3', line: 'The world is changed. I feel it in the water. I feel it in the earth. I smell it in the air.', by: 'Galadriel', voice: 'galadriel' },
  carryYou: { src: '/audio/clips/i-can-carry-you.mp3', line: 'I can’t carry it for you, but I can carry you!', by: 'Samwise Gamgee', voice: 'sam' },
  bowToNoOne: { src: '/audio/clips/you-bow-to-no-one.mp3', line: 'You bow to no one.', by: 'Aragorn', voice: 'aragorn' },
  nazgul: { src: '/audio/clips/nazgul-scream.mp3' },
  // the lines the towns, the map and the Shire have their people say
  adventure: { src: '/audio/clips/going-on-an-adventure.mp3', line: 'I’m going on an adventure!', by: 'Bilbo', voice: 'bilbo' },
  tooMuchAttention: { src: '/audio/clips/too-much-attention.mp3', line: 'You draw far too much attention to yourself, Mr. Underhill.', by: 'Aragorn', voice: 'aragorn' },
  comesInPints: { src: '/audio/clips/it-comes-in-pints-short.mp3', line: 'It comes in pints?', by: 'Pippin', voice: 'pippin' },
  areYouFrightened: { src: '/audio/clips/are-you-frightened.mp3', line: 'Are you frightened?', by: 'Aragorn', voice: 'aragorn' },
  notNearlyFrightened: { src: '/audio/clips/not-nearly-frightened.mp3', line: 'Are you frightened? Not nearly frightened enough.', by: 'Aragorn', voice: 'aragorn' },
  whatHuntsYou: { src: '/audio/clips/what-hunts-you.mp3', line: 'I know what hunts you.', by: 'Aragorn', voice: 'aragorn' },
  claimHim: { src: '/audio/clips/come-and-claim-him.mp3', line: 'If you want him, come and claim him!', by: 'Arwen', voice: 'arwen' },
  oneDoesNotSimply: { src: '/audio/clips/one-does-not-simply.mp3', line: 'One does not simply walk into Mordor.', by: 'Boromir', voice: 'boromir' },
  nineCompanions: { src: '/audio/clips/nine-companions.mp3', line: 'Nine companions. So be it. You shall be the Fellowship of the Ring.', by: 'Elrond', voice: 'elrond' },
  whereAreWeGoing: { src: '/audio/clips/where-are-we-going.mp3', line: 'Great! Where are we going?', by: 'Pippin', voice: 'pippin' },
  myBow: { src: '/audio/clips/and-you-have-my-bow.mp3', line: 'And you have my bow.', by: 'Legolas', voice: 'legolas' },
  doorsOfDurin: { src: '/audio/clips/doors-of-durin.mp3', line: 'It reads: The Doors of Durin, Lord of Moria. Speak, friend, and enter.', by: 'Gandalf', voice: 'gandalf' },
  mellon: { src: '/audio/clips/mellon.mp3', line: 'Mellon.', by: 'Gandalf', voice: 'gandalf' },
  noMemory: { src: '/audio/clips/no-memory-of-this-place.mp3', line: 'I have no memory of this place.', by: 'Gandalf', voice: 'gandalf' },
  endOfAllThings: { src: '/audio/clips/end-of-all-things.mp3', line: 'I’m glad to be with you, Samwise Gamgee. Here at the end of all things.', by: 'Frodo', voice: 'frodo' },
  // and more for Rivendell's soundboard (Pippin's whole line about the
  // pints is the films', though Bree gives the end of it to Merry)
  gettingOne: { src: '/audio/clips/it-comes-in-pints.mp3', line: 'It comes in pints?! I’m getting one.', by: 'Pippin' },
  wantsToBeFound: { src: '/audio/clips/it-wants-to-be-found.mp3', line: 'Always remember, Frodo, the Ring is trying to get back to its master. It wants to be found.', by: 'Gandalf', voice: 'gandalf' },
  halflingsLeaf: { src: '/audio/clips/halflings-leaf.mp3', line: 'Your love of the halflings’ leaf has clearly slowed your mind.', by: 'Saruman', voice: 'saruman' },
  chosenDeath: { src: '/audio/clips/so-you-have-chosen-death.mp3', line: 'So you have chosen death.', by: 'Saruman', voice: 'saruman' },
  callItAMine: { src: '/audio/clips/they-call-it-a-mine.mp3', line: 'And they call it a mine. A mine!', by: 'Gimli', voice: 'gimli' },
  theyAreComing: { src: '/audio/clips/they-are-coming.mp3', line: 'They are coming.', by: 'Gandalf', voice: 'gandalf' },
  naturalSprinters: { src: '/audio/clips/natural-sprinters.mp3', line: 'I’m wasted on cross-country! We dwarves are natural sprinters. Very dangerous over short distances.', by: 'Gimli', voice: 'gimli' },
  moreCheer: { src: '/audio/clips/more-cheer-in-a-graveyard.mp3', line: 'You’ll find more cheer in a graveyard.', by: 'Gimli', voice: 'gimli' },
  turnOfTheTide: { src: '/audio/clips/turn-of-the-tide.mp3', line: 'And I come back to you now, at the turn of the tide.', by: 'Gandalf', voice: 'gandalf' },
  noPowerHere: { src: '/audio/clips/you-have-no-power-here.mp3', line: 'You have no power here!', by: 'Gandalf', voice: 'gandalf' },
  newPower: { src: '/audio/clips/a-new-power-is-rising.mp3', line: 'A new power is rising! Its victory is at hand!', by: 'Saruman', voice: 'saruman' },
  prepareForBattle: { src: '/audio/clips/prepare-for-battle.mp3', line: 'Prepare for battle!', by: 'Gandalf', voice: 'gandalf' },
  notFearDeath: { src: '/audio/clips/i-do-not-fear-death.mp3', line: 'I do not fear death.', by: 'Aragorn', voice: 'aragorn' },
  forFrodo: { src: '/audio/clips/for-frodo.mp3', line: 'For Frodo.', by: 'Aragorn', voice: 'aragorn' },
  // and the films' own lines the people of the road and the towns say to you,
  // cut from their scenes (on no soundboard)
  strangers: { src: '/audio/clips/strangers-from-distant-lands.mp3', line: 'Strangers from distant lands, friends of old. You have been summoned here to answer the threat of Mordor. Middle-earth stands upon the brink of destruction. None can escape it.', by: 'Elrond', voice: 'elrond' },
  bringForth: { src: '/audio/clips/bring-forth-the-ring.mp3', line: 'Bring forth the Ring, Frodo.', by: 'Elrond', voice: 'elrond' },
  itIsAGift: { src: '/audio/clips/it-is-a-gift.mp3', line: 'It is a gift. A gift to the foes of Mordor. Why not use this Ring?', by: 'Boromir', voice: 'boromir' },
  cannotWield: { src: '/audio/clips/you-cannot-wield-it.mp3', line: 'You cannot wield it. None of us can. The One Ring answers to Sauron alone. It has no other master.', by: 'Aragorn', voice: 'aragorn' },
  rangerKnow: { src: '/audio/clips/what-would-a-ranger-know.mp3', line: 'And what would a Ranger know of this matter?', by: 'Boromir', voice: 'boromir' },
  noMereRanger: { src: '/audio/clips/no-mere-ranger.mp3', line: 'This is no mere Ranger. He is Aragorn, son of Arathorn. You owe him your allegiance.', by: 'Legolas', voice: 'legolas' },
  cannotStay: { src: '/audio/clips/the-ring-cannot-stay-here.mp3', line: 'The Ring cannot stay here.', by: 'Elrond', voice: 'elrond' },
  neverCome: { src: '/audio/clips/i-wish-the-ring-had-never-come.mp3', line: 'I wish the Ring had never come to me.', by: 'Frodo', voice: 'frodo' },
  promise: { src: '/audio/clips/i-made-a-promise.mp3', line: 'I made a promise, Mr. Frodo. A promise! ‘Don’t you leave him, Samwise Gamgee.’ And I don’t mean to. I don’t mean to.', by: 'Sam', voice: 'sam' },
  kingsfoil: { src: '/audio/clips/kingsfoil.mp3', line: 'Kingsfoil.', by: 'Aragorn', voice: 'aragorn' },
  aWeed: { src: '/audio/clips/kingsfoil-aye-its-a-weed.mp3', line: 'Kingsfoil. Aye, it’s a weed.', by: 'Sam', voice: 'sam' },
  certainty: { src: '/audio/clips/certainty-of-death.mp3', line: 'Certainty of death, small chance of success… what are we waiting for?', by: 'Gimli', voice: 'gimli' },
  machineOfWar: { src: '/audio/clips/the-machine-of-war.mp3', line: 'We will drive the machine of war with the sword and the spear and the iron fists of the orc.', by: 'Saruman', voice: 'saruman' },
  oldWorld: { src: '/audio/clips/the-old-world-will-burn.mp3', line: 'The old world will burn in the fires of industry. Forests will fall. A new order will rise.', by: 'Saruman', voice: 'saruman' },
  athelas: { src: '/audio/clips/do-you-know-the-athelas-plant.mp3', line: 'Sam! Do you know the athelas plant?', by: 'Aragorn', voice: 'aragorn' },
  slowPoison: { src: '/audio/clips/slow-the-poison.mp3', line: 'It may help to slow the poison. Hurry!', by: 'Aragorn', voice: 'aragorn' },
  kingsfoilPoison: { src: '/audio/clips/kingsfoil-slow-the-poison.mp3', line: 'Kingsfoil. It may help to slow the poison. Hurry!', by: 'Aragorn', voice: 'aragorn' },
  delayed: { src: '/audio/clips/i-was-delayed.mp3', line: 'I’m sorry, Frodo. I was delayed.', by: 'Gandalf', voice: 'gandalf' },
  followed: { src: '/audio/clips/i-would-have-followed-you.mp3', line: 'I would have followed you, my brother. My captain. My king.', by: 'Aragorn', voice: 'aragorn' },
  carasGaladhon: { src: '/audio/clips/caras-galadhon.mp3', line: 'Caras Galadhon. The heart of Elvendom on earth. Realm of the Lord Celeborn and of Galadriel, Lady of Light.', by: 'Haldir', voice: 'haldir' },
  dwarfBreathes: { src: '/audio/clips/the-dwarf-breathes-so-loud.mp3', line: 'The dwarf breathes so loud we could have shot him in the dark.', by: 'Haldir', voice: 'haldir' },
  smallest: { src: '/audio/clips/even-the-smallest-person.mp3', line: 'Even the smallest person can change the course of the future.', by: 'Galadriel', voice: 'galadriel' },
  earendil: { src: '/audio/clips/the-light-of-earendil.mp3', line: 'I give you the light of Eärendil, our most beloved star. May it be a light for you in dark places, when all other lights go out.', by: 'Galadriel', voice: 'galadriel' },
  oneHair: { src: '/audio/clips/one-hair-from-her-golden-head.mp3', line: 'I asked her for one hair from her golden head. She gave me three.', by: 'Gimli', voice: 'gimli' },
  // the Caribbean
  rumGone: { src: '/audio/clips/why-is-the-rum-always-gone.mp3', line: 'Why is the rum always gone?', by: 'Captain Jack Sparrow', voice: 'jack' },
  almostCaught: { src: '/audio/clips/almost-caught-captain-jack-sparrow.mp3', line: 'Gentlemen, m’lady, you will always remember this as the day that you almost caught Captain Jack Sparrow.', by: 'Captain Jack Sparrow', voice: 'jack' },
  heardOfMe: { src: '/audio/clips/but-you-have-heard-of-me.mp3', line: 'You are without doubt the worst pirate I’ve ever heard of. But you have heard of me.', by: 'Norrington and Jack Sparrow' },
  madness: { src: '/audio/clips/madness-or-brilliance.mp3', line: 'This is either madness or brilliance. It’s remarkable how often those two traits coincide.', by: 'Will Turner and Jack Sparrow' },
  welcomeCaribbean: { src: '/audio/clips/welcome-to-the-caribbean.mp3', line: 'Welcome to the Caribbean, love.', by: 'Captain Jack Sparrow', voice: 'jack' },
  takeWhatYouCan: { src: '/audio/clips/take-what-you-can.mp3', line: 'Take what you can! Give nothing back!', by: 'Jack Sparrow and the crew' },
  fearDeath: { src: '/audio/clips/do-you-fear-death.mp3', line: 'Do you fear death?', by: 'Davy Jones', voice: 'davy' },
  afterlife: { src: '/audio/clips/why-should-the-afterlife.mp3', line: 'Life is cruel. Why should the afterlife be any different?', by: 'Davy Jones', voice: 'davy' },
  jarOfDirt: { src: '/audio/clips/jar-of-dirt.mp3', line: 'I’ve got a jar of dirt! I’ve got a jar of dirt, and guess what’s inside it?', by: 'Captain Jack Sparrow', voice: 'jack' },
  notGood: { src: '/audio/clips/not-good.mp3', line: 'No! Not good! Stop! Not good!', by: 'Captain Jack Sparrow', voice: 'jack' },
  bugger: { src: '/audio/clips/oh-bugger.mp3', line: 'Oh, bugger.', by: 'Captain Jack Sparrow', voice: 'jack' },
  didEveryoneSee: { src: '/audio/clips/did-everyone-see-that.mp3', line: 'Did everyone see that? Because I will not be doing it again.', by: 'Captain Jack Sparrow', voice: 'jack' },
  withoutRum: { src: '/audio/clips/without-a-drop-of-rum.mp3', line: 'And that was without even a single drop of rum.', by: 'Captain Jack Sparrow', voice: 'jack' },
  drinkUp: { src: '/audio/clips/drink-up-me-hearties.mp3', line: 'Drink up, me hearties, yo ho!', by: 'Jack and Elizabeth' },
  // Scranton
  parkour: { src: '/audio/clips/parkour.mp3', line: 'Parkour!', by: 'Gossip, the cold open' },
  undercookOnions: { src: '/audio/clips/undercook-the-onions.mp3', line: 'The trick is to undercook the onions.', by: 'Kevin Malone', voice: 'kevin' },
  didIStutter: { src: '/audio/clips/did-i-stutter.mp3', line: 'Did I stutter?', by: 'Stanley Hudson', voice: 'stanley' },
  dwightPunish: { src: '/audio/clips/dwight-punish.mp3', line: 'All right! Who did this? I’m not mad. I just want to know who did it so I can punish them.', by: 'Dwight Schrute', voice: 'dwight' },
  bearsBeets: { src: '/audio/clips/bears-beets-battlestar-galactica.mp3', line: 'Bears. Beets. Battlestar Galactica.', by: 'Jim Halpert, as Dwight', voice: 'jim' },
  identityTheft: { src: '/audio/clips/identity-theft.mp3', line: 'Identity theft is not a joke, Jim! Millions of families suffer every year!', by: 'Dwight Schrute', voice: 'dwight' },
  whyAreYou: { src: '/audio/clips/why-are-you-the-way-that-you-are.mp3', line: 'Why are you the way that you are?', by: 'Michael Scott', voice: 'michael' },
  bankruptcy: { src: '/audio/clips/i-declare-bankruptcy.mp3', line: 'I declare bankruptcy!', by: 'Michael Scott', voice: 'michael' },
  boomRoasted: { src: '/audio/clips/boom-roasted.mp3', line: 'Boom. Roasted.', by: 'Michael Scott', voice: 'michael' },
  littleStitious: { src: '/audio/clips/little-stitious.mp3', line: 'I’m not superstitious, but I am a little stitious.', by: 'Michael Scott', voice: 'michael' },
  fireDrill: { src: '/audio/clips/fire-drill.mp3', line: 'Oh my God! Okay, it’s happening! Everybody stay calm!', by: 'Michael Scott', voice: 'michael' },
  beyonceAlways: { src: '/audio/clips/beyonce-always.mp3', line: 'I’m Beyoncé. I am Beyoncé, always.', by: 'Michael Scott', voice: 'michael' },
  insideJokes: { src: '/audio/clips/inside-jokes.mp3', line: 'I love inside jokes. Love to be a part of one someday.', by: 'Michael Scott', voice: 'michael' },
  prisonMike: { src: '/audio/clips/prison-mike.mp3', line: 'I’m Prison Mike!', by: 'Michael Scott', voice: 'michael' },
  ignorantSlut: { src: '/audio/clips/dwight-you-ignorant-slut.mp3', line: 'Dwight, you ignorant slut!', by: 'Michael Scott', voice: 'michael' },
  pamGamble: { src: '/audio/clips/pam-gamble.mp3', line: 'I suggested we flip a coin, but Angela said she doesn’t like to gamble. Of course, by saying that, she was gambling that I wouldn’t smack her.', by: 'Pam Beesly', voice: 'pam' },
  likeToBeLiked: { src: '/audio/clips/like-to-be-liked.mp3', line: 'Do I need to be liked? Absolutely not. I like to be liked. I enjoy being liked. I have to be liked.', by: 'Michael Scott', voice: 'michael' },
  // Cybertron
  autobotsRollOut: { src: '/audio/clips/autobots-roll-out.mp3', line: 'Autobots, roll out!', by: 'Optimus Prime', voice: 'optimus' },
  iAmOptimusPrime: { src: '/audio/clips/i-am-optimus-prime.mp3', line: 'I am Optimus Prime.', by: 'Optimus Prime', voice: 'optimus' },
  oneShallStand: { src: '/audio/clips/one-shall-stand.mp3', line: 'One shall stand, one shall fall.', by: 'Optimus Prime', voice: 'optimus' },
  soundwaveSuperior: { src: '/audio/clips/soundwave-superior.mp3', line: 'Soundwave superior. Autobots inferior.', by: 'Soundwave', voice: 'soundwave' },
  megatronPrime: { src: '/audio/clips/megatron-prime.mp3', line: 'Megatron! Prime!', by: 'Optimus Prime and Megatron' },
  youAndMeMegatron: { src: '/audio/clips/its-you-and-me-megatron.mp3', line: 'It’s you and me, Megatron!', by: 'Optimus Prime', voice: 'optimus' },
  myNameIsOptimusPrime: { src: '/audio/clips/my-name-is-optimus-prime.mp3', line: 'My name is Optimus Prime. We are autonomous robotic organisms from the planet Cybertron.', by: 'Optimus Prime', voice: 'optimus' },
  bumblebeeBrave: { src: '/audio/clips/bumblebee-brave-soldier.mp3', line: 'Bumblebee is a brave soldier. This is what he would want.', by: 'Optimus Prime', voice: 'optimus' },
  moreThanMeetsTheEye: { src: '/audio/clips/more-than-meets-the-eye.mp3', line: 'Like us, there’s more to them than meets the eye.', by: 'Optimus Prime', voice: 'optimus' },
  weAreWaiting: { src: '/audio/clips/we-are-here-we-are-waiting.mp3', line: 'We are here. We are waiting.', by: 'Optimus Prime', voice: 'optimus' },
  relieveWeapons: { src: '/audio/clips/autobots-relieve-them-of-their-weapons.mp3', line: 'Autobots, relieve them of their weapons!', by: 'Optimus Prime', voice: 'optimus' },
  // Avengers HQ
  ironMan: { src: '/audio/clips/i-am-iron-man.mp3', line: 'I am Iron Man.', by: 'Tony Stark', voice: 'tony' },
  avengersAssemble: { src: '/audio/clips/avengers-assemble.mp3', line: 'Avengers… assemble.', by: 'Steve Rogers', voice: 'steve' },
  iAmInevitable: { src: '/audio/clips/i-am-inevitable.mp3', line: 'I am… inevitable.', by: 'Thanos', voice: 'thanos' },
  canDoThisAllDay: { src: '/audio/clips/i-can-do-this-all-day.mp3', line: 'I could do this all day.', by: 'Steve Rogers', voice: 'steve' },
  iAmGroot: { src: '/audio/clips/i-am-groot.mp3', line: 'I am Groot.', by: 'Groot', voice: 'groot' },
  // kept without `voice`: the landing on Sakaar asks “Hulk… smash?” (wordsOf drops the question mark); CompoundWorld plays this directly
  hulkSmash: { src: '/audio/clips/hulk-smash.mp3', line: 'Hulk smash!', by: 'Hulk' },
  punyGod: { src: '/audio/clips/puny-god.mp3', line: 'Puny god.', by: 'Hulk', voice: 'hulk' },
  weHaveAHulk: { src: '/audio/clips/we-have-a-hulk.mp3', line: 'I have an army. We have a Hulk.', by: 'Loki and Tony Stark' },
  mrStark: { src: '/audio/clips/mr-stark-i-dont-feel-so-good.mp3', line: 'Mr. Stark… I don’t feel so good.', by: 'Peter Parker', voice: 'peter' },
  wakandaForever: { src: '/audio/clips/wakanda-forever.mp3', line: 'Wakanda forever!', by: 'T’Challa', voice: 'tchalla' },
  salvation: { src: '/audio/clips/small-price-to-pay-for-salvation.mp3', line: 'A small price to pay for salvation.', by: 'Thanos', voice: 'thanos' },
  doItMyself: { src: '/audio/clips/fine-ill-do-it-myself.mp3', line: 'Fine. I’ll do it myself.', by: 'Thanos', voice: 'thanos' },
  heIsAdopted: { src: '/audio/clips/hes-adopted.mp3', line: 'He killed eighty people in two days. He’s adopted.', by: 'Natasha Romanoff and Thor' },
  hulkRoar: { src: '/audio/clips/hulk-roar.mp3', by: 'Hulk' },
  // Albuquerque
  yeahScience: { src: '/audio/clips/yeah-science.mp3', line: 'Yeah, Mr. White! Yeah, science!', by: 'Jesse Pinkman', voice: 'jesse' },
  oneWhoKnocks: { src: '/audio/clips/one-who-knocks.mp3', line: 'I am the one who knocks.', by: 'Walter White', voice: 'walt' },
  theDanger: { src: '/audio/clips/i-am-the-danger.mp3', line: 'I am not in danger, Skyler. I am the danger.', by: 'Walter White', voice: 'walt' },
  waltAddress: { src: '/audio/clips/walter-hartwell-white.mp3', line: 'My name is Walter Hartwell White. I live at 308 Negra Arroyo Lane, Albuquerque, New Mexico.', by: 'Walter White', voice: 'walt' },
  killedGus: { src: '/audio/clips/killed-gus-fring.mp3', line: 'I’m the man who killed Gus Fring.', by: 'Walter White', voice: 'walt' },
  goddamnRight: { src: '/audio/clips/youre-goddamn-right.mp3', line: 'You’re goddamn right.', by: 'Walter White', voice: 'walt' },
  needToCook: { src: '/audio/clips/we-need-to-cook.mp3', line: 'Jesse, we need to cook.', by: 'Walter White', voice: 'walt' },
  domicile: { src: '/audio/clips/private-domicile.mp3', line: 'This is my own private domicile and I will not be harassed, bitch!', by: 'Jesse Pinkman', voice: 'jesse' },
  gettingAway: { src: '/audio/clips/cant-keep-getting-away.mp3', line: 'He can’t keep getting away with it!', by: 'Jesse Pinkman', voice: 'jesse' },
  dontDrinkDrive: { src: '/audio/clips/dont-drink-and-drive.mp3', line: 'Don’t drink and drive, but if you do, call me.', by: 'Saul Goodman', voice: 'saul' },
};

// The words of a line, as a film's recording of it is found by: the same
// whatever its punctuation, quotes or apostrophes (“Fly, you fools.” is
// Fly, you fools!).
export const wordsOf = (text) =>
  String(text ?? '')
    .toLowerCase()
    .replace(/['‘’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

let filmed = null;
// The films' own recording of a line, if they have this voice say these
// words (a clip's `voice`), else null: lib/voiced.js plays it in place of
// the made voice.
export function filmSrc(voice, text) {
  filmed ??= new Map(
    Object.values(CLIPS)
      .filter((c) => c.voice)
      .map((c) => [`${c.voice}|${wordsOf(c.line)}`, c.src]),
  );
  return (voice && filmed.get(`${voice}|${wordsOf(text)}`)) || null;
}

const playing = new Set();

// Stops every clip that belongs to the page being left, and any line still
// waiting to be said on it.
export function stopPageClips() {
  playing.forEach((h) => !h.keep && h.stop());
  speech.stopPage();
}

// Plays a clip. `offset` skips into it, `duration` cuts it short with a fade,
// `rate` plays it faster or slower (and so higher or lower),
// `voice` sends it through the voice tap (lib/audio.js) so a speaker's face
// can move its mouth with it, and makes it speech: it takes its turn on the
// one floor (lib/speech.js, `mode` and `tag` as there), so no two voices
// are ever heard at once.
// Resolves to { stop(), ended, length } (length in seconds) or null if it
// can't play (no Web Audio, the file didn't load, or a voice that isn't said
// after all), so callers can fall back to something else.
export function playClip(id, opts) {
  const clip = CLIPS[id];
  if (!clip) {
    audioContext();
    return Promise.resolve(null);
  }
  return playFile(clip.src, opts);
}

// The same for any file: a crew's generated line (lib/voiced.js), say.
export function playFile(src, opts = {}) {
  if (!opts.voice) return start(src, opts);
  const { mode, tag, keep } = opts;
  return speech.say(src, (alive) => start(src, opts, alive), { mode, tag, keep });
}

async function start(src, { offset = 0, when = 0, duration, gain = 1, rate = 1, keep = false, voice = false } = {}, alive = () => true) {
  const ac = audioContext(); // first, while still inside the gesture
  if (!ac || !src) return null;
  let buf;
  try {
    buf = await loadBuffer(src);
  } catch {
    return null;
  }
  if (!buf) return null;
  // a voice waits for the sound to be running (or isn't said), and isn't
  // started at all once something else has the floor
  if (voice && !(await whenRunning(ac, 1500))) return null;
  if (!alive()) return null;
  const node = ac.createBufferSource();
  node.buffer = buf;
  node.playbackRate.value = rate;
  const g = ac.createGain();
  const t = ac.currentTime + when;
  g.gain.setValueAtTime(gain, t);
  if (duration) {
    g.gain.setValueAtTime(gain, t + Math.max(0, duration - 0.35));
    g.gain.linearRampToValueAtTime(0.0001, t + duration);
  }
  node.connect(g).connect(voice ? voiceOutput() : output());
  node.start(t, offset, duration);
  let handle = null;
  const ended = new Promise((resolve) => {
    node.onended = () => {
      playing.delete(handle);
      resolve();
    };
  });
  let stopped = false;
  handle = {
    ended,
    keep,
    length: Math.max(0, (duration ?? buf.duration - offset) || 0),
    stop() {
      if (stopped) return;
      stopped = true;
      const now = ac.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0.0001, now + 0.12);
      try {
        node.stop(now + 0.14);
      } catch {
        /* already stopped */
      }
    },
  };
  playing.add(handle);
  return handle;
}
