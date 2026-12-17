# Quill made again photoreal: parked at the rig

Step 5 of the characters and models brief (#3001 7801835794), parked on the orchestrator's stop (7804239772). `scripts/meshy-folk-remake.mjs` (new) remakes one of the eight folk to our own design through `scripts/lib/meshy-spec.mjs`; Quill, the archivist, is asked. Its task ids are in `scripts/meshy-folk-remake-tasks.json`, so nothing is paid twice:

- model done (35 credits): 2,418,272 triangles; 4K colour and normal, 2K roughness, metal. Meshy gives no occlusion map. The coat came out olive, not cream.
- remesh done (5): to 300,000 triangles for the rigger.
- rig asked (5; id in the tasks file), not yet fetched.

Left, in order:
1. `fetch quill` (free) into `lab/meshy/folk-remake/`.
2. Bake an occlusion map at 4K.
3. Cut a site body (24 joints, 4K colour, normal, roughness and occlusion); over 10 MB goes to the bucket under `characters/crowd/v1/`.
4. Stand it beside today's `quill.glb` at 2 m and at 15 m, both pictures at 100%.
5. Then stop for the manager's answer.

Credits spent by this branch: 135 of the 160 allowed before that answer (5,216 → 5,081 on the shared account; the rig's 5 are counted).
