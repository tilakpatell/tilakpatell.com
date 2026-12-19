# A generated star stands inside the Sun’s system

Found while tracing the ships’ light (2026-12-16), and half settled the same day: the key no longer goes to it (`lighting.js`’s `ranked` weighs a generated star against the Sun by the light that arrives; [landed](../../landed/universe/2026-12-16-the-sun-keeps-the-key-through-its-own-system.md)). What is left is the endless universe’s: generated systems stand inside the Sun’s own (`E:-1,0:0`, radius 142, 5,400 from the Sun’s middle; another a few thousand from the main belt, 2.4 of Earth’s orbit out), because `expanse/gen/keepOuts.js`’s `SUN_KEEP` is 8,000 where the Sun’s system reaches the heliopause, `orbitOf(120)`. Inside the heliopause there is one star. To decide: the keep-out’s size (the heliopause, or the outermost thing drawn), and what it costs the saved links to generated systems that lie inside it.

Seen with `window.__universeDebug.expanse.stars()` after `__universe().pose('falcon-sun')`.
