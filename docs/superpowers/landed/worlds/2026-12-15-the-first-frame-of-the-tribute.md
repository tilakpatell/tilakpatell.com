# The HUD arrives with the tribute

2026-12-15, `codex/smooth-reveal`. The first run of `CHECK=1 node scripts/reveal-check.mjs invincible minecraft` on software GL found four requests in Invincible’s first second and eight as the Minecraft tribute began.

Invincible fetched the pack index 2 ms after the first frame and three scripts for the map’s device check 898–900 ms after it. `src/components/worlds/WorldGate.jsx` and `usePack.js` skip the index when the visitor has kept “Always load” and no card needs it. `src/App.jsx` and `src/lib/viewWay.js` check the address before looking up the device for a Classic page’s map.

In `src/components/minecraft/Minecraft.jsx`, the crosshair, food, hearts and hotbar appeared on Play and fetched eight pictures in the next 578 ms. `hudSprites.js` puts their 2,672 bytes in the tribute’s own chunk. Including air and both half icons for saved games brings the total to 2,958 bytes of WebP before encoding. The test compares each embedded image with its original file.
