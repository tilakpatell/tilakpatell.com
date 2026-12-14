# The sea: before and after

2026-12-14. The pictures behind [the sea’s hand-off](../../HANDOFF-ocean.md): `main`’s sea against the spectral sea held on branch `claude/photoreal-ocean`. Every picture is software-drawn (Chromium on SwiftShader, 1280 × 720): the frame times say which of two pictures costs more and nothing of a real chip.

Made by `scripts/flight-sea-shot.mjs`, the before from a checkout of `main` on one dev server and the after from the branch on another, alternated, the page’s clock pinned (`FREEZE=1797163200000`):

```
OUT=docs/superpowers/evidence/ocean QUALITY=low LABEL=before VIEWS=open-eye,open-low node scripts/flight-sea-shot.mjs e:2,3:7:0@noon e:2,3:7:0@dusk
OUT=docs/superpowers/evidence/ocean QUALITY=low LABEL=before VIEWS=shore-eye,shore-low node scripts/flight-sea-shot.mjs e:2,3:7:0@noon@beach
```

The planet is Sturkskudro (`e:2,3:7:0`), an ocean world. A file is `<spot>-<view>-<level>-<before|after>.jpg`: the spot is `noon` (under its sun), `dusk` (its sun a few degrees up) or `beach` (the nearest beach to the noon spot); the view is `open-eye` (1.7 m over open water, toward the sun), `open-low` (35 m up, flying), `shore-eye` (at the waterline) or `shore-low` (12 m up, along the shore).

## What to look at

- **Low, open sea** (`noon-open-eye-low`, `noon-open-low-low`, `dusk-…-low`): before, a flat sheet with no waves at all; after, a sea with waves, whitecaps and the sun’s path broken by them.
- **High, open sea**: before, three sine swells near the hull, maroon troughs and a dark disc under the ship; after, waves to the horizon with foam where they break. The maroon is less but not gone (the sea is still lit as a matte surface).
- **The beach**: after, the sea breaks toward the sand, but on Low there is still no foam band at the waterline, and waves do not yet lie down in the shallows.

The weather is the planet’s own and differs between the two servers’ runs (a storm arrives by the page’s own clock), so a pair’s sky is not always the same sky.

## The numbers

Filled in by the run; see the table in the pull request that carries these pictures.
