# A home station's bay hangs at its bottom, as the others' do

## Context

That morning Home and Projects became their hangars on the map ([the hangar is the station](../superpowers/landed/home-insides/2026-12-16-the-hangar-is-the-station.md)). On the owner's “make it so the hangar is the main big thing” each was drawn as its true-size hull, about 86 by 145 m, where a station 1.37 km across had stood. In the evening he found it “so small and not scaled for the redesigned ones? it looks so wonky and weird”. Measured, the bay inside fitted every flyable ship: the Falcon cleared its 50 by 16 m mouth by 12.6 m a side. What was small was the station on the map. Asked, he answered (#3001, 7786525042): “I like how the terminal and other stations look maybe keep the bay at the bottom like the others”.

## Decision

Home and Projects stand on the map as the other four do: their `stations.js` body, with their own true-size hangar hull hung under it where the Meshy bay hangs on the others. The bay inside stays its true size, 72 by 104 m under 24.

## Consequences

- The six stations round Earth read alike again, each a station a kilometre and more across.
- The landing still flies into the same door it lands through, as before 16 December.
- The ball that met a hangar-station's hull (`ownBall`) is gone; the flight meets the body by its size again.
- A ×1.5 bay, tried on the same branch, was dropped.

## Revisit when

The owner asks again for the hangar to be the main thing on the map.
