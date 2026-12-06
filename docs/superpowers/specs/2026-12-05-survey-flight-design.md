# Surveying from the flight deck

The request was to improve “the universe and space gameplay” on the web and “get rid of polygons ness”. The Universe already lets the pilot scan and bank data. After a pulse there is little guidance towards the next survey site. In flight, separate triangle highlights are visible on rocks, and the home sun’s corona is a flat card whose inner rim separates from the photosphere at close range.

## Survey flight

Use the existing scanner, scanner tier, cooldown and discovery record. A successful scan should show the current sector’s progress and offer a course to an unscanned system. The pilot chooses whether to follow it and can keep flying manually. A keyboard and a touch screen should each be enough to survey. Keep the flight-path marker distinct from the aiming reticle so the pilot can see a slide during approach.

## What a pilot sees up close

Keep individual rocks’ broken outlines. Carry the surface normal across shared corners so highlights follow the body. Preserve the variation in the existing stone colour and material. At the home sun, use the projected photosphere to place the moving corona at its limb. Use the same geometry budget and give both shader paths the same coordinates. The [research note](../../research/2026-12-05-survey-flight.md) records the references.

## Checking the flight

Exercise the scanner, the offered course and cooldown, including repeated scans and a completed sector. Test flight-path projection and geometry continuity. Check the actual Universe route in Chromium at desktop and phone sizes and compare fixed belt and sun views against the starting revision. This pass is scoped to the Universe map and its generated space.
