# Every level traces the worlds, a weaker one against fewer

## Context

[The first decision](2026-12-14-light-is-traced-against-the-worlds-as-spheres.md) put the traced light (a world’s shadow from each lit point, the worlds in a hull’s reflection: `lib/three/light/traced.js`) on High and Ultra only, off by touch, the reflection shed at the pace’s first step and the shadow at its second. The same day the owner said, as the photoreal push’s coordinator relayed it to every lane: “Give low everything too just make it work. for low and weak systems u need to make it work just increase performance or lower draw distance etc”. Low and Mid are to have the same picture as High and Ultra, made to run by fewer rays, a lower resolution or a lower rate, never by leaving a feature out.

The trace has one knob that scales its cost straight: how many worlds a point is traced against. Each is two `asin`, an `atan` and, near the star’s disc, two `acos` for the shadow, and as many again for a glossy face’s reflection; an empty slot is one comparison. The nearest world is nearly always the one whose shadow or reflection shows.

## Decision

Every level traces. `TRACE.tier` is how many worlds: one on Low, two on Mid, three on High and Ultra; a touch screen traces one (`TRACE.touch`), whatever its level. The pace takes a world off at its first and second steps (`TRACE.shedAt`) and never the last: the effect is never off. `castersFor` says the count; `spaceLight.js`’s `shed` and `tracePlan` carry it. On Low the ship’s place is read for the trace alone; the worlds’ glow on the light from the sky stays Mid’s and up, so Low’s picture is otherwise as it was.

## Consequences

A station or a ship behind the nearest world goes dark on every level and every device, and a hull shows the nearest world on every level; on Low a second world’s shadow or reflection is not traced. The cost on Low and on a tablet is one world’s worth per lit fragment. Nothing has been timed on a real chip: if a level cannot hold one world, that is measured with `scripts/perf-probe.mjs` before anything is taken away.

## Revisit when

A real chip at Low or a supported tablet is measured short of its frame with one world traced; or the trace moves to a pass of its own, when its rate could be lowered instead.
