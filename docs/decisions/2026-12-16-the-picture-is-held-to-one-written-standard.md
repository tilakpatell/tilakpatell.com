# The picture is held to one written standard, read through the site’s own pipeline

## Context

The owner, 2026-12-16, gave the fleet a block headed “AAA PHOTOREALISTIC GRAPHICS PIPELINE”: “achieve modern AAA visual fidelity (comparable to Unreal Engine 5 / Decima Engine). Strictly follow every rule below.” Its five parts, in his words, shortened only where marked:

1. “ZERO ‘AI SLOP’ & PRIMITIVE BAN”: “NEVER use untextured primitives (BoxGeometry, SphereGeometry, CylinderGeometry), MeshBasicMaterial, flat solid colors, or inline SVGs for 3D entities. NEVER use generic neon cyan/magenta/purple ‘cyberpunk’ palettes, glowing wireframe grids, or rounded glassmorphism SaaS UI cards.” Assets: “high-poly .glb/.gltf models and 2K/4K CC0 PBR texture maps (Albedo, Normal, Roughness, AO, Displacement) from reliable CDNs (e.g., Poly Haven, Khronos glTF Sample Assets)”, or else “multi-layered procedural geometry with vertex displacement” and maps from “multi-octave Simplex/Perlin noise”.
2. “PHYSICALLY BASED RENDERING (PBR) & MICRO-DETAIL”: “Every single mesh must use MeshPhysicalMaterial or MeshStandardMaterial with active normalMap, roughnessMap, and aoMap.” “No surface may have uniform roughness. Combine dry rough areas (roughness: 0.85) with wet puddles, oil slicks, or worn metal edges (roughness: 0.08, clearcoat: 1.0).” “Add micro-props, debris, foliage scatter (InstancedMesh), decals, and weathering so the world looks lived-in rather than sterile.”
3. “CINEMATIC LIGHTING & ATMOSPHERE”: “NO flat AmbientLight or HemisphereLight shortcuts.” An equirectangular HDR environment “for realistic global illumination and specular reflections”. “a single high-contrast directional sun/moon light with PCFSoftShadowMap, 2048x2048 (or 4096x4096) shadow map resolution, and tuned shadow.bias”. “exponential atmospheric fog (THREE.FogExp2) matched to the horizon color, floating dust/rain particle systems, and localized rim lights to separate silhouettes from the background.”
4. “FILM-GRADE POST-PROCESSING & CAMERA”: ACES filmic tone mapping, exposure 1.0, sRGB output; a chain of render, screen-space ambient occlusion, bloom “(high threshold > 0.85, low strength < 0.35 so only true light sources glow)”, and “Subtle film grain, vignette, and slight chromatic aberration.” Camera: “a cinematic 35mm–50mm equivalent FOV (40–50 degrees), smooth spring-damped camera inertia, subtle handheld micro-shake, and velocity-based FOV kick.”
5. “DIEGETIC AAA UI/HUD”: “Keep the screen 95% unobstructed. Use ultra-minimalist, razor-thin tactical HUD elements (monospaced typography, subtle opacity, zero drop-shadows or bulky boxes) or diegetic in-world indicators”.

The same day he added: “For Astra works and custom worlds using it it needs to be better rn terrain and things do not look like that and make it high res guide for the entire repo to understand”.

The block is written for a stock three.js scene. The site has its own renderer, shaders and node twins, Astra for a planet’s ground and air, a HUD kit, and standing rules of his own that the block touches (`docs/health/RULES.md`: “Photoreal”, no runtime calls to asset services, every level the same picture, the named art styles). Taken to the letter it would replace working systems with weaker stock ones in places, and contradict those rules in others.

## Decision

The block is the standard for everything drawn, written out as one living page, `docs/health/GRAPHICS.md`, and read as rules about the picture, met through the site’s own pipeline. `RULES.md` points to it from “Photoreal”. Where the block and a standing rule of the owner’s differ, the orchestrator of 16 December (not the owner) settled each as follows, the standing rule kept in every case:

- **Assets from a CDN** are fetched ahead of time, committed and credited, never loaded from the CDN at run time.
- **“Every mesh … MeshPhysicalMaterial or MeshStandardMaterial”** is met by any physically based material of the site’s that carries the same maps; emitters (a star, a plume, a bolt) are drawn as light, not held to surface maps.
- **“localized rim lights”** are kept to rims that something in the scene makes; no fill or rim without a source comes back.
- **`FogExp2`** is met, and exceeded, by Astra’s physical air on a world; in vacuum there is no fog, dust or shimmer.
- **Exposure 1.0** is the default where a scene does not meter its own; a metered scene keeps its meter. ACES stays the shared curve.
- **The neon ban** leaves Rick’s green portal and a themed world’s own colours. The owner then ruled on the style itself: a Rick and Morty world is “AAA photorealistic and not cartoony (it’s like the hangar and star destroyer hull)”, so the style is a theme carried by places, creatures and things, drawn as a photograph.
- **The HUD** rules are met through `src/runtime/hud/`; touch controls on a tablet keep the room they need.
- **The camera’s shake and speed kick** are off for a visitor who asks for reduced motion.
- **Everything holds on Low**, by performance work and never by leaving a part out.

## Consequences

- One page says what a picture must be; a lane no longer infers it from older specs. Its last section is the check a change is held to.
- New work follows: the lens effects, the bloom’s threshold and strength, the camera’s feel and the thin HUD are not all in the site today, and each is a change of its own with its own page and proof. Astra’s ground has its own section, and the worlds on it are measured against that.
- Each reading above is a judgement the owner has not seen. If one is wrong, he says so and a new decision answers this one.

## Revisit when

The owner rules differently on any reading above; or a rule proves wrong on his GPU (a lens effect he dislikes, a bloom threshold that dims real lamps), when the page takes his number.
