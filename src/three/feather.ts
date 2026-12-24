/** The feather on a string: the hand is a spring away from the pointer, the feather a pendulum below it. */
import * as THREE from 'three';
import type { Picha } from './picha/picha';

const COLOURS = [
  [0.7, 0.16, 0.36],
  [0.86, 0.42, 0.56],
  [0.94, 0.74, 0.34],
];

export function createFeather(picha: Picha) {
  const group = new THREE.Group();
  const plume = new THREE.Group();
  group.visible = false;

  const R = picha.random;
  const fur = picha.makeFur(520);
  for (let i = 0; i < 520; i++) {
    const k = i % 5;
    const a = (k / 5) * 6.283 + 0.3;
    const s = R();
    const side = R() < 0.5 ? -1 : 1;
    const c = Math.cos(a);
    const n = Math.sin(a);
    const cs = Math.cos(a + 1.57) * side;
    const ns = Math.sin(a + 1.57) * side;
    const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v));
    fur.add(
      [c * 0.1 * s, -s * 0.62, n * 0.1 * s],
      [c, 0, n],
      unit([cs + c * 0.3, -0.55, ns + n * 0.3]),
      unit([cs * 0.5, -1, ns * 0.5]),
      0.05 + 0.16 * Math.sin(Math.PI * Math.min(1, s * 0.9 + 0.08)),
      0.007,
      1,
      1,
      null,
      COLOURS[k % 3].map((v) => v * (0.75 + 0.35 * R())),
    );
  }
  const feathers = fur.build(4);
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xe9a13b, metalness: 0.9, roughness: 0.25 }),
  );
  bell.position.y = 0.04;
  const string = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0xba3f72 }),
  );
  plume.add(feathers, bell);
  group.add(plume, string);

  const at = new THREE.Vector3(1, 1.4, 3);
  const speed = new THREE.Vector3();
  const hand = new THREE.Vector3(1, 4, 3);
  const aim = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const inFront = () => new THREE.Vector3(...picha.toWorld([0.6, 1.6, 2.6]));

  const bat = () => {
    const yaw = picha.root.yaw;
    const x = (Math.random() - 0.5) * 7;
    const z = 2 + Math.random() * 3;
    speed.x += x * Math.cos(yaw) + z * Math.sin(yaw);
    speed.y += 2.5 + Math.random() * 3;
    speed.z += z * Math.cos(yaw) - x * Math.sin(yaw);
  };

  return {
    group,
    /** she got a paw to it */
    bat,
    get on() {
      return group.visible;
    },
    show(on: boolean) {
      group.visible = on;
      if (on) {
        aim.copy(inFront());
        at.copy(aim);
        hand.copy(aim).setY(aim.y + 1.5);
        speed.set(0, 0, 0);
      }
      picha.setToy(on ? at : null);
    },
    /** Follow the pointer on a sheet of air just in front of her. */
    follow(ndc: THREE.Vector2, camera: THREE.Camera, target: THREE.Vector3) {
      ray.setFromCamera(ndc, camera);
      const n = camera.position.clone().sub(target).setY(0).normalize();
      const front = new THREE.Vector3(...picha.toWorld([0, 1, 1.55]));
      plane.setFromNormalAndCoplanarPoint(n, front.addScaledVector(n, 0.75));
      const hit = ray.ray.intersectPlane(plane, tmp);
      if (!hit) return;
      hit.y = Math.min(6, Math.max(0.25, hit.y));
      const c = new THREE.Vector3(picha.root.x, hit.y, picha.root.z);
      aim.copy(hit).sub(c).clampLength(0, 5).add(c);
    },
    update(dt: number, t: number) {
      if (!group.visible) return;
      const h = Math.min(dt, 0.033);
      const to = aim.clone();
      to.x += Math.sin(t * 1.7) * 0.1;
      to.y += 1.5 + Math.sin(t * 2.3) * 0.06;
      hand.lerp(to, 1 - Math.exp(-dt * 12));
      const pull = hand
        .clone()
        .setY(hand.y - 1.5)
        .sub(at)
        .multiplyScalar(55);
      speed.addScaledVector(pull.addScaledVector(speed, -5.5), h);
      at.addScaledVector(speed, h);
      // it brushes past her: the bell and the tips of the feathers each stay out of her fur
      for (const low of [0, 0.5]) {
        tmp.copy(at).setY(at.y - low);
        const was = tmp.clone();
        const far = picha.push(tmp, 0.12, false);
        if (far < 0.002) continue;
        tmp.sub(was).clampLength(0, h * 12);
        at.add(tmp);
        const into = speed.dot(tmp.normalize());
        if (into < 0) speed.addScaledVector(tmp, -into * 1.2);
      }
      if (at.y < 0.55) {
        at.y = 0.55;
        speed.y *= -0.3;
      }
      plume.position.copy(at);
      const line = hand.clone().sub(at);
      const len = line.length() || 1;
      line.divideScalar(len);
      plume.quaternion.setFromUnitVectors(up, line);
      plume.rotateY(t * 1.5);
      string.scale.y = len + 3;
      string.position.copy(at).addScaledVector(line, (len + 3) / 2);
      string.quaternion.setFromUnitVectors(up, line);
    },
    dispose() {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
    },
  };
}
