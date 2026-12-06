# Passing close to an asteroid

In a boosted pass through the home belt, a nearby rock can cover a large part of the screen. Its surface shading is smooth, but long straight edges along its outline still show the construction triangles. The belt has thousands of rocks. Only the few occupying that much of the view need more shape detail.

Keep each rock’s existing location, scale, large features and identity. Add curvature to the segments that show at a distance of a few rock lengths. Keep the extra geometry bounded during flight and preserve distant draws. Crossing a detail threshold, mining a boulder and returning to a respawned one should each show one continuous body. Both belt renderers should use the same outline.

Use a fixed rock, orientation and camera to compare the boundary against the starting revision. On the Universe route, measure what the belt submits with nearby boulders and with the camera well outside the belt. Compare circles, corners and indentations by eye with the [Bennu reference and earlier asteroid research](../../research/2026-12-05-survey-flight.md).
