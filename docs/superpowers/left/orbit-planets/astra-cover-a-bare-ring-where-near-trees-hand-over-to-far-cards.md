# Astra's cover: a bare ring where near trees hand over to far cards

Seen on the desktop's 4K frame of Pelara's forest from 60 m up (`plants.forest-from-60m-trees-meet-cards`, run 49640879557, with `plants` and without): round the point under the camera the modelled trees stand thin, then a ring of bare ground, then the far canopy cards begin as a dense wall of round crowns. Two faults in one frame:

- **The ring.** From above, the modelled trees' reach and the cards' fade-in (`canopy.js`'s `fade`, by the distance blended with the camera's height) leave ground that neither covers. The cards should begin where the modelled trees end, at any height.
- **The two do not look like one wood.** The cards are full round crowns shoulder to shoulder; the modelled trees beside them are slender and well apart. The stand's density and the crowns' width must agree across the hand-over (the cards' lift for the taller forms, `KIND_LIFT`, is right in height; the modelled stand is sparser than the cards say).

Measured on that run (RTX 5090, 3,840 x 2,160): shimmer from 2 km over the forest 24.5% without `plants` and 24.9% with (limit 25%), so at 4K the far cards pass, narrowly; near-black in lit surroundings on foot 0.0039% to 0.0023% in the forest and 0.019% to 0.0047% in the taiga (limit 0.05%).
