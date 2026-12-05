# Ambient population: how the open worlds fill themselves, and what the site’s traffic should take

Date: 2026-12-05. The owner asked for the AI, the bots and the space travellers to be looked at against how GTA V and VI and other games do it, “and how they spawn”. The [2026-10-07 research](2026-10-07-game-ai-npcs.md) covered deciding, perceiving and moving (utility, trees, perception, search, steering, squads) and built `src/lib/ai/` on it. It said nothing about *population*: who exists at all, where they come from, where they go, and what a passer-by does when something happens near them. That is this note.

How sure each claim is matters, because the studios publish little about it:

- **Checked**: GTA V’s script functions as the reverse-engineered native database lists them (`alloc8or/gta5-nativedb-data`, `natives.json`, read on the day). A function’s name and parameters show the shape of the engine’s system without anyone’s guess.
- **Second-hand**: talks known by their abstracts and press write-ups (Assassin’s Creed Unity, Hitman: Absolution), and players’ and modders’ reports (Elite Dangerous, X4, GTA V’s tuning files).
- **Trailer**: GTA VI. Rockstar has published no technical account of its crowds; everything is what the trailers show.

## GTA V: the population is a budget round the camera

What the native database shows (checked):

- **It fills round the camera, not the player.** `USE_SCRIPT_CAM_FOR_AMBIENT_POPULATION_ORIGIN_THIS_FRAME` moves the population’s origin to a script camera, so the origin is ordinarily the gameplay camera. What matters is what can be *seen*, not where the player stands.
- **Density is a multiplier set every frame, on a budget.** `SET_VEHICLE_DENSITY_MULTIPLIER_THIS_FRAME` (0 none, 1 normal), `SET_RANDOM_VEHICLE_DENSITY_MULTIPLIER_THIS_FRAME`, `SET_PARKED_VEHICLE_DENSITY_MULTIPLIER_THIS_FRAME`, `SET_PED_DENSITY_MULTIPLIER_THIS_FRAME`, `SET_SCENARIO_PED_DENSITY_MULTIPLIER_THIS_FRAME`, under `SET_PED_POPULATION_BUDGET` and `SET_VEHICLE_POPULATION_BUDGET` (0 none to 3 normal). `GET_CITY_DENSITY` reads the place’s own. `SET_AMBIENT_VEHICLE_RANGE_MULTIPLIER_THIS_FRAME` scales how far out it fills.
- **Zones change the density.** `ADD_POP_MULTIPLIER_SPHERE` and `ADD_POP_MULTIPLIER_AREA` make a zone with its own ped and vehicle multipliers (fifteen at once, the database’s note says). The modders’ guides add that `popcycle.dat` gives each zone twelve two-hour slots of which groups of models may appear and how often (second-hand).
- **Shocking events.** `ADD_SHOCKING_EVENT_AT_POSITION(type, x, y, z, duration)` and `ADD_SHOCKING_EVENT_FOR_ENTITY` put a typed event with a lifetime into the world; `TASK_SHOCKING_EVENT_REACT` makes a ped react to one; `SET_IGNORE_LOW_PRIORITY_SHOCKING_EVENTS` means they have priorities; `SUPPRESS_SHOCKING_EVENT_TYPE_NEXT_FRAME` turns a type off. And `REMOVE_SHOCKING_EVENT_SPAWN_BLOCKING_AREAS` means a shocking event **blocks new arrivals round it**. A modder’s change to the tuning (`shockingevents.ymt`, second-hand) lists what peds may do instead of all running: watch, chat, film it on a phone; and notes the stock game stops peds spawning where gunfire is heard.
- **Temperament as numbers.** `SET_DRIVER_ABILITY` and `SET_DRIVER_AGGRESSIVENESS` take 0 to 1; `SET_DRIVE_TASK_DRIVING_STYLE` takes a set of flags (stop for cars, swerve round them, and so on); `SET_RELATIONSHIP_BETWEEN_GROUPS` sets companion, respect, like, neutral, dislike or hate between groups.
- **Ambient and mission are two kinds of entity.** `SET_ENTITY_AS_NO_LONGER_NEEDED` hands a mission entity back to the population, to be deleted “as the engine sees fit”: the engine removes ambient things on its own terms (out of sight), never a mission’s.
- **Far traffic is a picture.** `SET_DISTANT_CARS_ENABLED` toggles distant vehicles that “may not be vehicles but images to look like vehicles”: past a distance, traffic is lights on the roads, not cars.
- **Variety is managed.** `SET_VEHICLE_MODEL_IS_SUPPRESSED` takes a model out of the traffic; the settings file’s `VehicleVarietyMultiplier` (second-hand) trades memory for more distinct models at once.

Players’ reports agree on the rule that ties it together (second-hand): traffic you look away from can be gone when you look back, and new traffic appears where you aren’t looking. Things come and go *out of sight*.

## GTA VI: denser, busier, more of them doing their own thing (trailer)

What the two trailers show and the press repeats: crowds far denser than GTA V’s (the beach and nightlife shots), people busy with their own business (filming on their phones, their own scuffles and arrests the player has no part in), and drivers who make way. Rockstar’s one published number is “more than 600,000” animations (via the New York Times). A Take-Two patent about NPCs with their own schedules is sometimes tied to it; that link is fans’, not Rockstar’s. The lesson that survives the uncertainty: a busy world is many people *reacting in different ways*, not many people doing one thing.

## Assassin’s Creed Unity: recycle, don’t create (second-hand)

Francois Cournoyer’s GDC 2015 talk, “Massive Crowd on Assassin’s Creed Unity: AI Recycling”, by its abstract and the press: thousands of persistent, interactive NPCs through a level of detail *of the AI itself*, not just the drawing, and a pool that swaps a low-detail NPC for a high-detail one “unnoticed by the player”. A figure that leaves the view is moved to where one is needed rather than destroyed and made again.

## Hitman: Absolution (second-hand)

Kasper Fauerby’s GDC 2012 talk, “Crowds in Hitman”: about 1,200 characters at 30 frames a second on that generation’s consoles, with every one able to be pushed, scared or noticed. The talk’s detail isn’t free; its claim is the bar: a crowd is only convincing if it reacts.

## Space games (second-hand)

- **Elite Dangerous** spawns its NPCs round players rather than simulating a system; players’ complaint is that supercruise feels empty away from them while instances fill up near them. Cheap, but it reads as staged when the spawning is visible.
- **X4: Foundations** simulates every ship in every system, all the time; a big enough station also generates “mass traffic” of small ships flying lanes round it. The X4 lesson is the second part: the near, decorative traffic is a separate cheap layer from the simulated economy.
- **No Man’s Sky** and others land and launch freighters at stations, as `lanes.js`’s `laneDock` already does.

## The site’s traffic against all that

`src/components/universe/traffic.js` already does a good deal of it: groups fly lanes (`lanes.js`) round where you are; a group’s run in and out is ten seconds long so it comes from and goes to well out of sight; a run cut short by a planet fades; the ordinary ships run from a fight; the law’s patrols report a wanted pilot; out among the generated systems a system’s side, gap and cap set the density (`events/life.js`). What it lacked:

1. **It didn’t know where the camera looks.** Ten seconds’ run is out of sight *behind* you, but round a planet you are looking at, a group came into being 30 to 90 units off in plain view (14 of 76 groups in one seeded run started three pixels or more across) and vanished at the end of its run wherever you were looking.
2. **Nothing happened anywhere.** A fight was one global flag: every civilian within 70 units ran, all alike, along its lane even if that lane led into the fight. A ship shot down beside a freighter changed nothing for it, and new freighters kept flying into the middle of a battle.
3. **Everyone was the same.** No temperament: the bravest and the most timid ran at the same moment.
4. **The same kind twice running** was as likely as any other pair.

## What the site takes

`src/lib/ai/population.js`, pure and tested, and the traffic on it (the design: [`2026-12-05-ambient-population-design.md`](../superpowers/specs/2026-12-05-ambient-population-design.md)):

- **Seen or not, by the camera.** `seen` is how many pixels a ball is drawn across, 0 out of the view; `unseen` is whether something can come or go there unremarked (out of view, or under two pixels). A group whose way in starts in sight starts further back along it (up to twice its run, where that’s clear of planets) or else fades in; a group at the end of its way still in sight flies on until it isn’t, for twelve seconds at most, then shrinks away.
- **Shocks**, after GTA V’s shocking events: a kind (shots, a blast, the wreck a blast leaves), a place, a reach, a life (held, then fading), a fear and a draw, and an area round it where no new civilian comes while it lasts. A stream of shots in one place is one shock kept fresh, not a pile.
- **Temperament**, after GTA V’s ability and aggressiveness: nerve (mostly middling), curiosity and skill, seeded by the group’s number so the shared random isn’t disturbed. A civilian runs once the fear is past what its nerve takes, veering away from the shock (no faster than half its own speed, never into a planet, and back on its way once it’s over); a curious one slows to look at a wreck; the armed hold their course.
- **Mission and ambient apart**: a convoy, one in distress, one you see to, one in a black hole’s tide and the arrival’s column are scripted, and feel nothing.
- **Variety**: out among the generated systems, a kind already flying comes up half as often for each group of it about.

Not taken, and why: GTA V’s distant-cars impostors (the traffic already draws far skirmishes as points: `farFights.js`), Unity’s recycling (the traffic already pools its models), and a time-of-day popcycle (space has no hour; the generated systems’ `density` is the zone’s multiplier already). The toolkit module is for any world: Albuquerque’s street traffic and Invincible’s city could take shocks and temperament next.

## Sources

- GTA V natives: [alloc8or/gta5-nativedb-data](https://github.com/alloc8or/gta5-nativedb-data) (`natives.json`; the names and notes quoted above).
- `popcycle.dat`: [Traffic+ documentation](https://red-ita.gitbook.io/traffic-plus+/learn-more/popcycle.dat).
- GTA V shocking-event tuning, as a mod changes it: [Bystanders are Ignorant…](https://www.gta5-mods.com/misc/bystanders-ignore-melee-fistfights) (the mod’s description).
- GTA VI: [GamesRadar on its crowd technology](https://www.gamesradar.com/games/grand-theft-auto/rockstar-is-at-least-10-years-ahead-of-other-games-with-gta-6s-npc-crowd-technology-says-dev-behind-007-first-lights-incredible-crowds/), [GTA 6 NPC density and crowd tech: what we know](https://gtaintel.com/news/gta-6-npc-density-and-crowd-tech).
- [Massive Crowd on Assassin’s Creed Unity: AI Recycling](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s) (GDC 2015), and [Game Developer’s preview](https://www.gamedeveloper.com/programming/get-coding-advice-from-insomniac-riot-and-ubisoft-at-gdc-2015).
- [Crowds in Hitman](https://gdcvault.com/play/1015315/Crowds-in-Hitman) (GDC 2012).
- Elite Dangerous and X4: [Frontier forum, foreground simulation](https://forums.frontier.co.uk/threads/how-to-build-a-foreground-simulation-fgs-how-to-bridge-modes.607331/), [Egosoft wiki](https://egosoft.com:8444/confluence/x/9QGjB).
