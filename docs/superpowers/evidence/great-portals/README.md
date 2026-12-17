# Great portal captures

[Rick’s portal in six places](rick-portal-faces.webp) was drawn on 2026-12-11 in headless Chromium with SwiftShader. From top left it shows the Rick and Morty hero, jump overlay, Curve portal, universe map Rift, C-137 door and tunnel hand-over. The renderers are sampled at three seconds with the hero, jump, Curve and C-137 faces set to seed 2.3. The map supplies its own seed, haze and particles. The crossing samples the projected mouth at full opacity so its face can be compared side by side. [Drawing a Rick portal](../../../architecture/rick-portal.md#drawing-a-rick-portal).

In the same software browser, `node scripts/twin-parity.mjs figures:portal` compared the classic material with the generated node material on its WebGL 2 backend. Peak signal-to-noise ratio was 55.8 dB for the opening and 56.7 dB for the closing face. Both reported 0.00% of pixels outside tolerance.
