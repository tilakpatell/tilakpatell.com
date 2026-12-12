# The loading page charts the universe you are going to, and marks where in it you will be

## Context

The map’s loading page, “Charting the universe”, drew one chart whatever was loading: the shared universe’s neighbourhoods and stars, charted out from home ([the chart](2026-12-07-the-loading-page-charts-the-universe.md), [its layout](2026-12-08-the-chart-is-the-loading-page.md)). A refresh in a pocket universe (`?seed=word`), in the Central Finite Curve or far out in the Expanse showed the same picture as a first visit. The owner, 2026-12-11: “Make it so the map is actually dependent on where you are going so if you are refreshing in the pocket universe it shows a pocket universe version etc.” and “increase smoothness and reduce lag of opening and closing and the loading”.

Measured on `main` (a production build, software GL, `/universe` with the Falcon): the whole `UniverseMap` rendered on every 1 % of the load, 111 of the page’s 134 React commits while the veil was up, because `useWorld` handed it the progress and the veil was drawn inside it.

## Decision

The page charts where the load is bound, worked out as the spawn works it out (`loadingWhere.js`, in `arrival/start.js`’s order: the page’s pick, a link, a pocket universe, a save, the arrival):

- a pocket universe is charted as its own (“Charting Marble”): its stars seeded from its word and its own generated systems round home, lit in rings as the chart reaches them; the shared universe shows its own systems the same way;
- a place or a save in the Curve charts the Curve (“Charting the Central Finite Curve”): its ten worlds about the Citadel;
- where you will be is marked on the chart with its name (a world, a wonder, a generated system, a region, the home system), its course dashed out from home, and a place past the chart’s rim is drawn on the rim at its bearing with how many sectors out; a line over the title says it (“Bound for Avengers HQ”, “Back where you left off: Hero Reach”, “Pocket universe”).

The veil is a component of its own (`UniverseLoading.jsx`) that takes the progress itself; the map takes none (`useWorld`’s `progress: false`). A step of the load changes opacities and one transform, never the inside of an SVG. `ShipBrief` is a file of its own, so the galaxy’s and the Curve’s veils no longer load the chart.

## Consequences

- A step of the load renders the veil alone, not the whole map; the measurements before and after are in [the record](../superpowers/landed/universe.md).
- The page reads the save once, as it mounts, the same save the spawn reads (`arrival/where.js`’s `readSaved`).
- No new maths: the mark reuses the chart’s own projections (`SPAN`, `SPREAD`, the home system’s ring) and `expanse/gen/space.js`’s systems; a pocket universe’s chart costs a few milliseconds, once.
- The Curve’s chart has no regions, so its count is worlds and systems alone.

## Revisit when

The spawn’s order changes (`startPlan`), a third kind of universe is added (another sector with its own chart), or the map moves to the node renderer and its veil with it.
