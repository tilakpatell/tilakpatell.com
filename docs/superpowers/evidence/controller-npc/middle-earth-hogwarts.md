# Middle-earth and Hogwarts input coverage

## Middle-earth chapters

The mission names below come from each chapter's quest registry. The character column combines the named cast and dialogue speakers, so it includes scripted scenes as well as residents available during free walking. Chapter rule tests exercise progression independently of rendering.

| Chapter | Registered missions | Side activity and control path | Characters in the inspected registries |
| --- | --- | --- | --- |
| The Shire | Shortcut to mushrooms, Smoke rings, Gandalf’s fireworks, Keep it secret, keep it safe, Get off the road! | Smoke rings, fireworks, mushrooms and the Black Rider use the world action buttons and movement. | Samwise Gamgee, Bilbo Baggins, Merry Brandybuck, Pippin Took, Rosie Cotton, Farmer Maggot, The Gaffer |
| Bree | What’s your business in Bree?, Mr. Underhill, It comes in pints?, Not nearly frightened enough, Through Bree unseen | Pony room and tavern choices, hold/release to pour, two-button song, slipped Ring,. | Harry the gatekeeper, Samwise Gamgee, Merry Brandybuck, Pippin Took, A man with a carrot, A Bree-lander, Bill Ferny, Strider, Barliman Butterbur, Frodo |
| Weathertop | Amon Sûl, Put it out, you fools!, Fire against the dark, Kingsfoil, The Flight to the Ford | Scrub the stone with a stick, then select a reading. | Strider, Merry Brandybuck, Pippin Took, Samwise Gamgee, The stone trolls, Frodo, Arwen, The Nazgûl |
| Rivendell | The house of Elrond, The blade that was broken, The Council of Elrond, My old ring, The Fellowship sets out | Select two shards to swap, or answer Bilbo's riddles from the choice panel. | Arwen, Elrond, Boromir, Aragorn, Gimli, Legolas, Samwise Gamgee, Merry Brandybuck, Pippin Took, Gandalf, Bilbo Baggins, Frodo |
| Moria | Speak, friend, and enter, The long dark, Fool of a Took!, They have a cave troll, The Bridge of Khazad-dûm | Walk and lean on the plank, confirm to retry after a fall, or cancel to leave. | Gandalf, Samwise Gamgee, Boromir, Gimli, Merry Brandybuck, Pippin Took, Frodo, Aragorn, Legolas |
| Lothlorien | The golden wood, Caras Galadhon, The Mirror of Galadriel, The gifts of the Lady, The Argonath | Choose the Lady's gifts, carry them to the recipient, aim and release at Legolas's targets, retry or leave. | Gimli, Samwise Gamgee, Aragorn, Legolas, Haldir, Boromir, Galadriel, Merry Brandybuck, Pippin Took, Celeborn, Frodo |
| Amon Hen | Parth Galen, None of us should wander alone, The Seat of Seeing, Run, Frodo!, I made a promise | Skip stones with two timed presses, change stone or leave. | Aragorn, Gimli, Legolas, Boromir, Merry Brandybuck, Pippin Took, Samwise Gamgee, Frodo |
| Dead Marshes | Real elvish rope, Sméagol, The Dead Marshes, The Black Gate | Memorize the safe route, choose a direction, retry or return. | Gollum, Samwise Gamgee, Frodo |
| Cirith Ungol | Minas Morgul, The stairs, Shelob’s lair, Samwise the Brave, The Tower of Cirith Ungol | Steer and brush crumbs, retry or leave the cloak. | Gollum, Samwise Gamgee, Frodo, Galadriel |
| Mount Doom | Get in line, Under the Eye, I can carry you, The Crack of Doom, The eagles are coming | Watch the memory sequence, choose the Shire memories in order, retry or leave. | Samwise Gamgee, Frodo, An orc |
| Minas Tirith | The seven gates, The Court of the Fountain, Denethor, Steward of Gondor, The beacon, The siege of Gondor, The White Tree in flower | Watch and name the seven beacons, then return. | Gandalf, Pippin, Beregond, Denethor, Aragorn |
| Edoras | Weapons at the door, Théoden King, Simbelmynë, The drinking game, The beacons are lit, Rohan will answer | Take the drink on the timing cue in the hall. | Gimli, Gandalf, Háma, Gríma, Théoden, Legolas, Aragorn |
| Orthanc | Saruman the White, The library of lore, The palantír, The duel of the wizards, The long stair, The pinnacle | The staff duel, climb, moth and eagle use the chapter's normal movement and action controls. | Saruman, Gandalf, The Voice of Saruman |

## Hogwarts

The school progression registry includes The Sorting, Up!, The feather, A potion, Mandrakes, Buckbeak, The Willow’s knot, The duelling club, The boggart, After hours, The Patronus, Hogsmeade weekend, The House Cup.

The registered lesson handlers cover flying, charms, potions, herbology, buckbeak, duel, boggart, patronus, transfiguration, divination. The world controller maps movement and aim, interact, cast, spell cycling and the first three numbered responses. School social focus resolves a visible actor in the current room within 4.5 world units and retains the actor identity through the decision. Room dialogue, duels, active lessons and menus retain their existing input ownership.

The named dialogue registry contains The Sorting Hat, Professor McGonagall, Hagrid, Professor Snape, Peeves, Professor Dumbledore, Professor Flitwick, Madam Pince, Mr Filch, Nearly Headless Nick, The Fat Friar, The Grey Lady, The Bloody Baron, A house-elf, A prefect, Professor Sprout, Madam Hooch, Madam Pomfrey, Professor Lupin, Professor Sinistra, Professor Trelawney, Professor Binns, Professor Babbling, Professor Vector, Professor Burbage. Room and generated speakers use their registered identity and visible model. The Hogwarts regression covers talking to Snape, changing his rapport, leaving range, and removing his actor between focus and decision.

## Verification

The browser script seeds the current chapter activity through Vite's development fixtures and uses the same browser Gamepad API the game polls. Xbox and DualSense layouts opened and cancelled the Bree quest list, then exercised the tavern menu, press/release pouring and Narsil shard selection. After selecting a shard with each controller, a keyboard digit released the same shard in the running game. The script lives in `scripts/middle-earth-chapter-pad-check.mjs`. Complete campaign playthroughs and per-character rendered encounters were outside this run.

The focused Hogwarts social and Road companion tests passed seven cases. A broader 336-file run recorded 324 passing files, 12 failing files and worker shutdown timeouts. That run included unrelated renderer uniform precision assertions.
