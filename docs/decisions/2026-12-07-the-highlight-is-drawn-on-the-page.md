# The universe’s highlighted light is drawn on the page, small and sharp

## Context

A light on the universe’s sky that the nose or a jump is on is highlighted by a twinkle ([the first decision](2026-12-06-a-highlighted-light-twinkles.md)). It was a point and a ring drawn in the scene (`mapSky.js`) as a shader, the galaxy’s beacon’s light. The scene goes through the post chain (`universe/post.js`): drawn at the render scale, brought up by FSR, bloomed and grained. A one-pixel line came out soft, and the bloom made the light round it a wide glow, its size the bloom’s, not the twinkle’s. The owner, 2026-12-07: “Make sure it's not blurry and not massive it should be a twinkle and look very hd.”

## Decision

The twinkle is drawn on the page, over the canvas, by `universe/sky/twinkle.js`. It is an SVG in the place tags’ layer (`.universe-tags`), under the tags, at the screen’s own pixels, its middle snapped to a device pixel. It holds a ring 10.5 pixels from its middle, of a 1.25-pixel line that stays that width at any size, round a four-rayed star 10 to 15 pixels across. The star scintillates: it swells and turns a little, and its glint comes and goes, on two beats that never quite meet (`shimmerAt`). Its motion is the same as before: the ping as it lands, the one let go fading out, the arc filled in as a jump lines up, and the flare as it goes. A nearer planet’s or wonder’s disc on the screen hides it, as one hid the old (`scene.js`’s `coveredAt`). `mapSky.js` no longer draws it.

## Consequences

The twinkle is as sharp as the page at any render scale or post setting. Its star stays inside its ring, and nothing of it reaches past 26 pixels from its middle, its ping and its flare included (pinned by its tests). One draw call fewer while a light is highlighted. The SVG is written only where a value changed, its root moved by a transform, so a frame writes a few attributes and lays nothing out. It is the DOM’s, so the bloom no longer glows round it, and it sits over the canvas, not in the scene: what covers it is the discs the scene already works out for the labels, not the depth buffer.

## Revisit when

The owner wants the glow back, the twinkle in a screenshot of the canvas alone, or a highlight on something the labels’ discs don’t know.
