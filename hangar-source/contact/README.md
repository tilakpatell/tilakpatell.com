# Contact station, “the comms array”: source hand-over

The fifth station of the showing copy. Pictures and this note here; code in `../app/`. Three.js r170, WebGL 2, not wired into the site.

## Run it

Serve `../app/` over http and open `#contact`; `#contact-listen` opens it at a stop. `tools/test_st.mjs` with `ST=contact` is the behaviour check. The tools serve `../app/` themselves and want a local three r170: `npm i three@0.170.0` in `app/`, or point `THREE_DIR` at one.

## What is where

| file | what it holds |
| --- | --- |
| `app/js/stations/contact_plan.js` | the boxes, the dish, the bay, the three channels, the thirteen worlds and their booths, coordinates and signals, surfaces, the things-to-do list |
| `app/js/stations/contact.js` | stops, the bay, lobby, the control room and its operators’ platform (`floorY`), the dish, exterior, zones |
| `app/js/stations/contact_wings.js` | embassy row and its envoys, the lounge, the post room, the listening post, the view room, the screen room |

## The plan

Metres, Y up; mouth to −z, the walk to the screen straight along +z at x = 0.

| room | x | z | height | reached by |
| --- | --- | --- | --- | --- |
| hangar bay | −36 … 36 | −104 … 0 | 24 | the mouth, 50 × 16 |
| lobby | −6 … 6 | 1.2 … 9.2 | 5 | door from the bay |
| lounge | −20.2 … −7.2 | 1.2 … 9.2 | 5 | the lobby’s west door |
| post room | 7.2 … 31.2 | 1.2 … 9.2 | 6 | the lobby’s east door |
| control room | −20 … 20 | 10.4 … 26.4 | 10, east wall glass | door from the lobby; aisle x ±2.5 |
| embassy row | −33.2 … −21.2 | 2.4 … 42.4 | 7, barrel vault | the control room’s west wall |
| screen room | −6 … 6 | 27.6 … 39.6 | 8 | straight on |
| listening post | −19.2 … −7.2 | 27.6 … 39.6 | 5 | west of the screen room |
| view room | 7.2 … 19.2 | 27.6 … 39.6 | 6, glass north and east | east of the screen room |

The dish (r 9) stands on an arm 20 m out of the control room’s east glass at (40 … 44, 18.4). The bay is the shared true-size bay (see the Résumé note); the figure stands at (−9.6, −50.4).

## What it shows, and where the words come from

- **Channels**: GitHub, LinkedIn and the site’s Contact page, from `PROFILE.links`. The site’s data has an email entry; it is not copied, and there is no phone number.
- **Control room**: five consoles on a raised platform; the middle one is “hello”, the quickest way to say it. Channel panels and signs; a beam of light moves on the floor; the dish turns outside the glass.
- **Embassy row**: thirteen booths under a barrel vault, one per world of the Universe, each with a generic emblem, an envoy (a suited figure) and its world’s coordinates; mail tubes run overhead.
- **Lounge**: a holotable, sofas, a shelf, “Always open”.
- **Post room**: three tube heads with capsules, one per channel; pigeonholes, an owl and two drones (generated models).
- **Listening post**: thirteen scopes, one per world, and a dial (±1, ±0.2, ±0.02 MHz, next and previous world); a world locks in within 0.05 MHz and the scope clears.
- **View room**: binoculars, a telescope (generated model) and a sofa at the glass, looking at the dish and the worlds beyond.
- **Screen room**: the Contact page, live on a canvas.
- **Things to do**: find the middle console, tune three worlds, send word by tube, take five envoys’ coordinates, watch the screen.

## Outside

The dish on its arm with a pedestal, azimuth and elevation and a beacon (it turns, and the outside, the control room and the view room all see the same turn); a ring of small dishes on the control room’s roof; a spine of thirteen lit masts on embassy row’s long roof, a mast a world; the view room’s glass, seen from outside as from in; a whip aerial on the listening post; the post room’s three tube vents. Rose and navy with a lit console blue.

## Effects this station adds

1. A dish built from a paraboloid with ribs and struts that follow the bowl (`dishMesh`, `strut`).
2. A barrel vault from a half `CylinderGeometry` scaled in its geometry.
3. Canvas textures cloned per scope, each with its own `needsUpdate`.
4. Two more models: `assets/drone.glb`, `assets/telescope.glb`, textures cut to 1024 (the owl is the Résumé station’s).

## Checked

Headless Chromium on SwiftShader: every stop on its floor, every way walkable, all 37 usable things run with no console error (`tools/test_st.mjs`, `ST=contact`). Pictures in `shots/` at the High level, 1000 × 562. Not measured: frame rate on a real GPU.
