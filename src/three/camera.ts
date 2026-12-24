/**
 * The camera in your hands: smooth zoom towards what you point at, panning
 * (two fingers, or the right button), keys, and limits it leans against rather
 * than hits. stage.ts decides where it goes by itself.
 */
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RUG, YARD } from './room';

/** how far from the middle of the room the camera may look, walking freely */
const REACH = YARD;

export function createHandheld(cam: THREE.PerspectiveCamera, ctl: OrbitControls, canvas: HTMLCanvasElement, signal: AbortSignal, onUse: () => void) {
  /** the free camera: it stays where you put it, and everything you do is about the view */
  let free = false;
  let zoom = 1; // what is left of the zoom you asked for
  const toward = new THREE.Vector2();
  let aimed = false;
  const down = new Set<string>();
  const go = new THREE.Vector3();
  const spin = new THREE.Vector2();
  const arm = new THREE.Vector3();
  const side = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const s = new THREE.Spherical();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const hit = new THREE.Vector3();

  ctl.screenSpacePanning = true;
  ctl.enablePan = true;
  ctl.panSpeed = 0.9;
  ctl.dampingFactor = 0.075;

  canvas.addEventListener(
    'wheel',
    (e) => {
      // OrbitControls would jump by whole steps
      e.preventDefault();
      e.stopImmediatePropagation();
      onUse();
      const unit = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? 240 : 1;
      const d = Math.max(-160, Math.min(160, e.deltaY * unit));
      zoom = Math.max(0.2, Math.min(5, zoom * Math.exp(d * (e.ctrlKey ? 0.009 : 0.0016))));
      const b = canvas.getBoundingClientRect();
      toward.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
      aimed = free;
    },
    { signal, passive: false, capture: true },
  );
  const KEYS = /^(Arrow(Up|Down|Left|Right)|Key[WASDQE]|Equal|Minus|NumpadAdd|NumpadSubtract)$/;
  addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !KEYS.test(e.code)) return;
      const on = document.activeElement;
      // letters move it only while it is free; the arrows also when the picture itself has the focus
      if (on !== canvas && !(free && (!on || on === document.body))) return;
      if (e.code.startsWith('Key') && !free) return;
      e.preventDefault();
      down.add(e.code);
      onUse();
    },
    { signal },
  );
  addEventListener('keyup', (e) => down.delete(e.code), { signal });
  addEventListener('blur', () => down.clear(), { signal });
  const axis = (a: string, b: string) => (down.has(a) ? 1 : 0) - (down.has(b) ? 1 : 0);

  return {
    get free() {
      return free;
    },
    set free(on: boolean) {
      free = on;
      if (!on) down.clear();
      ctl.rotateSpeed = on ? 0.7 : 0.8;
    },
    /** a view change: whatever was still coming is off */
    drop() {
      zoom = 1;
      go.set(0, 0, 0);
      spin.set(0, 0);
    },
    /** `under`: looking up at her paws from below the floor. `her`: where she is; the ordinary camera does not look further away from her than `leash` */
    update(dt: number, her: { x: number; y: number; z: number }, under: boolean) {
      const t = ctl.target;
      const far = cam.position.distanceTo(t);
      // ---- zoom: most of it at once, the rest glides in
      if (Math.abs(zoom - 1) > 0.0005) {
        const k = zoom ** (1 - Math.exp(-dt * 11));
        zoom /= k;
        const to = Math.min(ctl.maxDistance, Math.max(ctl.minDistance, far * k));
        const q = to / far;
        arm.copy(cam.position).sub(t);
        if (aimed && q < 1) {
          // the thing under the pointer stays under the pointer
          ray.setFromCamera(toward, cam);
          plane.setFromNormalAndCoplanarPoint(ahead.copy(arm).normalize(), t);
          if (ray.ray.intersectPlane(plane, hit)) t.lerp(hit, 1 - q);
        }
        cam.position.copy(t).addScaledVector(arm, q);
        if (q === 1) zoom = 1;
      } else zoom = 1;
      // ---- keys
      const ease = 1 - Math.exp(-dt * 7);
      spin.x += (axis('ArrowRight', 'ArrowLeft') * 1.5 - spin.x) * ease;
      spin.y += (axis('ArrowUp', 'ArrowDown') * -0.9 - spin.y) * ease;
      if (spin.lengthSq() > 1e-5) {
        s.setFromVector3(arm.copy(cam.position).sub(t));
        s.theta += spin.x * dt;
        s.phi = Math.max(ctl.minPolarAngle, Math.min(ctl.maxPolarAngle, s.phi + spin.y * dt));
        cam.position.copy(t).add(arm.setFromSpherical(s));
      }
      const plus = axis('Equal', 'Minus') + axis('NumpadAdd', 'NumpadSubtract');
      if (plus) {
        zoom *= Math.exp(-plus * dt * 1.3);
        aimed = false;
      }
      const pace = 2.5 + far * 0.45;
      arm.set(axis('KeyD', 'KeyA'), axis('KeyE', 'KeyQ') * 0.7, axis('KeyW', 'KeyS')).multiplyScalar(pace);
      go.lerp(arm, ease);
      if (go.lengthSq() > 1e-4) {
        ahead.copy(t).sub(cam.position).setY(0).normalize();
        side.set(-ahead.z, 0, ahead.x);
        arm.copy(side).multiplyScalar(go.x * dt).addScaledVector(ahead, go.z * dt);
        arm.y = go.y * dt;
        t.add(arm);
        cam.position.add(arm);
      }
      // ---- limits: a rubber wall, not a brick one
      const soft = 1 - Math.exp(-dt * 9);
      const [cx, cz, most] = free ? [RUG.x, RUG.z, REACH] : [her.x, her.z, 3.2];
      const dx = t.x - cx;
      const dz = t.z - cz;
      const r = Math.hypot(dx, dz);
      arm.set(0, 0, 0);
      if (r > most) arm.set(dx, 0, dz).multiplyScalar((most / r - 1) * soft);
      if (!under) {
        const low = 0.15 + her.y * (free ? 0 : 1);
        const top = 6.5;
        if (t.y < low) arm.y = (low - t.y) * soft;
        else if (t.y > top) arm.y = (top - t.y) * soft;
      }
      t.add(arm);
      cam.position.add(arm);
    },
    /** never through the floor (call after the controls have had their say) */
    lift() {
      if (cam.position.y < 0.35) {
        cam.position.y = 0.35;
        cam.lookAt(ctl.target);
      }
    },
  };
}
