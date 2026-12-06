# Phones stay on the Classic site

## Context

The original phone decision sent phones to Classic by default. Its QA option let a visitor open the Universe with `?universe=on` and kept that choice in session storage. Playable phone checks and phone HUD work continued after the block shipped. [Original decision](2026-12-04-a-phone-gets-the-classic-site.md)

## Decision

Phones use Classic in portrait and landscape. The front door opens on Home. A link to the Universe or a world offers the existing bigger-screen message and a link to open elsewhere. The same rule covers direct addresses, alternate entry points, saved settings and QA. The standalone N64 and Minecraft players check the shared device rule before handing off to their engines. Touch gameplay is supported on tablets.

## Consequences

A phone check should exercise the Classic pages, the message and the absence of world downloads. Use a supported tablet to check touch controls and a low device budget to check performance. Phone gameplay items in older specs, screenshots and hand-offs are retired. The owner’s standing rules and Claude’s session brief carry this decision forward.

## Revisit when

The owner explicitly changes which devices can play the Universe.
