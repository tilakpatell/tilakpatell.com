# Dickansh World’s rendering and web budget

## Question

How can the temple gate, floating museum and Granby Ct party feel closer to a modern third-person game while loading and playing well in a browser? Keep the existing interaction, walkable layout, original art direction and desktop/tablet support.

## What the references show

- **Horizon Zero Dawn.** Guerrilla’s placement system varies the density and detail of scenery with distance and lets artists control distributions. Adapt the principle to deterministic groups of trees, lights and props that can be culled independently. The layout of interactive objects stays authoritative. [Guerrilla’s GPU placement talk](https://www.guerrilla-games.com/read/gpu-based-procedural-placement-in-horizon-zero-dawn)
- **The Last of Us Part II.** Naughty Dog’s lighting talk covers ambient lighting under a fixed processing and memory budget. Dickansh already has scanned stone, cloth and wood. Start with bevels on close silhouettes and concentrate normal, roughness and contact detail around places players stop. Keep far silhouettes and repeated decoration cheap. [Naughty Dog’s SIGGRAPH lighting talk](https://www.naughtydog.com/blog/naughty_dog_at_siggraph_2020)
- **PlayCanvas.** Its open engine demonstrates browser PBR, clustered lighting and tiered shadow techniques. Dickansh can use its existing Three.js renderer to control light count, shadow casters and post-processing without an engine migration. [PlayCanvas Engine repository](https://github.com/playcanvas/engine)
- **Sketchbook.** This Three.js playground is a reference for camera follow, character controls and transitions. Use it when polishing walking and arrival transitions on mouse, keyboard and touch. [Sketchbook repository](https://github.com/swift502/Sketchbook)
- **Three.js delivery.** Instancing helps where objects share geometry and material. Per-area batches retain culling granularity. GLTFLoader supports Meshopt and KTX2, which are worth testing on the largest assets with both transfer size and decode/upload recorded. [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) · [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html)

## Apply it to this world

1. Save GPU work at the gate and during the crossing. Budget geometry by view and tier, allocate lighting resources where they are used and keep the sky behind opaque depth.
2. Spend shape detail where it reads. Smooth the island’s rock and the stand-in character’s rounded parts. Retain hard edges on costumes and architecture where they describe the construction.
3. Compare gate, island and party against the same parent on desktop and a supported touch tablet using the cost harness. Compare draw calls, triangles and transfer sizes. Use physical devices for frame-time, shadow and shader decisions, since SwiftShader measures a software rendering workload.
4. Follow up with contact shadows and better material variation at eye height, then profile the crowded party and high-tier characters before increasing detail or adopting additional rendering passes.
