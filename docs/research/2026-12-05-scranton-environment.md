# Lighting and surface detail in Scranton

A player can walk from a dark monitor bezel to the glass front of the conference room, then out to the car park. The visual test is what happens at those distances. The branch should still look like a paper company under fluorescent light.

| Reference | What to take into Scranton |
| --- | --- |
| [Control, environment art by Miro Vesterinen](https://mirbobo.artstation.com/projects/KalENr) | Keep the scale of repeating wall finishes consistent from one room to the next. Use the windows and ceiling fittings to give rooms different light even where they share a material. |
| [IO Interactive on reflections in Hitman 3](https://ioi.dk/hitman/news/2022/hitman-3-year-2-reveal) | A polished surface reads through the shape of its highlight. Give the car roof, reception laminate and plastic phone receiver rounded profiles, and let their roughness set the width of the highlight. |
| [Room at Dawn](https://github.com/Leonxlnx/room-at-dawn) | Procedural detail can hold up at interior distances. Keyboard legends, phone buttons and fluorescent diffusers can share small textures generated when the scene opens. |
| [3D Room](https://github.com/itsLucas02/3d-room) | Bake the light that stays put. In Scranton the window openings and blinds are fixed, so diffuse daylight can be sampled from the floor plan while Jim and the cast move through it. |

The browser budget favours detail where the player can get close. Shape a chair's cushion in geometry and put its weave in the material. Keep the marks on each key in a texture. Smooth the transition across the car roof while keeping a sharp join at the windscreen seal. Keep repeated slats instanced and group static pieces that can share a draw. The office's existing cast meshes already have smooth normals across their UV seams. [Three.js standard materials](https://threejs.org/docs/pages/MeshStandardMaterial.html) · [Three.js instancing](https://threejs.org/docs/pages/InstancedMesh.html)

Check the bullpen, desks, window and car park at the same camera positions on each tier using `scripts/office-shots.mjs`. Count frames both with and without a high-tier shadow update. The loading veil and an empty frame cannot establish the cost of the world.
