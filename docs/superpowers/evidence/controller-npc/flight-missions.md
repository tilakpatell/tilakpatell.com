# Flight worlds, missions and character input

This audit covers the Universe map, Galaxy flight and native surfaces, planet flight, Earth, and the Central Finite Curve. Each browser check used the actual route and a simulated standard Gamepad API controller in Microsoft Edge with software WebGL. Keyboard and mouse operations used browser input events. Physical controllers, Bluetooth pairing, cross-browser behavior and a human playthrough of every authored objective remain unverified.

## Browser observations

| Route | Input and observed result |
| --- | --- |
| `/galaxy/dagobah/mission` | Xbox D-pad moved focus in the briefing. Keyboard focus transferred to the opening-crawl button. A opened the crawl, B closed it, and a separate B returned to the system. |
| `/galaxy/dagobah` | DualSense left stick accelerated the ship. D-pad Right opened the chart and keyboard M dismissed it. |
| `/galaxy/tatooine/surface` | DualSense Triangle opened Owen Lars’s conversation. Mouse selected Greet and keyboard E accepted Power Converters. After three real pickup ticks, DualSense Square fitted the converters at the vaporator and Owen’s personal ledger recorded the completed quest. Development placement shortened the walks. |
| `/universe` | On a Middle-earth landing, Xbox LT and Y challenged Gandalf. A subsequent left Alt and 1 request produced his refusal to talk. Development placement shortened the flight and walk. |
| `/fly/e:1,0:0:1` | On Selimo, L2 and Square greeted a streamed colonist. Left Alt and 1 produced the recognized visitor response. Holding the right mouse button and scrolling down made that same actor withdraw. Development placement shortened landing and the walk to the actor. |
| `/earth` | DualSense Triangle opened the passport, Cross selected a destination, keyboard P reopened the passport, and Circle closed it. |
| `/curve` | Xbox and DualSense D-pad Up opened the portal picker. Escape closed it, J reopened it, and B or Circle closed it again. The DualSense run also held W while the picker was open and checked that the flight “up” control stayed inactive. |

Run a browser case with `PORT=5422 node scripts/flight-world-pad-check.mjs ps5 fly`. Accepted device names are `ps5` and `xbox`. The script also accepts `mission`, `galaxy`, `surface`, `universe`, `earth`, and `curve`. Each process creates a clean, isolated browser context.

## Universe encounters

The radio checks direction, sightline, range and a pilot’s current availability. Greet builds familiarity. A familiar cooperative pilot holds position on request. A challenge ends contact, and its consequence survives the merchant’s next appearance. Customs and the trickster keep their own instructions. Active hostiles decline contact. Wingmen and bounty hunters controlled by another flight system keep those roles. Tests in `src/components/universe/npcs/radio.test.js` exercise pilot identity, sightline, refusal, withdrawal, and the same actor across controller, keyboard and mouse input.

| Encounter | Authored pilots |
| --- | --- |
| merchant | Saul Goodman, Lando Calrissian |
| informant | Mike Ehrmantraut, Squanchy |
| bounty | Boba Fett |
| nemesis | Darth Vader, Tammy, Tuco Salamanca |
| inspector | Imperial customs, Federation customs, Hank Schrader |
| trickster | Hondo Ohnaka |
| wingman | Birdperson |
| rival | Evil Morty |
| tagalong | Jerry |

Authored landing residents use the same per-person memory and proximity check across input families. A challenge makes the addressed resident refuse a follow-up conversation. The table counts authored figure entries accepted by the resident rules, including silent figures that can acknowledge the player. Station traders, jobs, boards and companions keep their authored services.

| Landing | Eligible figures in authored placements |
| --- | --- |
| `middleearth` | Gandalf, Sam, Hobbit |
| `breakingbad` | Saul, Mike |
| `rickmorty` | Beth, Jerry, Summer, The President |
| `transformers` | Optimus, Megatron, Bumblebee |
| `marvel` | Thor, Black Widow, Iron Man, Hulk |
| `office` | Michael, Dwight, Jim |
| `gaming` | Mario |
| `caribbean` | Jack |
| `invincible` | Mark |
| `gazorpazorp` | Mar-Sha, A Gazorpian, Gazorpian, Morty Jr. |
| `squanch` | Squanchy, Birdperson, Guest |
| `birdworld` | Phoenixperson, Unity |
| `gearworld` | Gearhead, Gearperson |
| `pluto` | King Flippy Nips, Scroopy Noopers, Plutonian |
| `snakeplanet` | Astronaut, Snake |
| `nuptia` | Glexo Slim Slom, Mytholog |
| `resort` | Risotto Groupon, Guest |
| `cronenberg` | Beth, Jerry, Summer, Cronenberg, A Cronenberg |
| `purge` | Arthricia, Villager |

## Galaxy systems and quest givers

The table comes from the live `SYSTEMS`, `siteOf`, and `missionOf` catalogs. It covers 45 briefings, 44 landable sites, 119 authored free-roam quests, and 20 mission entries offered by the native surface engine. The briefing column reports the authored story’s release status. Each quest includes its giver ID or its board or location trigger. The per-site tests resolve those givers and check their offers. The catalog regression in `src/components/galaxy/surface/quests.catalog.test.js` sends each authored objective’s world events through the quest engine from acceptance to completion, including its quest-driven story missions. It also checks physical pickup counts, talk targets and wrong-person interactions. The browser observations above identify which quests were played on their actual route. The separate Battlefront engine falls outside this audit.

| System | Briefing | Native surface missions | Free-roam quest and giver |
| --- | --- | --- | --- |
| `tatooine` | live | canyonrun, hvv, blast | greedo (greedo), charter (ben), jabba (bib), bounty (boba), womprats (biggs), canyonrun (camie), converters (owen), kraytcall (hand) |
| `hoth` | live | — | luke (officer), probe (board or location), transport (loadmaster) |
| `endor` | live | chase, assault, hvv, blast | bikechase (scout), bunker (strike), scoutcamp (scout), ewokwar (paploo), tydirium (tydirium) |
| `yavin` | live | assault | briefing (dodonna), scramble (redleader), ceremony (leia), remotes (dodonna) |
| `alderaan` | live | — | — |
| `bespin` | soon | assault | han (board or location), freezing (chewie), duel (guardreactor), lobot (lobot) |
| `dagobah` | live | raise | lift (master), cave (master) |
| `mustafar` | soon | — | shutdown (board or location) |
| `coruscant` | soon | assault | speederchase (kenobi), order66 (jocasta), training (jocasta), dart (dex) |
| `naboo` | soon | — | grassfield (tarpals), fates (ric), kaadurace (herder) |
| `kashyyyk` | soon | assault, hvv, blast | beachhead (gree), escapepod (tarfful) |
| `kamino` | soon | — | jango (taunwe) |
| `geonosis` | live | assault, hvv, blast | arena (mace), foundry (mace), dooku (mace), coreships (yoda) |
| `scarif` | live | assault | plans (board or location), walkers (sefla), rogueone (bodhi) |
| `nevarro` | soon | — | puck (greef), protect (mando) |
| `mandalore` | soon | — | waters (armorer), reclaim (armorer) |
| `lothal` | live | starmap | starmap (ahsoka), inquisitor (ahsoka), factory (ryder) |
| `sorgan` | live | sanctuary | raiders (omera) |
| `felucia` | soon | — | separatists (bly), harvest (grower) |
| `kessel` | soon | — | pens (miner), coaxium (miner) |
| `sullust` | soon | — | sabotage (foreman), heat (scout) |
| `pillio` | soon | — | observatory (meeko), boats (pathfinder) |
| `vardos` | soon | — | cinder (versio), wake (iden), falls (iden) |
| `fondor` | soon | — | yards (agent), plates (boss) |
| `utapau` | soon | — | grievous (kenobi), command (medon), clutch (keeper) |
| `mygeeto` | soon | — | bridge (bacara), vaults (vaultsgt) |
| `saleucami` | soon | — | patrol (scout), harvest (grower) |
| `catoneimoidia` | soon | — | wolfpack (wolfpack), treasury (deputy), courier (tollman) |
| `polismassa` | soon | — | supplies (meddroid), finds (digger), beacon (surveyor) |
| `malastare` | soon | — | malastare100 (starter), leak (foreman) |
| `jedha` | soon | — | tank (jyn), kyber (chirrut), pilot (lookout) |
| `eadu` | soon | — | sniper (cassian), father (jyn), shuttle (bodhi) |
| `lahmu` | soon | — | harvest (galen), hide (lyra), cache (galen) |
| `wobani` | soon | — | transport (k2so), lights (melshi), face (digger) |
| `kafrene` | soon | — | informant (cassian), cargo (docker), thief (fence) |
| `dantooine` | soon | — | search (farmer), riders (farmer), drive (herder) |
| `ordmantell` | soon | — | parts (dealer), hunters (boss), run (dealer), trackers (keeper) |
| `corellia` | soon | — | records (ahsoka), droids (ahsoka) |
| `tython` | soon | — | relics (fennec), tragedy (mando) |
| `arvala` | soon | — | compound (kuiil), parts (kuiil), speeder (kuiil) |
| `trask` | soon | — | catch (master), freighter (bokatan) |
| `corvus` | soon | — | cages (governor), magistrate (ahsoka) |
| `morak` | soon | — | outrider (mando), terminal (mayfeld) |
| `plazir` | soon | — | ring (captain), droids (duchess) |
| `seatos` | soon | — | map (ahsoka), shin (ahsoka) |

Across these sites the catalog contains 704 base life entries. The per-system list below groups identical IDs or labels within the same site. It includes ambient people, droids, creatures and combatants as they appear in the catalog. Close social choices depend on reach, sightline, active danger and actor state. A quest giver’s primary interaction starts or advances the authored objective. Other people can offer Greet, Ask about their day, or Apologise according to their disposition.

<details>
<summary>Surface actor IDs and labels by system</summary>

| Native surface | Authored life entries |
| --- | --- |
| tatooine | Jawa trader, Haulier, eopie, mousedroid, Jawa, bantha, tuskencamp, Stormtrooper, Sandtrooper, dewback, Sullustan pilot, ronto, chicken, scurrier, Mos Eisley local, R5 unit, owen, biggs, camie, Anchorhead local, hand, Gamorrean guard, wuher, figrin, One of the Modal Nodes, The drummer, greedo, ben, Ponda Baba, Dr. Evazan, Twi’lek spacer, Smuggler, Bounty hunter, jabba, bib, C-3PO, boba, The organist, Twi’lek dancer, Courtier, malakili |
| hoth | Rebel trooper, Rogue Group pilot, tauntaun, Astromech, AT-AT, Snowtrooper, Darth Vader, officer, loadmaster, Echo Base crew, Wampa, hungluke, probe, General Rieekan, Toryn Farr, Controller, C-3PO, R2-D2, Medic, Tauntaun, Tauntaun handler, Treadwell droid, Power droid |
| endor | profogg, Ewok, C-3PO, Rebel commando, Ithorian Rebel, Wicket, Ewok hunter, paploo, Scout trooper, Stormtrooper, tydirium, AT-ST, scout, strike |
| yavin | redleader, Gold Squadron pilot, Rebel technician, Astromech, Rebel trooper, X-wing pilot, C-3PO, Rebel sentry, Rebel scout, Rebel guard, dodonna, goldleader, wedge, biggs, Rebel pilot, Rebel officer, leia, dodonna2, Chewbacca, R2-D2 |
| bespin | lando, lobot, Wing Guard, guardreactor, Cloud City citizen, Ugnaught mechanic, Astromech, Ugnaught, chewie, Stormtrooper, Boba Fett, Darth Vader, Luke Skywalker, C-3PO, cloudcar, vaderdinner, fettdinner, landocarbon, chewiecarbon, leiacarbon, fettcarbon, vaderreactor, lobotcorridor |
| dagobah | R2-D2, Obi-Wan Kenobi, bogwing, master |
| mustafar | Obi-Wan Kenobi, Anakin Skywalker, Darth Vader, Mustafarian, Battle droid, mousedroid, Lava flea, C-3PO, R2-D2, gunray, Poggle the Lesser |
| coruscant | Jedi Knight, Yoda, Clone trooper, Senate Guard, Padmé Amidala, Senate aide, Coruscanti, C-3PO, kenobi, Astromech, mousedroid, Coruscant Guard, CoCo Town local, Commuter, dex, WA-7, A diner, An off-duty clone, A Besalisk regular, elan, zam, The barman, A gambler, A bounty hunter, A dancer, A Jedi in plain clothes, jocasta, master, A youngling, Temple guard |
| naboo | Gungan soldier, kaadu, birdtheed, pelikki, runyip, fambaa, Jar Jar Binks, Boss Nass, Gungan, Battle droid, shaak, Naboo farmer, Astromech, Theed citizen, Palace guard, Captain Panaka, Bravo Squadron pilot, R2-D2, Qui-Gon Jinn, Padmé, Anakin, tarpals, herder, ric |
| kashyyyk | tach, Clone trooper, Wookiee warrior, Wookiee, AT-RT, AT-AP, Yoda, Chewbacca, gree, tarfful |
| kamino | Clone trooper, Clone cadet, An R5 unit, Kaminoan, Lama Su, Jango Fett, Boba Fett, aiwha, taunwe |
| geonosis | Geonosian, Poggle the Lesser, acklay, nexu, reek, Jedi, Geonosian drone, Geonosian worker, C-3PO, Clone trooper, Dwarf spider droid, Battle droid, Clone commander, yoda, Super battle droid, atte, Count Dooku, mace |
| scarif | Imperial walker, Shoretrooper, Death trooper, Stormtrooper, Pathfinder, Rebel trooper, sefla, bodhi, mousedroid, Baze Malbus, k2so, Chirrut Îmwe, Jyn Erso, Cassian Andor, Director Krennic |
| nevarro | mando, The Child, An R5 unit, Bounty hunter, blurrg, happabore, IG-11, Nevarro local, A stall-keeper, armorer, Mandalorian, New Republic pilot, Remnant stormtrooper, greef, The barkeep, A Twi’lek hunter |
| mandalore | armorer, Mandalorian, A bounty hunter in green armour |
| lothal | ahsoka, ryder, Remnant stormtrooper, Lothal farmer, Haulier, lothcat, lothwolf, Astromech, Lothal citizen, airspeeder |
| sorgan | omera, Krill farmer, The Child |
| felucia | bly, Clone trooper, felbird, felripper, grower, Felucian farmer |
| kessel | miner, Wookiee miner, A power droid, Mine guard |
| sullust | foreman, Sullustan worker, Stormtrooper, scout |
| pillio | meeko, pillioshrimp, Stormtrooper, pathfinder |
| vardos | versio, Vardos citizen, Stormtrooper, iden, Kestro citizen, airspeeder |
| fondor | agent, Ugnaught yard worker, Imperial yard officer, Stormtrooper, boss, Yard worker, airspeeder |
| utapau | kenobi, medon, Pau’an keeper, keeper, varactyl, B1 battle droid, Utapaun, airspeeder |
| mygeeto | bacara, Galactic Marine, vaultsgt, Banker, airspeeder |
| saleucami | scout, Clone scout, grower, Saleucami farmer |
| catoneimoidia | deputy, tollman, Neimoidian clerk, B1 battle droid, wolfpack, Neimoidian, airspeeder |
| polismassa | meddroid, surveyor, digger, Polis Massan |
| malastare | starter, Race fan, Dug, foreman |
| jedha | chirrut, Baze Malbus, jyn, K-2SO, Pilgrim, Stormtrooper, Partisan, lookout, bodhi |
| eadu | cassian, jyn, Director Krennic, Death trooper, Imperial engineer, bodhi |
| lahmu | lyra, galen, A treadwell droid, Director Krennic, Death trooper |
| wobani | digger, k2so, melshi, Prisoner, Stormtrooper |
| kafrene | cassian, Trader, Stormtrooper, Tivik, fence, docker |
| dantooine | farmer, bantha, Scout trooper, herder |
| ordmantell | dealer, Worlport local, boss, airspeeder, keeper, Bossk, Bounty hunter, A Rodian spacer |
| corellia | ahsoka, Huyang, The yard administrator, Yard worker, Corellian, airspeeder |
| tython | mando, Grogu, Boba Fett, fennec |
| arvala | kuiil, IG-11, blurrg, Jawa, The Mudhorn |
| trask | bokatan, mando, master, Mon Calamari fisherman, Quarren fisherman, Fisherman |
| corvus | ahsoka, The Mandalorian, Lang, governor, Calodan villager |
| morak | mayfeld, mando, Stormtrooper, Valin Hess |
| plazir | duchess, captain, Bo-Katan Kryze, Reprogrammed droid, Plazir citizen, Plazirian, airspeeder |
| seatos | ahsoka, Huyang |

</details>

## Planet flight, Earth and the Curve

The 50 catalog planet-flight routes share one flight input and landing implementation. On-foot conversation applies to reachable person actors with patrol, settler, wander, and hostile roles. Hostiles refuse, settlers can recognize a visitor, and aircraft and animals continue their own behavior. The Selimo check sampled one generated world and one actual resident.

| Route family | Authored destinations or objectives |
| --- | --- |
| `/fly/:planet` authored presets | tatooine, hoth, endor, yavin, bespin, dagobah, mustafar, coruscant, naboo, kashyyyk, kamino, geonosis, scarif, nevarro, mandalore, lothal, sorgan, gazorpazorp, squanch, birdworld, gearworld, pluto, snakeplanet, nuptia, resort, cronenberg, purge, cybertron, middle-earth, caribbean, albuquerque, scranton, avengers, invincible, c-137, earth, dot-matrix |
| `/fly/:planet` catalog examples from the procedural generator | e:1,0:0:0, e:1,0:0:1, e:1,0:0:2, e:1,0:0:3, e:1,0:0:4, e:1,0:0:5, e:1,0:0:6, e:1,0:1:0, e:1,0:1:1, e:1,0:1:2, e:1,0:2:0, e:1,0:2:1, e:1,0:2:2 |
| `/earth` passport and return home | Canada, Mexico, Costa Rica, The Caribbean, Chile, Iceland, Norway, United Kingdom, Portugal, Spain, France, Italy, Malta, Greece, India, Home |
| `/curve` portal routes and return to the Universe | The Citadel, Gazorpazorp, Planet Squanch, Bird World, Gear World, Pluto, Snake Planet, Nuptia 4, Immortality Field Resort, Cronenberg World, The Purge Planet |

Earth awards passport stamps on arrival. The Curve picker selects portal destinations, with a separate action for the surface within landing range. Neither route authors a personal conversation target. Earth and the Curve now give visible dialogs ownership of flight keyboard input as well as the gamepad. A held steering key must be released after dismissing the Curve picker.
