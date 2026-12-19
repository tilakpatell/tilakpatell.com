# Universe Photoreal Core: Flux-Conserving Stars, AgX Filmic Tonemapping, TSL Jimenez Bloom & 21-Stop EV100 Auto-Exposure

Landed on `agy/photoreal-stars-agx-bloom-ev100` (Lane A of the site photorealism overhaul):

- **Shared Pure-TSL Star PSF (`src/astra/sky/starPsfNode.js`) & `src/lib/three/starLookNodes.js` Fix**:
  - Fixed the WebGPU reversed-Z depth bug (`p.w * 0.99999` put stars on the near plane under `reversedDepthBuffer = true`) via auto-detecting `starClipZ` (`cameraProjectionMatrix[2][2] >= 0 ? 0.0 : p.w * 0.99999`).
  - Removed the non-physical `+0.4` linear faint-star floor inflation and synthetic diffraction spikes from `starLookNodes.js`.
  - Implemented Nyquist-clamped ($\sigma_{\text{eff}} \ge 0.58\text{ px}$) 2D-flux-conserving Gaussian star PSF with Pogson photometry ($2.512^{\Delta m}$) and CIE 1931 Planckian blackbody colours (`2,800 K - 28,000 K`).
  - Fixed `src/tatooine/sky/skyShader.js` (`STARS_FRAGMENT`) so stars emit scene-linear HDR radiance before additive blending rather than running per-star tonemapping/sRGB conversion prior to additive blending.
- **Triangular-PDF Blue-Noise Dithering (`src/astra/post/ditherNode.js` & `src/components/universe/sky/astraBandShader.js`)**:
  - Eliminated 8-bit banding rings across dark deep-space and Galactic dust gradients via TPDF blue-noise / dual-tap interleaved gradient noise dithering (`+0` new GLSL sites).
- **AgX Filmic Tonemapping (`src/lib/three/filmTone.js`)**:
  - Added Troy Sobotka's AgX Inset/Outset Filmic tonemapper (`agxToneMap`, `agxToneMapNode`, optional Punchy look) preserving natural highlight desaturation on lightsabers, binary suns, ion engines and bright stars without ACES cyan/magenta hue twist.
- **Pure-TSL Jimenez/Karis Mip-Pyramid Bloom (`src/astra/post/bloomChainNode.js`, `src/lib/three/bloomNode.js`, `src/runtime/webgpu.js`)**:
  - Ported `bloomChain.js` to pure TSL `ChainBloomNode` (13-tap Jimenez downsample, Karis firefly guard on mip 0, energy-conserving 9-tap tent upsample, normalized Frostbite mip weights, physical lens veil) with `+0` new GLSL sites.
- **21-Stop EV100 Auto-Exposure (`src/astra/post/autoExposureNode.js`, `src/lib/three/exposure.js`)**:
  - Implemented 64-bin log-luminance histogram trimmed-mean solver (trimming bottom 40% dark void & top 5% blazing sun outliers) and bounded asymmetric eye adaptation (`1.8 stops/s` stop-down, `0.6 stops/s` dark-adapt, optional deep-space `lockFloor`) spanning `100,000 lux` binary desert sun to `15 lux` Rancor Pit to deep space.
