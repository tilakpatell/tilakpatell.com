// What Vader and Admiral Piett say in the galaxy, their own: the fifth crew's
// lines in lines.js's shape (it joins them to GALAXY_LINES, and the charted
// worlds' to its arrivals as charted/lines.js's are), apart from that file
// because it was already past a thousand lines. Vader has been to most of
// these worlds before, under one name or the other, and says as little about
// it as he can; Piett has read the fleet's reports on all of them.
//
// The galaxy's set pieces play out as they do for every crew, whichever
// side the ship has sworn to: these are what the two of them make of each.

export const DESTROYER_GALAXY = {
  arrive: {
    tatooine: [
      ['piett', 'Tatooine, my lord. Two suns, no water, and nothing the fleet has ever wanted.'],
      ['vader', 'I know what is here. We will not stay.'],
    ],
    hoth: [
      ['piett', 'The Hoth system, my lord. Ice, and a great deal of it.'],
      ['vader', 'A probe found Rebels here once. Scan every glacier.'],
    ],
    endor: [
      ['piett', 'The sanctuary moon of Endor, my lord. The station is still under construction.'],
      ['vader', 'The Emperor is not as forgiving of delays as I am.'],
    ],
    yavin: [
      ['piett', 'Yavin, my lord. The fourth moon is jungle and old temples.'],
      ['vader', 'I lost a battle station here. I have not forgotten who to.'],
    ],
    alderaan: [
      ['piett', 'The Alderaan system, my lord. There is only rubble on the scope.'],
      ['vader', 'There was a world here. Tarkin made his point with it.'],
    ],
    bespin: [
      ['piett', 'Bespin, my lord. A gas mine in the clouds, and no garrison to speak of.'],
      ['vader', 'Its administrator makes deals. He will find mine has changed.'],
    ],
    dagobah: [
      ['piett', 'Dagobah, my lord. Swamp, by every reading. No settlements, no technology.'],
      ['vader', 'There is something down there. Old, and strong. Mark the system.'],
    ],
    mustafar: [
      ['piett', 'Mustafar, my lord. Your fortress stands on the lava fields.'],
      ['vader', 'Have my chambers made ready. And ask me nothing about this place.'],
    ],
    coruscant: [
      ['piett', 'Imperial Centre, my lord. The whole planet one city.'],
      ['vader', 'The Emperor is here. Mind what you think, Admiral.'],
    ],
    naboo: [
      ['piett', 'Naboo, my lord. The Emperor’s homeworld. Lakes and green hills.'],
      ['vader', 'Hold the fleet in high orbit. No one is to go down.'],
    ],
    kashyyyk: [
      ['piett', 'Kashyyyk, my lord. Trees a mile high, and Wookiees in all of them.'],
      ['vader', 'They fought well for the Republic. It did not save them.'],
    ],
    kamino: [
      ['piett', 'Kamino, my lord. Ocean, storm and the old cloning halls.'],
      ['vader', 'An army was grown here. I led some of it.'],
    ],
    geonosis: [
      ['piett', 'Geonosis, my lord. Dead hives and red dust.'],
      ['vader', 'The war began here. So did other things.'],
    ],
    scarif: [
      ['piett', 'Scarif, my lord. The archive, under its planetary shield.'],
      ['vader', 'The plans were stolen from here once. See that the gate is closed.'],
    ],
    nevarro: [
      ['piett', 'Nevarro, my lord. Lava flats and a town full of bounty hunters.'],
      ['vader', 'They have their uses. Pay them and they stay bought.'],
    ],
    mandalore: [
      ['piett', 'Mandalore, my lord. Warriors, domed cities, a long quarrel with the Jedi.'],
      ['vader', 'A people who would rather die than kneel. They may have their wish.'],
    ],
    lothal: [
      ['piett', 'Lothal, my lord. Grassland and an Imperial factory. Troublesome for its size.'],
      ['vader', 'There were Jedi here. A boy and his master. I remember them.'],
    ],
    sorgan: [
      ['piett', 'Sorgan, my lord. Forest, ponds and farmers. Nothing of military value.'],
      ['vader', 'Then it is where someone would hide. Note it.'],
    ],
    felucia: [
      ['piett', 'Felucia, my lord. Fungus the size of towers. The air is unpleasant.'],
      ['vader', 'A Jedi died here when the order was given. She did not see it coming.'],
    ],
    kessel: [
      ['piett', 'Kessel, my lord. The spice mines, and the Maw beside them.'],
      ['vader', 'The mines supply the Empire. See that they continue to.'],
    ],
    sullust: [
      ['piett', 'Sullust, my lord. Volcanic, and the works on it build our ships.'],
      ['vader', 'The Rebel fleet has gathered near here before. Watch the far side.'],
    ],
    pillio: [
      ['piett', 'Pillio, my lord. An ocean world. The Emperor keeps an observatory on it.'],
      ['vader', 'What he keeps there is his concern. We will not ask.'],
    ],
    vardos: [
      ['piett', 'Vardos, my lord. A loyal world, and orderly. One almost relaxes.'],
      ['vader', 'Loyalty is tested, Admiral. Not assumed.'],
    ],
    fondor: [
      ['piett', 'The Fondor shipyards, my lord. Half the fleet was laid down here.'],
      ['vader', 'Inspect the slips. I want no more surprises from our own yards.'],
    ],
  },
  events: {
    jump: [
      ['piett', 'Course laid in, my lord.'],
      ['vader', 'Make the jump to lightspeed.'],
    ],
    course: [
      ['piett', 'A course to that star is plotted, my lord. On your word.'],
    ],
    tractor: [
      ['piett', 'A tractor beam has us, my lord. From the battle station.'],
      ['vader', 'They do not know this ship. They are about to.'],
    ],
    // the galaxy's black holes (holes.js): one has you, the first time a visit; and out of the other
    maw: [
      ['piett', 'The Maw, my lord. The gravity readings are beyond the scale.'],
      ['vader', 'Keep your distance. I have no wish to explain a lost Destroyer.'],
    ],
    endorgate: [
      ['piett', 'A black hole, my lord, out past Endor. It is on no chart of ours.'],
      ['vader', 'Then chart it, and stay out of its reach.'],
    ],
    holeout: [
      ['piett', 'We are through, my lord. I could not tell you where.'],
      ['vader', 'Find out.'],
    ],
    boarded: [
      ['comms', 'TK-421, why aren’t you at your post?'],
      ['vader', 'This is Lord Vader. Open the bay, and find out why he is not.'],
    ],
    ion: [
      ['piett', 'An ion cannon on the surface, my lord. One of our Destroyers is dead in space.'],
      ['vader', 'Its captain let a transport through. Remember his name.'],
    ],
    superlaser: [
      ['comms', 'You may fire when ready.', 'fireWhenReady'],
      ['piett', 'The station has fired on its own installation, my lord.'],
    ],
    'shield-down': [
      ['piett', 'The station’s shield is down, my lord. The Rebel fighters are going in.'],
      ['vader', 'Then the generator has fallen. Someone has failed the Emperor.'],
    ],
    'shield-up': [
      ['piett', 'The shield is still up, my lord. Their attack is breaking off.'],
      ['vader', 'As the Emperor intended.'],
    ],
    'scarif-shield': [
      ['piett', 'A shield over the whole planet, my lord. The only way in is the gate.'],
      ['vader', 'It is our shield, Admiral. Signal the gate.'],
    ],
    escaped: [
      ['piett', 'The transports are away, my lord. They have made the jump.'],
      ['vader', 'Someone will answer for that.'],
    ],
    destroyer: [
      ['piett', 'A Star Destroyer, my lord, out of lightspeed and very close.'],
      ['vader', 'Signal her captain. He is out of position.'],
    ],
    find: [
      ['piett', 'No ship has logged this position in years, my lord.'],
      ['vader', 'Log it now.'],
    ],
    wellclear: [
      ['piett', 'We are clear of the gravity well, my lord. The hyperdrive answers.'],
    ],
    // the Galactic Civil War's set pieces (warpieces/)
    'gcw-shieldgen': [
      ['piett', 'The shield generator is destroyed, my lord. The station lies open.'],
      ['vader', 'Then it will be decided in the next few minutes.'],
    ],
    'gcw-superlaser': [
      ['piett', 'That blast came from the station, my lord. A cruiser is gone.'],
      ['vader', 'It is operational. The Emperor kept that from them. And from others.'],
    ],
    'gcw-run': [
      ['piett', 'We are going in among the structure, my lord. At this size.'],
      ['vader', 'Hold your course.'],
    ],
    'gcw-reactor': [
      ['piett', 'The reactor is hit, my lord. The way out is closing.'],
      ['vader', 'Full power. Now.'],
    ],
    'gcw-ds2': [
      ['piett', 'The battle station is gone, my lord.'],
      ['vader', 'So is everything that was aboard it.'],
    ],
    'gcw-executor': [
      ['piett', 'The Executor has lost her bridge, my lord. She is falling toward the station.'],
      ['vader', 'She was my ship.'],
    ],
    'gcw-hangar': [
      ['piett', 'Into her hangar, my lord? In this?'],
      ['vader', 'The reactor is up that shaft. Proceed.'],
    ],
    'gcw-isd': [
      ['piett', 'She is breaking up, my lord. From the inside.'],
      ['vader', 'A design flaw. I will speak to the yards.'],
    ],
    'gcw-ram': [
      ['piett', 'A corvette is pushing one Destroyer into another, my lord. It is working.'],
      ['vader', 'Crude. Effective. Remember it.'],
    ],
    'gcw-gate': [
      ['piett', 'The shield gate is down, my lord. Something has been transmitted.'],
      ['vader', 'The plans. Find the ship that received them.'],
    ],
    'gcw-evacuated': [
      ['piett', 'The last transport has left the surface, my lord. The base is empty.'],
      ['vader', 'Then they are somewhere else. Begin again.'],
    ],
  },
  interdicted: [
    ['piett', 'An Interdictor, my lord. Its gravity well has pulled us out of hyperspace.'],
    ['vader', 'Find out whose it is before I ask you.'],
  ],
  hunted: {
    separatists: [
      ['piett', 'Droid starfighters, my lord. I had thought those all scrapped.'],
      ['vader', 'I have destroyed more of them than anyone living.'],
    ],
    remnant: [
      ['piett', 'TIEs, my lord, in the Remnant’s colours. They are attacking us.'],
      ['vader', 'They have forgotten whose fleet it was.'],
    ],
    // the war's other hunters (warEffects.js: whoever holds a system you're not sworn to), and your own side's wing
    rebellion: [
      ['piett', 'Rebel squadrons, my lord. X-wings, with A-wings ahead of them.'],
      ['vader', 'Engage them. I have no patience for delays, and less for those who cause them.'],
    ],
    rebelnavy: [
      ['piett', 'A Mon Calamari cruiser, my lord, launching everything it carries.'],
      ['vader', 'Concentrate fire on the cruiser. The fighters are a distraction.'],
    ],
    newrepublic: [
      ['piett', 'New Republic fighters, my lord. They fly as if they had won.'],
      ['vader', 'Correct them.'],
    ],
    republic: [
      ['piett', 'ARC-170s, my lord. Clone pilots.'],
      ['vader', 'I trained beside men like these. They will not break. Destroy them.'],
    ],
    republicnavy: [
      ['piett', 'A Venator, my lord, launching her fighters.'],
      ['vader', 'I commanded one once. I know where she is weak.'],
    ],
    escort: [
      ['piett', 'Fighters forming on our flanks, my lord. They are ours.'],
      ['vader', 'Keep them close.'],
    ],
    weequay: [
      ['comms', 'Hondo Ohnaka, at your service. Your cargo, if you please.'],
      ['vader', 'A pirate, demanding cargo of a Star Destroyer. Indulge him briefly.'],
    ],
    // the outlaws the galaxy's director sends (roamRules.js): what a Destroyer launches at a ship not sworn to the Empire, and the bounty hunters
    navy: [
      ['piett', 'One of our own Destroyers, my lord, launching against us. They do not know this ship.'],
      ['vader', 'They will. Swear this ship to the Empire, or teach them.'],
    ],
    fett: [
      ['piett', 'A Firespray, my lord. Boba Fett. Someone has hired him against us.'],
      ['vader', 'I have paid him before. He knows what this ship can do, and came anyway.'],
    ],
    ig88: [
      ['piett', 'The IG-2000, my lord. The assassin droid.'],
      ['vader', 'A machine that hunts for money. Scrap it.'],
    ],
    bossk: [
      ['piett', 'The Hound’s Tooth, my lord. Bossk.'],
      ['vader', 'He hunts for sport. Today he has chosen badly.'],
    ],
    dengar: [
      ['piett', 'The Punishing One, my lord. Dengar. He is quicker than he looks.'],
      ['vader', 'Then track him faster.'],
    ],
  },
  kill: {
    vulture: [['piett', 'A droid fighter destroyed, my lord.']],
    trifighter: [
      ['piett', 'A tri-fighter down, my lord. They take some stopping.'],
      ['vader', 'They took more, once.'],
    ],
  },
};

// their first sight of each charted world (charted/lines.js's shape)
export const DESTROYER_CHARTED = {
  utapau: [
    ['piett', 'Utapau, my lord. Cities in sinkholes. A Separatist general was killed here.'],
    ['vader', 'By a Jedi who was then fired upon. He lived. For a time.'],
  ],
  mygeeto: [
    ['piett', 'Mygeeto, my lord. Ice and crystal, and the vaults of a banking clan.'],
    ['vader', 'The vaults are the Empire’s now. Count them.'],
  ],
  saleucami: [
    ['piett', 'Saleucami, my lord. Craters, and farmland in between.'],
    ['vader', 'Deserters settle on worlds like this. Search the farms.'],
  ],
  catoneimoidia: [
    ['piett', 'Cato Neimoidia, my lord. Cities hung under stone bridges.'],
    ['vader', 'The Neimoidians bought their way into a war. They did not buy their way out.'],
  ],
  polismassa: [
    ['piett', 'Polis Massa, my lord. Asteroids, and a medical station among them.'],
    ['vader', 'Something ended here. I do not know what. Take us on.'],
  ],
  malastare: [
    ['piett', 'Malastare, my lord. Fuel fields and a podracing circuit.'],
    ['vader', 'I raced those, as a boy. I won.'],
  ],
  jedha: [
    ['piett', 'Jedha, my lord. What the station left of it.'],
    ['vader', 'Kyber, and pilgrims. The kyber was worth more.'],
  ],
  eadu: [
    ['piett', 'Eadu, my lord. Storms, cliffs and a research station.'],
    ['vader', 'The scientist who worked here hid a flaw in his work. Find his notes.'],
  ],
  lahmu: [
    ['piett', 'Lahmu, my lord. Black sand and a few farms.'],
    ['vader', 'A man hid from the Empire here. It found him.'],
  ],
  wobani: [
    ['piett', 'Wobani, my lord. A labour camp. Well run, by its numbers.'],
    ['vader', 'A prisoner was taken from it once. Review the numbers.'],
  ],
  kafrene: [
    ['piett', 'The Ring of Kafrene, my lord. A mining town strung between two asteroids.'],
    ['vader', 'Informers meet in places like this. Listen to them.'],
  ],
  dantooine: [
    ['piett', 'Dantooine, my lord. An abandoned Rebel base, some years cold.'],
    ['vader', 'A princess named it to save her world. It saved nothing.'],
  ],
  ordmantell: [
    ['piett', 'Ord Mantell, my lord. Scrapyards and bounty hunters.'],
    ['vader', 'Leave word that I am paying.'],
  ],
  corellia: [
    ['piett', 'Corellia, my lord. The shipyards, and a great many thieves.'],
    ['vader', 'One of them flies a freighter I want. Watch the yards.'],
  ],
  seatos: [
    ['piett', 'Seatos, my lord. Ruins on a cliff over the sea. Older than the Republic.'],
    ['vader', 'There is a way out of the galaxy here. The Emperor must not learn of it from us.'],
  ],
  tython: [
    ['piett', 'Tython, my lord. A hill with standing stones.'],
    ['vader', 'A Jedi place. It still answers those who ask. Do not ask.'],
  ],
  arvala: [
    ['piett', 'Arvala-7, my lord. Mud, desert and Jawas.'],
    ['vader', 'There are always Jawas.'],
  ],
  trask: [
    ['piett', 'Trask, my lord. A sea moon. Fishing boats and Quarren.'],
    ['vader', 'Nothing here concerns us. Move on.'],
  ],
  corvus: [
    ['piett', 'Corvus, my lord. The forests have been burnt to the ground.'],
    ['vader', 'A magistrate’s work. Thorough. It did not hold.'],
  ],
  morak: [
    ['piett', 'Morak, my lord. Jungle, and an Imperial refinery still running.'],
    ['vader', 'Then someone here still follows orders.'],
  ],
  plazir: [
    ['piett', 'Plazir-15, my lord. A domed city, run by its droids.'],
    ['vader', 'A world at peace. It has not met the galaxy yet.'],
  ],
};

// on the ground (surface/lines.js's GENERIC shape)
export const DESTROYER_GROUND = {
  out: [
    ['vader', 'With me, Admiral.'],
    ['piett', 'Directly behind you, my lord.'],
  ],
  ride: [['vader', 'It will serve.']],
  leave: [
    ['vader', 'We are finished here. Back to the ship.'],
    ['piett', 'At once, my lord.'],
  ],
};
