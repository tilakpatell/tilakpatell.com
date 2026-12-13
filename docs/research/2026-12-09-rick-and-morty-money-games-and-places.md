# Rick and Morty: money, games of chance, haggling and the interiors of its places

2026-12-09, for the docks lanes ([the hand-off](../superpowers/HANDOFF-docks.md), [the design](../superpowers/specs/2026-12-09-docks-stations-and-far-space-design.md)), beside [the Star Wars note](2026-12-09-star-wars-sabacc-money-and-stations.md). The owner asked for each franchise’s money shown by the ship you fly, haggling, a game to bet on, and interiors “unique and based on circumstance”, all of it accurate. The questions: what money Rick and Morty’s space uses, and at what prices; what games of chance it has, and what could stand where sabacc stands; how trade and haggling go on screen; and which hubs, stations and ships could be walked inside.

## What the site should take from it

- **Money**: the site’s wallet already says Schmeckles in Rick and Morty’s space ([the decision](../decisions/2026-12-09-schmeckles-on-the-sites-wallet.md)); Flurbos are the galactic money of a hub like Blips and Chitz, and Blemflarcks the Federation’s, crashed to zero (section 1). **There is no canon exchange rate**: any rate the site uses is its own, and says so.
- **A game of chance**: **Downbeat** (2.2), a dice-and-card game seen on screen whose rules are never given, so the site can write them without breaking canon, labelled as the site’s own; plain poker at Blackjack 9 or the Thirsty Step is the fallback.
- **Haggling**: Pawn Shop Planet (S1E7) is the scene to build on (3.1): a price set by insult, a counter-offer, a sweetener and a walk-away.
- **Interiors**: the Citadel of Ricks first, then Furp Rock, the Federation’s sites, and the bars and markets of 4.3; ships that could be walked (4.4) and ships that could sit at a dock (section 5).
- **Notoriety**: the bounty on Rick and the Federation’s wanted list (3.2) give a reputation canon grounds.
- **Not to be shipped as fact**: what section 7 marks fan-made, promotional or unverified, and the list of things searched for and not found.

---

## How it was gathered

Scope: the TV series S1E1 to S9E10 (S9 aired 24 May to 26 July 2026), plus the official games *Pocket Mortys* and *Virtual Rick-ality*, and a few other official appearances. Research checked 9 December 2026.

Method:
- Every quote was checked against the Rick and Morty Wiki episode transcripts (`https://rickandmorty.fandom.com/wiki/<Episode>/Transcript`), read through the wiki's API.
- Wiki articles were read the same way.
- Colours and materials come from my reading of the wiki's screenshots, which are linked from the cited episode or location page. Each one is marked **(screenshot)**.
- Reddit could not be reached from this environment. One claim depends on Reddit and is marked **UNVERIFIED**.

Canon labels used in every table:

| label | meaning | treat as |
| --- | --- | --- |
| **TV** | said or shown in an episode (transcript line or screenshot) | canon |
| **TV-cable** | shown inside an Interdimensional Cable segment (an in-universe TV show) | canon that it exists; its content is in-universe fiction |
| **Game** | official licensed game: *Pocket Mortys* (Big Pixel / Adult Swim Games), *Virtual Rick-ality* (Owlchemy Labs, 2017) | official, but its own continuity; never contradicts TV, often adds to it |
| **Promo** | official marketing: Adult Swim's Fedconnect site, the McDonald's sauce tie-in, licensed arcade machines | official, but not on screen |
| **Comic** | Oni Press comic series | official licence, separate continuity |
| **Wiki-only** | found in wiki prose with no on-screen line behind it | check before you lean on it |
| **Fan** | fan-invented or real-world parody | not canon |
| **UNVERIFIED** | the source could not be reached | do not ship as fact |

Link shorthand: every link is a full URL. "tr" means the episode transcript and "wiki" means a wiki article.

---

## 0. The short version for designers

| question | answer | source |
| --- | --- | --- |
| Best galactic currency for a space hub | **Flurbos**. In S2E2 an alien assassin pays them for a gun and they buy arcade tickets. *Pocket Mortys* also uses them as its multiplayer currency. | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [Pocket Mortys wiki](https://rickandmorty.fandom.com/wiki/Pocket_Mortys) |
| Best local or backwater currency | **Schmeckles** (S1E5, the Thirsty Step tavern). Also the single-player currency in *Pocket Mortys*. | [S1E5 tr](https://rickandmorty.fandom.com/wiki/Meeseeks_and_Destroy/Transcript), [Schmeckle wiki](https://rickandmorty.fandom.com/wiki/Schmeckle) |
| Government money | **Blemflarcks**, the Galactic Federation's "single centralized galactic currency". Rick crashed them to zero in S3E1. On occupied Earth they were "Fed credits" (S2E10) and wages were paid in pills (S3E1). | [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript), [S2E10 tr](https://rickandmorty.fandom.com/wiki/The_Wedding_Squanchers/Transcript) |
| Canon exchange rates | **None exist on screen.** The only "rate" is the Blemflarck crash ("from being worth one of itself to zero of itself"). Any conversion table is ours and must be labelled as invented. | [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript) |
| A canon stand-in for sabacc | **Downbeat**: a dice-and-card board game. Dice are shaken out of a red cup, each player has three symbol cards, and players press a button and shout "Downbeat!". Its rules are never shown and it is never finished, so we can write rules without breaking canon. Plain **poker** at Blackjack 9 (S8E5) or the Thirsty Step (S1E5) is the safe fallback. | [Downbeat wiki](https://rickandmorty.fandom.com/wiki/Downbeat), [S3E2 tr](https://rickandmorty.fandom.com/wiki/Rickmancing_the_Stone/Transcript) |
| Best "hub" interior to model | **The Citadel of Ricks**: S1E10 and S3E7 for the hub, S5E10 for its launch chute and detachable district, S6E1 and S8E3 for its ruins. The runner-up is **Furp Rock** (S2E2): an asteroid with a parking garage, a handicapped parking rule, a customs ticket window and a plaza sign full of shop names. | sections 4.1 and 4.4 |
| Best canon haggling scene | **Pawn Shop Planet** (S1E7): price set by insult, a counter-offer, "I'll throw in a fart", and a walk-away threat. | [S1E7 tr](https://rickandmorty.fandom.com/wiki/Raising_Gazorpazorp/Transcript) |
| Best canon notoriety hook | **A bounty on Rick** ("The reward on your head is too high", S2E2) and **the Federation's wanted list** (S2E10, where a DNA scan prints his crimes). | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [Federation Prison wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation_Prison) |

---

## 1. MONEY

### 1.1 Every currency found

| currency | who uses it / where | episodes | on-screen evidence (verbatim) | what it buys | label | sources |
| --- | --- | --- | --- | --- | --- | --- |
| **Flurbo** | Galactic, private trade: an assassin's payment and an arcade | S2E2, S7E7 | Krombopulos Michael: "Here you go, three thousand Flurbos!" Rick: "These are Flurbos. Do you understand what two humans can accomplish with three thousand of these?... An entire afternoon at Blips and Chitz!" Ad: "Use your Flurbos to get tickets! Roy 2 just got here!" S7E7 post-credits, Butterfly Man: "Do you know how much I paid? ... million flurbos" (the number is not legible in the transcript). | An antimatter gun (worth 3,000 to the seller). Blips and Chitz tickets. A Kuato Morty at auction. | TV | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [S7E7 tr](https://rickandmorty.fandom.com/wiki/Wet_Kuat_Amortican_Summer/Transcript) |
| Flurbo (game) | *Pocket Mortys* multiplayer | n/a | "flurbos (currency in multiplayer)" from Mr. Meeseeks daily rewards | multiplayer items | Game | [Pocket Mortys wiki](https://rickandmorty.fandom.com/wiki/Pocket_Mortys) |
| **Schmeckle** (transcript spells it "shmeckels") | Giant-world fantasy realm, at the Thirsty Step tavern on the giants' courthouse stairs | S1E5 | Slippery Stair: "I'll take you down there for 25 shmeckels." Rick: "25 shmeckels? I don't know how much I don't know what that is. Is that a lot? Is it a little?" Mr. Booby Buyer: "I'll buy those boobies for 25 shmeckels." Rick, after cards: "I just won a bunch of shmeckels." | A stair ride (25). A boob job (25, per the waitress). Card-game stakes. | TV | [S1E5 tr](https://rickandmorty.fandom.com/wiki/Meeseeks_and_Destroy/Transcript), [Schmeckle wiki](https://rickandmorty.fandom.com/wiki/Schmeckle), [Thirsty Step wiki](https://rickandmorty.fandom.com/wiki/Thirsty_Step) |
| Schmeckle (game) | *Pocket Mortys* single player | n/a | "Schmeckles are the currency used in Pocket Mortys to buy items and are rewarded from winning battles. There always have been and always will be 500 Schmeckles in the world." | Salesman Rick's shop (prices in 1.3). Investments. | Game | [Schmeckle wiki](https://rickandmorty.fandom.com/wiki/Schmeckle), [Salesman Rick wiki](https://rickandmorty.fandom.com/wiki/Salesman_Rick) |
| **Blemflarck** (also "blemflark") | Galactic Federation, its "single centralized galactic currency" | S2E3, S3E1 | S2E3, Blim Blam: "patent and sell the cure for billions of blemflarks." S3E1: "Mr. President, the Blemflarck's value just dropped to nothing." Then "our single centralized galactic currency just went from being worth one of itself to zero of itself." Commander: "Uh, what should I pay them with?" The office then loots clothing: "He who controls the pants controls the galaxy!" | Federation wages and procurement, until the crash | TV | [S2E3 tr](https://rickandmorty.fandom.com/wiki/Auto_Erotic_Assimilation/Transcript), [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript), [Galactic Federation wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation) |
| "blimfarx" | An alien in the customs queue | S1E1 | "give me the blimfarx,' you know? This-this guy he doesn't understand interstellar currency." | unknown | TV. Equating it with blemflarck is a spelling guess. | [S1E1 tr](https://rickandmorty.fandom.com/wiki/Pilot_(Rick_and_Morty)/Transcript) |
| **Fed credits** | Galactic Federation on occupied Earth | S2E10 | Robot: "Your debt is 7,000 Fed credits. Report to the Ministry of Employment and you will be assigned a function." This follows "complimentary" pills. | debt for pills | TV | [S2E10 tr](https://rickandmorty.fandom.com/wiki/The_Wedding_Squanchers/Transcript) |
| **Pills** (wages in kind) | Federation Earth | S3E1 | Summer: "Everyone just gets paid in pills." Beth: "He's pulling down a six-chewable figure income." Conroy: "Who saved room for pill brûlée?" | food and wages | TV | [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript) |
| **Smidgen** | Pawn Shop Planet | S1E7 | "I'm not paying 70 smidgens for a broken defraculator." Later: "let's say 60 smidgens... I'll throw in a fart." | A broken Multi-Phase Quantum Resonator. Morty's sex robot (Gwendolyn) is bought in the same deal, price unstated. | TV | [S1E7 tr](https://rickandmorty.fandom.com/wiki/Raising_Gazorpazorp/Transcript), [Pawn Shop Planet wiki](https://rickandmorty.fandom.com/wiki/Pawn_Shop_Planet) |
| **Glem** | Furp Rock street, written on a beggar's sign | S2E2 | Sign: "WHY LIE? WILL USE GLEMS FOR GLOOBIES!" | "gloobies" (unknown) | TV | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |
| **Brapple** | "The Adventures of Stealy" on Interdimensional Cable | S2E8 | "a bag of Bobbish. That's eight brapples. We got a plumbus. That's six and a half brapples. We got, uh, a-crushed party cups. Fifteen and a half brapples." | stolen goods | TV-cable | [S2E8 tr](https://rickandmorty.fandom.com/wiki/Interdimensional_Cable_2:_Tempting_Fate/Transcript) |
| **Boob Bucks** | Boob World theme park (scrip) | S5E7 | Morty: "Are those Boob Bucks?" Kendra: "Legal tender at every kiosk and ride, huh?" Rick: "if we bring a female, we get in for free." | park kiosks and rides | TV | [S5E7 tr](https://rickandmorty.fandom.com/wiki/Gotron_Jerrysis_Rickvangelion/Transcript) |
| **Blips and Chitz tickets / tokens** | The arcade | S2E2, S6E2 | S2E2: "Use your Flurbos to get tickets!" Another Rick: "that's a Blips and Chitz ticket." S6E2 hostage: "We exchange tokens for digital currency. We don't have a safe." | arcade play; prizes (Rick: "It's got beer, games, prizes, and you can never tell what time it is.") | TV | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [S6E2 tr](https://rickandmorty.fandom.com/wiki/Rick:_A_Mort_Well_Lived/Transcript) |
| **Croutons** (slang for crystals) | Small-time dealers | S7E2 | Chuxly: "Morty's got 10,000 croutons. That's slang for crystals." Rick Jerry: "God doesn't haggle for 10,000 fucking croutons." | a bribe or deal | TV | [S7E2 tr](https://rickandmorty.fandom.com/wiki/The_Jerrick_Trap/Transcript) |
| **Gold** (commodity) | Anywhere | S2E2, S5E2 | S2E2: Fart turns atoms into a lump of gold and Rick "pockets gold". S5E2, Rick: "trade with, like, little pieces of gold bar that we cut off with a knife." | barter | TV | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [S5E2 tr](https://rickandmorty.fandom.com/wiki/Mortyplicity/Transcript) |
| **US dollars and paper bills** | Citadel of Ricks (S3E7), Earth | S3E7, S4E2 | S3E7 stage direction: Cop Morty "takes out a wad of dollar bills" from Big Morty's envelope. S4E2, Rick to an alien father: "$8 billion in your local currency." | bribes; compensation | TV | [S3E7 tr](https://rickandmorty.fandom.com/wiki/The_Ricklantis_Mixup/Transcript), [S4E2 tr](https://rickandmorty.fandom.com/wiki/The_Old_Man_and_the_Seat/Transcript) |
| **Adventure punch cards** | Rick and Morty's private scrip | S7E6 | Morty: "Fully punched cards, each entitling me to an adventure of my choosing." Rick: "I'll accept these cards at 70 cents on the dollar." Morty later: "80 cents on the dollar?" | adventures | TV | [S7E6 tr](https://rickandmorty.fandom.com/wiki/Rickfending_Your_Mort/Transcript) |
| **Muskets** (barter) | The Pope | S7E9 | "I traded a Predator three muskets for it." | a translator device | TV | [S7E9 tr](https://rickandmorty.fandom.com/wiki/Mort:_Ragnarick/Transcript) |
| **A severed head** (entry fee) | Gromflom Prime after the crash, which has "no standard currency" | not on screen | Fedconnect article: gated communities admit you for the "severed head of one of the co-op board's many dangerous enemies" | housing | Promo | [Gromflom Prime wiki](https://rickandmorty.fandom.com/wiki/Gromflom_Prime), [Fedconnect (archived)](https://web.archive.org/web/20191229082233/http://fedconnect.galacticfederation.com/) |

### 1.2 Every on-screen price (TV)

| item | price | seller → buyer | episode | source |
| --- | --- | --- | --- | --- |
| Antimatter handgun | 3,000 Flurbos | Rick → Krombopulos Michael | S2E2 | [tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |
| "An entire afternoon at Blips and Chitz" for two humans | about 3,000 Flurbos (Rick's estimate) | arcade | S2E2 | [tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |
| Ride down the courthouse stairs | 25 shmeckels | Slippery Stair | S1E5 | [tr](https://rickandmorty.fandom.com/wiki/Meeseeks_and_Destroy/Transcript) |
| The waitress's breast implants (what she paid / what Mr. Booby Buyer offers) | 25 shmeckels / 25 shmeckels | n/a | S1E5 | [tr](https://rickandmorty.fandom.com/wiki/Meeseeks_and_Destroy/Transcript) |
| Broken Multi-Phase Quantum Resonator ("defraculator") | asked 70 smidgens; Rick offered 60 plus a fart; settled at 60 | Pawnshop Clerk → Rick | S1E7 | [tr](https://rickandmorty.fandom.com/wiki/Raising_Gazorpazorp/Transcript) |
| Sex robot (Gwendolyn) | not stated on screen | same deal | S1E7 | [tr](https://rickandmorty.fandom.com/wiki/Raising_Gazorpazorp/Transcript) |
| Bag of Bobbish / plumbus / crushed party cups | 8 / 6.5 / 15.5 brapples | Stealy's loot | S2E8 | [tr](https://rickandmorty.fandom.com/wiki/Interdimensional_Cable_2:_Tempting_Fate/Transcript) |
| Pills on Federation Earth | "complimentary", then a 7,000 Fed credit debt | Federation robot → Jerry | S2E10 | [tr](https://rickandmorty.fandom.com/wiki/The_Wedding_Squanchers/Transcript) |
| Kuato Morty | "69" million flurbos (wiki); the transcript drops the number | auction → Butterfly Man | S7E7 | [tr](https://rickandmorty.fandom.com/wiki/Wet_Kuat_Amortican_Summer/Transcript), [episode wiki](https://rickandmorty.fandom.com/wiki/Wet_Kuat_Amortican_Summer) |
| Poker call at Blackjack 9 | "5 million to call" (unit not stated) | casino | S8E5 | [tr](https://rickandmorty.fandom.com/wiki/Cryo_Mort_a_Rickver/Transcript) |
| Compensation for a dead son, plus a clone kit | "$8 billion in your local currency" | Rick → Tony's dad | S4E2 | [tr](https://rickandmorty.fandom.com/wiki/The_Old_Man_and_the_Seat/Transcript) |
| Storing 26 removed years at Re-Build-a-Morty | a fee (Rick refuses: "I ain't payin' to store twenty-six years!") | Citadel store | S5E10 | [tr](https://rickandmorty.fandom.com/wiki/Rickmurai_Jack/Transcript) |
| Boob World admission | free "if we bring a female" | park | S5E7 | [tr](https://rickandmorty.fandom.com/wiki/Gotron_Jerrysis_Rickvangelion/Transcript) |
| Needful Things merchandise | "Free of charge: one never pays here. Not with money." The price is a curse. | Mr. Needful | S1E9 | [tr](https://rickandmorty.fandom.com/wiki/Something_Ricked_This_Way_Comes/Transcript) |
| Curse removal at Curse Purge Plus! | "I use science to uncurse the items for cash" (no amount) | Rick's shop | S1E9 | [tr](https://rickandmorty.fandom.com/wiki/Something_Ricked_This_Way_Comes/Transcript), [wiki](https://rickandmorty.fandom.com/wiki/Curse_Purge_Plus!) |

### 1.3 Pocket Mortys shop prices (Game; Salesman Rick, in SHM = Schmeckles)

All prices are from the [Salesman Rick wiki](https://rickandmorty.fandom.com/wiki/Salesman_Rick).

| item | SHM | item | SHM |
| --- | --- | --- | --- |
| Morty Manipulator Chip | 500 | Halzinger | 650 |
| Serum | 250 | Pure Halzinger | 1,800 |
| Great Serum | 500 | Paralyze Cure | 500 |
| Sensational Serum | 1,200 | Pure Curum | 2,000 |
| Pure Serum | 1,500 | Plutonic Rock | 200 |
| Attack / Defense / Speed Mega Seed | 1,000 each | Pure Plutonic Rock | 800 |
| Level Up Mega Seed | 2,500 | Courier Flap | 1,000 |

Other *Pocket Mortys* money systems are listed below. Sources: [Pocket Mortys wiki](https://rickandmorty.fandom.com/wiki/Pocket_Mortys), [Blips and Chitz Coupon](https://rickandmorty.fandom.com/wiki/Blips_and_Chitz_Coupon_(Pocket_Mortys)), [Blips and Chitz Express](https://rickandmorty.fandom.com/wiki/Blips_and_Chitz_Express_(Pocket_Mortys)), [Morty Games](https://rickandmorty.fandom.com/wiki/Morty_Games).
- **Investments** (Investment Rick) grow Schmeckles over time.
- **Blips and Chitz Coupons** are bought for real money or won in Morty Games. They are spent at the Blips and Chitz Express capsule machine, which is a gacha, and they skip cooldowns.
- **Morty Tokens** are traded for exclusive Mortys.
- **"Juice"** drafts Mortys in Morty Games.
- **Isotope-23** is used in the Fight Pit and **Hunter Permits** in raids.

The Halzinger is also a drink served at the Thirsty Step in S1E5 ("skarlog poppies, flurlow, halzingers, bloogies, juicy time babies"), so the game reused it: [S1E5 tr](https://rickandmorty.fandom.com/wiki/Meeseeks_and_Destroy/Transcript).

### 1.4 Exchange rates

| claim | status | source |
| --- | --- | --- |
| 1 Blemflarck → 0 Blemflarcks after Rick's level-nine edit | **TV**; the only canon "rate" | [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript) |
| Punch cards at 70, then 80, "cents on the dollar" | **TV**, a joke discount | [S7E6 tr](https://rickandmorty.fandom.com/wiki/Rickfending_Your_Mort/Transcript) |
| "A Schmeckle is worth approximately $148 USD" | **UNVERIFIED**. The wiki cites a Reddit AMA comment (`reddit.com/r/IAmA/comments/202owt/.../cfz82c0/`) that could not be reached. Even if real, it is a creator's off-screen remark, not on screen. | [Schmeckle wiki](https://rickandmorty.fandom.com/wiki/Schmeckle) |
| Flurbo ↔ Schmeckle, Flurbo ↔ Blemflarck, and so on | **none exist**. Do not present any rate as canon. | (searched all 91 transcripts) |

Design note: price bands can be built from the anchors in 1.2. For example, 3,000 Flurbos is "a gun" or "an arcade afternoon", and 25 shmeckels is "a short service". Any such scale is an invention and should be labelled that way in code comments or data.

---

## 2. GAMBLING AND GAMES OF CHANCE

### 2.1 Every game of chance found

| game | where | episodes | what is shown (mechanics) | stakes | label | sources |
| --- | --- | --- | --- | --- | --- | --- |
| **Cards at the Thirsty Step** | Tavern on the giants' stairs | S1E5 | Rick plays cards with tavern regulars. "Read 'em and weep, fellas!" Game not named. | shmeckels | TV | [S1E5 tr](https://rickandmorty.fandom.com/wiki/Meeseeks_and_Destroy/Transcript) |
| **Ricks' card game** | Smith living room | S1E10 | Stage direction: "Ricks are playing cards while Mortys watch." | none shown | TV | [S1E10 tr](https://rickandmorty.fandom.com/wiki/Close_Rick-Counters_of_the_Rick_Kind/Transcript) |
| **Jerry poker** | Jerryboree, Furp Rock | S2E2 | Jerrys play cards. "Ante up." Jerry: "Screw it! I have a better gamble for your guys." | not stated | TV | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |
| **Distress-beacon salvage odds** | Deep space | S2E3 | Rick: "nine out of ten times its a ship full of dead aliens and a bunch of free shit!... One out of ten times its a deadly trap, but I'm ready to roll those dice!" (The transcript has "first rule of space travel... always check out distress beacons".) | loot or death | TV | [S2E3 tr](https://rickandmorty.fandom.com/wiki/Auto_Erotic_Assimilation/Transcript) |
| **"Rick, Laser, Scissors"** | Council of Ricks (Riq IV) | S3E1 | A rock-paper-scissors variant to decide who gets the Morty | a hostage | TV | [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript) |
| **Downbeat** | Smith family board game | S3E2, S4E5, S6E1, S9E2. TV show version in S8E9. | "a dice game called 'Downbeat', similar to Yahtzee. Beth presses a button" and shouts "Downbeat!". Rick: "that dice game where you shake dice and yell out, 'Downbeat'?" Wiki: dice from a red cup, three symbol cards per player; "the game's objective or how to win the game is unknown as the family has never finished the game." S4E5: Rick asks how to win; Morty: they never got that far. S6E1: "We can finish now!" S8E9 TV: "Welcome back to 'Downbeat: The Game The Show.' Contestants, you know the rules." | none (family game) | TV | [Downbeat wiki](https://rickandmorty.fandom.com/wiki/Downbeat), [S3E2 tr](https://rickandmorty.fandom.com/wiki/Rickmancing_the_Stone/Transcript), [S4E5 tr](https://rickandmorty.fandom.com/wiki/Rattlestar_Ricklactica/Transcript), [S6E1 tr](https://rickandmorty.fandom.com/wiki/Solaricks/Transcript), [S8E9 tr](https://rickandmorty.fandom.com/wiki/Morty_Daddy/Transcript), [S9E2 wiki](https://rickandmorty.fandom.com/wiki/Ricks_Days,_Seven_Nights) |
| **Casino dice and poker, Blackjack 9** | "casino planet": "casino businesses and buildings with bright neon lights and casino symbol signs" | S8E5 | Dice table. Jimmy: "blow some working-class luck on these dice." Dealer: "All the money goes to the 11-year-old and his best friend." Poker: "5 million to call... Three of a kind to the lizard man. And a full house for the monkey!" Dealer: "It's days like these that remind me why I got into this." | millions (unit unstated); stolen cash | TV | [S8E5 tr](https://rickandmorty.fandom.com/wiki/Cryo_Mort_a_Rickver/Transcript), [Blackjack 9 wiki](https://rickandmorty.fandom.com/wiki/Blackjack_9) |
| **Slot and pinball machines** | The Creepy Morty, Mortytown, Citadel | S3E7 | A game corner with pinball tables and magenta-lit machines (screenshot "s3e7 slots") | not shown | TV (screenshot) | [S3E7 wiki gallery](https://rickandmorty.fandom.com/wiki/The_Ricklantis_Mixup), [The Creepy Morty wiki](https://rickandmorty.fandom.com/wiki/The_Creepy_Morty) |
| **Arcade VR: *Roy: A Life Well Lived*** | Blips and Chitz | S2E2, S6E2 | You live a whole life. Morty reaches age 55, then Rick takes his turn. *Roy 2: Dave* is advertised. | Flurbos → tickets | TV | [Roy wiki](https://rickandmorty.fandom.com/wiki/Roy:_A_Life_Well_Lived), [Roy 2: Dave wiki](https://rickandmorty.fandom.com/wiki/Roy_2:_Dave) |
| **Planet singing contest** | Cromulons | S2E5 | "Show me what you got." A losing planet is destroyed. | the planet | TV | [Cromulons wiki](https://rickandmorty.fandom.com/wiki/Cromulons) |
| **Auction** | Kwyatt's "Taken house" | S7E7 | "We're gonna put him on the highest bidder!" | Flurbos | TV | [S7E7 tr](https://rickandmorty.fandom.com/wiki/Wet_Kuat_Amortican_Summer/Transcript) |
| ***Troy: A Life Lived*** | Rick's garage (a cheap home bootleg of Roy from the Chucina planet) | *Virtual Rick-ality* | A cardboard life-sim minigame | none | Game | [Troy wiki](https://rickandmorty.fandom.com/wiki/Troy:_A_Life_Lived) |
| **Blips and Chitz Express** capsule machine | Throughout the game | *Pocket Mortys* | Gacha: a coupon buys a random Morty and items | coupons (real money) | Game | [wiki](https://rickandmorty.fandom.com/wiki/Blips_and_Chitz_Express_(Pocket_Mortys)) |
| ***Rick and Morty Blips and Chitz*** coin pusher | Real arcades (LAI Games, 2022) | real world | A marble and disc redemption pusher machine | real tokens | Promo / licensed | [wiki](https://rickandmorty.fandom.com/wiki/Rick_and_Morty_Blips_and_Chitz), [LAI Games](https://www.laigames.com/games/rick-and-morty-blips-and-chitz) |

### 2.2 What could stand in for sabacc

Reference: Kessel Sabacc uses two 22-card decks (Sand and Blood), two six-sided dice, chips, and three one-use shift tokens per player. The aim is to be the last player holding chips. Source: [Wookieepedia: Kessel Sabacc](https://starwars.fandom.com/wiki/Kessel_Sabacc).

| option | canon basis | fit for a sabacc-style table | risk |
| --- | --- | --- | --- |
| **Downbeat** (recommended) | TV across five seasons, plus a TV game show in S8E9. Dice from a red cup, three symbol cards per player, a button, the shout "Downbeat!" | Dice plus a small hand of cards plus a timed "call" button is already close to sabacc's dice plus hand plus shift moment. Canon says the rules are unknown and no game has been finished, so any rules we write sit in the gap. The S8E9 host's line "you know the rules" makes a gambling-hall version plausible. | The rules are ours, not canon; label them so. The card symbols are never read on screen. |
| **Poker** (Blackjack 9 or Thirsty Step) | TV S1E5 and S8E5: a dealer, "5 million to call", three of a kind versus a full house | Plain poker with a dealer NPC. Blackjack 9 gives the venue: a neon casino planet, and a dealer who pays out to an 11-year-old and a monkey. | Generic, with no Rick and Morty flavour in the rules. |
| **Rick, Laser, Scissors** | TV S3E1 | A quick tie-breaker or side bet, not a table game | Its rules are only the name. |
| **Roy-style VR cabinet** (Blips and Chitz) | TV S2E2, S6E2; Game: Troy | A "life score" arcade bet in place of cards | Not a card game. |
| **Salvage gamble** | TV S2E3, Rick's "nine out of ten" beacon odds | A push-your-luck event: dock at a derelict, 90% loot and 10% trap | Not a table game. |

Do not call it sabacc in a Rick and Morty space. That name belongs to Star Wars.

---

## 3. HAGGLING, TRADING, VENDORS, REPUTATION

### 3.1 Scenes

| scene | where / who | episode | what happens (verbatim where quoted) | mechanic it suggests | sources |
| --- | --- | --- | --- | --- | --- |
| **Pawn shop haggle** | Pawn Shop Planet. Pawnshop Clerk, an alien who eats sulfur. | S1E7 | "I'm not paying 70 smidgens for a broken defraculator." "That is Multi-Phase Quantum Resonator." "Well, does it defraculate?" "Fuck no." "Then... it's a broken Defraculator." Clerk: "Your planet just got cellphones, and the coverage still sucks!" Rick: "your species eat sulfur. So, let's say 60 smidgens... I'll throw in a fart." Rick: "there's always another pawn shop." | Haggling by insult and by arguing about what the item is; a counter-offer with a junk sweetener; the walk-away threat; a bundled second item | [tr](https://rickandmorty.fandom.com/wiki/Raising_Gazorpazorp/Transcript), [Pawn Shop Planet wiki](https://rickandmorty.fandom.com/wiki/Pawn_Shop_Planet) |
| **Arms deal in a parking garage** | Shady Garage on the Windshield Washing Planet, "a few light minutes" from Earth. Krombopulos Michael (Gromflomite assassin). | S2E2 | Paid on the spot ("three thousand Flurbos! D'you have the weapon?"). He hands Morty a business card: "if you ever need anybody murdered... I'm very discrete." Later Rick: "You killed my best customer." | Repeat-customer NPCs; business cards as contact unlocks; meetings in a garage | [tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [Shady Garage wiki](https://rickandmorty.fandom.com/wiki/Shady_Garage), [Windshield Washing Planet wiki](https://rickandmorty.fandom.com/wiki/Windshield_Washing_Planet) |
| **Mechanic betrays you for a bounty** | Cogspot repair shop, Gear World. Gearhead. | S2E2 | "I'm sorry, Rick. The reward on your head is too high. And like you always say, you gotta look out for Number One." | Notoriety above a threshold makes friendly vendors turn you in; repair shops as risky stops | [tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [Cogspot wiki](https://rickandmorty.fandom.com/wiki/Cogspot) |
| **Hot goods** | Fart: "Any species that gets a hold of this thing..."; "every cop in the system is lookin' for us!" | S2E2 | Carrying valuable cargo draws police | A cargo heat level | [tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |
| **Looting a derelict, framing another species** | S.S. Independence | S2E3 | "This will make the cops write it up as a looting by the Korblocks." "Those facehuggers are worth more than this ship." | Salvage value above ship value; spoofing your faction tag | [tr](https://rickandmorty.fandom.com/wiki/Auto_Erotic_Assimilation/Transcript) |
| **Cursed free shop versus a decursing rival** | Needful Things (Mr. Needful, the Devil) versus Rick's Curse Purge Plus!, across the street | S1E9 | "Free of charge: one never pays here. Not with money." "A price for everything." Rick's ad: "I use science to uncurse the items for cash, and you get to keep the powers!" | Free items with hidden debuffs, and a paid cleanse service | [tr](https://rickandmorty.fandom.com/wiki/Something_Ricked_This_Way_Comes/Transcript), [Needful Things wiki](https://rickandmorty.fandom.com/wiki/Needful_Things) |
| **Street vendors** | Citadel concourse. Salesman Ricks. | S1E10 | "Turn your boring old Morty into a hot fashion statement, with some Morty dazzlers!"; a Morty doll ("Show me the Morty!"); "Is your Morty insured?" Rick C-137: "Back off!" | Pushy hawkers; cosmetic and insurance sales | [tr](https://rickandmorty.fandom.com/wiki/Close_Rick-Counters_of_the_Rick_Kind/Transcript) |
| **Citadel economy** | Simple Rick's Wafer Cookie factory, Mortytown, the train | S3E7 | "Ricks work for a fraction of their boss's salary." A supervisor's "gold-Rickers". Juggling Rick offers a "compensation package". The Locos cook "bootleg portal fluid". Big Morty's envelope of "dollar bills" means "cops on his payroll". Campaign Manager Morty "pays for coffee" at Cafe Sanchez. Donation canvassers raise money for the "Citadel of Ricks redevelopment fund". | Wage tiers by caste; bribes that lower police heat; contraband portal fluid | [tr](https://rickandmorty.fandom.com/wiki/The_Ricklantis_Mixup/Transcript) |
| **Body-mod shop with a storage fee** | Re-Build-a-Morty, Citadel | S5E10 | "sign here for storage or disposal of the twenty-six years we removed." Rick: "I ain't payin' to store twenty-six years!" | Upsells at checkout | [tr](https://rickandmorty.fandom.com/wiki/Rickmurai_Jack/Transcript) |
| **Morty market** | Citadel | S5E10 | "the Citadel became its own Morty market", with a Morty cloning factory | dark trade | [tr](https://rickandmorty.fandom.com/wiki/Rickmurai_Jack/Transcript) |
| **Gift shop** | Citadel of Ricks gift shop (a Story Train toy, which the wiki says was made by Citadel Toyz LLC) | S4E6 | "The citadel of Ricks gift shop." | Souvenir vendor | [S4E6 tr](https://rickandmorty.fandom.com/wiki/Never_Ricking_Morty/Transcript), [Story Train wiki](https://rickandmorty.fandom.com/wiki/Story_Train) |
| **Slaver and buyer** | Citadel wreckage; Trafficker Rick; Big Rick (cloned mascot of "Big Rick's Gumbo Hutch") | S8E3 | "It's the jackpot, boys! Time to round up some stock!" "Where's my money?" | Bounty and slaver NPCs | [tr](https://rickandmorty.fandom.com/wiki/The_Rick,_The_Mort_%26_The_Ugly/Transcript), [Boss Hog Rick wiki](https://rickandmorty.fandom.com/wiki/Boss_Hog_Rick) |
| **Salvage store** | Morty asteroid. Arcade Morty; "We're Closed Morty". | S8E3 | "Widgets, gidgets, fertilizer. Hey, hey, Doc, did we, uh, salvage any more of those processors?" "We're closed." | A junk trader who buys processors; a shop that is always closed | [tr](https://rickandmorty.fandom.com/wiki/The_Rick,_The_Mort_%26_The_Ugly/Transcript), [Arcade Morty wiki](https://rickandmorty.fandom.com/wiki/Arcade_Morty) |
| **Insect-supremacist arms dealer** | A "filth-encrusted apartment" | S8E2 | "No mammals allowed!"; then "You're clearly a good one." Information is extracted by threat. | Species-gated vendors; intimidation in place of payment | [tr](https://rickandmorty.fandom.com/wiki/Valkyrick/Transcript) |
| **Estate sale** | Shopping Rick | S9E10 | "Getcha post-its out, first come, first serve. If you see a post-it, the item has already been claimed." | Claim-by-tag looting; a race against other shoppers | [tr](https://rickandmorty.fandom.com/wiki/Field_of_Dreams/Transcript) |
| **Convention badges** | Heist-Con | S4E3 | Receptionist: "If you want professional badges, you need to put a crew together." Morty: "Can't you just buy a guest badge?" The wiki says a crew of "more than two" is needed; the transcript gives no number. | Access tiers by party size | [tr](https://rickandmorty.fandom.com/wiki/One_Crew_Over_the_Crewcoo%27s_Morty/Transcript), [Heist-Con wiki](https://rickandmorty.fandom.com/wiki/Heist-Con) |
| **Free gift before a purge** | General store, Purge Planet | S2E9 | Rick: "what do I owe you for the wiper fluid?" Old Guy: "It's on the house. Oh, and... why don't you have some candy bars, as well?" | Vendors who are too friendly as a warning sign | [tr](https://rickandmorty.fandom.com/wiki/Look_Who%27s_Purging_Now/Transcript) |
| **Rick as arms supplier** | Immortality Field Resort | S3E5 | "My kingdom was usurped by force with weapons and technology supplied by your father-in-law!" Guests "pay top dollar". | Past deals come back as faction grudges | [tr](https://rickandmorty.fandom.com/wiki/The_Whirly_Dirly_Conspiracy/Transcript) |
| **Con artists** | Zigerions | S1E4 | The wiki calls them "the galaxy's most ambitious and least successful con artists", after Rick's concentrated dark matter recipe | Scam NPCs; fake-station trap | [Zigerions wiki](https://rickandmorty.fandom.com/wiki/Zigerions) |
| **Turning yourself in** | Plim Plom Tavern | S2E10 | Rick leaves money ("places some cents on the table", stage direction) and walks out to surrender | Clearing a wanted level | [tr](https://rickandmorty.fandom.com/wiki/The_Wedding_Squanchers/Transcript), [Plim Plom wiki](https://rickandmorty.fandom.com/wiki/Plim_Plom_Tavern) |

### 3.2 Reputation and notoriety with a canon basis

| mechanic | canon basis | source |
| --- | --- | --- |
| Wanted level or bounty | "The reward on your head is too high" (S2E2). In S2E10 the Federation scans Rick's DNA and reveals "a long list of crimes". | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [Prison wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation_Prison) |
| Access levels | "level-nine access without a password" (S3E1) | [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript) |
| Loyal customer | "my best customer" (S2E2) | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |
| Bribed police | Big Morty's payroll (S3E7) | [S3E7 tr](https://rickandmorty.fandom.com/wiki/The_Ricklantis_Mixup/Transcript) |
| Species gates | "No mammals allowed!" (S8E2); free parking for anyone with fewer than eight limbs at Furp Rock (S2E2) | [S8E2 tr](https://rickandmorty.fandom.com/wiki/Valkyrick/Transcript), [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |
| Fake faction tag | spray-painting a Korblock symbol (S2E3) | [S2E3 tr](https://rickandmorty.fandom.com/wiki/Auto_Erotic_Assimilation/Transcript) |
| Grudges from past deals | the Immortality Field Resort natives (S3E5) | [S3E5 tr](https://rickandmorty.fandom.com/wiki/The_Whirly_Dirly_Conspiracy/Transcript) |

---

## 4. INTERIORS: STATIONS, DOCKS, HUBS

Colours marked **(screenshot)** are my reading of wiki gallery images on the linked page, not a line of dialogue.

### 4.1 Citadel of Ricks (the flagship hub)

| era | episodes | areas seen (transcript scene headings are quoted) | who is there | ships and docking | colours / materials | what makes it unique | sources |
| --- | --- | --- | --- | --- | --- | --- | --- |
| First Citadel | S1E10 | "Int Citadel of Ricks... enter through a portal"; the concourse with Salesman Rick stalls; "Hallway leading to the Council"; the Council chamber; "Morty prison"; "Mortys are being loaded into spaceships to be delivered to their respective dimensions" | Ricks, Mortys, Rick guards | **Morty-Carriers**: white, three-winged, a bridge like Star Wars' Lambda shuttle, carrying "a few dozen Mortys" (wiki page flagged as conjecture) | Exterior: a gold/cream hull, a central glass dome with smaller domed districts on arms, cyan crystal-like spikes underneath, in an orange-brown nebula (screenshot) | Built for and by Ricks; you arrive by portal, not ship; vendors sell Morty accessories | [S1E10 tr](https://rickandmorty.fandom.com/wiki/Close_Rick-Counters_of_the_Rick_Kind/Transcript), [The Citadel wiki](https://rickandmorty.fandom.com/wiki/The_Citadel), [minor vehicles wiki](https://rickandmorty.fandom.com/wiki/List_of_minor_vehicles) |
| Federation attack | S3E1 | "Citadel communications center"; "room of Council of Ricks"; a teleport room with a green portal-fluid column (screenshot). Rick teleports the whole Citadel onto the Federation prison. | Ricks, Gromflomite troops | n/a | green portal fluid (screenshot) | The station can portal as one piece | [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript), [Prison wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation_Prison) |
| Rebuilt city | S3E7 | Morty Mart; Morty Academy (classroom); the police academy shooting range (Cop Rick shoots "synthetic Gromflomites"); Cafe Sanchez; Hard Rick Cafe; the train; Simple Rick's Wafer Cookie factory (assembly line, "Flavor Core"); Mortytown and the Mortytown Locos hideout; The Creepy Morty; Wishing Portal building; Megafruit Farm; newsroom; presidential debate hall; interrogation room; **"Airlock Chamber"** (bodies are "chucked out of the airlock" into space) | Ricks and Mortys only, in castes: workers, cops, the rich, gangs | Cabs; Rich Rick's orange flying sports car; an elevated train (screenshot) | Streets of cyan glass and gold art-deco towers under an orange sky; a dark brown Mortytown alley with a burning barrel; white robot arms on the wafer line; a gold and cyan debate stage; Hard Rick Cafe's green awning and round yellow sign; The Creepy Morty's game corner with pinball machines and magenta lights (screenshot) | A full city: class divides by district, an airlock that opens to space, a train, neon | [S3E7 tr](https://rickandmorty.fandom.com/wiki/The_Ricklantis_Mixup/Transcript), [S3E7 wiki gallery](https://rickandmorty.fandom.com/wiki/The_Ricklantis_Mixup), [Mortytown wiki](https://rickandmorty.fandom.com/wiki/Mortytown), [Cafe Sanchez wiki](https://rickandmorty.fandom.com/wiki/Cafe_Sanchez), [Wishing Portal wiki](https://rickandmorty.fandom.com/wiki/The_Wishing_Portal), [Morty Academy wiki](https://rickandmorty.fandom.com/wiki/Morty_Academy) |
| Evil Morty's Citadel | S5E10 | "Citadel Street"; "Citadel, Plaza and Tramway"; "Citadel Dimensional Drive Chamber"; Re-Build-a-Morty store; Morty cloning factory | Ricks, Mortys | **Launch chute**: "The robotic arm holding the ship upright loads it into the exit chute. A pneumatic arm engages and shoots the spaceship out the bottom of the Citadel." **Mortyburg**: a "DISENGAGE" button; "The circular section of the Citadel separates from the main body, and thrusters engage." | a bright, greener plaza (screenshot) | A personal-ship launch tube in the floor; a whole district detaches as a ship | [S5E10 tr](https://rickandmorty.fandom.com/wiki/Rickmurai_Jack/Transcript), [Mortyburg wiki](https://rickandmorty.fandom.com/wiki/Mortyburg) |
| Ruins | S6E1 | "Evil Morty's launch chamber... ruined, with piping and broken glass lining the platforms leading up to the launch track"; "a group of scavengers looking for loot" | Scavengers (hostile) | Space Beth's ship flies in; the crew walks in wearing spacesuits | broken glass and pipes | A wreck dive with hostile scavengers | [S6E1 tr](https://rickandmorty.fandom.com/wiki/Solaricks/Transcript) |
| Second rebuild | S8E3 | Wreckage collection; "the center of this new Citadel"; a Morty town on a nearby asteroid (Arcade Morty's salvage store) | Homesteader Rick, Trafficker Rick, Big Rick, Skinhead Rick, clone Mortys | Trafficker ships (not described) | n/a | "A new Citadel? You Ricks don't have many original ideas, do you?" | [S8E3 tr](https://rickandmorty.fandom.com/wiki/The_Rick,_The_Mort_%26_The_Ugly/Transcript), [Homesteader Rick wiki](https://rickandmorty.fandom.com/wiki/Homesteader_Rick) |

### 4.2 Galactic Federation sites

| place | episodes | areas | who | ships | colours / materials | unique | sources |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Galactic Federation Prison** | S2E10, S3E1 | Intake with a DNA scan; inmates strapped to stacked cube-shaped cells; the Series 9000 Brainalyzer interrogation room; the data core needing "level-nine access" | Gromflomites, inmates of many species | Federation ships | S3E1: an orbital saucer with a ring and a central spire, red and grey, over a red planet (screenshot). S2E10 exterior differs; see section 6. | Holds "its most sensitive and classified data". Rick: "You cheap insect fucks didn't think I was worth your best" (about the Series 9000). | [Prison wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation_Prison), [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript) |
| **Federation HQ** | S3E1 | The President's office: "Mr. President, the Blemflarck's value just dropped to nothing", then office looting | Gromflomites | n/a | dark teal building with red round windows and green inverted-triangle emblems under a red sky (screenshot) | Where the economy dies on screen | [Galactic Federation wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation), [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript) |
| **Federation outpost** | S2E2 | A fortress on a platform | Gromflomite troops | fighters | dark grey with green triangle emblems and turrets (screenshot) | n/a | [Outpost wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation_Outpost) |
| **Interdimensional Customs** | S1E1 | Airport-like hall: queues, scanners, a "new machine which can detect stuff up someone's butt", and a fixed blue portal gate where you type coordinates | Gromflomite guards (Glenn), travellers of many species | none (portal travel) | blue portal (screenshot) | Smuggling check; a random extra screening | [Customs wiki](https://rickandmorty.fandom.com/wiki/Interdimensional_Customs), [S1E1 tr](https://rickandmorty.fandom.com/wiki/Pilot_(Rick_and_Morty)/Transcript) |
| **Federation Earth** | S2E10, S3E1 | Homes with pill meals; the "Ministry of Employment" | Gromflomites, robots, humans | n/a | n/a | Wages paid in pills; robot debt collection | [S2E10 tr](https://rickandmorty.fandom.com/wiki/The_Wedding_Squanchers/Transcript), [S3E1 tr](https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript) |
| **Gromflom Prime** | S8E2 | Federation lab, hive (the S8E2 transcript says "Gromflomite Prime") | Gromflomites | the Queen's ship with escape ships | n/a | After the crash: "no standard currency" (Promo) | [Gromflom Prime wiki](https://rickandmorty.fandom.com/wiki/Gromflom_Prime), [S8E2 tr](https://rickandmorty.fandom.com/wiki/Valkyrick/Transcript) |

### 4.3 Commercial hubs, bars and markets

| place | episodes | areas | who | ships / parking | colours / materials | unique | sources |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Blips and Chitz** (arcade) | S2E2, S6E2 | One atrium of arcade cabinets; *Roy* VR pods | many species | location unknown, "in space rather than on a planet" (wiki) | a glass ceiling showing space; an orange ringed-planet neon sign on a central column; yellow chevron arches; tiers of screens (screenshot). Rick: "It's got beer, games, prizes, and you can never tell what time it is." Ad (S2E2 post-credits): "We got, uh... one game! We got a whole bunch of games here! Uh, we got chabos and flobos and you can shoot things!" | No safe ("We exchange tokens for digital currency") | [wiki](https://rickandmorty.fandom.com/wiki/Blips_and_Chitz), [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [S6E2 tr](https://rickandmorty.fandom.com/wiki/Rick:_A_Mort_Well_Lived/Transcript) |
| **Furp Rock** and **Furp Rock Plaza** | S2E2, S6E3 | "Cross-temporal asteroid, customs" with a ticket window run by a Garblovian. Plaza with Dumpy Stumps, Worm Zone, Gump's Shrim, Ma Moo in Style, Space Gal, Clz'k Hut. The **Jerryboree** daycare: intake form, claim ticket ("That number's your dad"), a Jerry room, a ball-pit "exit". | Garblovians (speak nonsense, sometimes explode into blue goo), many species, Jerrys from every dimension | "An asteroid-like mass materializes"; "You can park in a handicapped spot, Morty. Anything with less than eight limbs is considered disabled here." | Pastel daycare inside (screenshot) | An "unregistered cross-temporal asteroid" at coordinates 3924917. Leaving on someone else's ship takes you to their dimension. | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [Furp Rock wiki](https://rickandmorty.fandom.com/wiki/Furp_Rock), [Plaza wiki](https://rickandmorty.fandom.com/wiki/Furp_Rock_Plaza), [Jerryboree wiki](https://rickandmorty.fandom.com/wiki/Jerryboree), [Garblovians wiki](https://rickandmorty.fandom.com/wiki/Garblovians) |
| **Shady Garage** (Windshield Washing Planet) | S2E2 | "Parking garage"; Morty "parks the ship clumsily, damaging nearby vehicles" | Krombopulos Michael | car parking | n/a | The deal spot | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript), [wiki](https://rickandmorty.fandom.com/wiki/Shady_Garage) |
| **Gear World / Cogspot** | S2E2 | An auto repair shop in gear-built cities | Gear People (Gearhead) | repair bay for the cruiser | gears everywhere (screenshot) | A repair shop where you can be betrayed | [Gear World wiki](https://rickandmorty.fandom.com/wiki/Gear_World), [Cogspot wiki](https://rickandmorty.fandom.com/wiki/Cogspot) |
| **Pawn Shop Planet** | S1E7 | One shop on "a very tiny planet" | Pawnshop Clerk | parked outside (screenshot) | n/a | A whole planet is one shop | [wiki](https://rickandmorty.fandom.com/wiki/Pawn_Shop_Planet) |
| **Thirsty Step** | S1E5 | A tavern with a card table | giant-world fantasy folk; stair goblins | none | n/a | Schmeckles; menu "skarlog poppies, flurlow, halzingers, bloogies, juicy time babies" | [wiki](https://rickandmorty.fandom.com/wiki/Thirsty_Step), [S1E5 tr](https://rickandmorty.fandom.com/wiki/Meeseeks_and_Destroy/Transcript) |
| **Plim Plom Tavern** | S2E10 | A quiet bar on "flat untamed terrain" | Floovian bartender | the cruiser parked outside | domed adobe building (screenshot) | The place to surrender | [wiki](https://rickandmorty.fandom.com/wiki/Plim_Plom_Tavern) |
| **Blackjack 9** | S8E5 | casino floor with dice and poker | many species, a lizard man, a monkey | race vehicles; the cryo-ship | "bright neon lights and casino symbol signs" | A whole planet of casinos | [wiki](https://rickandmorty.fandom.com/wiki/Blackjack_9), [S8E5 tr](https://rickandmorty.fandom.com/wiki/Cryo_Mort_a_Rickver/Transcript) |
| **Planet Mart** | S9E9 | "This store planet has an artificial sky." "The whole planet is a mall." | shoppers | n/a | n/a | A planet-sized mall | [S9E9 tr](https://rickandmorty.fandom.com/wiki/Salute_Your_Morts/Transcript), [wiki](https://rickandmorty.fandom.com/wiki/Planet_Mart) |
| **Heist-Con** | S4E3 | Convention hall; you enter by cutting the glass | heisters; "at least 3329 attendees" (wiki) | n/a | n/a | Badge tiers | [wiki](https://rickandmorty.fandom.com/wiki/Heist-Con) |
| **Immortality Field Resort** | S3E5 | A luxury resort | Resort Aliens; enslaved Brosephamons | n/a | n/a | No death inside the field | [wiki](https://rickandmorty.fandom.com/wiki/Immortality_Field_Resort) |
| **Purge Planet** | S2E9 | A 1700s-style town and general store | Magdalians | the cruiser lands after running out of windshield-wiper fluid: "guess I'm out of fluid" ([tr](https://rickandmorty.fandom.com/wiki/Look_Who%27s_Purging_Now/Transcript)) | n/a | An annual purge night | [wiki](https://rickandmorty.fandom.com/wiki/Purge_Planet) |
| **Planet Squanch** | S2E10 | Cat-tree houses | Squanchy's species | n/a | red grass (wiki) | n/a | [wiki](https://rickandmorty.fandom.com/wiki/Planet_Squanch) |

### 4.4 Ships as interiors

| ship | episodes | rooms | colours / materials | unique | sources |
| --- | --- | --- | --- | --- | --- |
| **Zigerion ship** | S1E4 | Control room; simulations inside | dark green dumbbell shape near an orange gas giant (screenshot) | A fake Earth simulation | [episode wiki](https://rickandmorty.fandom.com/wiki/M._Night_Shaym-Aliens!), [Zigerions wiki](https://rickandmorty.fandom.com/wiki/Zigerions) |
| **Vindicators command ship** | S3E4 | Briefing room with a round holo table; bedrooms; Noob-Noob is the janitor | n/a | n/a | [Vindicators wiki](https://rickandmorty.fandom.com/wiki/The_Vindicators), [Noob-Noob wiki](https://rickandmorty.fandom.com/wiki/Noob-Noob) |
| **Story Train** | S4E6 | Themed cars, including a cantina-style bar car; the Tickets Please Guy | gold engine, red cars (screenshot) | "Some of the events... may be non-canon" (wiki) | [Story Train wiki](https://rickandmorty.fandom.com/wiki/Story_Train), [Tickets Please Guy wiki](https://rickandmorty.fandom.com/wiki/Tickets_Please_Guy) |
| **S.S. Independence** | S2E3 | A derelict answering a distress beacon | long dark grey hull with ring engines (screenshot) | The loot-or-trap gamble | [wiki](https://rickandmorty.fandom.com/wiki/S.S._Independence) |
| **Smith garage** (home base) | all seasons; *Virtual Rick-ality* | Workbench; the Game adds a portal wall. The TV wiki lists many sublevels. | grey concrete (screenshot) | Where you dock the cruiser at home | [Garage wiki](https://rickandmorty.fandom.com/wiki/Garage), [VR wiki](https://rickandmorty.fandom.com/wiki/Rick_and_Morty:_Virtual_Rick-ality) |

---

## 5. SHIPS THAT COULD SIT IN A DOCK

| ship | owner | episodes | look | size class (my estimate) | dock notes | label | sources |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Space Cruiser** | Rick | S1 to S9 (new model in S6E1, destroyed in S6E4) | Grey saucer-car with a glass bubble canopy (screenshot). Pilot version had a sail ("never seen again"). Rebuilt "with the help of garbage". | 2 to 4 seats | Features on the wiki list include "Auto Park", "Invisibility Stealth", "Laser minigun", "Two windshield wipers", "Can whitelist certain species", "Ejector". Microverse battery plus concentrated dark matter engine. AI voice modelled on Diane. "Keep Summer safe." | TV | [Space Cruiser wiki](https://rickandmorty.fandom.com/wiki/Space_Cruiser), [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |
| **Space Beth's ship** | Space Beth | S4E10 to S9E5; destroyed in S8E2, rebuilt in S8E6 | "bears a resemblance to Rick's Space Cruiser" (wiki); dark fighter with red wings and claw landing legs (screenshot) | 1 to 3 | flown into the Citadel ruins in S6E1 | TV | [wiki](https://rickandmorty.fandom.com/wiki/Space_Beth%27s_spaceship) |
| **Gromflomite fighters** | Galactic Federation | S2E2, S2E10, S3E1 | dark olive insectoid fighters with mandible prongs, red lights and green engine glow (screenshot) | fighter | patrols, customs | TV | [Galactic Federation wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation), [Gromflomites wiki](https://rickandmorty.fandom.com/wiki/Gromflomites) |
| **Federation capital ship** | Galactic Federation | S2E2 | bulbous green dome with red round lights and side turbine pods; fly-shaped drones (screenshot) | capital | too big to dock; looms over a hub | TV | [Galactic Federation wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation) |
| **NX-5 Planet Remover** | New Galactic Federation | S4E10 | dark red and black organic hull with hex-lattice spheres and cyan lights (screenshot); "giant laser cannons that can destroy planets" | capital | a set piece, not a dock ship | TV | [wiki](https://rickandmorty.fandom.com/wiki/NX-5_Planet_Remover) |
| **Morty-Carrier** | Council of Ricks | S1E10 | white, three wings, a Lambda-style bridge; holds "a few dozen Mortys" | transport | loading bay scene at the Citadel | TV (name unofficial) | [minor vehicles wiki](https://rickandmorty.fandom.com/wiki/List_of_minor_vehicles) |
| **Evil Morty's personal ship** | President Morty | S5E10 | a small one-person ship held upright by a robot arm | 1 seat | loaded into the "exit chute" | TV | [S5E10 tr](https://rickandmorty.fandom.com/wiki/Rickmurai_Jack/Transcript) |
| **Mortyburg** | the Citadel | S5E10 | a circular domed district with thrusters | station section | detaches with "DISENGAGE" | TV | [Mortyburg wiki](https://rickandmorty.fandom.com/wiki/Mortyburg) |
| **Beta-Seven fighter / shuttle / cargo ship / Diamond** | Beta-Seven hive mind | S2E3 post-credits | Fighter: black diamond with green circles and a wrap-around green window. Shuttle carries 6 and its walls drop like castle gates. Cargo ship carries shuttles. Diamond: two black pyramids over a green trench. | fighter to capital | good alien-faction docking set | TV (names unofficial) | [minor vehicles wiki](https://rickandmorty.fandom.com/wiki/List_of_minor_vehicles) |
| **S.S. Independence** | Unity's planet | S2E3 | long dark grey hull with ring engines (screenshot) | cruiser | derelict | TV | [wiki](https://rickandmorty.fandom.com/wiki/S.S._Independence) |
| **Zigerion ship** | Zigerions | S1E4 | dark green dumbbell (screenshot) | large | scam ship | TV | [Zigerions wiki](https://rickandmorty.fandom.com/wiki/Zigerions) |
| **Story Train** | Story Lord | S4E6 | gold engine with red cars on a lightning track (screenshot) | large | toy versions sold at the Citadel gift shop | TV | [wiki](https://rickandmorty.fandom.com/wiki/Story_Train) |
| **Vindicators ship** | The Vindicators | S3E4 | n/a | large | n/a | TV | [wiki](https://rickandmorty.fandom.com/wiki/The_Vindicators) |
| **Glyph Jumper / Glyph Jumper Extreme** | Lithium-P | S7E8 | shot down, then rebuilt by the Googas | small | n/a | TV | [wiki](https://rickandmorty.fandom.com/wiki/Glyph_Jumper_Extreme) |
| **Mitsubishi Space Lander** | Space Mitsubishi | S6E8 | Jerry drives one with his family as "bridge crew" | medium | a branded commercial ship | TV | [wiki](https://rickandmorty.fandom.com/wiki/Space_Mitsubishi) |
| **Party Mixer** | Rick's friends | S7E1 | a cement-mixer vehicle full of pink liquid, with a toilet | small | joke vehicle | TV | [wiki](https://rickandmorty.fandom.com/wiki/Party_Mixer) |
| **Gotron** | Gotron pilots | S5E7 | five ferret robots that combine | mecha | not a ship | TV | [wiki](https://rickandmorty.fandom.com/wiki/Gotron) |
| **Glorzo egg-missile ship** | Glorzo facehuggers | S4E7 | egg-shaped (screenshot) | medium | n/a | TV | [Glorzo wiki](https://rickandmorty.fandom.com/wiki/Glorzo) |
| **Queen's ship and escape ships** | Gromflomite queen | S8E2 | n/a | large | escape pods | TV | [S8E2 tr](https://rickandmorty.fandom.com/wiki/Valkyrick/Transcript) |
| **Plociff cryo-ship** | passengers in cryosleep | S8E5 | medical cryo-ship ("Cryo-ship detected. Class-- medical.") | large | a looted derelict | TV | [S8E5 tr](https://rickandmorty.fandom.com/wiki/Cryo_Mort_a_Rickver/Transcript), [Blackjack 9 wiki](https://rickandmorty.fandom.com/wiki/Blackjack_9) |
| **Krombopulos Michael's ship** | n/a | S2E2 | **not shown**; he meets Rick on foot in the garage | n/a | do not invent one as canon | TV (absence) | [S2E2 tr](https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript) |

---

## 6. Where sources disagree

| topic | source A | source B | what to do |
| --- | --- | --- | --- |
| Name of Federation money | Wiki: "Blemflarcks, although they appear to simply be called 'Federal Credits' on Earth" ([wiki](https://rickandmorty.fandom.com/wiki/Galactic_Federation)) | S2E10 transcript says "Fed credits"; S3E1 says "Blemflarck" | Treat Fed credits as Earth-side slang for Blemflarcks. That link is wiki inference. |
| "blimfarx" (S1E1) | transcript spelling "blimfarx" | wiki links it to blemflarck | It may be a different currency. Do not merge them in data. |
| Pawn shop price | Pawn Shop Planet wiki implies both items in one deal | S1E7 transcript: 60 smidgens for the resonator; the robot's price is never stated | Use 60 for the resonator only. |
| Kuato Morty price | wiki and the "69" joke give 69 million flurbos | transcript shows "... million flurbos" with no number | Cite as 69 million (wiki reading), flagged. |
| Spelling | S2E2 transcript has "Flurbos"; wiki plot prose has "flerbos"; S1E5 transcript has "shmeckels"; wiki has "Schmeckle"; the Thirsty Step page has "Shmeckels" | n/a | Use "Flurbo" and "Schmeckle", the wiki article titles. |
| Blips and Chitz currency | S2E2: Flurbos buy "tickets" | S6E2: "We exchange tokens for digital currency" | Both are canon: tickets or tokens bought with money. |
| Federation prison exterior | S2E10 shot (wiki file "S2e10 galactic federation prison") reads as a ground facility (screenshot) | S3E1: an orbital saucer station (screenshot) | Use the S3E1 orbital look; it is the one where the Citadel lands on it. |
| Customs portals versus Federation tech | S1E1: Federation Customs uses a fixed portal ([wiki](https://rickandmorty.fandom.com/wiki/Interdimensional_Customs)) | S3E1: the Federation wants Rick's portal tech | A known continuity wobble. Do not build lore on it. |
| Gromflom Prime | page title "Gromflom Prime" | S8E2 transcript "Gromflomite Prime" | Use the wiki title. |
| Mortytown's parent district | wiki infobox: a district of Mortyburg ([Mortytown wiki](https://rickandmorty.fandom.com/wiki/Mortytown)) | S3E7 shows Mortytown before Mortyburg is named (S5E10) | Wiki inference. Keep them separate unless needed. |
| Heist-Con crew size | wiki: "more than two people" | transcript: "you need to put a crew together" | The number is wiki-only. |
| Downbeat in S9 | wiki lists S9E2 | transcript text does not mention it (the scene is visual: "playing board game with his family") | It is on screen per the wiki note; no dialogue. |

---

## 7. Not canon, fan-invented, promo or unverified

| item | what it is | label | source |
| --- | --- | --- | --- |
| "Flurbo" cryptocurrency | real-world crypto token named after the show | Fan / real world | [Flurbo wiki](https://rickandmorty.fandom.com/wiki/Flurbo) |
| Schmeckle = $148 | a Reddit AMA comment cited by the wiki; not reachable | UNVERIFIED | [Schmeckle wiki](https://rickandmorty.fandom.com/wiki/Schmeckle) |
| Plumbus factory on "Plumbubo Prime 51b", staffed by Mortys | *Pocket Mortys* lore. The show's S2E8 "How They Do It" segment shows a plumbus being made but names no planet. | Game | [Plumbus wiki](https://rickandmorty.fandom.com/wiki/Plumbus), [S2E8 tr](https://rickandmorty.fandom.com/wiki/Interdimensional_Cable_2:_Tempting_Fate/Transcript) |
| Galactic Sauce Vault | a "sauce bank space station" holding McDonald's sauces; a McDonald's tie-in | Promo | [wiki](https://rickandmorty.fandom.com/wiki/Galactic_Sauce_Vault) |
| Fedconnect / Blurtfeed articles (Gromflom Prime "no standard currency", the severed-head entry fee) | Adult Swim's in-universe Federation social site | Promo | [Fedconnect (archived)](https://web.archive.org/web/20191229082233/http://fedconnect.galacticfederation.com/), [Gromflom Prime wiki](https://rickandmorty.fandom.com/wiki/Gromflom_Prime) |
| Penp Juice drug trade on Samej-34 | comics plot | Comic | [Penp Juice wiki](https://rickandmorty.fandom.com/wiki/Penp_Juice) |
| Blips and Chitz in the comics ("consistently visiting") | comics | Comic | [Blips and Chitz wiki](https://rickandmorty.fandom.com/wiki/Blips_and_Chitz) |
| Rick and Morty Blips and Chitz coin pusher (LAI Games, 2022) | licensed arcade machine | Promo / licensed | [wiki](https://rickandmorty.fandom.com/wiki/Rick_and_Morty_Blips_and_Chitz) |
| *Troy: A Life Lived*, the portal wall, plumbus colour variants | *Virtual Rick-ality* content | Game | [VR wiki](https://rickandmorty.fandom.com/wiki/Rick_and_Morty:_Virtual_Rick-ality), [Troy wiki](https://rickandmorty.fandom.com/wiki/Troy:_A_Life_Lived) |
| *Virtual Rick-ality* calling itself canon | a joke line in the game's ending ("the game is canon", per the wiki plot) | Game (joke) | [VR wiki](https://rickandmorty.fandom.com/wiki/Rick_and_Morty:_Virtual_Rick-ality) |
| Space Cruiser in *MultiVersus* | Morty's "Uh, Auto-Pilot?" move | Game (crossover) | [Space Cruiser wiki](https://rickandmorty.fandom.com/wiki/Space_Cruiser) |
| Vehicle names "Beta-Seven fighter", "Morty-Carrier" and so on | the wiki page says "these are unofficial names" | Wiki-only names | [minor vehicles wiki](https://rickandmorty.fandom.com/wiki/List_of_minor_vehicles) |
| Downbeat rules | never shown; any rules are invented | ours | [Downbeat wiki](https://rickandmorty.fandom.com/wiki/Downbeat) |
| Any currency exchange table | none exists | ours | section 1.4 |

### Searched and not found (do not claim these)

Searched in all 91 transcripts and the wiki:
- **"Federation dollars"**: no such term.
- **A currency called "Brad"**: none.
- **A Squanch currency in S2E5**: none.
- **A price for Ball Fondlers**: none. Its wiki page has no price: [wiki](https://rickandmorty.fandom.com/wiki/Ball_Fondlers).
- **A plumbus price other than 6.5 brapples**: none.
- **A scene where Morty buys a gun from an alien weapons dealer**: none.
- **Krombopulos Michael's ship**: never shown.
- **A canon "gentleman's bet" in S5E4**: none.
- **Corrections to likely premises:**
  - Schmeckles are **S1E5**, not S2E5.
  - Interdimensional Customs is **S1E1**.
  - The antimatter gun sale is **S2E2**.

---

## 8. Full source list

Episode transcripts (Rick and Morty Wiki):
- S1E1 https://rickandmorty.fandom.com/wiki/Pilot_(Rick_and_Morty)/Transcript
- S1E5 https://rickandmorty.fandom.com/wiki/Meeseeks_and_Destroy/Transcript
- S1E7 https://rickandmorty.fandom.com/wiki/Raising_Gazorpazorp/Transcript
- S1E9 https://rickandmorty.fandom.com/wiki/Something_Ricked_This_Way_Comes/Transcript
- S1E10 https://rickandmorty.fandom.com/wiki/Close_Rick-Counters_of_the_Rick_Kind/Transcript
- S2E2 https://rickandmorty.fandom.com/wiki/Mortynight_Run/Transcript
- S2E3 https://rickandmorty.fandom.com/wiki/Auto_Erotic_Assimilation/Transcript
- S2E8 https://rickandmorty.fandom.com/wiki/Interdimensional_Cable_2:_Tempting_Fate/Transcript
- S2E9 https://rickandmorty.fandom.com/wiki/Look_Who%27s_Purging_Now/Transcript
- S2E10 https://rickandmorty.fandom.com/wiki/The_Wedding_Squanchers/Transcript
- S3E1 https://rickandmorty.fandom.com/wiki/The_Rickshank_Rickdemption/Transcript
- S3E2 https://rickandmorty.fandom.com/wiki/Rickmancing_the_Stone/Transcript
- S3E5 https://rickandmorty.fandom.com/wiki/The_Whirly_Dirly_Conspiracy/Transcript
- S3E7 https://rickandmorty.fandom.com/wiki/The_Ricklantis_Mixup/Transcript
- S4E2 https://rickandmorty.fandom.com/wiki/The_Old_Man_and_the_Seat/Transcript
- S4E3 https://rickandmorty.fandom.com/wiki/One_Crew_Over_the_Crewcoo%27s_Morty/Transcript
- S4E5 https://rickandmorty.fandom.com/wiki/Rattlestar_Ricklactica/Transcript
- S4E6 https://rickandmorty.fandom.com/wiki/Never_Ricking_Morty/Transcript
- S5E2 https://rickandmorty.fandom.com/wiki/Mortyplicity/Transcript
- S5E7 https://rickandmorty.fandom.com/wiki/Gotron_Jerrysis_Rickvangelion/Transcript
- S5E10 https://rickandmorty.fandom.com/wiki/Rickmurai_Jack/Transcript
- S6E1 https://rickandmorty.fandom.com/wiki/Solaricks/Transcript
- S6E2 https://rickandmorty.fandom.com/wiki/Rick:_A_Mort_Well_Lived/Transcript
- S7E2 https://rickandmorty.fandom.com/wiki/The_Jerrick_Trap/Transcript
- S7E6 https://rickandmorty.fandom.com/wiki/Rickfending_Your_Mort/Transcript
- S7E7 https://rickandmorty.fandom.com/wiki/Wet_Kuat_Amortican_Summer/Transcript
- S7E9 https://rickandmorty.fandom.com/wiki/Mort:_Ragnarick/Transcript
- S8E2 https://rickandmorty.fandom.com/wiki/Valkyrick/Transcript
- S8E3 https://rickandmorty.fandom.com/wiki/The_Rick,_The_Mort_%26_The_Ugly/Transcript
- S8E5 https://rickandmorty.fandom.com/wiki/Cryo_Mort_a_Rickver/Transcript
- S8E9 https://rickandmorty.fandom.com/wiki/Morty_Daddy/Transcript
- S9E9 https://rickandmorty.fandom.com/wiki/Salute_Your_Morts/Transcript
- S9E10 https://rickandmorty.fandom.com/wiki/Field_of_Dreams/Transcript

Episode pages (plots and screenshot galleries):
- S1E4 https://rickandmorty.fandom.com/wiki/M._Night_Shaym-Aliens!
- S3E7 https://rickandmorty.fandom.com/wiki/The_Ricklantis_Mixup
- S7E7 https://rickandmorty.fandom.com/wiki/Wet_Kuat_Amortican_Summer
- S9E2 https://rickandmorty.fandom.com/wiki/Ricks_Days,_Seven_Nights

Wiki articles: money and games
- https://rickandmorty.fandom.com/wiki/Flurbo
- https://rickandmorty.fandom.com/wiki/Schmeckle
- https://rickandmorty.fandom.com/wiki/Salesman_Rick
- https://rickandmorty.fandom.com/wiki/Pocket_Mortys
- https://rickandmorty.fandom.com/wiki/Blips_and_Chitz_Coupon_(Pocket_Mortys)
- https://rickandmorty.fandom.com/wiki/Blips_and_Chitz_Express_(Pocket_Mortys)
- https://rickandmorty.fandom.com/wiki/Morty_Games
- https://rickandmorty.fandom.com/wiki/Downbeat
- https://rickandmorty.fandom.com/wiki/Roy:_A_Life_Well_Lived
- https://rickandmorty.fandom.com/wiki/Roy_2:_Dave
- https://rickandmorty.fandom.com/wiki/Troy:_A_Life_Lived
- https://rickandmorty.fandom.com/wiki/Cromulons
- https://rickandmorty.fandom.com/wiki/Plumbus
- https://rickandmorty.fandom.com/wiki/Ball_Fondlers
- https://rickandmorty.fandom.com/wiki/Rick_and_Morty:_Virtual_Rick-ality
- https://rickandmorty.fandom.com/wiki/Rick_and_Morty_Blips_and_Chitz

Wiki articles: places
- https://rickandmorty.fandom.com/wiki/The_Citadel
- https://rickandmorty.fandom.com/wiki/Mortytown
- https://rickandmorty.fandom.com/wiki/Mortyburg
- https://rickandmorty.fandom.com/wiki/Cafe_Sanchez
- https://rickandmorty.fandom.com/wiki/Morty_Academy
- https://rickandmorty.fandom.com/wiki/The_Wishing_Portal
- https://rickandmorty.fandom.com/wiki/The_Creepy_Morty
- https://rickandmorty.fandom.com/wiki/Galactic_Federation
- https://rickandmorty.fandom.com/wiki/Galactic_Federation_Prison
- https://rickandmorty.fandom.com/wiki/Galactic_Federation_Outpost
- https://rickandmorty.fandom.com/wiki/Gromflom_Prime
- https://rickandmorty.fandom.com/wiki/Interdimensional_Customs
- https://rickandmorty.fandom.com/wiki/Blips_and_Chitz
- https://rickandmorty.fandom.com/wiki/Furp_Rock
- https://rickandmorty.fandom.com/wiki/Furp_Rock_Plaza
- https://rickandmorty.fandom.com/wiki/Jerryboree
- https://rickandmorty.fandom.com/wiki/Shady_Garage
- https://rickandmorty.fandom.com/wiki/Windshield_Washing_Planet
- https://rickandmorty.fandom.com/wiki/Gear_World
- https://rickandmorty.fandom.com/wiki/Cogspot
- https://rickandmorty.fandom.com/wiki/Pawn_Shop_Planet
- https://rickandmorty.fandom.com/wiki/Thirsty_Step
- https://rickandmorty.fandom.com/wiki/Plim_Plom_Tavern
- https://rickandmorty.fandom.com/wiki/Blackjack_9
- https://rickandmorty.fandom.com/wiki/Planet_Mart
- https://rickandmorty.fandom.com/wiki/Heist-Con
- https://rickandmorty.fandom.com/wiki/Immortality_Field_Resort
- https://rickandmorty.fandom.com/wiki/Purge_Planet
- https://rickandmorty.fandom.com/wiki/Planet_Squanch
- https://rickandmorty.fandom.com/wiki/Needful_Things
- https://rickandmorty.fandom.com/wiki/Curse_Purge_Plus!
- https://rickandmorty.fandom.com/wiki/Garage

Wiki articles: people and species
- https://rickandmorty.fandom.com/wiki/Gromflomites
- https://rickandmorty.fandom.com/wiki/Garblovians
- https://rickandmorty.fandom.com/wiki/Zigerions
- https://rickandmorty.fandom.com/wiki/Arcade_Morty
- https://rickandmorty.fandom.com/wiki/Boss_Hog_Rick
- https://rickandmorty.fandom.com/wiki/Homesteader_Rick
- https://rickandmorty.fandom.com/wiki/Tickets_Please_Guy
- https://rickandmorty.fandom.com/wiki/Noob-Noob
- https://rickandmorty.fandom.com/wiki/The_Vindicators

Wiki articles: vehicles
- https://rickandmorty.fandom.com/wiki/Space_Cruiser
- https://rickandmorty.fandom.com/wiki/Space_Beth%27s_spaceship
- https://rickandmorty.fandom.com/wiki/NX-5_Planet_Remover
- https://rickandmorty.fandom.com/wiki/List_of_minor_vehicles
- https://rickandmorty.fandom.com/wiki/S.S._Independence
- https://rickandmorty.fandom.com/wiki/Story_Train
- https://rickandmorty.fandom.com/wiki/Glyph_Jumper_Extreme
- https://rickandmorty.fandom.com/wiki/Space_Mitsubishi
- https://rickandmorty.fandom.com/wiki/Party_Mixer
- https://rickandmorty.fandom.com/wiki/Gotron
- https://rickandmorty.fandom.com/wiki/Glorzo

Promo, comics and other:
- Galactic Sauce Vault (McDonald's tie-in): https://rickandmorty.fandom.com/wiki/Galactic_Sauce_Vault
- Penp Juice (comics): https://rickandmorty.fandom.com/wiki/Penp_Juice
- Fedconnect, Adult Swim promo site (archived): https://web.archive.org/web/20191229082233/http://fedconnect.galacticfederation.com/
- LAI Games coin pusher: https://www.laigames.com/games/rick-and-morty-blips-and-chitz
- Reddit AMA behind the $148 Schmeckle claim (not reachable, UNVERIFIED): https://www.reddit.com/r/IAmA/comments/202owt/we_are_dan_harmon_and_justin_roiland_creators_of/cfz82c0/
- Sabacc comparison: https://starwars.fandom.com/wiki/Kessel_Sabacc
