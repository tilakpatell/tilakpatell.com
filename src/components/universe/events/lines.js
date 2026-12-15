// What the crews say when something happens out in the generated universe:
// one exchange for each of the director's thirteen new events
// (director.js), and for what comes of them: a stranded ship saved, a
// wormhole's throw, a side picked in a battle. Pure data, in each crew's own
// voice (crews.js's speakers, or 'comms': a voice on the radio that isn't
// one of the crew). crews.js's linesFor reads it after a crew's own events
// rows, which win.
//
// EVENT_LINES: { [crew id]: { [event id]: [[speaker, text], …] } }

export const EVENT_LINES = {
  cruiser: {
    waylay: [
      ['morty', 'Rick, we stopped! We were in the middle of a jump!'],
      ['rick', 'Somebody yanked us out, Morty. Pirates with an interdiction field. Very rude, very illegal, very about to be on fire.'],
    ],
    stranded: [
      ['comms', 'Anybody… anybody out there? Our engines are gone and the bugs keep circling. Please.'],
      ['morty', 'Rick, it’s a distress beacon! Somebody’s stranded!'],
      ['rick', 'Fine. We fly over, shoot the pirates, they say thank you. Heroism’s a loop, Morty.'],
    ],
    battle: [
      ['morty', 'Rick, two fleets are shooting at each other up ahead!'],
      ['rick', 'Pick one, Morty. Whoever we help owes us. Whoever we don’t hates us. That’s politics.'],
    ],
    derelict: [
      ['morty', 'Rick, the wreck’s lights just came on! It’s turning towards us!'],
      ['rick', 'Automated defences, Morty. Dead ship, live guns. Shoot the bits that glow.'],
    ],
    wormhole: [
      ['morty', 'Rick, is that a wormhole? A real one?'],
      ['rick', 'One way, Morty, and it won’t stay open long. In we go and we come out who knows where. My favourite kind of where.'],
    ],
    cometpass: [
      ['morty', 'Rick, that comet’s coming right at us!'],
      ['rick', 'It’s passing us, Morty. Close. Ice on the shields is just weather. Hold steady.'],
    ],
    stormfront: [
      ['morty', 'Rick, the shields are dropping! What is that?'],
      ['rick', 'Ion storm front, Morty. Charged particles eating our shields. Get through it or get out of it. Those are the options.'],
    ],
    bloom: [
      ['morty', 'Rick… they’re glowing. Like jellyfish. Space jellyfish, Rick.'],
      ['rick', 'Drifting bioluminescent whatevers, Morty. Don’t touch them, don’t name them, don’t get attached.'],
    ],
    trader: [
      ['morty', 'Rick, a trader’s hailing us. They say there’s a deal at the station.'],
      ['rick', 'Every deal is a trap with paperwork, Morty. Let’s go and read the paperwork.'],
    ],
    migration: [
      ['morty', 'Rick… look at the size of them. There’s a whole herd!'],
      ['rick', 'A migration, Morty. Give them room. You don’t want to be the bug on that windscreen.'],
    ],
    tidal: [
      ['morty', 'Rick, we’re being pulled in! The engines can’t…'],
      ['rick', 'Black hole, Morty. Throttle up and don’t look at it. Looking at it doesn’t help. I’ve checked.'],
    ],
    treasure: [
      ['morty', 'Rick, there’s a signal. Coordinates, I think?'],
      ['rick', 'Somebody hid something out here, Morty, and somebody always comes back for it. Let’s get there first.'],
    ],
    smuggler: [
      ['comms', 'All units, pursue the runner. Do not let that ship get away.'],
      ['morty', 'Rick, the cops are chasing somebody!'],
      ['rick', 'Help the cops or help the runner, Morty. Your call. I know which one I’d pick.'],
    ],
    saved: [
      ['comms', 'You came for us. You actually came. Thank you!'],
      ['morty', 'We did it, Rick! They’re okay!'],
      ['rick', 'Great. Now they’ll tell people. Morty, I can’t have people knowing I help.'],
    ],
    thrown: [
      ['morty', 'Rick, where are we? Nothing looks familiar!'],
      ['rick', 'Way out, Morty. Way, way out. Wormholes don’t do short trips.'],
    ],
    picked: [
      ['rick', 'Okay, we’re on their side now. Shoot the other ones, Morty.'],
      ['morty', 'Which ones are the other ones?!'],
    ],
  },
  xwing: {
    waylay: [
      ['r2', '[a startled shriek: we’ve dropped out of the jump]'],
      ['luke', 'Something pulled us out. Pirates, Artoo. It’s an ambush!'],
    ],
    stranded: [
      ['comms', 'This is the freighter Kadri’s Hope. Our engines are gone, and there are pirates out here. Please, anyone.'],
      ['luke', 'We hear you, Kadri’s Hope. Hold on. Artoo, plot us a course.'],
    ],
    battle: [
      ['luke', 'Artoo, there’s a battle ahead. Two fleets.'],
      ['r2', '[a nervous warble: whose side are we on?]'],
      ['luke', 'Let’s see who needs us more.'],
    ],
    derelict: [
      ['r2', '[a shrill alarm: the wreck’s systems are powering up]'],
      ['luke', 'Its guns are tracking us! That wreck isn’t as dead as it looked.'],
    ],
    wormhole: [
      ['r2', '[a long, wondering whistle: a wormhole, and it won’t stay open]'],
      ['luke', 'Who knows where it comes out. I’ve always wanted to see what’s past the edge of the charts.'],
    ],
    cometpass: [
      ['luke', 'That comet’s close! Hold on, Artoo, we’re going through its tail.'],
      ['r2', '[an excited run of beeps: ice on the shields]'],
    ],
    stormfront: [
      ['r2', '[an urgent warble: ion storm, shields draining]'],
      ['luke', 'I see it. Let’s get through fast, before it takes the shields down to nothing.'],
    ],
    bloom: [
      ['luke', 'Artoo, look. They’re glowing. Hundreds of them.'],
      ['r2', '[a soft, delighted whistle]'],
    ],
    trader: [
      ['r2', '[a run of beeps: a trader’s hailing us, with an offer at the station]'],
      ['luke', 'A deal? We could use the credits. Let’s see what they’ve got.'],
    ],
    migration: [
      ['luke', 'Artoo… the whole herd’s on the move. Look at them all.'],
      ['r2', '[Migration crossing. Recommend giving them room.]'],
    ],
    tidal: [
      ['r2', '[a frantic shriek: a gravity well, and it has us]'],
      ['luke', 'Full throttle, Artoo! Don’t let it take us!'],
    ],
    treasure: [
      ['r2', '[a curious beep: coordinates, hidden in the signal]'],
      ['luke', 'Something’s out there, and someone didn’t want it found. Let’s take a look.'],
    ],
    smuggler: [
      ['comms', 'Patrol units, the runner is breaking away. Stop that ship.'],
      ['luke', 'They’re chasing a smuggler, Artoo.'],
      ['r2', '[a questioning beep]'],
      ['luke', 'I know. Han was a smuggler too. Let’s think about this.'],
    ],
    saved: [
      ['comms', 'We’re safe. Thank you, X-wing. We won’t forget it.'],
      ['luke', 'Fly safe. And get those engines fixed.'],
    ],
    thrown: [
      ['r2', '[a bewildered run of beeps: position unknown, far past any chart we have]'],
      ['luke', 'We’re a long way from home, Artoo. Let’s find out where.'],
    ],
    picked: [
      ['luke', 'We’re with them, Artoo. Mark their ships as friendly.'],
      ['r2', '[a determined beep]'],
    ],
  },
  falcon: {
    waylay: [
      ['han', 'What? We’re out of the jump! Who did that?'],
      ['chewie', '[a furious roar: pirates!]'],
      ['han', 'Pirates. Of course it’s pirates. Guns, Chewie.'],
    ],
    stranded: [
      ['comms', 'Anybody hearing this, we’re stranded. No engines. And we’ve got company coming.'],
      ['chewie', '[an insistent growl]'],
      ['han', 'Yeah, yeah, we’re going. Somebody’s paying for the fuel.'],
    ],
    battle: [
      ['han', 'Look at that. A whole firefight, and we’re flying right into it.'],
      ['chewie', '[a questioning growl]'],
      ['han', 'Pick a side? Sure. Whoever’s paying.'],
    ],
    derelict: [
      ['chewie', '[an alarmed roar: the wreck’s powering up]'],
      ['han', 'That wreck’s got guns, and they still work! Get us out of its sights!'],
    ],
    wormhole: [
      ['han', 'A wormhole. Chewie, I’ve heard about these. One way only.'],
      ['chewie', '[a doubtful rumble]'],
      ['han', 'It won’t stay open forever. In or out, pal. Your call.'],
    ],
    cometpass: [
      ['han', 'Whoa, that comet’s close. Hang on, Chewie, it’s going to rain ice.'],
      ['chewie', '[a roar]'],
    ],
    stormfront: [
      ['han', 'Ion storm. The shields are draining. Punch through it, Chewie!'],
      ['chewie', '[a strained growl]'],
    ],
    bloom: [
      ['chewie', '[a soft, wondering rumble]'],
      ['han', 'Yeah, they’re pretty. Glowing things, all over. Just don’t fly into one.'],
    ],
    trader: [
      ['han', 'Somebody’s got a deal for us at the station.'],
      ['chewie', '[a suspicious growl]'],
      ['han', 'I know. Nobody gives a good deal. Let’s hear it anyway.'],
    ],
    migration: [
      ['chewie', '[an awed howl: a whole herd of them!]'],
      ['han', 'A migration. Easy, Chewie. Give them all the room they want.'],
    ],
    tidal: [
      ['han', 'We’re caught in its pull! Chewie, everything you’ve got!'],
      ['chewie', '[a straining roar]'],
    ],
    treasure: [
      ['han', 'A signal with coordinates in it. Somebody stashed something out here.'],
      ['chewie', '[an interested grunt]'],
      ['han', 'Finders keepers, pal.'],
    ],
    smuggler: [
      ['han', 'They’re running down a smuggler. I know how that feels.'],
      ['chewie', '[a knowing growl]'],
      ['han', 'Help the law, or help a pal? Tough one, Chewie.'],
    ],
    saved: [
      ['comms', 'We made it. Thank you, Falcon!'],
      ['han', 'Don’t thank us. Pay us.'],
      ['chewie', '[a disapproving growl]'],
    ],
    thrown: [
      ['han', 'Where are we? Chewie, none of these stars are on the charts.'],
      ['chewie', '[a worried rumble]'],
      ['han', 'Yeah. A long way from anywhere.'],
    ],
    picked: [
      ['han', 'All right, we’re with them. Shoot the other guys, Chewie.'],
      ['chewie', '[a roar]'],
    ],
  },
  rv: {
    waylay: [
      ['jesse', 'Yo, we stopped! Mr. White, why did we stop?!'],
      ['walt', 'Somebody pulled us out of the jump, Jesse. Pirates. Get on the guns.'],
    ],
    stranded: [
      ['comms', 'Anybody, please. We’re dead in the water and they’re circling. We can’t hold.'],
      ['jesse', 'Mr. White, someone’s stranded out there!'],
      ['walt', 'Then we go. Quickly, and quietly.'],
    ],
    battle: [
      ['jesse', 'Yo, there’s a whole war going on up there!'],
      ['walt', 'Two sides, Jesse. We choose one, and we choose the one that wins.'],
    ],
    derelict: [
      ['jesse', 'Mr. White, the wreck! Its lights came on, yo!'],
      ['walt', 'Its guns too. A dead ship with live defences. Shoot first, Jesse.'],
    ],
    wormhole: [
      ['jesse', 'Is that a wormhole? Like, a for-real wormhole?'],
      ['walt', 'A tunnel through space, Jesse. One way, and it won’t wait for us to decide.'],
    ],
    cometpass: [
      ['jesse', 'Whoa, whoa, the comet’s coming right past us!'],
      ['walt', 'Ice and dust, Jesse, at speed. Hold course and let the shields take it.'],
    ],
    stormfront: [
      ['jesse', 'Mr. White, the shields are going down! What is that?'],
      ['walt', 'An ion storm. Charged particles. Get us through it, Jesse. Now.'],
    ],
    bloom: [
      ['jesse', 'Yo… they’re glowing, Mr. White. It’s beautiful.'],
      ['walt', 'Bioluminescence, Jesse. Chemistry, alive. Look all you want.'],
    ],
    trader: [
      ['jesse', 'Somebody wants to do business, Mr. White. At the station.'],
      ['walt', 'Then we hear the offer. Let me do the talking.'],
    ],
    migration: [
      ['jesse', 'Mr. White. That’s, like, a hundred of them. Huge ones.'],
      ['walt', 'A migration, Jesse. We give them the right of way.'],
    ],
    tidal: [
      ['jesse', 'We’re getting pulled in, yo! Mr. White!'],
      ['walt', 'A black hole, Jesse. Full throttle, and don’t stop.'],
    ],
    treasure: [
      ['jesse', 'There’s a signal, Mr. White. Like a pin on a map.'],
      ['walt', 'Someone’s stash, Jesse. And a stash out here doesn’t guard itself.'],
    ],
    smuggler: [
      ['jesse', 'Yo, the cops are chasing some guy!'],
      ['walt', 'A runner, Jesse. We can help the law or help him. Think carefully about which one we are.'],
    ],
    saved: [
      ['comms', 'You saved our lives. Who are you people?'],
      ['jesse', 'Just, uh, a couple of guys in an RV.'],
      ['walt', 'Jesse.'],
    ],
    thrown: [
      ['jesse', 'Where are we, Mr. White? None of this is anywhere.'],
      ['walt', 'Far, Jesse. Further than anyone has ever driven an RV.'],
    ],
    picked: [
      ['walt', 'We’re with them now, Jesse. Shoot the others.'],
      ['jesse', 'Picking sides. Yo, I hope we picked right.'],
    ],
  },
  // (the Star Destroyer: Vader, and Admiral Piett beside him)
  destroyer: {
    waylay: [
      ['piett', 'We have been pulled out of the jump, my lord. Pirates, lying in wait.'],
      ['vader', 'They wanted a prize. They have caught a Star Destroyer.'],
    ],
    stranded: [
      ['comms', 'This is the freighter Kadri’s Hope. Our engines are gone, and there are pirates out here. Please, anyone.'],
      ['piett', 'A civilian hull, my lord, and no profit in it.'],
      ['vader', 'Order is the profit. Set a course.'],
    ],
    battle: [
      ['piett', 'Two fleets engaged ahead, my lord. Neither is ours.'],
      ['vader', 'Then we will decide which of them wins.'],
    ],
    derelict: [
      ['piett', 'The wreck is powering up, my lord. Its guns are tracking us.'],
      ['vader', 'Something aboard it still obeys its last order. Silence it.'],
    ],
    wormhole: [
      ['piett', 'A wormhole, my lord. It will not stay open long.'],
      ['vader', 'Mark where it leads. The Emperor will want to know.'],
    ],
    cometpass: [
      ['piett', 'The comet is passing very close, my lord. We are in its tail.'],
      ['vader', 'Ice on the hull. Nothing more.'],
    ],
    stormfront: [
      ['piett', 'An ion storm, my lord. It is draining the shields.'],
      ['vader', 'Through it. Quickly.'],
    ],
    bloom: [
      ['piett', 'They are glowing, my lord. Hundreds of them. I have no entry for it in the manual.'],
      ['vader', 'Not everything is in your manual, Admiral.'],
    ],
    trader: [
      ['piett', 'A trader is hailing us, my lord, with an offer at the station.'],
      ['vader', 'Hear it. Pay what it is worth, and no more.'],
    ],
    migration: [
      ['piett', 'The whole herd is on the move, my lord, across our course.'],
      ['vader', 'Hold here until they have passed.'],
    ],
    tidal: [
      ['piett', 'A gravity well has the ship, my lord. The helm is not answering.'],
      ['vader', 'Full power. It will not have this ship.'],
    ],
    treasure: [
      ['piett', 'Coordinates, my lord, hidden in the signal. Someone took trouble over it.'],
      ['vader', 'Then it is worth the finding.'],
    ],
    smuggler: [
      ['comms', 'Patrol units, the runner is breaking away. Stop that ship.'],
      ['piett', 'A smuggler, my lord, running from a patrol.'],
      ['vader', 'He runs toward us. Unwise.'],
    ],
    saved: [
      ['comms', 'We are safe. Thank you, Star Destroyer. I never thought to say that.'],
      ['piett', 'They are under way, my lord. Somewhat surprised.'],
    ],
    thrown: [
      ['piett', 'Position unknown, my lord. We are far past any chart we carry.'],
      ['vader', 'Then we will make the chart.'],
    ],
    picked: [
      ['vader', 'These are ours, for now. Mark them, and destroy the rest.'],
      ['piett', 'Marked, my lord.'],
    ],
  },
};
