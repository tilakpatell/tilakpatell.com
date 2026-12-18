/* global agent, parallel, phase, log, args */
// A workflow for one piece of a world, to copy. It is the shape of Tatooine's own (the town, the scanned
// cliffs, erosion and weathering, 17 December 2026): three makers at once, one who joins their work,
// one who writes it down and opens the pull request. Run it from the manager's session with the
// Workflow tool, passing args such as:
//   { "world": "hoth", "piece": "ice-walls", "M": "C:/Users/tilak/hoth-master",
//     "worktree": "C:/Users/tilak/src/tilakpatell.com/.claude/worktrees/hoth-ice-walls" }
// Fill every <...> in the prompts. Keep the owner's words exact.
// The real scripts end with `return { made, joined, written }` so that the manager gets the results
// back; add that line when you paste this into the Workflow tool. It is left out here only because
// the repository's lint refuses a `return` outside a function.

export const meta = {
  name: 'world-piece',
  description: 'Make one piece of a world in Houdini with three makers at once, join it, and write its page',
  phases: [
    { title: 'Make', detail: 'three makers at once, each with its own files' },
    { title: 'Join', detail: 'one builder puts the three together and renders two frames' },
    { title: 'Write', detail: 'the guide page and the draft pull request' },
  ],
}

const A = typeof args === 'string' ? JSON.parse(args) : (args ?? {})
const WORLD = A.world ?? '<world>'
const PIECE = A.piece ?? '<piece>'
const M = A.M ?? '<M>'
const W = A.worktree ?? '<worktree>'
const BRANCH = `claude/${WORLD}-${PIECE}`

// Everything every agent needs, in one block. Each agent knows only what it is given here.
const COMMON = `You are a builder. You and four others make ${PIECE} for a photoreal ${WORLD} in Houdini, at true size, for the website tilakpatell.com. Three of you start together, then one puts the work together, then one writes it down.

The owner's words: "<exactly as he wrote them>".

## Where this stops, so that nobody's work overlaps
- <each neighbouring part, and what is theirs and what is yours>
Read the others' folders and never write in them.

## Places
- ${M}/PLAN.md: read only its top part, "Scale", "The frame, the units, the folder" and "The graphics card and the PC". Read the last 30 lines of ${M}/NEWS.md before each piece, render and push.
- ${M}/${PIECE}/ is this piece's own folder: work/ for anything temporary.
- USD and Houdini use metres, y up: (east, up, minus north).
- Git: the worktree ${W}, branch ${BRANCH}, only in scripts/houdini/world/${PIECE}/ and scripts/houdini/world/recipes/${WORLD}/${PIECE}.json. Add only your own files by name, commit at each working step, push with: git push -u origin ${BRANCH} (git pull --no-rebase first if somebody pushed). Never force, never skip the hooks, nothing to main. If git says index.lock exists, wait ten seconds and try again. No AI model's name in commits or code.

## Tools
- Houdini 22.0.508 in "C:/Program Files/Side Effects Software/Houdini 22.0.508/bin" (hython.exe, husk.exe). Python: C:/Users/tilak/houdini-terrain/venv/Scripts/python.exe.
- Renders only through the stage's render command (scripts/houdini/world/stage/render.py), which adds the camera's response and the air, so every picture you show goes through it.

## The PC is shared with other sessions and with the owner
- Every heavy job through: python -I C:/houdini-space/tools/take_place.py <lane> "<what>" <minutes> <solve|pictures|card> --log <file> -- <command>. Read C:/houdini-space/QUEUE.md first.
- Start programs with: OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 MKL_NUM_THREADS=4 NUMBA_NUM_THREADS=4 HOUDINI_MAXTHREADS=4 nice -n 10 <program>. Karma: --frame 1 --frame-count 1 and KARMA_XPU_DISABLE_EMBREE_DEVICE=1.
- Never stop a program you did not start. No npm test and no npm run build. Times in UTC.
- Downloads: CC0, public domain or CC BY only, each in its own empty folder with a credit.json. Never print a key.

## What makes it real
- Every mark and every thing has a cause, and a true size with its source.
- Large, middle and small form together, from metres to millimetres. Nothing smoothed: that is how the wax look happens.

Spend your effort on making, not on checking. No sub-agents and no written reviews. Look at your own picture beside a real photograph, name the worst thing in it, fix that, at most five rounds. Pictures at most 1,600 pixels wide plus one crop at full size, with a person 1.8 m tall for scale.`

// What every agent hands back. The next agent gets it as JSON in its prompt.
const OUT = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'What exists now and how it was made, in at most 200 words' },
    files: { type: 'array', items: { type: 'string' }, description: 'Full paths the next builder needs' },
    frames: { type: 'array', items: { type: 'string' }, description: 'Full paths of the best pictures' },
    still_wrong: { type: 'array', items: { type: 'string' } },
    numbers: { type: 'array', items: { type: 'string' }, description: 'Settings and measures that worked, with the source where there is one' },
    for_others: { type: 'array', items: { type: 'string' }, description: 'What another session should do or change' },
  },
  required: ['summary', 'files', 'frames', 'still_wrong', 'numbers', 'for_others'],
}
const builder = (label, phaseName, effort = 'high') => ({ label, phase: phaseName, schema: OUT, effort })

phase('Make')
// Three makers at once. Each owns different files, so they cannot collide in one worktree.
const made = await parallel([
  () => agent(`${COMMON}
## Your piece: <the plan as data>
<what to make, its numbers and their sources, its output path, and what is done>`, builder('plan', 'Make')),
  () => agent(`${COMMON}
## Your piece: <the kit>
Look at the real thing first, six searches at most, and keep measured sizes with their sources.
<what to make, from which scans, at which size, its output path>`, builder('kit', 'Make')),
  () => agent(`${COMMON}
## Your piece: <the list of who and what stands there>
<rows with size, source, place and maker; the orders for the models lane>`, builder('cast', 'Make')),
])
log(`Made: ${made.filter(Boolean).length} of 3.`)

phase('Join')
const joined = await agent(`${COMMON}
## Your piece: put it together, and two frames that could be photographs
What the makers did: ${JSON.stringify(made)}
1. Put their work in one layer, ${M}/${PIECE}/${PIECE}.usd, over the stage. Check that the stage reads every part's own file and not a stand-in (${M}/stage/layers.json).
2. Render <two shots> in <a light> at 1,600 pixels, beside a photograph each; fix the worst thing, at most five rounds.
3. Publish: a new version folder, the name others read pointed at it, and one line in ${M}/NEWS.md.`, builder('join', 'Join'))

phase('Write')
const written = await agent(`${COMMON}
## Your piece: write it down and open the pull request
What the others did: ${JSON.stringify({ made, joined })}
1. Write docs/worldmaking/${PIECE}.md in the worktree for someone who makes another world: step by step, with the commands, the numbers that worked and their sources, where every asset came from and its licence, how long each step took and how much memory, what went wrong and why, and what changes on another world. Mark every recipe proven, in test or planned. Follow docs/DOCUMENTING.md.
2. Put the best pictures on one sheet, a JPEG of at most 3 MB, and upload it under a new name to the bucket's progress prefix.
3. Commit, push, and open a DRAFT pull request from ${BRANCH} with the sheet in it and a plain title. End its text with this line: 🤖 Generated with [Claude Code](https://claude.com/claude-code)
Put the pull request's address first in "files".`, builder('the guide page', 'Write', 'medium'))

log(`Pull request: ${written?.files?.[0] ?? 'not opened'}. Still wrong: ${JSON.stringify(joined?.still_wrong ?? [])}`)
