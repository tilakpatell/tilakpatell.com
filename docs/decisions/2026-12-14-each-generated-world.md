# Climate and terrain follow the generated world

## Context

The thirteen buildable Expanse destinations used stock flight surfaces. Their orbital colours could disagree with the ground and their atmosphere could show clouds in a vacuum. The Star Wars galaxy also reused a small set of looks for most of its uncharted worlds. A saved build needs one stable place on a world, regardless of where the next pilot lands.

## Decision

Use Astra’s family and climate profile at each generated address. Preserve the 37 authored flight surfaces, the 14 known galaxy designs, all IDs, the compressed flight distances and every pilot’s saved coordinates. The seeded roster has eleven solid worlds and two cloud decks. Version 7 keeps the horizontal coordinates of existing builds and fits their height to the new surface. A buildable sphere uses one permanent chart and multiplayer room. The landing projects the selected spot into that chart. Other solid worlds keep their local charts.

Use one elevation field for the surface, the orbit worker and contact. On wet, air-bearing rocky worlds, route a priority flood from the sea across the 512-point shelf survey. Sum the upstream catchment runoff, weighted by warmth and moisture. Widen the channels as tributaries join, deposit silt at the banks and cut tidal reaches below the ocean datum. Above the tide the bed is exposed. A seasonal freeze and thaw band breaks wet ridges and warm runoff cuts the valley floor. Surveyed pads keep their previous contact heights.

Keep weather moving on the flight clock. Sample the wind, humidity, pressure and temperature along the flight path, accounting for height, windward terrain and the sun. A visual year lasts 20 minutes. The local sample drives precipitation, cloud cover, visibility and the key light. Snow stores water, thaw releases it, and heat, air movement and humidity govern drying. Wind and runoff affect wave relief and silt in the shallows. Atmospheric events require gas. Lava vents and plate motion have separate rules.

## Consequences

The pilot can cross a rain shadow, a monsoon belt or the eye of a storm. Permanent relief follows the planet’s mean climate. The wet film, snow, dust and runoff are local to the visit. They cannot move a player’s foundations or diverge from the server’s terrain. The river mouths meet the common water surface. Inland reaches have no separate moving water mesh. The model estimates stellar flux from the surviving planet family because older addresses lack physical orbital data.

High and Ultra progressively refine one shared map per address to 4096 × 2048 as it fills the view. Smaller cards, touch devices and data-saving connections keep bounded fallbacks. The [source notes](../assets/astra-resolution.md) identify the matching images. The [woodland notes](../assets/astra-woodland.md) cover climate-dependent scans and leaf layouts. The National Park Service describes [frost wedging](https://www.nps.gov/brca/learn/nature/hoodoos.htm) and [glacial sediment](https://www.nps.gov/articles/glacialtillandglacialflour.htm). These processes guide the visual model. Its timescale and channel widths are tuned for flight.

## Revisit when

Before changing the shared field, compare the orbit, the landing chart, the standing height and saved builds at the same addresses. Check the weather across a floating-origin shift, on both sides of freezing and in vacuum. Measure flight frame time on real cards before expanding the visible radius or adding more simultaneous scans.
