// A small patch on the same X/Z plane as the feet. The transparent canvas
// shows the live HTML through the split fibres, dust and cast shadow.
export function buildDamage(T, scene, doc) {
  const decal = doc.createElement('canvas');
  decal.width = decal.height = 768;
  const c = decal.getContext('2d');
  let seed = 41023;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const cx = 365,
    cy = 378;
  const scorch = c.createRadialGradient(cx, cy, 10, cx, cy, 260);
  scorch.addColorStop(0, 'rgba(19,15,16,.73)');
  scorch.addColorStop(0.37, 'rgba(50,37,32,.49)');
  scorch.addColorStop(0.76, 'rgba(65,49,41,.14)');
  scorch.addColorStop(1, 'rgba(80,62,57,0)');
  c.fillStyle = scorch;
  c.fillRect(0, 0, 768, 768);
  for (let i = 0; i < 3700; i++) {
    const a = rand() * Math.PI * 2,
      r = Math.sqrt(rand()) * 274;
    c.fillStyle = 'rgba(33,24,21,' + 0.16 * (1 - r / 274) + ')';
    c.fillRect(cx + Math.cos(a) * r * 1.17, cy + Math.sin(a) * r * 0.68, rand() * 4 + 1, rand() * 3 + 1);
  }
  for (let i = 0; i < 17; i++) {
    let a = (i * Math.PI * 2) / 17 + rand() * 0.25;
    let x = cx + Math.cos(a) * 42,
      y = cy + Math.sin(a) * 24;
    const parts = [];
    const n = 5 + Math.floor(rand() * 10);
    for (let j = 0; j < n; j++) {
      const dx = Math.cos(a) * ((5 + rand() * 16) * 1.3),
        dy = Math.sin(a) * ((6 + rand() * 15) * 0.88);
      parts.push([x, y, x + dx, y + dy, (1 - j / n) * (2.5 + rand() * 3) + 0.5]);
      x += dx;
      y += dy;
      a += (rand() - 0.5) * 0.95;
      if (j > 1 && rand() < 0.36) parts.push([x, y, x + Math.cos(a + 0.8) * 17, y + Math.sin(a + 0.8) * 14, 1.25]);
    }
    for (const [x, y, u, v, w] of parts) {
      c.strokeStyle = 'rgba(252,232,202,.9)';
      c.lineWidth = w * 1.65;
      c.beginPath();
      c.moveTo(x, y + 1.8);
      c.lineTo(u, v + 1.8);
      c.stroke();
      c.strokeStyle = '#342c29';
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
    }
  }
  function texturedPlane(canvas, w, d, y) {
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new T.Mesh(new T.PlaneGeometry(w, d), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    scene.add(mesh);
    return mesh;
  }
  const fissure = texturedPlane(decal, 27, 24, 0.008);
  const shadowCanvas = doc.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const sh = shadowCanvas.getContext('2d');
  const grad = sh.createRadialGradient(64, 64, 7, 64, 64, 63);
  grad.addColorStop(0, 'rgba(11,16,19,.87)');
  grad.addColorStop(0.52, 'rgba(14,16,19,.66)');
  grad.addColorStop(1, 'rgba(14,16,19,0)');
  sh.fillStyle = grad;
  sh.fillRect(0, 0, 128, 128);
  const shadow = texturedPlane(shadowCanvas, 26.6, 17.1, 0.013);
  // faceted: little torn chips of the struck page.
  const chipGeo = new T.TetrahedronGeometry(1, 0);
  const chips = new T.InstancedMesh(chipGeo, new T.MeshStandardMaterial({ color: 0x9a8978, roughness: 0.96 }), 48);
  scene.add(chips);
  const obj = new T.Object3D();
  const ballistic = Array.from({ length: 48 }, () => {
    const a = rand() * Math.PI * 2,
      s = 1.8 + rand() * 9;
    return { x: Math.cos(a) * s + 3.3, z: Math.sin(a) * s, y: 2 + rand() * 7, sz: 0.09 + rand() ** 2 * 0.48, spin: rand() * 6 };
  });
  const n = 85,
    data = new Float32Array(n * 6),
    colors = new Float32Array(n * 6);
  const sparkMotions = Array.from({ length: n }, (_, i) => {
    const a = (rand() - 0.5) * 4.6,
      s = 6 + rand() * 20;
    colors.set([1, 0.83, 0.44, 1, 0.15 + 0.38 * rand(), 0.018], i * 6);
    return { x: Math.cos(a) * s, z: Math.sin(a) * s * 0.5, y: 3 + rand() * 14, dur: 0.18 + rand() * 0.87, lag: rand() * 0.25 };
  });
  const sparkGeometry = new T.BufferGeometry();
  sparkGeometry.setAttribute('position', new T.BufferAttribute(data, 3));
  sparkGeometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  const sparks = new T.LineSegments(
    sparkGeometry,
    new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }),
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  return function update(age, hull, hit) {
    const q = Math.max(0, age);
    fissure.visible = age >= 0;
    fissure.position.x = hit.x;
    fissure.position.z = hit.z;
    fissure.material.opacity = Math.min(1, 1.8 * q + 0.47);
    const expansion = 0.72 + 0.28 * Math.min(1, q * 8);
    fissure.scale.setScalar(expansion);
    shadow.position.x = hull.position.x + 0.4;
    shadow.position.z = hull.position.z + 0.7;
    const h = Math.max(0, hull.position.y - 2.4);
    shadow.scale.setScalar(1 + h * 0.026);
    shadow.material.opacity = 0.52 * Math.exp(-h / 13);
    chips.visible = age >= 0;
    if (chips.visible) {
      ballistic.forEach((p, i) => {
        const elapsed = Math.min(q, (2 * p.y) / 16);
        obj.position.set(hit.x + p.x * elapsed, 0.025 + Math.max(0, p.y * q - 8 * q * q), hit.z + p.z * elapsed);
        obj.rotation.set(elapsed * p.spin * 2, elapsed * p.spin, elapsed * 4);
        obj.scale.set(p.sz, p.sz * 0.27, p.sz * 0.7);
        obj.updateMatrix();
        chips.setMatrixAt(i, obj.matrix);
      });
      chips.instanceMatrix.needsUpdate = true;
    }
    sparks.visible = age >= 0 && q < 1.25;
    if (sparks.visible) {
      sparkMotions.forEach((p, i) => {
        const t = q - p.lag,
          alive = t > 0 && t < p.dur;
        const prev = Math.max(0, t - 0.075);
        for (let j = 0; j < 2; j++) {
          const s = alive ? (j ? t : prev) : 0,
            k = i * 6 + j * 3;
          data[k] = hit.x + p.x * s;
          data[k + 1] = 0.23 + Math.max(0, p.y * s - 10 * s * s);
          data[k + 2] = hit.z + p.z * s;
        }
      });
      sparkGeometry.attributes.position.needsUpdate = true;
    }
  };
}
