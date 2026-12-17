/* global window, document */
// The probe the path film puts in the page: it needs nothing under `src/`.
// It wraps the renderer's `render` (counting the frames drawn and keeping the
// scene and camera of the last), logs every animation action started or faded
// (three's own AnimationAction, patched in place), and samples, at each frame
// of a strip, the walker's bones in world space, the soles over the ground
// under them (a ray down against everything that is not a figure), the camera,
// the prompt on the glass, the veils, the people and the troops. Places come
// back in metres in a frame set at the strip's start (y along the ground's up).
// Run in the page by `page.evaluate(installProbe, metre)`; not imported by node code paths.

export async function installProbe(METRE) {
  if (window.__pathProbe) return true;
  const d = window.__universeDebug;
  const tat = window.__tatooine__;
  if (!d && tat) {
    // Tatooine's walk: an eye with no body; its place and turn are the hook's view
    const look = (v) => {
      const y = (v.yaw * Math.PI) / 180;
      const p = (v.pitch * Math.PI) / 180;
      return [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)].map((k) => Math.round(k * 10000) / 10000);
    };
    window.__pathProbe = {
      clips: () => [],
      drawn: () => tat.frames,
      frame: () => true,
      sample: () => {
        const v = tat.view;
        return { t: Math.round(performance.now()), drawn: tat.frames, hash: window.location.hash, phase: v.mode, cam: [v.x, v.eye, v.z], look: look(v), camGround: null, veil: 0, prompt: [], hint: [], body: [v.x, 0, v.z], stride: v.stride ?? null, bob: v.bob ?? null };
      },
    };
    return true;
  }
  let THREE = d?.THREE ?? null;
  let drawn = 0;
  let last = { scene: null, camera: null };
  if (d?.renderer) {
    const r = d.renderer;
    const draw = r.render.bind(r);
    r.render = (scene, camera) => {
      // (only the map's own picture: an environment's or a reflection's cube cameras are perspective too)
      if (scene === d.scene) {
        drawn++;
        last = { scene, camera };
      }
      return draw(scene, camera);
    };
  } else {
    // any other ground: the page's own three (the very URL the dev server served it at, so the
    // same module), and the scene and camera a draw brings up to date: every renderer updates both
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js(\?|$)/.test(n));
    if (!url) return false;
    THREE = await import(url);
    const sceneWas = THREE.Scene.prototype.updateMatrixWorld;
    THREE.Scene.prototype.updateMatrixWorld = function (...a) {
      // (the biggest scene a frame draws is the world's; a pass's quad scene is a child or two)
      if (!last.scene || this === last.scene || this.children.length >= last.scene.children.length) {
        if (this === last.scene) drawn++;
        last.scene = this;
      }
      return sceneWas.apply(this, a);
    };
    const camWas = THREE.Camera.prototype.updateMatrixWorld;
    THREE.Camera.prototype.updateMatrixWorld = function (...a) {
      if (this.isPerspectiveCamera && !this.parent?.isCubeCamera && this.parent?.type !== 'CubeCamera') last.camera = this;
      return camWas.apply(this, a);
    };
  }
  const clips = [];
  const A = THREE.AnimationAction.prototype;
  for (const m of ['play', 'fadeIn', 'crossFadeTo', 'crossFadeFrom']) {
    const was = A[m];
    A[m] = function (...a) {
      const fade = m === 'fadeIn' ? a[0] : m === 'crossFadeTo' || m === 'crossFadeFrom' ? a[1] : 0;
      try {
        clips.push({ t: performance.now(), m, clip: this.getClip()?.name ?? '?', root: this.getRoot()?.uuid ?? null, fade: Math.round((fade ?? 0) * 1000) });
      } catch {
        // (a clip with no root yet: nothing to log)
      }
      return was.apply(this, a);
    };
  }
  const V = THREE.Vector3;
  const ray = new THREE.Raycaster();
  let frame = null;
  let solids = [];
  let solidsAt = -1;
  const isFigure = (o) => {
    for (let p = o; p; p = p.parent) if (p.isSkinnedMesh || p.userData?.figure) return true;
    return false;
  };
  const refreshSolids = () => {
    solids = [];
    (last.scene ?? d?.scene)?.traverseVisible((o) => {
      if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !isFigure(o) && o.geometry && !(o.material?.transparent && o.material.opacity < 0.5)) solids.push(o);
    });
    solidsAt = drawn;
  };
  const figures = () => {
    const by = new Map();
    (last.scene ?? d?.scene)?.traverseVisible((o) => {
      if (o.isSkinnedMesh && o.skeleton && !by.has(o.skeleton.uuid)) by.set(o.skeleton.uuid, o);
    });
    return [...by.values()];
  };
  const bone = (mesh, re) => mesh.skeleton.bones.find((b) => re.test(b.name));
  const restHeight = (mesh, b) => {
    // the bone's height over the figure's feet in its bind pose, in world scale
    const i = mesh.skeleton.bones.indexOf(b);
    const m = new THREE.Matrix4().copy(mesh.skeleton.boneInverses[i]).invert();
    const s = new V();
    mesh.getWorldScale(s);
    return new V().setFromMatrixPosition(m).y * s.y;
  };
  const S = () => d?.foot?.debug ?? null;
  const centre = () => (S()?.c ? new V(...(S().c.toArray?.() ?? S().c)) : null);
  const upAt = (p) => {
    const c = centre();
    return c && d?.foot?.phase ? p.clone().sub(c).normalize() : new V(0, 1, 0);
  };
  // (the planet goes round its star while you stand on it: the frame goes with its middle)
  const drift = () => {
    const c = centre();
    return c && frame.c ? c.clone().sub(frame.c) : new V();
  };
  const local = (p) => {
    const q = p.clone().sub(drift()).sub(frame.o);
    return [q.dot(frame.e) / METRE, q.dot(frame.u) / METRE, q.dot(frame.n) / METRE].map((v) => Math.round(v * 1000) / 1000);
  };
  const groundUnder = (p, up) => {
    if (solidsAt < 0 || drawn - solidsAt > 30) refreshSolids();
    ray.set(p.clone().addScaledVector(up, 1.5 * METRE), up.clone().negate());
    ray.far = 4 * METRE;
    const hit = ray.intersectObjects(solids, false)[0];
    return hit ? local(hit.point)[1] : null;
  };
  const lead = () => {
    const s = S();
    const figs = figures();
    if (!figs.length) return null;
    const you = !d && window.__surface?.()?.you;
    if (you && Number.isFinite(you.x)) {
      const at = new V(you.x, you.y ?? 0, you.z);
      let best = null;
      let bd = Infinity;
      for (const f of figs) {
        const p = (bone(f, /hips|pelvis/i) ?? f.skeleton.bones[0]).getWorldPosition(new V());
        const k = p.distanceTo(at);
        if (k < bd) {
          bd = k;
          best = f;
        }
      }
      return bd < 3 * METRE ? best : null;
    }
    if (!s?.me?.n) return null;
    const c = centre();
    const n = new V(...s.me.n);
    let best = null;
    let bd = -2;
    for (const f of figs) {
      const h = bone(f, /hips|pelvis/i) ?? f.skeleton.bones[0];
      const p = h.getWorldPosition(new V());
      const k = p.clone().sub(c).normalize().dot(n);
      if (k > bd) {
        bd = k;
        best = f;
      }
    }
    return best;
  };
  const opacityOf = (sel) => {
    let most = 0;
    for (const el of document.querySelectorAll(sel)) {
      if (!el.getClientRects().length) continue;
      const cs = window.getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const r0 = el.getBoundingClientRect();
      if (r0.width * r0.height < window.innerWidth * window.innerHeight * 0.5) continue;
      most = Math.max(most, Number(cs.opacity));
    }
    return most;
  };
  const text = (sel) => [...document.querySelectorAll(sel)].filter((el) => el.getClientRects().length && window.getComputedStyle(el).opacity > 0.05).map((el) => el.textContent.trim()).filter(Boolean);
  const r0canvas = () => (d?.renderer?.domElement ?? [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? null);
  // the panels over a box: elements drawn over the picture (text or a fill of their own), not the canvas's own frame
  const panelsOver = (box, canvas) => {
    const out = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (el === canvas || el.contains(canvas) || el.tagName === 'CANVAS') continue;
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 16 || r.width > window.innerWidth * 0.9) continue;
      if (r.right < box.x || r.left > box.x + box.w || r.bottom < box.y || r.top > box.y + box.h) continue;
      const cs = window.getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) continue;
      const filled = cs.backgroundColor && !/rgba\(.*, 0\)|transparent/.test(cs.backgroundColor);
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!filled && !own) continue;
      out.push({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
      if (out.length > 40) break;
    }
    return out;
  };
  window.__pathProbe = {
    clips: (since = 0) => clips.filter((c) => c.t >= since),
    drawn: () => drawn,
    // a strip's frame: the origin at the walker (or the camera), y along the ground's up there
    frame() {
      const f = lead();
      const p = f ? (bone(f, /hips|pelvis/i) ?? f.skeleton.bones[0]).getWorldPosition(new V()) : (last.camera ?? d?.camera ?? new THREE.Object3D()).getWorldPosition(new V());
      const u = upAt(p);
      const e = new V(1, 0, 0).cross(u).lengthSq() > 1e-6 ? new V(0, 0, 1).cross(u).normalize() : new V(0, 1, 0).cross(u).normalize();
      frame = { o: p, u, e, n: u.clone().cross(e).normalize(), c: centre() };
      refreshSolids();
      return true;
    },
    sample() {
      if (!frame) this.frame();
      const cam = last.camera ?? d?.camera;
      if (!cam) return { t: Math.round(performance.now()), drawn, hash: window.location.hash, phase: null, cam: [0, 0, 0], look: [0, 0, -1], veil: 1 };
      const cp = cam.getWorldPosition(new V());
      const look = new V(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
      const out = {
        t: Math.round(performance.now()),
        drawn,
        hash: window.location.hash,
        phase: d ? (d.foot?.phase ?? null) : (window.__surface?.()?.phase ?? null),
        cam: local(cp),
        look: [look.dot(frame.e), look.dot(frame.u), look.dot(frame.n)].map((v) => Math.round(v * 10000) / 10000),
        camGround: groundUnder(cp, upAt(cp)),
        veil: Math.max(opacityOf('.loading-veil:not(.is-done)'), opacityOf('.fly-cover'), opacityOf('.way-cover'), opacityOf('[class*="fade"]'), opacityOf('[class*="white-out"]')),
        prompt: text('.universe-prompt'),
        hint: text('.universe-hint'),
        ship: d?.state?.ship ? { speed: Math.round((d.state.ship.speed ?? 0) * 1000) / 1000 } : null,
      };
      const info = d?.foot?.info?.() ?? null;
      const s0 = S();
      const sf = !d && window.__surface?.();
      if (sf) {
        out.health = sf.health;
        out.who = sf.who;
        out.mate = sf.mate;
        out.lock = sf.lock;
        out.surfacePrompt = sf.prompt ?? null;
        out.weapon = sf.weapon;
        out.people = Array.isArray(sf.people) ? sf.people.length : (sf.people && typeof sf.people === 'object' ? Object.keys(sf.people).length : null);
        out.fight = sf.fight ?? null;
        out.folk = (Array.isArray(sf.people) ? sf.people : []).filter((a) => a.at).slice(0, 40).map((a) => ({ key: a.key ?? a.id ?? a.kind, kind: a.kind, at: a.at, mood: a.mood, stress: a.stress }));
      }
      if (info) {
        out.health = Math.round(info.health * 1000) / 1000;
        out.who = info.who;
        out.mate = info.mate;
        out.first = info.first;
        out.lock = info.lock ? { kind: info.lock.kind, dist: Math.round(info.lock.dist * 10) / 10 } : null;
        out.troops = info.troops.length;
        out.boardNear = info.ship.near;
        out.shipDist = Math.round(info.ship.dist * 10) / 10;
        out.near = info.near ? { label: info.near.label ?? null, says: Boolean(info.near.say) } : null;
        out.hand = info.hand?.name ?? null;
        // (the game's own camera distance, in metres: a cross-check on the probe's)
        if (s0?.cam?.dist != null) out.camDistGame = Math.round((s0.cam.dist / METRE) * 100) / 100;
      }
      const s = S();
      if (s?.troops) out.troopState = s.troops.map((o) => ({ id: o.id, kind: o.kind, alive: o.alive, dead: Math.round((o.dead ?? 0) * 100) / 100 }));
      const f = lead();
      if (f) {
        const hips = bone(f, /hips|pelvis/i) ?? f.skeleton.bones[0];
        const hp = hips.getWorldPosition(new V());
        const up = upAt(hp);
        out.body = local(hp);
        out.bodyGround = groundUnder(hp, up);
        out.joints = {};
        const q = new THREE.Quaternion();
        for (const b of f.skeleton.bones) out.joints[b.name] = b.getWorldQuaternion(q).toArray().map((v) => Math.round(v * 10000) / 10000);
        out.feet = {};
        for (const [side, re] of [['L', /^(?!.*(toe|end)).*(left|_l\b|\.l\b|l_).*foot|foot.*(left|_l$|\.l$)/i], ['R', /^(?!.*(toe|end)).*(right|_r\b|\.r\b|r_).*foot|foot.*(right|_r$|\.r$)/i]]) {
          const b = bone(f, re);
          if (!b) continue;
          const p = b.getWorldPosition(new V());
          const lp = local(p);
          lp[1] = Math.round((lp[1] - restHeight(f, b) / METRE) * 1000) / 1000;
          out.feet[side] = { p: lp, ground: groundUnder(p, up), bone: b.name };
        }
        const fw = new V(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion()));
        out.yaw = Math.round((Math.atan2(fw.dot(frame.e), fw.dot(frame.n)) * 180) / Math.PI * 10) / 10;
        out.figure = f.name || f.parent?.name || f.skeleton.uuid.slice(0, 8);
        // the walker on the screen, in CSS px: its bones' box, and the panels over it
        const canvas = r0canvas();
        if (canvas) {
          const cr = canvas.getBoundingClientRect();
          let x0 = Infinity;
          let y0 = Infinity;
          let x1 = -Infinity;
          let y1 = -Infinity;
          for (const b of f.skeleton.bones) {
            const v = b.getWorldPosition(new V()).project(cam);
            if (v.z > 1) continue;
            const x = cr.left + ((v.x + 1) / 2) * cr.width;
            const y = cr.top + ((1 - v.y) / 2) * cr.height;
            x0 = Math.min(x0, x);
            y0 = Math.min(y0, y);
            x1 = Math.max(x1, x);
            y1 = Math.max(y1, y);
          }
          if (x1 > x0) {
            const pad = (y1 - y0) * 0.08;
            out.box = { x: Math.round(x0 - pad), y: Math.round(y0 - pad), w: Math.round(x1 - x0 + 2 * pad), h: Math.round(y1 - y0 + 2 * pad) };
            out.panels = panelsOver(out.box, canvas);
          }
        }
      }
      return out;
    },
  };
  return true;
}
