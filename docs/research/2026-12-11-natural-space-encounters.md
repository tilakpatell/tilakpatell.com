# Discovering an encounter in flight

What gives a pilot time to notice something interesting before it fills the view? The owner pointed to the lantern jellies in particular (11 December 2026).

In *No Man’s Sky*, a pilot detects unusual objects while pulsing between planets and can drop out of pulse flight to investigate. Which encounters are likely depends on the star system. Universe already knows which nebula the ship is in. A distant light in that gas can lead a pilot towards wildlife, with room to fly past. [Hello Games, Living Ship update](https://www.nomanssky.com/living-ship-update/)

In *Outer Wilds*, rising sand gradually swallows an underground city and pieces fall from a hollow planet. A visitor arriving partway through can see what has happened and anticipate what comes next. For an encounter in Universe, a group already drifting on a shared heading gives the pilot that sense of arrival. Its members can become distinguishable over the course of the approach. [Mobius Digital, Outer Wilds](https://www.mobiusdigitalgames.com/outer-wilds.html)

Hello Games increased the variety of stars in its sky and used coloured, directional lighting to distinguish places. A small light in the existing gas gives a bloom a position and a colour against the more distant stars. Holding the rest of the sky quiet gives the pilot a chance to read that change. [Hello Games, Prisms update](https://www.nomanssky.com/prisms-update/)

In a seeded desktop WebGL scene using the game’s bloom renderer, the old group had 66 jellies centred 214 map units away. The new shoal had 24 centred 530 units away. At two, six and twelve seconds, 5, 15 and 24 of the new jellies were lit. The old group had 23, 66 and 66 lit at those times. Drawing the new shoal took one draw call and 4,224 triangles, down from two calls and 23,232 triangles in the same scene. These counts cover the encounter itself.

In *X4: Foundations*, ships trade and factions respond to the economy. A freighter has a reason to be between two places before the player encounters it. Universe borrows that on a smaller scale. A passing civilian can become the target of a distress call. A tug has a load and a wreck to haul it from. A tender has a buoy to service. In each case the ship’s motion tells the pilot what is happening. [Egosoft, X4: Foundations](https://www.egosoft.com/games/x4/info_en.php)

In a seeded traffic check, a distress call selected the freighter already in flight. The ship kept its identity and position when the call began, and the number of traffic groups stayed at two. A customs pilot travelled 9.56 units on its circuit over two seconds before the player approached. In a separate WebGL scene the tug and its load moved together, with 24 units of towline between them. The fully visible salvage encounter with the Star Wars civilian hull used seven draw calls and 4,398 triangles.
