# The universe is photoreal

## Context

The owner, 2026-12-14, comparing the site with Astra: “I dont like this house look … I just want it like astra”; “get rid of budgets … and dropping res under load unless the … laptop is shit”; “make sure u communicate this to all sessions that we want it photorealistic”; “photorealistic with amazing 4k-8k quality it should aim to work for apple m chip macs but also 5090 rtx and scale it properly but it should be photorealisitc regardless. It shouldnt look … like 2010 game”. And of Battlefront: “just exclude battlefront engine and stuff”, but “anything thats not battlefront but uses battlefront assets it includes”.
 He gave the modern Grand Theft Auto games as the reference for how it should read, and asked that the universe “use NASA maps and stuff to make it look amazing and incredibly high res”.

Three things stood against it. The house look ([its decision](2026-12-06-the-house-style.md), [its design](../superpowers/specs/2026-10-07-house-look-design.md)) replaced shade with a colour, made a Lambert by default and mapped tone with Neutral, after illustrated sites. The budget table (`src/lib/budgets.js`) capped High at 3,000,000 triangles, 700 draw calls, 60 MB of models and 400 MB a visit, and Ultra at 1,500 calls, 240 MB and 1,200 MB. And `src/lib/three/pace.js` and the shared renderer’s watchdog drew a busy scene softer on every device, the runtime’s down to 0.67 of its ratio.

## Decision

Photoreal is the site’s direction, written as an owner’s standing rule (`docs/health/RULES.md`, “Photoreal”) so every session reads it. It covers everything drawn but Battlefront’s own engine (`bf2-web`); the game’s assets used anywhere else are covered.

The universe goes first. `src/lib/three/house.js` and its twin gain a physical look, `PHYSICAL`: three’s own light with no shade colour laid over it, a standard material where one is made, the filmic tone mapper at the world’s own exposure. The universe map (`src/components/universe/scene.js`) and the planet flight (`src/components/expanse/flight/module.js`) take it. High and Ultra lose their ceilings on triangles, draw calls, the models’ megabytes and a visit’s. A device drawn at High or Ultra keeps its sharpness under load (`src/lib/device.js`’s `holdsSharp`, read by the pace and the watchdog); Low and Mid, where Auto puts a weak chip, soften as before.

## Consequences

- The map’s ships and stations and the flight’s ground are lit by their lights alone. The space light’s fill in shade (`src/lib/three/light/finish.js`) rode on the house’s shade and goes with it on the map until it is rebuilt as light, which is owed.
- A capable machine that runs late stays sharp and loses frames instead. A scene’s own `shed()` is still asked first.
- A visit on High or Ultra may fetch more than 400 MB.
- The other worlds are still on the house look. Each moves by spreading `PHYSICAL` into its look, the models after an audit.
- Not measured on a graphics chip: these containers have none. Frame times on an Apple M-series Mac and an RTX card are owed.

## Revisit when

A frame time measured on a real chip shows High cannot hold its sharpness, or the owner names a world that keeps a drawn look.
