# arXiv papers addendum: graphics research for Tatooine

Worker `w-claude-arxiv-graphics-research`, 2026-12-19 UTC. Target: Three.js `0.186.1` WebGPU/TSL plus Houdini 22. Companion to `WEBGPU_CYCLES_PARITY_PLAYBOOK.md` (not modified).

Found with the `literature_search_arxiv` skill (arXiv API, <https://info.arxiv.org/help/api/index.html>). **Takeaways rest on titles and abstracts only; no full text was read.** Takeaways are engineering judgement for our pipeline, not claims made by the papers. Paper licences were not checked: check them before reusing any code, figure or data.

## Do first
1. **GI (Tier A):** tune the shipped `SSGINode` + `RecurrentDenoiseNode`, and compare half against full resolution. No new technique is needed.
2. **GGX energy:** nothing to add. `PhysicalLightingModel.js` already has `multiScatteringCompensation` (direct) and `computeMultiscattering` (IBL).
3. **Specular occlusion:** treat bent-normal occlusion as **not yet available** (see corrections below).
4. **AgX:** built-in `agxToneMapping` is a polynomial fit of the default contrast curve; for a Blender look use the playbook's `Lut3DNode` route. Call the output transform once.
5. **Terrain:** bake in Houdini 22 (HeightField erosion for large forms; volumetric/VDB meshes for overhangs and cliffs, which a heightfield cannot hold). This rests on our tooling, not on a paper found here.

## Corrections to check in the playbook
Checked in the installed `node_modules/three` (0.186.1) by text search:
- Section 1 row `GTAONode` + `SpecularHelpers` and checklist item 4 say these give **bent-normal specular occlusion**. I found no bent-normal or specular-occlusion code in either file. `GTAONode` renders ambient occlusion.
- `bentNormalView` in core is the **anisotropic reflection** normal used by `EnvironmentNode`, not an AO bent normal.
- Core `PhysicalLightingModel.ambientOcclusion()` already attenuates indirect specular by a roughness- and view-dependent AO term when the material has AO. Feeding it AO is the cheap fix for glowing crevices; true bent normals would need baking in Houdini plus custom TSL.
- Checklist item 7 credits `SpecularHelpers` with normal mip-filtering; its exports are BRDF and sampling helpers, with no Toksvig or mip-variance function.

## (a) Global illumination, ReSTIR, denoising
- **Screen Space Indirect Lighting with Visibility Bitmask** (2023). Olivier Therrien, Yannick Levesque, Guillaume Gilet. arXiv:2301.11376. <https://arxiv.org/abs/2301.11376>
  - Takeaway: Already in r186: `SSGINode` counts occlusion with a bitfield (`countOneBits`). Tune its thickness and slice/step counts before writing any custom AO/GI pass.
- **Split Radiance Cascades: Real-Time Global Illumination via Sparse Radiance Probes** (2026). Rouli Freeman, Alexander Sannikov, Joe Pitt-Francis. arXiv:2607.20384. <https://arxiv.org/abs/2607.20384>
  - Takeaway: World-space sparse-hash cascades are the most promising 3D GI route for interiors and canyons, but it is a new WebGPU compute system (hash map plus BVH ray tracing): prototype only, after Tier A.
- **Holographic Radiance Cascades for 2D Global Illumination** (2025). Rouli Freeman, Alexander Sannikov, Adrian Margel. arXiv:2505.02041. <https://arxiv.org/abs/2505.02041>
  - Takeaway: 2D only: not usable for 3D scene GI. Read it for how ray intervals merge before prototyping Split Radiance Cascades.
- **Decorrelating ReSTIR Samplers via MCMC Mutations** (2022). Rohan Sawhney, Daqi Lin, Markus Kettunen, Benedikt Bitterli, Ravi Ramamoorthi, Chris Wyman, Matt Pharr. arXiv:2211.00166. <https://arxiv.org/abs/2211.00166>
  - Takeaway: ReSTIR mutations reduce correlation blotches on glossy surfaces; relevant only if a compute path tracer with reservoirs exists. Skip for now.
- **Fast Local Neural Regression for Low-Cost, Path Traced Lambertian Global Illumination** (2024). Arturo Salmi, Szabolcs Cséfalvay, James Imber. arXiv:2410.11625. <https://arxiv.org/abs/2410.11625>
  - Takeaway: Uses AO as a denoiser guide channel: cheap experiment is to feed our GTAO/SSGI AO into the denoise weights (custom TSL; the paper's regression is neural-assisted).
- **Physically-based Path Tracer using WebGPU and OpenPBR** (2024). Simon Stucki, Philipp Ackermann. arXiv:2407.19977. <https://arxiv.org/abs/2407.19977>
  - Takeaway: WebGPU path tracer with OpenPBR: a design reference for Tier B photo mode and for matching material parameters against Cycles.
- **Real-time Rendering with a Neural Irradiance Volume** (2026). Arno Coomans, Giacomo Nazzaro, Edoardo A. Dominici, Christian Döring, Floor Verhoeven, Konstantinos Vardis, Markus Steinberger. arXiv:2602.12949. <https://arxiv.org/abs/2602.12949>
  - Takeaway: Baked neural irradiance volume, about 1 ms at full HD per the abstract: candidate for static interiors in a later tier; needs an offline training/bake step (Houdini or Cycles data).
- **Geometry-Aware Global Feature Aggregation for Real-Time Indirect Illumination** (2025). Meng Gai, Guoping Wang, Sheng Li. arXiv:2508.08826. <https://arxiv.org/abs/2508.08826>
  - Takeaway: Learned screen-space indirect diffuse: needs model weights and inference in the browser. Watch, do not adopt.
- **Real-time Monte Carlo Denoising with Weight Sharing Kernel Prediction Network** (2022). Hangming Fan, Rui Wang, Yuchi Huo, Hujun Bao. arXiv:2202.05977. <https://arxiv.org/abs/2202.05977>
  - Takeaway: Compact kernel-prediction denoiser for 1 spp: comparison point for `oidn-webgpu` in Tier B, not for Tier A.
- **Forget Superresolution, Sample Adaptively (when Path Tracing)** (2026). Martin Bálint, Corentin Salaün, Hans-Peter Seidel, Karol Myszkowski. arXiv:2602.08642. <https://arxiv.org/abs/2602.08642>
  - Takeaway: Adaptive sampling below 1 spp: idea for spending photo-mode samples where noise is high. Neural, so later.
- **Neural Visibility Cache for Real-Time Light Sampling** (2025). Jakub Bokšanský, Daniel Meister. arXiv:2506.05930. <https://arxiv.org/abs/2506.05930>
  - Takeaway: Neural visibility cache for many-light sampling: only matters if interiors move to stochastic light sampling; `ClusteredLightsNode` comes first.
- **Real-Time Path-Guiding Based on Parametric Mixture Models** (2021). Mikhail Derevyannykh. arXiv:2112.09728. <https://arxiv.org/abs/2112.09728>
  - Takeaway: Screen-space path guiding (8 parameters per pixel): possible path-tracer variance reducer for Tier B.
- **Multi-Resolution Rendering for Computationally Expensive Lighting Effects** (2019). Simon Besenthal, Sebastian Maisch, Timo Ropinski. arXiv:1906.04576. <https://arxiv.org/abs/1906.04576>
  - Takeaway: Render low-frequency screen-space passes at low resolution and keep edges at full resolution: applies directly to SSGI/GTAO `resolutionScale` and upsampling.
- **DHR+S: Distributed Hybrid Rendering with Realistic Real-time Shadows for Interactive Thin Client Metaverse and Game Applications** (2024). Yu Wei Tan, Siang Ern Low, Jonas Chow, Javon Teo, Anand Bhojan. arXiv:2406.06963. <https://arxiv.org/abs/2406.06963>
  - Takeaway: Modified SVGF for ray-traced AO and soft shadows: reference if we write our own temporal shadow/AO filter.
- **Hybrid-Rendering Techniques in GPU** (2023). Pedro Granja, João Pereira. arXiv:2312.06827. <https://arxiv.org/abs/2312.06827>
  - Takeaway: Survey of raster plus ray-traced hybrids: background reading only.
- **Deep Shading: Convolutional Neural Networks for Screen-Space Shading** (2016). Oliver Nalbach, Elena Arabadzhiyska, Dushyant Mehta, Hans-Peter Seidel, Tobias Ritschel. arXiv:1603.06078. <https://arxiv.org/abs/1603.06078>
  - Takeaway: 2016 CNN screen-space shading: historical, no action.

## (b) Specular occlusion, multi-scattering GGX, AgX
- **Position-free Multiple-bounce Computations for Smith Microfacet BSDFs** (2021). Beibei Wang, Wenhua Jin, Jiahui Fan, Jian Yang, Nicolas Holzschuch, Ling-Qi Yan. arXiv:2109.14398. <https://arxiv.org/abs/2109.14398>
  - Takeaway: Offline Monte Carlo multiple scattering for Smith microfacets: use as ground truth for rough metals; r186 already applies an approximate compensation, so do not add a second one.
- **A Position-Free Path Integral for Homogeneous Slabs and Multiple Scattering on Smith Microfacets** (2022). Benedikt Bitterli, Eugene d'Eon. arXiv:2205.00587. <https://arxiv.org/abs/2205.00587>
  - Takeaway: Unbiased multiple-scattering evaluation for conductors: reference-only, for checking white-furnace results, not a runtime shader.

Gaps: these queries returned **no arXiv paper on AgX**, and none on bent-normal specular occlusion. The visibility-bitmask paper in (a) is the only bent-normal hit. The usual sources (GTAO by Jimenez et al., Kulla and Conty energy compensation, Blender's OCIO config) are outside arXiv and were not searched or verified here.

## (c) Erosion and cliff terrain
- **Visually Improved Erosion Algorithm for the Procedural Generation of Tile-based Terrain** (2022). Fong Yuan Lim, Yu Wei Tan, Anand Bhojan. arXiv:2210.14496. <https://arxiv.org/abs/2210.14496>
  - Takeaway: Graph fluvial erosion with a height constraint map, rainfall strength and gorges: mirror it in Houdini 22 by masking HeightField erosion (protect mesa caps, raise erosion in gullies) and export baked heightmaps.
- **Terrain Diffusion Network: Climatic-Aware Terrain Generation with Geological Sketch Guidance** (2023). Zexin Hu, Kun Hu, Clinton Mo, Lei Pan, Zhiyong Wang. arXiv:2308.16725. <https://arxiv.org/abs/2308.16725>
  - Takeaway: Sketch-guided diffusion terrain (ridges, basins, peaks): useful only as an offline source of base heightmaps; check the released code and data licences first.

Gaps: the queries for `"hydraulic erosion"` returned nothing, and no retrieved paper addresses real-time hydraulic erosion or jagged cliff generation. This is a limit of these queries and of arXiv, not evidence that no such work exists; try Eurographics, SIGGRAPH and I3D libraries.

## Retrieved but not useful
- **ToF ReSTIR: Time-of-Flight Rendering with Spatio-temporal Reservoir Resampling** (2026). Juhyeon Kim, Wojciech Jarosz, Adithya Pediredla. arXiv:2605.11536. <https://arxiv.org/abs/2605.11536>
  - Takeaway: Time-of-flight rendering: off topic, skip.
- **DAGS: Disentangled Appearance-and-Geometry Steering of a Frozen Image DiT for Temporally Stabilized Generative Rendering** (2026). Karthik Mohan Kumar, Damian Andrysiak, Pedro Antonio Pena, Kunal Tyagi, Rama Harihara. arXiv:2610.02567. <https://arxiv.org/abs/2610.02567>
  - Takeaway: Diffusion-model generative rendering: off topic, skip.
- **3D Gaussian Inverse Rendering with Approximated Global Illumination** (2025). Zirui Wu, Jianteng Chen, Laijian Li, Shaoteng Wu, Zhikai Zhu, Kang Xu, Martin R. Oswald, Jie Song. arXiv:2504.01358. <https://arxiv.org/abs/2504.01358>
  - Takeaway: Gaussian-splat inverse rendering: off topic, skip.
- **Gaussian Process Implicit Surfaces as Participating Media: Realization-Free Rendering from Level-Crossing Statistics** (2026). Jack Cui, Kehan Xu, Eugene d'Eon, Wojciech Jarosz. arXiv:2609.14695. <https://arxiv.org/abs/2609.14695>
  - Takeaway: Gaussian-process implicit surfaces as media: off topic, skip.
- **PureSample: Neural Materials Learned by Sampling Microgeometry** (2025). Zixuan Li, Zixiong Wang, Jian Yang, Miloš Hašan, Beibei Wang. arXiv:2508.07240. <https://arxiv.org/abs/2508.07240>
  - Takeaway: Neural materials from microgeometry: off topic for runtime, skip.
- **Radiance Textures for Rasterizing Ray-Traced Data** (2023). Jakub Maksymilian Fober. arXiv:2301.01719. <https://arxiv.org/abs/2301.01719>
  - Takeaway: Radiance textures (work in progress): off topic, skip.
- **Multi-scale Attention-Guided Intrinsic Decomposition and Rendering Pass Prediction for Facial Images** (2025). Hossein Javidnia. arXiv:2512.16511. <https://arxiv.org/abs/2512.16511>
  - Takeaway: Face intrinsic decomposition: false positive, skip.
- **MoSAR: Monocular Semi-Supervised Model for Avatar Reconstruction using Differentiable Shading** (2023). Abdallah Dib, Luiz Gustavo Hafemann, Emeline Got, Trevor Anderson, Amin Fadaeinejad, Rafael M. O. Cruz, Marc-Andre Carbonneau. arXiv:2312.13091. <https://arxiv.org/abs/2312.13091>
  - Takeaway: Avatar reconstruction: false positive, skip.
- **Monocular pose estimation of articulated open surgery tools -- in the wild** (2024). Robert Spektor, Tom Friedman, Itay Or, Gil Bolotin, Shlomi Laufer. arXiv:2407.12138. <https://arxiv.org/abs/2407.12138>
  - Takeaway: Surgical tool pose estimation: false positive, skip.
- **GTPBD: A Fine-Grained Global Terraced Parcel and Boundary Dataset** (2025). Zhiwei Zhang, Zi Ye, Yibin Wen, Shuai Yuan, Haohuan Fu, Jianxi Huang, Juepeng Zheng. arXiv:2507.14697. <https://arxiv.org/abs/2507.14697>
  - Takeaway: Terraced farmland dataset: false positive, skip.
- **IBPA: Real-time Free-form Manifold Mesh Reconstruction via Incremental Ball Pivoting with Integrated Hole Detection** (2026). Mauhing Yip, Mohit Singh, Kostas Alexis, Christian Schellewald, Annette Stahl. arXiv:2607.11627. <https://arxiv.org/abs/2607.11627>
  - Takeaway: Incremental mesh reconstruction from point clouds: not terrain generation, skip.
- **OrTeN: Neural Inverse Graphics for Joint Terrain and Line-scan Camera Trajectory Reconstruction** (2026). Josef Biberstein, Sertac Karaman. arXiv:2610.24075. <https://arxiv.org/abs/2610.24075>
  - Takeaway: Terrain reconstruction from orbital imagery: not procedural generation, skip.
- **Mesh Processing Strategies and Fractals for Three Dimensional Morphological Analysis of a Granitic Terrain using IRS LISS IV and Carto DEM** (2020). K. Seshadri, M. Naresh Kumar. arXiv:2008.01174. <https://arxiv.org/abs/2008.01174>
  - Takeaway: Satellite DEM mesh decimation for VR: not relevant beyond ordinary LOD decimation, skip.

## Search record
Query strings and raw JSON are in `w-claude-arxiv-graphics-research/results/`. 17 queries, `--max_results 5` each, run one at a time with a 3.6 s pause. The three mission topics were split into narrower queries. 33 unique papers, all listed above.
