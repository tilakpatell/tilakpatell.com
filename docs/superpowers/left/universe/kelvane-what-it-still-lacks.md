# Kelvane: what it still lacks

From the lane "Atlas worlds, originals" (2026-12-16), against the world audit (the nine parts every planet is held to, pull request 2964) and the owner's word on its first sheet: “the terrain needs so much work and it looks bland … as if we land and walk around it's supposed to look AAA”. Kelvane (`src/lib/land/flight/named/kelvane.js`) is off until these are answered:

- **The ground at eye level.** From 300 m the ice reads as pack ice cut by melt channels. Low over it, at Low and at High alike, it is one soft blue-white with no grain, no snow, no drift and nothing lying on it. It wants its own 4K materials read from its row (the design's `materials` block) and cover at eye level (the ground and cover lane; the snow and weather lane).
- **Seating.** Each piece of the camp stands level on ground that falls 3 m in 100: one edge a little in the ice, the other a little over it. No pad is cut, no snow banks against a wall, no contact shadow at Low.
- **Violet at arrival.** As the flight opens, everything of the site's that stands on a named world (the ship, a cabin) is tinted violet, then turns to its true colours once the light is first asked again: about 100 s in software drawing at Low with the frame developed (`?develop`), longer at High, where a frame takes many seconds; on a graphics chip likely a moment, not yet seen. The lane of pull request 2958 has been told.
- **A scan's own apron.** The Glass Garden's pillars are a real scan, and each stands on the patch of trodden snow it was scanned with: a ragged white sheet on the ice, plain from the air.
- **No life, no people, no traffic** (the living cast): a camp wants its cutters, the crawler moving on the haul road, smoke from the stove pipes.
- **Lamps that light.** Each lamp's glass glows by its own emission map; none is a light on the ice round it, and night has not been pictured.
- **Nothing that stands casts a shadow on Astra's ground.** Seen at 3840 by 2160 on the owner's RTX 5090, Ultra and Low (runs 49786224191 and 49786242512): no cabin, mast, wall or ship has a shadow on the ice or a contact shade under it, so each reads as set down on a picture. The site's things and Astra's ground are drawn in separate passes; the ground's lighting lane has it.
- **Far things draw saturated blue**, and at Ultra one frame from beside Lantern Station had the whole station violet: the light on the site's things with distance, and where it has not been asked again (the flight's light).
- **The camp is thin.** Thirty things on open ice, with no path trodden between them and nothing small lying about.
- **Not seen on foot or from orbit.**
- **No door**: [worlds new to the site](worlds-new-to-the-site-what-is-left.md).
