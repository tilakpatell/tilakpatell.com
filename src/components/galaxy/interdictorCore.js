// Pure GLSL-free and TSL-free core shared by ./interdictor.js (WebGL/GLSL)
// and ./nodes/interdictor.js (WebGPU/TSL): Imperial Interdictor drop-in/leave
// state machine, jump smear, flash sprite texture and gravity well lifecycle.

import * as THREE from 'three';
import { INTERDICTION, interdictorSolids } from './interdiction';
import { JUMP, jumpSmear } from '../universe/capitalRules';
import { sharpen } from '../../lib/three/textures';

const LINGER = 240; // seconds at most it stays, fighters or no

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createInterdictorCore(parent, { models, small = false } = {}, { SpriteMat, makeWellMat }) {
  const made = [];
  const keep = (x) => (made.push(x), x);
  const size = INTERDICTION.size;

  // the cruiser, in its slot the first time it's wanted
  let slot = null;
  const flash = new THREE.Sprite(keep(new SpriteMat({ map: keep(glowTexture()), color: new THREE.Color(2.2, 2.6, 5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  flash.visible = false;
  parent.add(flash);
  const piece = { state: null, age: 0, heading: 0, at: new THREE.Vector3(), drift: new THREE.Vector3() };

  // the well
  const wellMat = keep(makeWellMat());
  const well = new THREE.Mesh(keep(new THREE.SphereGeometry(1, small ? 32 : 48, small ? 20 : 30)), wellMat);
  well.scale.setScalar(INTERDICTION.well);
  well.visible = false;
  well.frustumCulled = false;
  well.renderOrder = -4;
  parent.add(well);
  let wellWant = 0;

  const hide = () => {
    piece.state = null;
    if (slot) slot.holder.visible = false;
    flash.visible = false;
    wellWant = 0;
  };

  return {
    // it drops in: across your bow, broadside on (false if one's here already)
    arrive(place) {
      if (piece.state) return false;
      if (!slot) {
        slot = models.slot('interdictor', size);
        parent.add(slot.holder);
      }
      piece.at.set(place.at[0], place.at[1], place.at[2]);
      piece.heading = place.heading;
      piece.drift.set(place.drift[0], place.drift[1], place.drift[2]);
      piece.state = 'in';
      piece.age = 0;
      slot.holder.visible = true;
      flash.visible = true;
      flash.position.copy(piece.at);
      well.position.copy(piece.at);
      well.visible = true;
      wellWant = 1;
      return true;
    },
    // and it jumps away (its fighters gone, or it's had its go)
    leave() {
      if (piece.state !== 'here' && piece.state !== 'in') return;
      piece.state = 'out';
      piece.age = 0;
      flash.visible = true;
      flash.position.copy(piece.at);
      wellWant = 0;
    },
    // gone at once (a new system)
    hide,
    get here() {
      return piece.state === 'here' || piece.state === 'in';
    },
    get at() {
      return piece.state ? [piece.at.x, piece.at.y, piece.at.z] : null;
    },
    get solids() {
      return interdictorSolids(piece.state, this.at);
    },

    update(dt, t) {
      let busy = false;
      if (piece.state) {
        busy = true;
        piece.age += dt;
        const g = slot.holder;
        piece.at.addScaledVector(piece.drift, dt);
        g.position.copy(piece.at);
        g.rotation.set(0, piece.heading + Math.PI, 0); // (its nose is +z; forward() is −z at heading 0)
        // smeared along its line of flight while it comes out of hyperspace
        // (or goes in): the nose runs in from behind and stops where the ship
        // stops, and on the way out streaks off ahead with the stern after it
        // (capitalRules.js's jumpSmear, the universe map's Star Destroyers' too)
        const { stretch, shift } = jumpSmear(piece.state, piece.age / JUMP, size);
        if (piece.state === 'in' && piece.age >= JUMP) piece.state = 'here';
        else if (piece.state === 'here' && piece.age > LINGER) this.leave();
        else if (piece.state === 'out' && piece.age >= JUMP) hide();
        g.scale.set(1, 1, stretch);
        g.translateZ(shift);
        well.position.copy(piece.at);
        if (flash.visible) {
          const a = piece.state === 'in' || piece.state === 'out' ? piece.age : JUMP + 1;
          const k = a < 0.15 ? a / 0.15 : Math.exp(-(a - 0.15) * 4);
          flash.scale.setScalar(size * (0.6 + k));
          flash.material.opacity = k;
          if (a > 1.2) flash.visible = false;
        }
      }
      if (well.visible) {
        busy = true;
        const u = wellMat.uniforms;
        u.uAmount.value += (wellWant - u.uAmount.value) * Math.min(1, dt * 1.6);
        u.uTime.value = t % 1000;
        if (wellWant === 0 && u.uAmount.value < 0.003) {
          u.uAmount.value = 0;
          well.visible = false;
        }
      }
      return busy;
    },

    dispose() {
      hide();
      if (slot) models.drop(slot);
      flash.removeFromParent();
      well.removeFromParent();
      for (const x of made) x.dispose();
    },
  };
}
