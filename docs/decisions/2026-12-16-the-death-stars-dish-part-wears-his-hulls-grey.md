# The Death Star's dish part wears his hull's grey, not its own colour map

## Context

The dish part made for the first Death Star (#2897) has a 4K colour map that is a mottle of noise, and its mean is 0.014 in linear light, against 0.214 for the owner's hull. Scaled up to the hull's brightness, the mottle reads as camouflage. The orchestrator's brief: "match its colour to the owner's hull". The site's standing rule (Photoreal) wants a colour map on every surface.

## Decision

The part is drawn in his hull's mean colour (linear 0.214, 0.217, 0.215), with its colour map left off. It keeps its own normal and metal-rough maps and its geometry's steps, and is painted metal as his hull is (metalness 0.15 of its map).

## Consequences

The dish reads as one grey with the hull, as the films' does, its detail in its relief. It has no colour variation of its own; the 4K colour map is still downloaded and not drawn.

## Revisit when

A colour map is made for the part that matches his hull's panels and tone (from his own dish's colour map, or baked from the hull's), or the owner asks for the part's own look.
