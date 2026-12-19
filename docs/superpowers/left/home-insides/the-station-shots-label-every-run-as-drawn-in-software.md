# The station shots label every run as drawn in software

`scripts/home-stations-shots.mjs:371` and `scripts/station-check.mjs:104` write `renderer: 'software (SwiftShader): no real graphics chip'` into every report as a constant. A run on the owner's RTX 5090 (desktop proof 49914406121, the Home bay) carries the same label, so its numbers read as software GL. Read the renderer from the page instead (`WEBGL_debug_renderer_info`'s unmasked renderer, or the adapter the run launched with), as `system/report.json`'s `software` already is.

Found by the space stations' measure (#3326).
