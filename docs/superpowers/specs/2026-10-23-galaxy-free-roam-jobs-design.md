# Free roam with something to do: jobs

The owner, 2026-10-23: “star wars worlds will change as we incorporate
battlefront; for now make it so free roam we can do stuff”.

A galaxy world’s free roam had its quests (each paid once and done for
good), its places to find, and on a war world the ground war’s raids and
posts. Once the quests were done there was nothing to take on, and on a
world off the war map nobody came at you at all.

## Jobs

A board of three jobs, always there in free roam on a world’s ground
(`surface/jobs.js`’s `jobsOn`: no mission, not Cloud City’s clouds), taken
one at a time and paid every time. Each job is a quest in `quests.js`’s
shape, so the scene runs it as it runs the world’s own: the beam, the
compass, the step’s text, the spawns and their heads. Nothing new draws a
job; only the board is new.

- **Bounty**: three to five of the world’s foes at a place, all brought down.
- **Salvage**: four crates at a place, sometimes with two foes on them, and
  back to the ship. Out on open ground the crates lie round a downed ship
  (`wayside.js`’s `wreckOf`, the far places’ own: an X-wing, a Y-wing or a
  TIE with its smoke), laid as the job is taken and left there, as the
  wayside’s are.
- **Courier**: a parcel from by the ship to a place, in a time the run
  allows with some to spare.
- **Speeder run**: on one of the world’s own speeders (the landspeeder, the
  speeder bike), a loop of seven gates in time.
- **Patrol**: out to a place, an ambush there that comes for you, and back.

The world gives each job its parts:

- its **places** within 70 to 380 m of you first, else open ground there
  that is dry, in the world’s reach, clear of what is built and not steep
  (the scene’s `jobOk`);
- its **foes**: the gunmen its own quests send at you, tuned as they are
  there (no bosses: no blade, no shield, nothing over 4 hp), never your own
  side’s (sworn to the Empire, no bounties on stormtroopers), the war’s
  holder where it is your enemy, in the world’s uniform; hired guns where
  there is nobody else;
- its **speeders**, where it has them.

A board is made the first frame you are on your feet outdoors
(`jobPlay.js`’s `ready`) and again from wherever you are once a job is
done, with new ids, so the next three are near where you ended up.

## The page

The quest box shows **J Jobs · 3** beside **Q Things to do**; J and Q
both open the list, which has the board under the world’s quests (each
with what it pays). A job done pays the wallet’s `jobDone` (120 credits
and 30 xp) times the job’s `pay` (1 or 2), every time, and goes in no list
of what is done. The guide’s keys say J.

## Free roam from a mission

The battle picker’s Free roam only shut the picker, so choosing it from a
mission kept the mission on. From a mission it now goes to the world in
free roam (`?mode=free`).

## Checks

`jobs.test.js` makes a board on every world you walk on and holds each job
to the quest rules and its spawns to dry ground; `jobPlay.test.js` holds
the board’s keeping. A probe in a browser lands on Tatooine in free roam,
reads the board, takes a job, finishes it and reads the next board.

## The second pass (2026-12-05)

The lanes’ design of that day (`2026-12-05-worlds-space-sky-free-roam-design.md`,
lane R2): there should always be something to do and a way to find it, a
job should pay more than the wallet, and the HUD should be the house’s.
Played as a visitor on Lothal, three things were missing. The ground has no
edge, and holds a camp, a wreck, an outpost, a ruin or a town in about half
its kilometre squares, but nothing told you so and nothing remembered that
you had been. A job named a place and never said how far it was or which
way, and with it behind you its mark left the compass. And the tenth job
paid what the first did.

### What you find stays found

`surface/finds.js` (pure, tested) reads the same `waysideAt` the scene lays
its things from. A place is found as you walk up to it (42 m of its middle,
70 of a town’s), once: a toast with its name, the wallet’s `found`, and its
region kept under `tp-galaxy-finds` (`{ [world]: ['rx,rz', …] }`, a new key,
only ever added to). The compass has a pool of five marks for the nearest
of them within 2.2 km, at most two not yet found (a question mark and how
far, in the job’s gold) and the rest by name. A mark keeps its slot while
its place is near, so a label is written once. The World tab counts them.

### One more job, from further out

Under the board’s three, one more where the ground holds a place between
380 m and 2.4 km off (`jobBoard`’s `waysides`, drawn after the three, so
they are the same with or without it):

- **Scout**: something sighted, not yet found. Go and see. It pays 2, or 3 past 1.2 km.
- **Raid**: a gang holding a camp or an outpost: out there, then all four brought down. One more than a scout’s.
- **Strip**: a downed starfighter’s four parts, picked up where it lies.

Every job carries `to` (where it first sends you), and its row says “320 m
north-east” from where the board was made. The line for what you are on
says how far it is now, written by the compass into the element the page
holds, and its mark never leaves the bar: behind you, it waits at that
side’s end.

### More than the wallet

`surface/jobRank.js` (pure, tested). **Standing**: the jobs done on a world
are counted under `tp-galaxy-jobs` (`{ [world]: n }`, a new key, only ever
counted up), and the count is a rank there: Stranger, Hired hand at 3,
Trusted at 10, Known all over at 25, each paying one more `jobDone` on
every job. The board says where you stand and how many to the next; the
toast says so the job you rise. **War points**: a bounty, a patrol or a
raid whose foes were the war’s holder’s (`war` on the job), done by someone
sworn against them on a world where the war counts their side’s points
(`gcw.js`’s `scoresAt`), adds one point there (an intercept’s) and pays the
wallet’s `warPoints` through the page’s carry, as an assault’s do. Rank in
the war is that war’s own ladder, which those points climb.

### The board

`JobBoard.jsx`. A list beside the play, not a screen over it. Opening it
frees a locked pointer and puts the keys on its first row; 1 to 9 take a
job and the arrows walk the rows (kept from the game while the list has
them); shut, the keys go back to the canvas. Its head stays as the rows
scroll, so Close is never scrolled away (J used to open it with Close out
of view). On something already, the rows are held and the head says what,
with Drop it beside it. Quiet, a note says a new board is up (“J Jobs · 4
on the board”) for seven seconds and goes, as the count of places does; on
a touch screen it is the button.

### Numbers through refs

A timed step said its seconds once a second through the page’s state, which
drew the whole page again; the compass wrote every mark’s distance several
times a second whether or not it had changed, and looked each mark’s parts
up every frame. Now the seconds and the distance are written into elements
the page holds, and a mark’s words only when they change
(`compassBar.js`). The compass sits on a scrim: its letters went over a
bright sky.

### Checks

`finds.test.js`, `jobRank.test.js`, `compassBar.test.js`, `JobBoard.test.jsx`,
`QuestLine.test.jsx`, and more of `jobs.test.js`, `jobPlay.test.js` and
`WorldTab.test.jsx`. `scripts/jobs-check.mjs` now also reads how far each
row says, takes a job by its number, checks the line and the compass for
it, counts the standing, walks out to the far ground and finds something
there, and with `PHONE=1` does it as a touch phone and checks nothing of
the HUD lies under the stick or the thumbs.
