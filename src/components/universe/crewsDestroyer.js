// Vader and Admiral Piett in an Imperial Star Destroyer: the fifth crew, in
// a file of its own (crews.js spreads it into CREWS: that file was past three
// thousand lines before it). Its shape and its keys are the other crews'.
// Vader flies it and leads on foot; Piett is his bridge officer, the gunner's
// seat (ride/pairs.js) and the officer who walks behind him (footFigures.js's
// PARTY, whose id for him is `officer`).
//
// The words are the site's own: Vader terse, cold and certain, Piett correct,
// dry and anxious to go on breathing. Two short lines of the films' are kept,
// once each (the lack of faith, with its recording, and “As you wish, my
// lord”). A few of the lines the galaxy's war already gives the two of them
// (galaxy/warCastData.js) are said here word for word, so the recordings made
// of those in their voices play (lib/voiced.js finds a recording by who says
// it and the words); every other line is silent until the voices are made.
//
// Their side is the Empire (sides.js's imperial side): the Rebellion hunts
// them, the TIEs are their wing, and a voice on the comms is a pilot of one
// or the other (callers.js names each).

export const DESTROYER_CREW = {
  id: 'destroyer',
  ship: 'The Star Destroyer',
  label: 'Vader and Piett',
  speakers: {
    vader: { name: 'Darth Vader', color: '#ff6a5a', voice: 'vader' }, // (no blips, either of them: their own voices, where they're made)
    piett: { name: 'Admiral Piett', color: '#b6c2cc', voice: 'piett' },
  },
  // the Citadel's siege (siege.js)
  siege: {
    shielded: [
      ['piett', 'A deflector shield, my lord. Our fire is not reaching the hull.'],
      ['vader', 'Then remove what feeds it. The generators on the arms.'],
    ],
    gen: [['piett', 'One generator destroyed, my lord.']],
    shield: [['vader', 'Their shield has fallen. Missiles, Admiral. The core.']],
    deflect: [['piett', 'Turbolasers will not mark that core, my lord. It wants the missiles.']],
    dry: [['piett', 'The missile tubes are empty, my lord. I regret it more than I can say.']],
    down: [
      ['piett', 'The station is destroyed, my lord.'],
      ['vader', 'A council of one old man, many times over. The galaxy will not miss it.'],
    ],
    rebuilt: [
      ['piett', 'It has returned, my lord. Whole. Through one of those green doors.'],
      ['vader', 'Then we will destroy it as often as it takes.'],
    ],
    closed: [['piett', 'There is nothing left to land on, my lord. We were thorough.']],
  },
  // out of the ship on a planet (footScene.js): the Alliance's troopers and its downed pilots come for them
  foot: {
    land: [
      ['vader', 'Take us down, Admiral. I will see this place myself.'],
      ['piett', 'At once, my lord.'],
    ],
    out: [
      ['piett', 'Shall I summon an escort, my lord?'],
      ['vader', 'You are the escort.'],
    ],
    squad: [
      ['piett', 'Rebel troops, my lord. Rather a lot of them.'],
      ['vader', 'They have come a long way to die.'],
    ],
    kill: {
      rebel: [['vader', 'One fewer.']],
      rebelpilot: [['piett', 'A pilot, my lord. His squadron will wonder where he went.']],
      any: [['vader', 'It is done.']],
    },
    hurt: [['vader', 'You will regret that.']],
    down: [['vader', 'This changes nothing.']],
    up: [['vader', 'I have survived worse than you.']],
    cleared: [
      ['piett', 'The area is secure, my lord.'],
      ['vader', 'It was never in doubt.'],
    ],
    swap: {
      vader: [['vader', 'Stand aside, Admiral.']],
      officer: [['piett', 'I am to lead, my lord? Yes. Of course. Delighted.']],
    },
    far: [['piett', 'The ship is some way behind us, my lord. I mention it only for completeness.']],
    nowhere: [['piett', 'There is nothing beneath us to land on, my lord.']],
    in: [
      ['vader', 'We are finished here. Take us up.'],
      ['piett', 'As you wish, my lord.'],
    ],
    friend: [
      ['piett', 'Another ship has set down, my lord. Not one of ours.'],
      ['vader', 'Watch them.'],
    ],
    alt: {
      vader: [
        ['piett', 'My lord, there appear to be two of you.'],
        ['vader', 'There is one. The other is an error, and will be corrected.'],
      ],
      officer: [
        ['piett', 'Good heavens. He has my rank, my lord. And my posture.'],
        ['vader', 'One of you is sufficient.'],
      ],
      any: [['vader', 'Visitors from another place. They are of no consequence.']],
    },
  },
  launch: [
    ['piett', 'All decks report ready, my lord.'],
    ['vader', 'Take us out, Admiral.'],
  ],
  boost: [
    ['vader', 'All power to the engines.'],
    ['piett', 'Engines to full, my lord.'],
  ],
  bump: [['piett', 'A collision, my lord. Minor. The helmsman has been spoken to.']],
  crash: [
    ['piett', 'We have struck it, my lord. Damage reports from every deck.'],
    ['vader', 'Repair it. Then find me the officer responsible.'],
  ],
  pulled: [
    ['piett', 'Its gravity has the hull, my lord. The engines are losing.'],
    ['vader', 'Then give them more.'],
  ],
  swallowed: [
    ['piett', 'We cannot break free, my lord. It has been an honour. Largely.'],
    ['vader', 'There is something beyond it. Hold your station.'],
  ],
  traffic: {
    tie: [
      ['comms', 'Black Squadron on patrol, Lord Vader. The lane is clear.'],
      ['vader', 'Carry on.'],
    ],
    interceptor: [['piett', 'Interceptors, my lord. Ours. They do like to be seen.']],
    tiebomber: [
      ['piett', 'A bomber wing returning, my lord. Racks empty.'],
      ['vader', 'Good.'],
    ],
    shuttle: [['piett', 'A Lambda shuttle, my lord. I do hope it is not an inspection.']],
    destroyer: [
      ['piett', 'One of the fleet, my lord. They signal their respects.'],
      ['vader', 'They are out of position.'],
    ],
    xwing: [
      ['piett', 'Rebel fighters crossing our bow, my lord. They have not seen us.'],
      ['vader', 'They have. They are deciding.'],
    ],
    ywing: [['piett', 'Y-wings, my lord. Old ones. One almost pities them.']],
    awing: [
      ['piett', 'A-wings, my lord. Too quick for the batteries to track.'],
      ['vader', 'Then the batteries will track faster.'],
    ],
  },
  kill: {
    any: [['piett', 'Target destroyed, my lord.']],
    xwing: [
      ['piett', 'An X-wing destroyed, my lord.'],
      ['vader', 'There will be more. There are always more.'],
    ],
    awing: [['piett', 'The A-wing is gone, my lord. The gunners are quite pleased with themselves.']],
    ywing: [['piett', 'A bomber down, my lord, with its bombs still aboard.']],
    redleader: [
      ['piett', 'Their squadron leader is down, my lord.'],
      ['vader', 'He flew well. It did not matter.'],
    ],
    goldleader: [['piett', 'Gold Leader is destroyed, my lord. He will not make that run again.']],
    // (your own side's, and the ordinary ships)
    tie: [
      ['piett', 'My lord, that was one of ours.'],
      ['vader', 'Then he should not have been in my way.'],
    ],
    interceptor: [['piett', 'That was an Imperial interceptor, my lord. I shall write to the family. Briefly.']],
    tiebomber: [['piett', 'We have destroyed our own bomber, my lord. The report will need some care.']],
    shuttle: [
      ['piett', 'My lord, that shuttle carried an Imperial delegation.'],
      ['vader', 'It no longer does.'],
    ],
    freighter: [
      ['piett', 'A civilian freighter, my lord. Unarmed.'],
      ['vader', 'It was in a restricted lane. Log it so.'],
    ],
    transport: [
      ['piett', 'That was one of our own transports, my lord.'],
      ['vader', 'Unfortunate. Continue.'],
    ],
    skiff: [['piett', 'A pirate skiff, my lord. Hardly worth the power.']],
  },
  hunted: {
    rebellion: [
      ['piett', 'Rebel fighters, my lord, coming in out of the sun.'],
      ['vader', 'Engage them. I have no patience for delays, and less for those who cause them.'],
    ],
    // what the Rebel blockade runner launches
    rebelnavy: [
      ['piett', 'The blockade runner is launching fighters, my lord. Bombers among them.'],
      ['vader', 'Let them come.'],
    ],
    // Gold Leader, alone, on a bombing run
    gold: [
      ['comms', 'Gold Leader, starting my run on the big one.'],
      ['piett', 'A single Y-wing, my lord. He seems very sure of himself.'],
    ],
    // an Alliance strike group, sent when you're wanted (wanted.js)
    alliance: [
      ['piett', 'An Alliance strike group, my lord. Ion cannons on the A-wings, missiles on the rest.'],
      ['vader', 'They have marked this ship. They will learn what that costs.'],
    ],
    // Wedge Antilles, at the head of his squadron
    ace: [
      ['comms', 'Rogue Leader to all wings. That is Vader’s ship. Follow me in.'],
      ['vader', 'Their leader is mine.'],
    ],
  },
  // the named characters who come by (npcs/index.js), by what they're saying
  npc: {
    // Luke Skywalker, come for the Destroyer in Red Five (a nemesis: he remembers)
    skywalker: {
      seen: [['vader', 'There is a presence out there. I have felt it before.']],
      hello: [
        ['comms', 'I know that ship. I know who is aboard it.'],
        ['vader', 'Skywalker. The Force has brought him to me.'],
      ],
      again: [
        ['comms', 'I am not running from you this time.'],
        ['vader', 'You return, young one. Good.'],
      ],
      hit: [['comms', 'That was close. Too close.']],
      half: [
        ['piett', 'His shields are failing, my lord.'],
        ['vader', 'Do not destroy him. He is to be taken.'],
      ],
      fury: [
        ['comms', 'For everyone you have taken from us.'],
        ['piett', 'He is coming straight at the bridge, my lord.'],
      ],
      weak: [
        ['comms', 'Your shields are going. Stand down. There is still time for you.'],
        ['vader', 'There is no time. There never was.'],
      ],
      evade: [
        ['vader', 'I have you now.'],
        ['comms', 'Not yet, you don’t.'],
      ],
      retreat: [
        ['comms', 'Another day. I will come back for you, Father.'],
        ['vader', 'He will. It is his destiny.'],
      ],
      bait: [
        ['piett', 'He is slowing, my lord. Offering us his tail.'],
        ['vader', 'It is a trap, Admiral. A good one.'],
      ],
      search: [
        ['comms', 'A ship that size cannot hide. Where are you?'],
        ['piett', 'He has lost us behind the moon, my lord. A novel experience, hiding.'],
      ],
      found: [
        ['comms', 'There. Found you.'],
        ['vader', 'There you are.'],
      ],
      leaving: [
        ['piett', 'He has gone, my lord.'],
        ['vader', 'He will come again. Be ready when he does.'],
      ],
    },
    // an Alliance scout in an A-wing, scanning the hold (an inspector: hold your speed down and it has its look)
    rebelscout: {
      seen: [['piett', 'A single A-wing, my lord, keeping its distance. A scout.']],
      hello: [
        ['piett', 'It is scanning our hold, my lord. Hold our speed down and it has its look and goes. Fire, or run, and it calls the fleet.'],
        ['vader', 'Let it look. I am curious what they hope to find.'],
      ],
      clean: [
        ['comms', 'Scan is done. Nothing aboard worth a raid. Scout Three, heading home.'],
        ['piett', 'It is leaving, my lord. I find I am almost offended.'],
      ],
      busted: [
        ['comms', 'Scout Three to the fleet. She is carrying. Send everything.'],
        ['vader', 'Now they know what we carry. Let them try to take it.'],
      ],
      run: [
        ['comms', 'She is running. All wings, the Destroyer is running.'],
        ['piett', 'They are calling it in, my lord.'],
      ],
      hit: [['comms', 'Scout Three, taking fire. Calling it in.']],
      leaving: [['piett', 'The scout has gone, my lord. We are unobserved again.']],
    },
  },
  interdicted: [
    ['piett', 'We have been pulled out of the drive, my lord. A gravity well, and not a natural one.'],
    ['vader', 'Someone wishes to speak with us. Oblige them.'],
  ],
  crashInto: {
    star: [
      ['piett', 'The hull is burning, my lord. We are too near the star.'],
      ['vader', 'Come about.'],
    ],
    giant: [['piett', 'We are in the clouds, my lord. The sensors show nothing at all.']],
    citadel: [
      ['comms', 'Large grey triangle, you are in Council space. You will be processed.'],
      ['vader', 'No. We will not.'],
    ],
  },
  hit: [['piett', 'We are hit, my lord. Deflectors are holding.']],
  shields: [
    ['piett', 'Shields are failing, my lord. I am not certain the hull will hold.'],
    ['vader', 'I find your lack of faith disturbing.', 'lackOfFaith'],
  ],
  destroyed: [
    ['piett', 'The ship is lost, my lord. All hands to the escape pods.'],
    ['vader', 'You have failed me for the last time.'],
  ],
  escaped: [
    ['piett', 'They have broken off, my lord. We are no longer pursued.'],
    ['vader', 'They will return with more. Let them.'],
  ],
  cleared: [
    ['piett', 'Excellent. I shall inform Lord Vader personally; it is so rarely a pleasure.'],
    ['vader', 'I am standing beside you, Admiral.'],
  ],
  ram: {
    kill: [
      ['piett', 'We have run it down, my lord. With the bow.'],
      ['vader', 'The bow is armoured. Use it.'],
    ],
    cleared: [['piett', 'The last of them went under the hull, my lord. There is very little left to report.']],
  },
  // the ship's powers (shipPowers.js)
  powers: {
    tractor: {
      use: [
        ['vader', 'Tractor beam. Bring them to me.'],
        ['piett', 'Beam locked, my lord. They are going nowhere.'],
      ],
      refuse: { empty: [['piett', 'There is nothing in range of the beam, my lord.']] },
    },
    barrage: {
      use: [
        ['vader', 'All batteries. Fire at will.'],
        ['piett', 'All batteries, firing at will.'],
      ],
      ready: [['piett', 'Every battery is charged and manned, my lord. On your word.']],
      big: [['vader', 'Impressive. Most impressive. Do not imagine it makes you indispensable.']],
    },
  },
  events: {
    // friends on your wing in a long fight (wingmen.js), and going again: by who came
    wingmen: {
      tie: [
        ['comms', 'Black Two and Black Three on your flank, Lord Vader.'],
        ['vader', 'Stay in formation.'],
      ],
      tiebomber: [
        ['comms', 'Scimitar Squadron inbound. Mark the targets and we will remove them.'],
        ['piett', 'The bombers, my lord. Slow, but they do finish things.'],
      ],
      interceptor: [
        ['comms', 'Sabre flight. One pass, then we are recalled.'],
        ['vader', 'One pass will suffice.'],
      ],
    },
    wingmenGone: [['comms', 'Black Two, returning to the fleet. An honour, my lord.']],
    // someone else's fight out ahead (skirmishes.js): seen, won with your help, lost
    skirmish: [
      ['piett', 'Rebel fighters on one of our transports, my lord, dead ahead. Its TIE escort is holding. Barely.'],
      ['vader', 'Bring us into range.'],
    ],
    skirmishThanks: [
      ['comms', 'Transport Vigilant, clear and under way. Our thanks to the flagship.'],
      ['piett', 'They are grateful, my lord.'],
    ],
    skirmishLost: [
      ['piett', 'The transport is lost, my lord. We were too slow.'],
      ['vader', 'Then be faster.'],
    ],
    // your standing (standing.js): the Rebellion marking you, the ordinary ships fearing or loving you, the pirates taking to you
    standing: {
      suspect: [['piett', 'Rebel patrols keep crossing our wake, my lord. We are being watched.']],
      wanted: [
        ['comms', 'All Alliance wings: the Star Destroyer is marked. Strike on sight.'],
        ['vader', 'They have found their courage. It will not last.'],
      ],
      trusted: [
        ['piett', 'The Rebel patrols have stopped reporting us, my lord. They seem to think us harmless.'],
        ['vader', 'A mistake they will make once.'],
      ],
      feared: [
        ['piett', 'The freighters scatter when we come out of the drive, my lord.'],
        ['vader', 'Fear keeps the lanes in order.'],
      ],
      hero: [
        ['comms', 'Flagship, this is convoy control. The lanes have never been safer. Our thanks.'],
        ['piett', 'We are popular, my lord. I am not sure what to do with it.'],
      ],
      friend: [
        ['comms', 'The outer lanes salute the big grey ship. No toll for you. Not ever.'],
        ['vader', 'Pirates. They are useful, until they are not.'],
      ],
    },
    // a patrol going past has reported you (traffic.js's spotted)
    spotted: [
      ['piett', 'That patrol has seen us, my lord. They are transmitting.'],
      ['vader', 'Let them call for help. It saves us finding them.'],
    ],
    wanted: {
      any: [['piett', 'The Alliance has marked us, my lord. Strike groups are forming.']],
      3: [['piett', 'A-wings with ion cannons, my lord. If they land a volley we lose the drive.']],
      5: [
        ['piett', 'They are sending everything they have, my lord.'],
        ['vader', 'Then everything they have will be destroyed.'],
      ],
      search: [['piett', 'They have lost us, my lord. Keep the moon between us and they will stay lost.']],
      lost: [['piett', 'We have slipped them, my lord. The mark on us stands.']],
    },
    // an ace hurt into its next stage (hunterRules.js's stages), by who
    stage: {
      redleader: [
        ['comms', 'All right. No more passes. I am going for the bridge.'],
        ['piett', 'Their leader has changed his attack, my lord. He is very much faster.'],
      ],
      goldleader: [
        ['piett', 'His guns have stopped, my lord. He is lining up with his bombs.'],
        ['vader', 'Do not let him finish the run.'],
      ],
      any: [
        ['piett', 'It has changed its tactics, my lord.'],
        ['vader', 'So will we.'],
      ],
    },
    // the fight with the Rebel blockade runner (capitalRules.js): its guns, your
    // fire off its shield, its projectors going, its bridge open, it running or going up
    capital: {
      fired: [['piett', 'The blockade runner is firing on us, my lord. Turbolasers, such as they are.']],
      shielded: [
        ['piett', 'Our fire is not reaching its hull, my lord. Shield projectors, on its spine.'],
        ['vader', 'Destroy them.'],
      ],
      dome: [['piett', 'One projector destroyed, my lord. One remains.']],
      open: [['vader', 'The shields are down. Now the battle begins in earnest. Do not fail me.']],
      bridge: [['piett', 'There goes the bridge. I have always thought it a dreadfully exposed place to stand.']],
      dead: [['piett', 'Reactor breach. All craft, withdraw from that hull at once. That is an order, and a kindness.']],
      fled: [
        ['piett', 'It has jumped, my lord. It escaped us.'],
        ['vader', 'Plot every course it could have taken.'],
      ],
      gone: [['piett', 'It has gone, my lord, and it left a projector behind.']],
      wave: [['piett', 'It is launching again, my lord. More fighters.']],
    },
    destroyer: [
      ['piett', 'A Rebel blockade runner, my lord, out of hyperspace and launching fighters.'],
      ['vader', 'They are either brave or desperate. Find out which.'],
    ],
    distress: [
      ['comms', 'Imperial freighter Halvard to any ship. Pirates on our hull. We cannot hold.'],
      ['vader', 'Set a course.'],
    ],
    rescued: [
      ['comms', 'Freighter Halvard, under way again. The Empire is in your debt, my lord.'],
      ['piett', 'A rescue, my lord. It will look very well in the log.'],
    ],
    convoy: [['piett', 'A supply convoy, my lord, under TIE escort. On schedule, which is a novelty.']],
    comet: [
      ['piett', 'A comet, my lord. Quite a fine one.'],
      ['vader', 'It is ice, Admiral.'],
    ],
    supernova: [
      ['piett', 'A star has just died, my lord.'],
      ['vader', 'I have seen larger things destroyed.'],
    ],
    deep: [
      ['piett', 'We are beyond the charts, my lord. There is nothing here.'],
      ['vader', 'There is always something.'],
    ],
    trench: [['piett', 'We are in the trench, my lord. I had always pictured it from the other side.']],
    hyperspeed: [
      ['piett', 'Course laid in, my lord.'],
      ['vader', 'Make the jump.'],
    ],
    overdrive: [
      ['piett', 'We are past the engines’ rated speed, my lord. Well past.'],
      ['vader', 'The rating was cautious.'],
    ],
    rock: [['piett', 'An asteroid, my lord, at speed. The forward deflectors took it.']],
    meteors: [
      ['piett', 'A meteor stream ahead, my lord. I recommend we go round.'],
      ['vader', 'We go through.'],
    ],
    minefield: [
      ['piett', 'Mines, my lord. A field of them, across the lane.'],
      ['vader', 'Clear a path with the batteries.'],
    ],
    eclipse: [
      ['piett', 'A moon is crossing the sun, my lord. The light is going.'],
      ['vader', 'The dark is no inconvenience.'],
    ],
    escort: [
      ['comms', 'Flagship, this is the transport Meridian, carrying kyber for the fleet. We request your shadow to the next system.'],
      ['vader', 'Granted. Stay close.'],
    ],
    escortPirates: [
      ['piett', 'Pirates, my lord, closing on the transport.'],
      ['vader', 'They chose poorly.'],
    ],
    escorted: [
      ['comms', 'Meridian, clear to jump. Our gratitude, Lord Vader.'],
      ['piett', 'Delivered intact, my lord.'],
    ],
    escortLost: [
      ['piett', 'The transport is gone, my lord. The cargo with it.'],
      ['vader', 'The Emperor will ask who was responsible. Have an answer.'],
    ],
    flare: [
      ['piett', 'A solar flare, my lord. The shock front reaches us in moments.'],
      ['vader', 'Hold course.'],
    ],
    rift: [
      ['piett', 'My lord, space is tearing. I have no better word.'],
      ['vader', 'A door. Whether we use it is my decision.'],
    ],
    rifted: [
      ['piett', 'Navigation is recalculating, my lord. We are somewhere new.'],
      ['vader', 'Then learn it.'],
    ],
    // a portal gun of Rick's, left on the bridge (P: gunPortal.js)
    portalgun: {
      out: [
        ['piett', 'My lord, this was found on the bridge. It appears to fire doors.'],
        ['vader', 'A crude device. Open one.'],
      ],
      home: [
        ['vader', 'Enough of this place. Take us back through.'],
        ['piett', 'Gladly, my lord.'],
      ],
    },
    gunThrough: {
      rickmorty: [
        ['piett', 'A moving planet, my lord. And a station full of one old man, repeated.'],
        ['vader', 'This dimension is in need of order.'],
      ],
      main: [['piett', 'We are home, my lord. I have had the device locked away.']],
    },
    leviathan: [
      ['piett', 'Purrgil, my lord. A whole pod of them across our bow.'],
      ['vader', 'Let them pass. They were here before the Empire.'],
    ],
    leviathanHit: [['vader', 'Cease fire. They are not the enemy.']],
  },
  wonders: {
    lantern: [
      ['piett', 'A pulsar, my lord. The radiation is past the safe line.'],
      ['vader', 'Hold this distance.'],
    ],
    twins: [
      ['piett', 'A binary, my lord. Two suns.'],
      ['vader', 'I know the sight.'],
    ],
    wanderer: [['piett', 'A planet with no star, my lord. Quite dark.']],
    graveyard: [
      ['piett', 'A fleet, my lord. Dead and drifting. I do not recognise the markings.'],
      ['vader', 'Someone lost a war here.'],
    ],
    vault: [
      ['piett', 'A sealed pocket of space, my lord. The lock wants a password.'],
      ['vader', 'Locks are opened. One way or another.'],
    ],
    citadel: [
      ['piett', 'A city in space, my lord. Every citizen appears to be the same man.'],
      ['vader', 'Then one of them will do for questioning.'],
    ],
    rmportal: [
      ['piett', 'A green whirlpool, my lord, hanging in open space.'],
      ['vader', 'It leads somewhere. Everything does.'],
    ],
    'rmportal-back': [['piett', 'The green door again, my lord. The way home, I trust.']],
    curvesun: [['piett', 'The light of this star is green, my lord. It does nothing for the uniform.']],
    maw: [
      ['piett', 'A black hole, my lord. I recommend a very wide berth.'],
      ['vader', 'Agreed.'],
    ],
    aurelia: [['piett', 'A gas giant, my lord. A large one, even for those.']],
    glacia: [['piett', 'An ice world, my lord. I was posted to one once. I do not recommend it.']],
    ember: [['piett', 'A red sun, my lord. Old, and still burning.']],
    halcyon: [['piett', 'A blue sun, my lord. Rare, this close.']],
    vesper: [
      ['piett', 'A violet star in the cloud, my lord. Quiet here.'],
      ['vader', 'It will not stay quiet.'],
    ],
    chorus: [['piett', 'A new star, my lord. The cloud is still falling into it.']],
    schism: [['vader', 'A green sun. There is something wrong in this place.']],
    lodestar: [['piett', 'A white sun beside the gate, my lord. It makes a fine beacon.']],
    brio: [['piett', 'Brio, my lord. Four planets, and a way out past them.']],
    volt: [['piett', 'Blue light on bare metal, my lord. A world of machines.']],
    auryn: [['piett', 'Auryn, my lord. The nebula stands behind it.']],
    laurel: [['piett', 'Laurel, my lord. An ordinary yellow sun. Restful, after the others.']],
    maris: [['piett', 'Water on the fifth world, my lord. A great deal of it.']],
    solano: [['vader', 'A desert under one sun. I have no wish to see another.']],
    veil: [
      ['piett', 'A nebula, my lord. Rather beautiful.'],
      ['vader', 'It is a place to hide a fleet. Mark it.'],
    ],
    cradle: [['piett', 'Another nebula, my lord. The sensors do not care for it.']],
  },
  edge: [['piett', 'There is nothing beyond this, my lord. We are coming about.']],
  arrive: {
    home: [
      ['piett', 'His home station, my lord. Small, but in good order.'],
      ['vader', 'He keeps it himself. That is in his favour.'],
    ],
    experience: [
      ['piett', 'His service history, my lord. Six postings, each longer than the last.'],
      ['vader', 'He does not desert. Noted.'],
    ],
    projects: [
      ['piett', 'A workshop, my lord. Everything in it was built by hand.'],
      ['vader', 'I built things, once.'],
    ],
    resume: [
      ['piett', 'His record, my lord. One page.'],
      ['vader', 'Brevity. The Admiralty could learn from it.'],
    ],
    contact: [
      ['piett', 'A relay station, my lord. He can be reached from here.'],
      ['vader', 'Then send for him.'],
    ],
    terminal: [
      ['piett', 'A terminal, my lord. It appears to answer questions.'],
      ['vader', 'Ask it where the Rebel base is.'],
    ],
    starwars: [
      ['piett', 'The gate, my lord. Our own galaxy lies beyond it.'],
      ['vader', 'Take us through.'],
    ],
    music: [
      ['piett', 'There is music coming from this one, my lord.'],
      ['vader', 'I know of only one march.'],
    ],
    middleearth: [
      ['piett', 'A dark tower and a burning eye, my lord. Someone here has ambitions.'],
      ['vader', 'He trusts too much in one ring.'],
    ],
    transformers: [
      ['piett', 'A world of living machines, my lord.'],
      ['vader', 'Machines that choose a side. Unusual.'],
    ],
    marvel: [
      ['piett', 'Six stones, my lord, each said to command a part of creation.'],
      ['vader', 'Power without discipline. It will end badly.'],
    ],
    breakingbad: [
      ['piett', 'A desert, my lord, and one very small ship cooking something.'],
      ['vader', 'Chemistry. A precise art. I approve.'],
    ],
    office: [
      ['piett', 'An office, my lord. They sell paper.'],
      ['vader', 'Their regional manager would not last a day in the fleet.'],
    ],
    rickmorty: [
      ['piett', 'A portal, my lord. It is on none of our charts.'],
      ['vader', 'Then the charts are incomplete.'],
    ],
    gaming: [
      ['piett', 'A world made of blocks, my lord.'],
      ['vader', 'It is orderly. I will allow it.'],
    ],
    travel: [
      ['piett', 'A blue world, my lord. Oceans, cloud, no defences to speak of.'],
      ['vader', 'Leave it be.'],
    ],
    caribbean: [
      ['piett', 'A world of water, my lord, and one black ship upon it.'],
      ['vader', 'A black ship. Its captain has taste.'],
    ],
    invincible: [
      ['piett', 'Two of them, my lord, flying about it with no ships at all.'],
      ['vader', 'I need no ship either, Admiral. I prefer one.'],
    ],
    potter: [
      ['piett', 'A castle on a lake, my lord. A school, of a kind.'],
      ['vader', 'They teach children a power they do not understand. I have seen how that ends.'],
    ],
  },
};
