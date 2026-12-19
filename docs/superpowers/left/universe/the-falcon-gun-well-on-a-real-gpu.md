# The Falcon’s gun well on a real GPU: what is left

From the session that put the Blender gun well over the real hull (2026-12-19, branch `claude/sd-other-ships`; [its entry](../../landed/universe/2026-12-19-the-falcons-gun-well-modelled-in-blender-over-the-real-hull.md)).

- The well has been seen only in software GL (`scripts/crew-shots.mjs`). To do: a 4K Ultra and Low sheet of the three aims on the owner’s desktop (the `desktop-jobs` skill), and the station’s own draws and triangles counted apart from the flight’s.
- The turret file’s gunmetal and dark metal are fully metal with a colour of about sRGB 50, a reflectance darker than any bare steel; under the drum’s tungsten they read brown. To do: either lift their colour in the Blender file to a steel’s (sRGB 150 or more) and export it again, or make them painted (metal 0), and look again.
- The hold’s couch console lip at the shared steel’s 0.46 has not been measured on the hold’s Ultra frame from (1.4, −4.8) since the change. To do: measure it, and look at the conduits, rails, rams and ladder, which share it, on `/falcon/?inside=hold` and aboard.
