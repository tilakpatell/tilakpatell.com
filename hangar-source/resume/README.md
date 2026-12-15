# Résumé station, “the archive”: source hand-over

The fourth station of the showing copy. This folder holds the pictures and this note; the code is in `../app/` (one runner, one shared kit, one module per station). Nothing here is wired into the site: three.js r170, WebGL 2, loaded from a CDN by import map. Fitting it to the site is the fitting lane’s work.

## Run it

Serve `../app/` over http and open `#resume`; `#resume-stacks` opens it at a stop. `tools/test_st.mjs` with `ST=resume` is the behaviour check. The tools serve `../app/` themselves and want a local three r170: `npm i three@0.170.0` in `app/`, or point `THREE_DIR` at one.

## What is where

| file | what it holds |
| --- | --- |
| `app/js/stations/resume_plan.js` | the boxes, the deck height, the bay, surfaces, the four seals, the things-to-do list, `onDeck()` |
| `app/js/stations/resume.js` | stops, the bay, lobby, the two-deck reading room, the archivist’s desk and its trail of lamps, exterior, zones, `floorY` |
| `app/js/stations/resume_wings.js` | the stacks, the vault, the print room, the screen room |
| `app/js/props.js` | new here: `figure()`, the 1.8 m suited figure for scale (it was Résumé’s; Contact and Terminal use it too) |
| `app/js/main.js` | new here: a block (`[x, y, z, r]`) stops only a walker whose feet are within 1.5 m of its `y`, so furniture on an upper deck does not wall off the floor below it |

## The plan

Metres, Y up. The mouth faces −z; the walk from the ship to the screen is straight along +z at x = 0. The upper deck is at y = 4.4.

| room | x | z | floor | height | reached by |
| --- | --- | --- | --- | --- | --- |
| hangar bay | −36 … 36 | −104 … 0 | 0 | 24 | the mouth, 50 × 16 |
| lobby | −6 … 6 | 1.2 … 9.2 | 0 | 5 | door from the bay |
| reading room | −18 … 18 | 10.4 … 30.4 | 0, galleries at 4.4 | 11 | door from the lobby; twelve-riser stairs either side up the south return |
| stacks | −41.2 … −19.2 | 10.4 … 30.4 | 4.4 | 6.6 | the west gallery |
| vault | −36.3 … −24.3 | 31.6 … 43.6 | 4.4 | 6.6, round room r 5.7 | the north end of the stacks, a round door |
| print room | 19.2 … 33.2 | 14.4 … 26.4 | 4.4 | 6.6 | the east gallery |
| screen room | −8 … 8 | 31.6 … 43.6 | 0 | 9 | straight on |

The bay is the true-size bay all new stations share: room 72 × 104 × 24, mouth 50 × 16, pad 01 r 21 at (0, −66), pads 02 and 03 r 9 at (±15, −22), one approach line per pad, `CLEAR` keeps every line and slide empty; ribs every 11 m. A 34.75 m stand-in hull on pad 01 and a 1.8 m figure give the scale. No ship is parked by the station.

## What it shows, and where the words come from

Every word about the work comes from `content.js`; nothing in a station file restates a fact.

- **Reading room**: the résumé’s four sections (education, experience, projects, skills) as four framed sheets standing down the nave, on paper, not lit panels; reading tables with green lamps, a globe, two chandeliers from a glazed lantern, shelves to the ceiling round both decks.
- **Archivist’s desk**: ask a question (pick buttons); gold lamps light 1.1 m apart along the way to the answer.
- **Four seals**: one per section; two on the armchairs at the galleries’ south ends, one on the desk at the end of the stacks, one in the print room. All four open the vault.
- **Stacks**: an avenue of shelving with two carts that run it and stop for you; the seal of Experience on the far desk.
- **Vault**: a round steel room; the door swings to the four seals, the reliquary’s glass lifts on the page.
- **Print room**: a press (generated model) that prints the résumé; its card links the résumé PDF the site already serves.
- **Screen room**: the Résumé page as slides.
- **Things to do**: ask the desk and follow the lamps, find the four seals, open the vault, print the résumé, watch the screen.

Left out on purpose: phone number and email. The card links GitHub, LinkedIn and the site only.

## Outside

The reading room’s roof cut for the lit lantern with a brass frame; a lit slit on the west face for every aisle of the stacks; the vault’s plated drum and low dome with four brass bands; the print room’s chimney and band of windows. Walnut, brass and paper inside; slate with brass outside.

## Effects this station adds

1. `floorY(x, z, feet)` on a station: two decks and stairs as ramps; the walker will not step across a drop of more than 1.2 m.
2. Deck-aware blocks (above); `onDeck(ctx, fn)` raises the blocks a builder adds.
3. Three more models: `assets/globe.glb`, `assets/press.glb`, `assets/owl.glb`, generated from plain text prompts, textures cut to 1024.

## Checked

Headless Chromium on SwiftShader: every stop stands on its floor (checked against `floorY`), every way between stops is walkable on its deck, all 29 usable things run with no console error (`tools/test_st.mjs`, `ST=resume`). Home, Projects and Experience pass again after the shared walker change. Pictures in `shots/` are at the High level, 1000 × 562. Not measured: frame rate on a real GPU.
