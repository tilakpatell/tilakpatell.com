// Local reflected radiance for the Falcon. The room is captured in linear
// light, then filtered by material roughness; the display pass owns exposure.
// See BFEngine ReflectionVolumeModule::captureRV and convolveDynamicLRV, and
// bf2-web's authored-reflections.js and native-material-textures.js.
// The glTF loader owns sRGB base color and linear tangent-normal / ORM maps.
// Keep the source factors and material identity (including any damage shaders).
function localProbe(T, renderer, scene, model, captureScene, options) {
  const size = options.resolution ?? 64;
  const cube = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, generateMipmaps: false });
  const probe = new T.CubeCamera(options.near ?? 0.05, options.far ?? 5000, cube);
  const filter = new T.PMREMGenerator(renderer);
  const baseEnv = scene.environment,
    baseIntensity = scene.environmentIntensity;
  const excludes = [model, ...(options.exclude ?? [])];
  const anchor = new T.Vector3();
  let filtered = null,
    last = -Infinity,
    face = 0,
    active = false,
    disposed = false,
    count = 0;
  function capture(t) {
    if (disposed) return;
    const interval = options.interval ?? 0.65;
    if (!active && t >= last && t - last < interval) return;
    if (!active) {
      model.getWorldPosition(anchor);
      probe.position.copy(anchor);
      probe.updateMatrixWorld(true);
      if (probe.coordinateSystem !== renderer.coordinateSystem) {
        probe.coordinateSystem = renderer.coordinateSystem;
        probe.updateCoordinateSystem();
      }
      options.beforeCapture?.(anchor, t);
      active = true;
      face = 0;
      last = t;
    }
    // Hold this probe position for a complete cube. Two faces per frame
    // after the initial capture, one convolution only when all six are ready.
    const batch = filtered ? 2 : 6;
    const wasEnv = captureScene.environment;
    const wasTarget = renderer.getRenderTarget();
    const oldFace = renderer.getActiveCubeFace(),
      oldMip = renderer.getActiveMipmapLevel();
    const oldShadows = renderer.shadowMap.autoUpdate,
      oldXR = renderer.xr.enabled;
    const visibility = excludes.map((node) => node.visible);
    const oldAutoClear = renderer.autoClear;
    try {
      captureScene.environment = captureScene === scene ? baseEnv : wasEnv;
      excludes.forEach((node) => {
        node.visible = false;
      });
      renderer.shadowMap.autoUpdate = false;
      renderer.xr.enabled = false;
      renderer.autoClear = true;
      for (let i = 0; i < batch; i++) {
        renderer.setRenderTarget(cube, face);
        renderer.render(captureScene, probe.children[face]);
        face++;
      }
      if (face === 6) {
        filtered = filter.fromCubemap(cube.texture, filtered ?? undefined);
        scene.environment = filtered.texture;
        scene.environmentIntensity = options.intensity ?? 0.85;
        active = false;
        count++;
      }
    } finally {
      if (captureScene !== scene || active) captureScene.environment = wasEnv;
      if (captureScene === scene && filtered) scene.environment = filtered.texture;
      excludes.forEach((node, i) => {
        node.visible = visibility[i];
      });
      renderer.setRenderTarget(wasTarget, oldFace, oldMip);
      renderer.shadowMap.autoUpdate = oldShadows;
      renderer.xr.enabled = oldXR;
      renderer.autoClear = oldAutoClear;
    }
  }
  return {
    update: capture,
    get captures() {
      return count;
    },
    dispose() {
      disposed = true;
      if (scene.environment === filtered?.texture) {
        scene.environment = baseEnv;
        scene.environmentIntensity = baseIntensity;
      }
      filtered?.dispose();
      filter.dispose();
      cube.dispose();
    },
  };
}

export function configureHangarLook(T, renderer, scene, model, options = {}) {
  const bounce = new T.HemisphereLight(0xa3bcd2, 0xa5754f, 0.22);
  scene.add(bounce);
  const probe = localProbe(T, renderer, scene, model, scene, options);
  return {
    update: probe.update,
    get captures() {
      return probe.captures;
    },
    dispose() {
      probe.dispose();
      bounce.removeFromParent();
    },
  };
}

// A DOM page has no WebGL geometry. Sample the live destination's panels,
// type, and same-origin images into a small radiance card for the probe.
// The visitor still sees the original page through the transparent canvas.
function pageRadiance(T, doc) {
  const canvas = doc.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext('2d', { alpha: false });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  function draw() {
    const view = doc.defaultView;
    const w = view.innerWidth,
      h = view.innerHeight;
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    const rootStyle = view.getComputedStyle(doc.documentElement);
    const dark = doc.documentElement.dataset.mode === 'dark';
    const background = rootStyle.backgroundColor;
    ctx.fillStyle = background === 'rgba(0, 0, 0, 0)' ? (dark ? '#13151c' : '#faf9f6') : background;
    ctx.fillRect(0, 0, w, h);
    const root = doc.querySelector('main') ?? doc.body;
    // Sample visible page elements, independent of text and images below the fold.
    const seen = new Set();
    for (let y = 0; y < h; y += h / 12)
      for (let x = 0; x < w; x += w / 16) {
        for (const e of doc.elementsFromPoint(x + w / 32, y + h / 24)) {
          if (root.contains(e) && !(e instanceof view.HTMLCanvasElement)) seen.add(e);
        }
      }
    const nodes = [...seen].sort((a, b) => (a === b ? 0 : a.compareDocumentPosition(b) & 4 ? -1 : 1));
    for (const el of nodes) {
      const box = el.getBoundingClientRect(),
        style = view.getComputedStyle(el);
      if (!box.width || !box.height || style.visibility === 'hidden' || style.opacity === '0') continue;
      const { x, y, width, height } = box;
      if (style.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        ctx.fillStyle = style.backgroundColor;
        ctx.fillRect(x, y, width, height);
      }
      if (el.tagName === 'IMG' && el.complete && el.naturalWidth) {
        const src = new URL(el.currentSrc || el.src, doc.baseURI);
        if (src.origin === view.location.origin) ctx.drawImage(el, x, y, width, height);
      } else if (el.children.length === 0 && el.textContent.trim()) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, width, height);
        ctx.clip();
        ctx.font = style.font;
        ctx.fillStyle = style.color;
        ctx.textBaseline = 'middle';
        ctx.fillText(el.textContent.trim().slice(0, 128), x, y + Math.min(height, parseFloat(style.lineHeight) || height) / 2);
        ctx.restore();
      }
    }
    map.needsUpdate = true;
  }
  return { map, draw };
}

export function configurePageLook(T, renderer, scene, model, options = {}) {
  const doc = options.document ?? options.anchor?.ownerDocument ?? document;
  const page = pageRadiance(T, doc),
    studio = new T.Scene();
  studio.background = new T.Color(0x53677a).multiplyScalar(0.42);
  const virtualPage = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: page.map, side: T.DoubleSide }));
  studio.add(virtualPage);
  const panels = [];
  function card(color, energy) {
    const panel = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        color: new T.Color(color).multiplyScalar(energy),
      }),
    );
    studio.add(panel);
    panels.push(panel);
    return panel;
  }
  const ray = new T.Raycaster(),
    hit = new T.Vector3(),
    ground = new T.Plane(new T.Vector3(0, 1, 0), -(options.pageY ?? 0));
  const direction = new T.Vector3();
  const window = card(0xdcf1ff, 2.6),
    warm = card(0xffad65, 1.9);
  const key = new T.DirectionalLight(0xffdfba, 2.5);
  key.position.set(-2, 4, 3);
  const rim = new T.DirectionalLight(0xb9dcff, 1.25);
  rim.position.set(3, 1, -1);
  const bounce = new T.HemisphereLight(0xcfe5f4, 0xb88669, 0.45);
  scene.add(key, rim, bounce);
  const bounds = new T.Box3().setFromObject(model),
    span = Math.max(1, bounds.getSize(new T.Vector3()).length());
  let scrollX = NaN,
    scrollY = NaN,
    w = 0,
    h = 0,
    mode = null,
    lastDraw = -Infinity;
  const probe = localProbe(T, renderer, scene, model, studio, {
    ...options,
    far: options.far ?? 20000,
    intensity: options.intensity ?? 0.78,
    beforeCapture(position, t) {
      const v = doc.defaultView;
      const dirty =
        v.scrollX !== scrollX || v.scrollY !== scrollY || v.innerWidth !== w || v.innerHeight !== h || doc.documentElement.dataset.mode !== mode;
      if (dirty || t < lastDraw || t - lastDraw > 2) {
        page.draw();
        scrollX = v.scrollX;
        scrollY = v.scrollY;
        w = v.innerWidth;
        h = v.innerHeight;
        mode = doc.documentElement.dataset.mode;
        lastDraw = t;
      }
      const cam = options.camera,
        pageZ = options.pageZ ?? 0;
      let height = span * 3.8,
        cx = 0,
        cy = 0;
      if (cam?.isOrthographicCamera) {
        height = (cam.top - cam.bottom) / cam.zoom;
        cx = cam.position.x + (cam.left + cam.right) / (2 * cam.zoom);
        cy = cam.position.y + (cam.bottom + cam.top) / (2 * cam.zoom);
      } else if (cam?.isPerspectiveCamera) {
        height = (2 * Math.abs(cam.position.z - pageZ) * Math.tan((cam.fov * Math.PI) / 360)) / cam.zoom;
        cx = cam.position.x;
        cy = cam.position.y;
      }
      const pitched = cam && Math.abs(cam.getWorldDirection(direction).y) > 0.15;
      if (pitched) {
        // The impact renderer maps the live viewport onto its X/Z floor. Its
        // moving camera aligns the contact point with the Projects heading.
        const attr = virtualPage.geometry.attributes.position;
        for (let i = 0; i < 4; i++) {
          ray.setFromCamera({ x: i % 2 ? 1 : -1, y: i < 2 ? 1 : -1 }, cam);
          if (ray.ray.intersectPlane(ground, hit)) attr.setXYZ(i, hit.x, hit.y, hit.z);
        }
        attr.needsUpdate = true;
        virtualPage.geometry.computeBoundingSphere();
        height = Math.max(span, cam.position.distanceTo(position) * 0.75);
        window.position.set(position.x - height * 0.8, position.y + height, position.z + height * 0.25);
        warm.position.set(position.x + height, position.y + height * 0.25, position.z - height * 0.1);
      } else {
        virtualPage.position.set(cx, cy, pageZ);
        virtualPage.scale.set((height * w) / h, height, 1);
        window.position.set(cx - height * 0.6, cy + height * 0.6, pageZ + height);
        warm.position.set(cx + height * 0.69, cy - height * 0.1, pageZ + height * 0.5);
      }
      window.scale.set(height * 0.95, height * 0.25, 1);
      window.lookAt(position);
      warm.scale.set(height * 0.17, height * 0.65, 1);
      warm.lookAt(position);
    },
  });
  return {
    update: probe.update,
    get captures() {
      return probe.captures;
    },
    dispose() {
      probe.dispose();
      page.map.dispose();
      for (const mesh of [virtualPage, ...panels]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      for (const light of [key, rim, bounce]) light.removeFromParent();
    },
  };
}
