# G on the Star Destroyer

PR: https://github.com/tilakpatell/tilakpatell.com/pull/3506 (fcecd018f4, draft, not merged; CI pending at hand-off)

Cause: flightHud.js passed {el,last} records to fightDeck for the caution line, so the first caution threw every frame and the universe fell back to the flat map.
Fixed: that; the caution SVG icon never showing; the deck bar covering the Menu row, crew line and look prompt.
Tests: src/runtime + src/components/universe 9408 pass, 17 fail (same 17 without the change); build and docs-check pass; full npm test not run.

Left open:
- Lock line under the sight now shows for the first time; overlaps the hull and repeats the lock tag.
- /models/galaxy/bf2017/crew/vader.glb missing locally (gitignored), a trooper stands in; the same path on tilakpatell.com returns 404 (site may serve it from another asset host: not checked).
- WebGL "texture format / sampler type" warnings at load on the universe map; none in 5 steady frames; not traced.
- Not checked: the live site itself (reproduced on the local dev server only), WebGPU, touch.

Proof: gal_101_press_g_isd_before_after.png

## Hold (HOLD_NOTE.md)
PR #3506 is now a DRAFT titled [HOLD — waits on origin/agy/calm-and-combat-hud]. Do not merge.
That branch (b0de202795) still has the crash (p('.fight-caution')), and touches flightHud.js, fightDeck.js(+test) and shipSwitch.css; git merge-tree shows no conflicts with this PR.
While held, the live site stays broken on G. The crash fix merges cleanly into main on its own if the owner wants it shipped first.
The deck-bar CSS should be re-checked after that branch lands (it also edits shipSwitch.css).
