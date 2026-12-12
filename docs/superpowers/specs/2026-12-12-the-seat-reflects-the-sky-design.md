# The seat reflects the sky

The owner asked, on 2026-12-11: “Go and improve interior … the lighting and textures on the ship not blurry but reflectioins adn stuff and physically based rendering (PBR), global illumination, and real-time reflections / Look at bfengine and bf-web @github to see how we ahev done it for the bf2 port and how we can use it here / Make sure it’s performant and communicate with other sessions”. The ship’s outside (its paint, its textures, the light it takes from space) is the PBR session’s lane. The intro’s cockpits are the intro session’s. This design covers the cockpit from the pilot’s seat on the universe map: `src/components/cockpit/flightCabin.js` and the seat’s frame in `src/components/universe/scene.js`.

## What is wrong today

- The seat’s metal and glass reflect a sphere painted once, as the cockpit is built (`cockpit/cabin.js`, from `probeLook.js`’s window shapes). The star stays where it was when you sat down. Turn the ship, and the cabin’s key light (`rigLights.js`) moves round the cabin, but the glint on the levers and the dash stays put.
- In space, the RV’s cabin reflects its intro’s desert sky (`vehicles/rv.js` loads `jasper.hdr` onto every material). Its gauge glass shows a yellow-green glare that has nothing to do with the map. A shot is in [the evidence](../evidence/crewed-ships/README.md#the-seat-reflects-the-sky-2026-12-12).
- Most of the seat’s pictures are read at three’s default of one tap at a slant. The dash and the floor seen along their length smear to their mips.

## How Battlefront II does it

The port’s engine lights an interior with LocalIBL: a cube taken at a point in the room, read box-projected, so a reflection lands where the wall it shows really is, not at infinity ([the research note](../../research/2026-12-11-cockpit-light-and-materials.md)). The intro session brought that to the intro’s cockpits in `cockpit/liveProbe.js`: a half-float cube, box-projected over the cabin’s bounds, with Fresnel on the canopy glass. The seat reuses it as it is.

## The design

### The probe in the seat (`flightCabin.js`)

- On the levels with a probe (`seatProbe.js`’s `SEAT_PROBE.size`: 64 at mid, 128 at high and ultra), `prepareFlightCabin` makes a `createLiveProbe` on the seat’s own scene. Low gets none. Nor does the node renderer, which has no cube target here yet. The cruiser gets none: its cel paint reflects nothing.
- It takes the first cube behind the blink, of the sky alone, fits the cabin’s lit materials to it (`fit()`), and only then warms the shaders. So the first frame in the seat compiles nothing new. The cabin comes into the next cube, taken a face a frame from the first frame in the seat, its shaders made by then. Taken with the cabin in it, as the intro takes its first, every cabin material was compiled twice: once unboxed and all at once to be drawn into the cube, in the middle of the flight (ten standard materials and their depth shaders in the Falcon, the frame guard’s count in development), and again boxed in the warm.
- With a live probe the painted sphere is not made: it would be replaced before it was ever seen.
- A vehicle’s own environment (the RV’s desert) is taken off its materials in the seat, so they read the live cube. The vehicle still owns that texture and frees it.
- Every picture under the cabin is read at the level’s anisotropy (`SEAT_PROBE.aniso`, capped by the GPU): 8 at mid, 16 at high and ultra.
- The boxing changes only how a surface reads its reflection, never where its vertices are. So a part the seat’s depth cover (`lib/three/depthMask.js`) could take before, it can take still: `liveProbe.js`’s `boxed()` marks it `maskSafe`. Without that, the cover took nothing, and the frame rose from about 127 to 180–267 ms in software GL.

### What is outside (`seatProbe.js`)

- The map keeps its one live environment (the PBR spec’s rule: one live probe on the map). The seat’s cube never draws the map again. Its outside is a scene whose only content is the map’s environment as its background (`createSeatSky`), turned into the ship’s frame. The background is sampled along M(e)ᵀ·d (three r186), with e the inverse of the ship’s turn, so a direction d in the cabin reads the map’s environment at shipQ·d, the same direction the rig’s key comes from (`rigLights.js`’s `shipLight`).
- The cabin is drawn into each face by the near camera at the pilot’s eye. A face costs one background draw plus the cabin’s draws within it.

### When it is taken again

- `seatProbe.js`’s `retake` (pure, tested) takes the cube again when:
  - the key’s direction in the ship’s frame has turned past 0.1 rad;
  - the map’s environment is a different texture;
  - three seconds have passed.
- A retake is drawn a face a frame (`face()`), six frames for the whole cube. The sky is turned once a cube, not once a face.
- The map’s environment is freed as its next is made (the PBR session’s `skyReflect` captures every 3 s on high and 6 s on mid, and frees the last at once). So the seat reads `scene.environment` as each cube begins, keeps it no longer than the cube, and a capture made mid-cube is swapped in for the faces still to take (`createSeatSky`’s `swap`). A capture is a new environment, so the seat takes one cube a capture.
- Between retakes the seat draws nothing extra.
- While a face is drawn, the renderer’s shadow map is held as the frame cast it (`createSeatProbe`’s `shadows`): three casts a scene’s shadows again with every render, so each face would have cast the cabin key’s shadows again. It is held only once every light in the cabin that casts has a map: the first cube can start before the seat’s first frame, and a shadow sampler with no map is a GL error on every draw (43 of them in the first try).

### The light’s strength

The cabin reads the cube at the vehicle’s `liveIntensity`, or its `envIntensity` (0.35 when it has none), as the intro does. The background is drawn at intensity 1. The map’s environment is already balanced against the map’s light by whoever makes it (`skyReflect`, gain 2 under the star’s glint and the fill, read by the hull at `scene.environmentIntensity` 1), so the seat inherits that balance and has none of its own to drift. The PBR session agreed both handles on 2026-12-12: `scene.environment`, and intensity 1.

## What is tested and how it is checked

- `src/components/universe/seatProbe.test.js`:
  - the retake’s three triggers;
  - the levels by tier and renderer;
  - the sky’s turn against shipQ·d;
  - a whole cube turns the sky once.
- `src/components/cockpit/flightCabin.test.js`:
  - the probe made, taken, fitted and only then warmed;
  - the cruiser gets none;
  - a vehicle’s own environment cleared but not freed;
  - boxed materials stay maskable.
- `docs/superpowers/evidence/crewed-ships/seat.mjs` measures the seat in flight with the cover on and off. The probe’s cost goes in [the evidence](../evidence/crewed-ships/README.md#the-seat-reflects-the-sky-2026-12-12), with before-and-after shots of the Falcon, the X-wing and the RV.
- In development, `window.__tpNoLive = true` before the map is made keeps the painted sphere, for a before and after.

## Not in scope

- The ship’s outside, the map’s environment, SH light and the hero’s shadow: the PBR session’s.
- The intro’s cockpits and `liveProbe.js` itself: the intro session’s. The box GLSL is to move to `lib/three/light/boxReflect.js` in the PBR session’s lane. The seat reads it through `createLiveProbe`, so the move needs no change here.
- The galaxy’s seat, which prepares its cabin through the same `prepareFlightCabin` but passes no `live`: a follow-up once the map’s seat has been seen on a real GPU.
- A gunner’s station (`ride/`), drawn the same way: also a follow-up.
