# A hit told without the red: the strips

Pictures for #3351, never merged. Made by `scripts/combat-hit-strips.mjs` (on `claude/combat-ui-hit`) against a dev server in a cloud container: the universe map at Low in software GL (SwiftShader), 1280 × 720, the clock stepped by Playwright, frames at 0, 16, 33, 50, 80, 120 and 200 ms after the hit. `before-*`: `claude/combat-ui-felt` (#3341), the red wash as it is on `main`. `after-*`: `claude/combat-ui-hit`. `after-reduced-*`: the same with the site’s motion set to reduced. Each `.json` has every frame’s mean brightness by channel, the shields before and after the hit and the HUD’s state.

Cases: `shields` (the shields full), `hull-black` (shields 30, out past the Core), `hull-bright` (shields 30, facing the home sun from off its heat), `critical` (shields 20).
