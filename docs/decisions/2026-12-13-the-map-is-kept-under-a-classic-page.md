# The map is kept under a classic page, and the veil lifts on a drawn frame

## Context

The owner, 2026-12-13: “theres a option in the ui ux and nice area to switch from that to the website etc. Some people like universe website others just website and then someitmes they wanna swtich etc. Make it seamless and without loading so it looks super nice” ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part G; [the veil’s decision](2026-12-07-the-two-views-meet-under-a-veil.md), which this builds on).

Measured first, as it was (`scripts/view-way-measure.mjs`, the production build, software GL, quality low, the median of three; [the evidence](../superpowers/evidence/two-sites-a-step-apart/README.md)): to the map 5.4 s a first time and 4.4 s a second, the “Charting the universe” page seen through the lifting veil every time; back to the classic page 1.9 s. Leaving the map unmounted it on the next tick (`useWorld.js`), so every return made the scene, its shaders and its first frame again. The veil lifted 120 ms after the page committed, which for the map is its loading page. Nothing fetched the map’s code while a classic page was read.

Four ways to keep the map were weighed:

1. **Keep the map’s page mounted under the classic page** (hidden, its world paused). The page is a route’s element: keeping it means the router renders two pages at once, and the map’s page (its HUD, its wallet, its menus, its keys) would have to learn to be hidden everywhere it listens. Every later change to that page would have to keep the rule.
2. **Park the world, let the page go** (chosen). The runtime already moves a world between pages (`rt.adopt`, built for a handover across a route change) and a page already adopts a world of its module made for the same thing (`adoptable`). The scene reads the page’s refs through its props, which `update` replaces, so a new page’s HUD is written to as the old one’s was.
3. **Keep a picture, not the world**: a last frame under the veil while the world is made again. It hides the wait and saves nothing, and the ship in the picture is not the ship.
4. **Make the map ahead, unseen, on every classic visit.** Seconds of shader work under a page someone is reading, and a graphics context held for a visitor who may never switch.

## Decision

A world whose module says `park: true` (the universe map alone) is parked as its page goes, not let go (`src/runtime/park.js`, `runtime.js`’s `park`). Parked, it is whole on the graphics chip and still: no frame, no input, its canvas out of the page, and the scene’s own `park(true)` drops the keys, the controller’s poll and its sounds and stops its clock as a hidden tab does. The page that shows it again adopts it and it draws on its next frame, the ship where it was. It is let go after ten minutes unseen (two on a device with 2 GB or less), once the tab has been hidden three minutes, when the page’s memory is 85 % spent, when a reload is asked of it, and at once when another world mounts, which takes the one renderer.

The veil lifts on a drawn frame, both ways (`liftAt`, proved in `proofs/Proofs/ViewWay.lean`): the map once it says it is drawing, a classic page once it is laid out, scrolled to where it was left and painted. Where the map still has to be made the veil stays (90 s at most) and says how far along it is, in the loading card’s own words, so the map’s loading page is not what it lifts on.

On a classic page, on a device that may have the map and would not be asked first (`mayFetchMap`: never a phone, not with 3D off, not on a limited budget or with Data Saver on), the map’s code is fetched at idle (its page, its scene, the renderer), and the ship’s model as the switch is reached for. The map itself is not made ahead (way 4).

The switch says where it will put you before it is pressed (“Universe · the Experience station”, “Classic · the Experience page”: `switchSays`, a caption under the face and the veil’s line), has a key of its own on both sites (the backslash, in the guide), and the classic page keeps its scroll across a visit to the map (`lib/viewScroll.js`).

## Consequences

A second switch to the map shows it in 1.2 s where it took 4.4 s (the same build and machine), with no loading page, and nothing is made again: the check knows the canvas. A first switch still waits on the map being made, under the veil with a bar; in software GL that is no shorter than before (the scene’s making is the wait, not its code’s fetch), and a real chip’s numbers are owed. The map’s memory stays on the chip for up to ten minutes under a classic page; a classic page’s own 3D (a hero’s scene) then shares the chip with it. A world reached from a classic page takes the renderer and the parked map goes. The scene keeps a rule: anything it starts that runs without a frame (a timer, a sound, a listener on the window) must stop in `park(true)`. The loading page’s chart is no longer seen on a switch; it is still what a link straight to the map, a reload or the front door shows. The browser’s Back across the views still has no veil, but finds the map kept and the page’s scroll.

## Revisit when

A real chip’s numbers say the first switch is slow enough to make the map ahead on a strong device; or the kept map is found to crowd a classic page’s own scenes on a small chip; or the map moves to the node renderer, whose device and pipelines are kept differently.
