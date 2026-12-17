// The sight of a battery's seat: what the gunner reads, hung on the eye and in space. A gauge on the
// sight for the gun's heat and reload, and the lead's mark, a thin ring where a bolt fired now would meet
// the foe looked at (dim, never a label). Moved out of ./batteryView.js as it was (17 December, the split
// agreed on #3001 in 7797711278 §1): the seat, its scene and its rules stay there; this file is the combat
// UX and UI lane's from its merge.
//
//   createSight({ scene, camera }) → sight
//   sight.gauge({ heat, locked, reload })   ./batteryRules.js's gaugeOf, each 0 … 1
//   sight.lead(aim, from, { shown })   aim: ./gunnery.js's leadOn ({ at, bears }) or null; from: the muzzle in
//     space; shown: false hides the mark (a picture taken from outside the ship has none)
//   sight.dispose()

import * as T from 'three';

function sightGauge() {
  const group = new T.Group();
  const metal = new T.MeshStandardMaterial({ color: 0x1c2026, metalness: 0.9, roughness: 0.4 });
  const frame = new T.Mesh(new T.BoxGeometry(0.34, 0.012, 0.05), metal);
  const lit = (hex) => new T.MeshStandardMaterial({ color: 0x050607, emissive: hex, emissiveIntensity: 1.6, roughness: 0.6 });
  const heat = new T.Mesh(new T.BoxGeometry(0.15, 0.008, 0.02), lit(0xffa040));
  const reload = new T.Mesh(new T.BoxGeometry(0.15, 0.008, 0.02), lit(0x7fd0ff));
  heat.position.set(-0.085, 0.01, 0);
  reload.position.set(0.085, 0.01, 0);
  group.add(frame, heat, reload);
  return {
    group,
    set({ heat: h, locked, reload: r }) {
      heat.scale.x = Math.max(0.02, h);
      heat.material.emissive.setHex(locked ? 0xff3020 : 0xffa040);
      reload.scale.x = Math.max(0.02, 1 - r);
    },
    dispose() {
      for (const m of [frame, heat, reload]) m.geometry.dispose(), m.material.dispose();
    },
  };
}

export function createSight({ scene, camera }) {
  const gauge = sightGauge();
  gauge.group.position.set(0, -0.3, -0.9);
  gauge.group.scale.setScalar(0.7);
  camera.add(gauge.group);
  // the lead's mark: a thin ring in space where the bolt and the foe would meet, dim, never a label
  const mark = new T.Mesh(new T.TorusGeometry(1, 0.035, 8, 48), new T.MeshBasicMaterial({ color: new T.Color(0.5, 2.2, 0.8), transparent: true, opacity: 0.85, depthTest: false, toneMapped: false }));
  mark.visible = false;
  mark.renderOrder = 7;
  scene.add(mark);
  return {
    gauge: (g) => gauge.set(g),
    lead(aim, from, { shown = true } = {}) {
      mark.visible = Boolean(aim) && shown;
      if (aim) {
        mark.position.fromArray(aim.at);
        mark.scale.setScalar(Math.hypot(aim.at[0] - from[0], aim.at[1] - from[1], aim.at[2] - from[2]) * 0.012);
        mark.quaternion.copy(camera.getWorldQuaternion(mark.quaternion));
        mark.material.opacity = aim.bears ? 0.85 : 0.25;
      }
    },
    dispose() {
      gauge.dispose();
      mark.geometry.dispose();
      mark.material.dispose();
    },
  };
}
