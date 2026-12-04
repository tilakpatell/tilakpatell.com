# Hogwarts: the whole staff, their rooms, and lessons taught in them

## What the owner asked

“Make sure u add all the professors and their rooms and stuff etc and make the common rooms unique and stuff and you can get sorted into your house and affects your stuff as a player etc.”

This is the first half: every professor is in the school, each has their own room, and you can find them there and be taught there. The common rooms and what your house does for you are a sister lane’s (“Hogwarts VII 2/2”, `claude/hogwarts-houses-7`); the heads of house are this lane’s as people and theirs as heads of a house.

## The gap, as it stood on main (3 December)

The staff a school like this has, against `rules/people.js`’s `ROSTER` and the rooms in `rooms/`:

| Post | Who | On the roster | A figure | Their room |
| --- | --- | --- | --- | --- |
| Headmaster | Dumbledore | yes | Lane B’s | a Map spot only (no room) |
| Transfiguration, head of Gryffindor | McGonagall | yes, but her day was the staff room | Lane B’s | none: the 4th floor’s door said “Not today” |
| Charms, head of Ravenclaw | Flitwick | yes | Lane B’s | the Charms classroom |
| Potions, head of Slytherin | Snape | yes | Lane B’s | the Potions dungeon; no office |
| Herbology, head of Hufflepuff | Sprout | yes | Lane B’s | the greenhouses, from outside only |
| Defence Against the Dark Arts | nobody | **no** | – | the Defence classroom, empty |
| Astronomy | nobody | **no** | – | the tower’s top |
| Divination | nobody | **no** | – | none: “Professor Trelawney saw you coming. Not today.” |
| History of Magic | nobody | **no** | – | none |
| Care of Magical Creatures, gamekeeper | Hagrid | yes | Lane B’s | his hut |
| Flying | Hooch | yes | Lane B’s | the lawn |
| Ancient Runes | nobody | **no** | – | none |
| Arithmancy | nobody | **no** | – | none |
| Muggle Studies | nobody | **no** | – | none: “The Muggle Studies corridor. Not today.” |
| Matron | Pomfrey | yes, drawn as nobody (`cast: null`) | – | none: “Madam Pomfrey is busy. Not today.” |
| Librarian | Pince | yes | Lane B’s | the library |
| Caretaker | Filch | yes | Lane B’s | a Map spot only |
| The staff room | – | – | – | a Map spot only |
| The trophy room | – | – | – | “Filch has just polished it. Not today.” |

Seven teachers were missing outright, the matron had no figure, and only five of the staff had a room of their own. Lessons ran outside only: a classroom’s lesson door said “isn’t teaching just now” because nothing gave rooms a `lesson` hook.

## The plan, in three pull requests

Each stands alone and is green.

### 1. Everyone on the roster (`claude/hogwarts-staff-7`)

- **The timetable** (`rules/timetable.js`, pure, tested): every subject with its teacher, its room and its periods on the two kinds of weekday (the students’ three periods; Astronomy at night on the tower). `nowOrNext(subject, time)` says the lesson under way or the next, for a door to say.
- **Their days** (`rules/people.js`): `timetabled(id, …)` builds a teacher’s weekday from the timetable: breakfast at the high table, the office, the classroom a quarter of an hour before each period, back to the office after it, lunch, the office hour before supper, supper, the evening (a book in the library, a round of the upper corridors, the staircase), then bed. Each has a Saturday of their own: McGonagall and Flitwick at the pitch, Snape in the Restricted Section, Lupin and Babbling at the stone circle, Sprout in the pumpkins, Burbage down in the village at the post office. Trelawney comes down for supper only; Binns comes down for nothing and drifts to the staff room of an evening; Sinistra sleeps late and teaches on the tower after dark.
- **New on the roster**: Lupin (Defence), Sinistra (Astronomy), Trelawney (Divination), Binns (History of Magic, a ghost), Babbling (Ancient Runes), Vector (Arithmancy), Burbage (Muggle Studies); Pomfrey drawn at last. McGonagall, Snape, Flitwick, Sprout and Hooch move onto the timetable.
- **The Map’s spots** (`rules/paths.js`): the Transfiguration classroom and McGonagall’s office off the staircase’s east side, Snape’s office in the dungeons, the Defence teacher’s office, the History of Magic, Ancient Runes and Arithmancy classrooms in the west wing, Muggle Studies and the trophy room, Divination at the top of the North Tower. The Map’s footprints follow from the roster; `rules/atlas.js` names the new rooms.
- **The figures** (`cast/dress.js`): the eight without a figure of Lane B’s stand in one of Middle-earth’s bodies, as the cast always has, and wear what is built for them in code: a robe, a mantle or shawl, the headwear and the thing in the hand, chosen so each reads as a shape at ten metres. The cloth is painted on a canvas (a weave, a pattern of the subject’s own, a band at the hem). Everything is **fitted to the body**: `fitOf` measures the body as it stands (its bones’ heights, its girth band by band with the arms left out and with them in, its head), because the cast’s bodies are toy-proportioned and a robe drawn for a person sat inside them.

  | Who | Body | Shape at ten metres |
  | --- | --- | --- |
  | Lupin | Faramir’s | bareheaded, a long worn cloak, a battered case |
  | Sinistra | Arwen’s | tall, a tall hat, a brass telescope; midnight blue with stars |
  | Trelawney | Galadriel’s | a wide fringed shawl, a cloud of hair, great round spectacles, beads |
  | Binns | Bilbo’s | stooped, see-through (the ghosts’ material), a sheaf of notes |
  | Babbling | Rosie’s | short and broad, a wide flat cap, a stone tablet; runes on the robe |
  | Vector | Éowyn’s | tall and narrow, a square scholar’s cap, an abacus; black with figures |
  | Burbage | Arwen’s | a bun, a cardigan-coloured mantle, a furled umbrella; a check robe |
  | Pomfrey | Rosie’s | a starched white veil, a white apron, a medicine bottle |

- **Their words** (`rules/lines.js`): a line or two each in the voices the file keeps, and a `hello` for every member of staff.
- **The high table** (`rooms/plan/greatHall.js`): fourteen chairs where there were eight; Trelawney and Binns are not kept one.

### 2. A room for each (`claude/hogwarts-staff-7b`)

New lazy room modules on the room kit as it is, registered in `rooms/host.js`’s `LOCAL`, reached by the staircase’s landings where their doors already stood locked, and the Map’s spots marked `inside` the room. Each has two or three things only it has and something small to do or find:

- **The Headmaster’s office**: round, up a turning stair; the instruments that whirr and puff, the portraits of the old heads asleep in their frames, the perch.
- **The Transfiguration classroom and McGonagall’s office** (4th floor, east): desks in rows, the cage of things half turned, a tartan tin of biscuits in the office.
- **The Divination room** (6th floor, east, a ladder up through a trapdoor): round, hot, red-lit, pouffes and little tables, the crystal balls and teacups on shelves.
- **The History of Magic classroom**: a dusty lecture room, the empty armchair by the fire, a timeline on the wall.
- **The hospital wing** (1st floor, west): two rows of white beds, the matron’s cabinet.
- **The staff room**: the armchairs, the wardrobe, the pigeonholes.
- **The trophy room** (1st floor, east): the cases and the shields, a name to find.
- **Muggle Studies** (2nd floor, east): the plug, the telephone, the bicycle.
- **The caretaker’s office**: the filing cabinets of detentions, the confiscated things.
- **Snape’s office** off the dungeon, the **Defence teacher’s office** up its stair from the classroom, **Ancient Runes** and **Arithmancy** off the west wing.
- **A greenhouse you can go into** already stands on the grounds: greenhouse three is walked into from the lawn (`world/grounds/greenhouses.js`), and Sprout teaches there. No second one is built.

As built, part two’s rooms are `rooms/staff/*.js` on `rooms/staff/shell.js` (a square room’s shell; `teacher()`, which stands the teacher there when their day says so). The doors are the staircase’s landings (`rules/staircases.js`: 0w the staff room, 1w the hospital wing, 1e the trophy room, 2w History of Magic, 2e Muggle Studies, 3w Ancient Runes, 4w Arithmancy, 4e Transfiguration, 6e Divination, 7e the Headmaster’s office), and the back doors of the Transfiguration classroom, the trophy room, the Potions dungeon and the Defence classroom. Every room is told the world’s clock (`module.js`’s room context `clock`) so the teacher is there or not as the Map says.

### 3. Taught in their rooms (`claude/hogwarts-staff-7c`)

- Rooms get the `lesson` hook: the host is given `lesson`, and `module.js` starts a lesson there with the room’s walker and `floorAt` (`lessons.start(id, at, world)`); `world.step`’s room branch steps the lesson and routes the act key to it before the doors.
- A classroom’s door reads the timetable: “Professor McGonagall teaches here next at 11:06 on Tuesday”, or “Take your place” while the lesson is on (and a lesson may be begun out of hours for practice, as now).
- The lessons with a classroom move there (Charms, Potions, the boggart, the duel, the Patronus); two new short lessons, rules pure and tested: **Transfiguration** (a match to a needle: hold and release in rhythm, the change shown by stages) and **Divination** (a teacup read: pick the shapes in the leaves; Trelawney is sure of doom whatever you pick).
- What it earns uses what exists: house points (`rules/points.js`), the quests, and the site’s achievements (`hp-` ids through `tell('achievement')`): one for meeting every member of staff in their own room.

As built, part three:

- **Lessons**: `play/lessons.js`’s `start(id, at, world)` takes the room’s walk and floor; `module.js` gives the host `lesson` and steps lessons in the room branch through `play/classLessons.js`.
- **Doors**: `rooms/staff/lessonDoor.js`, on the Charms, Potions, Defence (the boggart, the Patronus), Transfiguration and Divination rooms.
- **New lessons**: `play/lessons/transfiguration.js` and `divination.js` on `rules/transfiguration.js` and `rules/divination.js`.
- **Earnings**: `play/school.js` hears `met` (a point the first time each, saved) and `lesson-in-room`. `Achievements.jsx` gains `hp-staff`, `hp-needle` and `hp-sight`.

## Limits kept

- This world’s own words and design: no actor’s likeness, no film’s set, prop, costume or dialogue. Names are the books’, as the repo already uses them.
- Budgets: a room ≤ 300 draws and 800k triangles on high; outside ≤ 400 and 1.4M. The new staff are not drawn outside by day (the walkers stand people only at night and in rooms), so the outside count does not move; the Great Hall gains six seated figures.
- Nothing is added to the first download: the dress is code, its cloth a 512 × 256 canvas a figure.
- No GPU here: no generated models, voices or clips. The eight dressed stand-ins are listed for Lane B’s pipeline on the owner’s PC.
