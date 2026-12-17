# The bay round the hangar

**Asked.** The lane's brief (#3001, the capital ships manager, 17 December): the hangar's bay as a plan, nothing drawn yet. The owner, 16 December: “no polygons and low models and handmade bullshit everything has to be proper meshy and sketchfab highest quality textures and models for AAA. We are not doing cartoon stuff”; of every lane, 17 December: “whatever gets generated and stuff that things are to scale”. The manager's terms (17 December): the site's own design, its parts described by what they do and their real size, naming no film and no craft; nothing generated from a still, a set or a fan's model, or asked to look like one; the models that do not exist listed as orders for the models builder on the owner's PC.

**Today, measured.** The owner's hangar (`src/runtime/imperial/hangar.js`, 36.8 × 21.5 × 60.3 m) stands over the hull's ventral well, its middle at `shipPlan.js`'s `HANGAR_AT`, hull `[0, −52, −112]`: its deck covers hull x −18.4 … 18.4, z −141.5 … −81.6, its launch aperture at its fore end (room z −33, hull z ≈ −145). Nothing is built past its side walls or between its aperture and the hull's mouth. Its eight racks hold the site's own fighter model at true size (#3302: 7.09 m span, 8.30 m high, 7.24 m long on `HULLS.tie`).

The hull's well, read from the owner's file (`public/models/imperial/star-destroyer.glb`, every vertex of its non-instanced meshes, 17 December): the lip's vertices (hull y −66 … −54) span x −89 … 88 and z −239 … −2, and the well's inner faces rise to y 107.5. The left note's figure (`docs/superpowers/left/universe/the-bay-round-the-hangar.md`: z −200 … −25, lip at y −60) is the opening proper; the lip's outer ring is wider. **The opening's exact outline is the outside builder's to confirm** off its mesh before anything is drawn against it (through the manager).

**What does not agree.** The engagement's launch and recovery stand at `sortieRules.js`'s `MOUTH`, hull `[0, −55, −118]`, axis straight down, 150 × 150 m. That point is under the owner's deck (z −118 lies inside −141.5 … −81.6): a fighter launched there comes out from beneath the floor a visitor stands on, not through the aperture a visitor sees. The plan moves the mouth (below).

## The design, by part

**1. The mouth.** The opening a visitor stands at is the opening seen from space. A fighter leaves its rack, crosses the deck to the flight line, goes out through the hangar's fore aperture into the well, and drops through the well's opening along −y. So `MOUTH.at` becomes the well's middle **fore of the owner's room**: hull `[0, −60, −172]` (z between the aperture at −145 and the opening's fore edge at −200), `axis` unchanged. Ruled 17 December (#3001, 7801614720, ruling 5): the opening on the owner's hull wins and the rules follow it. The engagement's builder confirms the outline (the outside builder is closed): a test that reads the opening off the owner's file, the funnel's width and height set from it (about 55 × 55 m from today's read, not 150), and a software-GL frame from below with the funnel's box drawn. `lib/capital/hangar.js`'s `landingOk` and `BAY` (launch 4 s, land 6 s) are unchanged; only where the funnel stands and its size move, and every landing test still passes through the true opening.

**2. The deck's plan, in hull metres** (y −52, the owner's deck height, everywhere):

| section | x | z | holds |
| --- | --- | --- | --- |
| the owner's hangar, unchanged | −18.4 … 18.4 | −141.5 … −81.6 | 8 fighters, the flight line, his crew and fittings |
| port hall | −60 … −19.4 | −141.5 … −81.6 | 8 fighters, two racks of four along its walls, his rack's pitch (12.8 m) and turn |
| starboard hall | 19.4 … 60 | the same | 8 fighters, the same |
| the well's gallery | −40 … 40 | −200 … −141.5 | no fighters: the open well, a walkway along its rim at deck height, the aperture of each section opening onto it |
| the visitor's bay | −30 … 30 | −250 … −200 | one visiting ship on a pad (part 4a) |

Each hall is reached by a personnel door in the owner's side wall (his walls kept: a door set in them, as the orchestrator ruled on 16 December), `SIZES.door` (2.1 × 1.0 m), a join in `shipWalk.js`'s `JOINS` with leaves drawn apart from his batches. Each hall has its own fore aperture onto the well's gallery, 30 m wide and 14 m high, the same height above the deck as his. A hall is 40.6 × 22 × 60 m, a doorway apart from his room, built and freed by `lib/rooms/stream.js` like every other room.

**3. Parked ships, at true size, from the site's own files only.** Every fighter is `public/models/imperial/tie-fighter.glb` through `src/lib/three/imperial.js`, fitted by `berths.js` to `HULLS.tie` (7.24 m). No other craft is placed until the engagement asks for one; any added later is a file the site already holds, at its `HULLS` row.

| level | the file | triangles a fighter | a hall's 8 | in view at once (a hall and his room through the door) |
| --- | --- | --- | --- | --- |
| Ultra, High | `tie-fighter.glb`, 4,096 px maps | 117,033 | 936,264 | 1.87 M |
| Mid, Low | `.lo` cut, 1,024 px maps | 26,697 | 213,576 | 0.43 M |

Instanced, one draw a part of the file a hall, as in his room (#3302).

**4. The complement and the racks.** Ruled 17 December (ruling 5): the racks hold **24**, her four squadrons of six, as the engagement's design has them; the player's craft is not a 25th rack. It stands on the flight line if a 7.24 × 7.09 m footprint there is clear of every launch path by 1 m. **It is not**: the owner's flight line is the lane between his racks, 10.0 m wide (|x| < 5, `hangar.js`'s `walkable`), and every one of his eight fighters crosses it to reach the aperture. A craft 7.09 m in span standing in it leaves 1.45 m each side, where a fighter of the same span passing it needs 7.09 + 2 × 1 = 9.09 m. Aft of his last row (z 22.4 to 29.6 in his room) it would clear the row at 16.2 by 1.1 m, but it would stand across the aft airlock's doorway and the lift officer's post (`HANGAR_CREW`), so it is not put there either. **So the player's craft takes the rack nearest the aperture**: the owner's room, port side, the row at room z −22.2 (hull `[−9.78, −52, −134.2]`), and her squadrons read **6, 6, 6 and 5**. The engagement's constant follows: a complement of 24 with the player's craft one of them.

**4a. A visitor's berth** (ruled 17 December, for the characters in the open world lane, 7801170607). A bay fore of the well, hull x −30 … 30, z −250 … −200, its deck at y −52, 22 m high (60 × 50 × 22 m; inside the hull: its half-beam at z −250 is 167 m). Its aft end opens onto the well through an aperture 48 m wide and 14 m high. Its pad takes a ship up to `HULLS`'s `BAY.freighter`, 44 m long: **the largest row that fits is `ghost` (43.9 m)**; any smaller row stands on the same marks. The ship comes up through the mouth, turns over the well to face aft, and moves fore, stern first, onto the pad, so it leaves nose first:
- **where it stands and faces:** its middle at hull `[0, −52, −226]`, facing aft (+z, towards the well), its keel on the deck;
- **where its crew steps out:** on the pad's port side, hull `[−14, −52, −226]`, 6 m clear of the largest hull's side;
- **the door they face:** a personnel door (`SIZES.door`, 2.1 × 1.0 m) in the bay's aft wall at hull `[−27, −52, −200]`, onto the gallery's rim walkway, from which the owner's aperture and each hall's are reached on foot.

The pad's numbers go in `shipPlan.js` with the rest (`ROOMS.visitorBay` and `VISITOR`: `{ stands, faces, steps, door, row: 'ghost' }`), a test holding the largest row's length inside the pad with 2 m all round and the ship's path from the mouth to the pad clear of the halls' and the owner's apertures.

**5. The launch's path** (the engagement's launch cycle: one fighter a mouth every 3 s, formed up 400 m out along the axis). For each berth, a path in hull metres the launch rules can read, held in `shipPlan.js` as data with its test: the berth, the berth's own section's aperture (a hall's fighters leave by their hall's aperture, his by his), the well's middle at deck height, `MOUTH.at`, then 400 m along −y. Recovery runs it backwards through the same funnel, every 5 s. The path is data for the launch rules; drawing a launch along it is not part of this plan.

**6. The light.** Each hall and the well's gallery is exported like his room (`scripts/imperial-room-export.mjs`) and baked on the owner's PC to the rooms' format (`src/lib/three/roomLight.js`, #3373): the fittings' bounce on its still surfaces. Live: the fittings' direct light, the star's light through the well's opening (it turns with the ship), the alarm's lamps (`shipState.js`'s `lampOf`), the people, the doors and every fighter, racked or moving. Each section has its own fixtures table and air (`*_FIXTURES`, `*_AIR`), lit only from drawn fittings.

**7. Low draws the same picture.** Every section, fighter, fitting and the bake at every level; Low is made cheaper by the lighter cut of each model (1,024 px maps), the 1,024 bake, the render scale and the streaming already in place (the room you stand in and its neighbours through open doors).

## The models that do not exist: orders

Each is the site's own design, made in metres, with colour, normal, roughness and metalness maps at 8,192 px for Ultra and its four cuts (`scripts/gen3d/web.mjs`), credited. None is made from a film still, a set, a game or a fan's model, or asked to look like one; each is described in plain words by what it does. Candidates already found on Sketchfab (the left note: tanks, a gantry crane, a watertight door, crates) are inspected against each order first and used where they meet it.

1. **MODEL ORDER · bay hall shell** · a module of a large industrial hangar hall inside a warship's hull: plated deck with tie-down points and painted guide lines, ribbed side walls with recessed service bays, a ceiling of deep trusses · 20 m long × 40.6 m wide × 22 m high, repeated three times along a hall · the port and starboard halls · seen from the deck, 2 to 60 m, and from the gallery's walkway.
2. **MODEL ORDER · hall aperture frame** · the open fore end of a hall onto a vertical shaft: a heavy portal frame with a lit sill and a field-emitter strip along all four edges · 30 m wide × 14 m high opening, frame 2 m deep · each hall's fore end · seen from the deck at 5 to 60 m and from the gallery at 2 to 40 m.
3. **MODEL ORDER · overhead maintenance gantry** · a travelling gantry over a row of parked craft: two rails, a bridge beam, a hoist trolley with hanging cables · 12 m span × 3 m deep × 2 m high, rails 60 m · over each rack in the halls, its lowest point 9.4 m over the deck (a racked fighter stands 8.30 m) · seen from the deck at 8 to 40 m, looking up.
4. **MODEL ORDER · berth plate** · a recessed deck plate a parked craft stands on: tie-down rings, a fuel and power umbilical in a floor box, painted keep-out border · 11 × 11 m, 0.15 m proud · under each of the 16 hall berths · seen from 1 to 30 m.
5. **MODEL ORDER · personnel door, heavy** · a pressure door for crew in a thick wall: two sliding leaves, a frame with a lit header and a control box · clear opening 2.1 × 1.0 m, frame 3.0 × 2.2 × 0.9 m · in the owner's side walls (two) and at each hall's aft end · seen from 0.5 to 15 m.
6. **MODEL ORDER · well rim walkway** · a grated catwalk with a 1.1 m rail along the edge of a vertical shaft, with stanchions and a kick plate · 12 m modules, 1.6 m wide · round the well's gallery at deck height · seen underfoot and from across the well at 80 m.
7. **MODEL ORDER · shaft wall lining** · the inner wall of a deep vertical shaft in a hull: ribs every 5 m, conduit runs, marker lamps · 20 m wide × 40 m tall modules · the well's four walls from the deck down to the opening · seen from the gallery looking down at 10 to 120 m and from outside on approach.
8. **MODEL ORDER · deck tug** · a low electric towing vehicle for moving small craft on a hangar deck: four wheels, a tow bar, a seat for one · 4.5 × 2.2 × 1.6 m · two a hall, parked by the aft wall · seen from 1 to 30 m.
9. **MODEL ORDER · coolant tank cluster** · three upright pressure tanks on a skid with valves and gauges · each tank 1.6 m across × 3.2 m tall, skid 5.5 × 2.2 m · against each hall's side walls · seen from 1 to 30 m.
10. **MODEL ORDER · strip lamp bank** · a ceiling light bank of three linear tubes in a deep housing · 6 m × 1.2 m × 0.6 m · the halls' ceilings, as the owner's room's banks are placed (`HANGAR_FIXTURES`) · seen from the deck at 15 to 40 m; its emitting face matches its fixture row's size for the bake.

Each order goes to the models builder as written (the manager sends them as `MODEL ORDER` comments, ruled 17 December); its file's bounds are held to the size above by a test before it is placed.

## What is tested and how it is checked

- `shipPlan.js` gains `ROOMS.portHall`, `ROOMS.starboardHall`, `ROOMS.wellGallery` and `ROOMS.visitorBay` with their boxes, the two side doors as joins, and the launch paths; tests hold each box inside the hull (`inHull`), clear of the owner's room, each path from its berth to the moved `MOUTH`, and every placed model's bounds to its order's size.
- The halls' frames in a browser with `scripts/imperial-tour-check.mjs` (calls and triangles a view, at each level, `--against` Ultra), and on the RTX 5090 at Ultra and Low, 3,840 × 2,160, with a person, a door and a fighter in frame.

## Not in scope

Drawing any of it (after this plan is reviewed and the models exist); the hull's outside round the opening (the outside builder's); the fight's rules beyond the two constants named (the engagement builder's); pilots in the cockpits (the saber and rigging lane's).
