# SCOPE NOTE (Owner `2026-12-19T02:44Z`)
Promote Tier-B path tracing from Photo Mode only to first-class **`Path Traced` quality tier**:
- Auto-refine on camera rest + interactive `1-2 spp` + `oidn-webgpu@0.7.1` + `@pmndrs/upscaler@0.6.2` FSR bench on RTX 5090.
- Keep `60-120 FPS` Frostbite+Cycles hybrid `L1`+`L2` for fast movement / non-5090 GPUs.
- Do NOT push/merge Tier B until `014d0a98` and `c91f31ac` land.
