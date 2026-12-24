/**
 * The small things that move: a ball of wool, a red dot and treats. Each one
 * only says where it is; what she makes of it is her business (life.js).
 */
import * as THREE from 'three';
import type { Picha } from './picha/picha';
import { RUG, type Room } from './room';
import { Workshop } from './solid';

const R = 0.38;
/** how far her nose is from where she stands once it is on the floor */
const REACH = 2.45;
/** she keeps her feet this far inside the rug */
const STROLL = 3.7;

export type ToyRemark = 'treat' | 'bored';

export function createToys(picha: Picha, room: Room, o: {
  reduced: boolean;
  onSay: (about: ToyRemark) => void;
  /** something of hers met something, with how hard (0..1) and where */
  onContact: (what: 'bounce' | 'bump' | 'bat' | 'treat' | 'roll', force: number, at: THREE.Vector3) => void;
}) {
  const group = new THREE.Group();
  const thing = (w: Workshop) => {
    const m = new THREE.Mesh(w.done(), room.material);
    m.renderOrder = 1;
    group.add(m);
    return m;
  };
  const ball = thing(new Workshop().at(0, 0, 0, 5).ball(R, [0, 0, 0], '#efb95c', 'yarn', 20));
  const fish = new Workshop().at(0, 0, 0, 5);
  fish.sheet(16, 6, (u, v) => {
    // a biscuit in the shape of a fish: an oval that pinches into a tail
    const a = u * 6.2832;
    const b = (v - 0.5) * Math.PI;
    const x = Math.cos(a) * Math.cos(b);
    const wide = x < -0.35 ? 0.35 + (-0.35 - x) * 1.7 : Math.sqrt(1 - x * x * 0.8);
    return [x * 0.17, Math.sin(b) * 0.05 + 0.05, -Math.sin(a) * Math.cos(b) * 0.11 * wide * 1.3];
  }, '#b8743f', 'matt');
  const bites = [thing(fish)];
  bites.push(new THREE.Mesh(bites[0].geometry, room.material), new THREE.Mesh(bites[0].geometry, room.material));
  bites.forEach((b, i) => {
    b.visible = false;
    b.renderOrder = 1;
    b.rotation.y = i * 2.3 + 0.4;
    group.add(b);
  });

  const at = Object.assign(new THREE.Vector3(-1.15, R, 1.6), { r: R });
  picha.loose = at;
  const speed = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const tmp = new THREE.Vector3();
  let held = false;
  /** seconds she will still care about the ball, and how much play is left in her since you last touched it */
  let interest = 0;
  let energy = 0;
  let hush = 0;
  let watching: 'ball' | 'dot' | null = null;

  const dot = new THREE.Vector3(0, 0.06, 3);
  const dotAim = new THREE.Vector3(0, 0.06, 3);
  let dotOn = false;
  let dotAlone = 0;
  let clock = 0;

  let snack: 'none' | 'falling' | 'there' = 'none';
  const plate = new THREE.Vector3();
  let fall = 0;
  let eaten = 0;

  const prey = (what: typeof watching) => {
    if (watching === what) return;
    watching = what;
    picha.setPrey(what === 'ball' ? at : what === 'dot' ? dot : null);
    // the chase is over: do not wander off mid-stride
    if (!what && picha.pose === 'walk') picha.goTo(picha.root.x, picha.root.z, 1, ['sit']);
  };
  /** the nearest spot she may stand on */
  const onRug = (p: THREE.Vector3, most = STROLL) => {
    const x = p.x - RUG.x;
    const z = p.z - RUG.z;
    const k = Math.min(1, most / (Math.hypot(x, z) || 1));
    return p.set(RUG.x + x * k, p.y, RUG.z + z * k);
  };
  const floorAt = (ndc: THREE.Vector2, cam: THREE.Camera, y = 0) => {
    ray.setFromCamera(ndc, cam);
    plane.set(new THREE.Vector3(0, 1, 0), -y);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  };
  const fetchHer = () => {
    prey(null);
    picha.goTo(plate.x, plate.z, REACH, ['crouch', 'sniff', 'sit']);
    eaten = 0;
  };

  const roll = (dt: number) => {
    const ground = () => (Math.hypot(at.x - RUG.x, at.z - RUG.z) < RUG.r ? 0 : -RUG.up) + R;
    if (held) {
      speed.lerp(tmp.copy(hand).sub(at).multiplyScalar(14), 1 - Math.exp(-dt * 25));
      at.addScaledVector(speed, dt);
      at.y = Math.max(at.y, ground());
    } else {
      speed.y -= 30 * dt;
      // beyond the middle of the rug it curls back: a ball that leaves the room is no use to anyone
      const x = at.x - RUG.x;
      const z = at.z - RUG.z;
      const r = Math.hypot(x, z) || 1;
      if (r > 4.4) {
        const pull = Math.min(24, (r - 4.4) * 13) * dt;
        speed.x -= (x / r) * pull;
        speed.z -= (z / r) * pull;
        speed.multiplyScalar(Math.exp(-dt * 0.9));
      }
      at.addScaledVector(speed, dt);
      if (at.y < ground()) {
        at.y = ground();
        if (speed.y < -2) o.onContact('bounce', Math.min(1, -speed.y / 9), at);
        if (speed.y < 0) speed.y *= speed.y < -2 ? -0.5 : 0;
        const slow = Math.exp(-dt * 0.75);
        const flat = Math.hypot(speed.x, speed.z);
        const k = flat < 0.15 ? 0 : slow * Math.max(0, 1 - (0.5 * dt) / flat);
        speed.x *= k;
        speed.z *= k;
      }
    }
    // she is in the way, wherever she is: paws, chest, tail. What touches it sends it rolling
    tmp.copy(at);
    if (picha.push(at, R, true) > 0.002) {
      const x = at.x - tmp.x;
      const z = at.z - tmp.z;
      const far = Math.hypot(x, z) || 1;
      const most = dt * 16;
      if (far > most) at.set(tmp.x + (x / far) * most, at.y, tmp.z + (z / far) * most);
      const into = (speed.x * x + speed.z * z) / far;
      const kick = Math.min(3.2, Math.max((far / dt) * 0.6, -into * 0.4));
      if (into < kick && !held) {
        if (kick - into > 0.7) o.onContact('bump', Math.min(1, (kick - into) / 5), at);
        speed.x += (x / far) * (kick - into);
        speed.z += (z / far) * (kick - into);
      }
    }
    const flat = Math.hypot(speed.x, speed.z);
    if (flat > 0.01) {
      axis.set(speed.z / flat, 0, -speed.x / flat);
      ball.quaternion.premultiply(turn.setFromAxisAngle(axis, ((held ? 0.3 : 1) * flat * dt) / R));
    }
    return flat;
  };

  return {
    group,
    onRug,
    floorAt,
    get dotOn() {
      return dotOn;
    },
    get held() {
      return held;
    },
    get at() {
      return at;
    },
    /** is the pointer on the ball? `slack` is the world size of a fingertip there */
    grab(ndc: THREE.Vector2, cam: THREE.Camera, behindHer: boolean) {
      ray.setFromCamera(ndc, cam);
      const far = cam.position.distanceTo(at);
      if (ray.ray.distanceToPoint(at) > R + (behindHer ? 0 : far * 0.016)) return false;
      if (behindHer && far > cam.position.distanceTo(picha.headPoint())) return false;
      held = true;
      hand.copy(at);
      this.drag(ndc, cam);
      return true;
    },
    drag(ndc: THREE.Vector2, cam: THREE.Camera) {
      const p = floorAt(ndc, cam, 1);
      if (p) hand.copy(onRug(p, 5.4)).setY(1);
      energy = 26;
      interest = 7;
    },
    release(tapped: boolean) {
      if (!held) return;
      held = false;
      if (tapped) this.toss(3.2);
      else {
        speed.setY(0);
        speed.clampLength(0, 10.5).setY(Math.min(4, speed.length() * 0.3));
      }
    },
    /** throw it for the visitor: past her, somewhere she can see it */
    toss(force = 6.5) {
      const a = picha.root.yaw + (Math.random() - 0.5) * 2;
      speed.set(Math.sin(a) * force, force * 0.7, Math.cos(a) * force);
      // from the far edge it comes back over the rug instead
      if (tmp.copy(at).sub(new THREE.Vector3(RUG.x, 0, RUG.z)).dot(speed) > 9) {
        speed.x *= -1;
        speed.z *= -1;
      }
      energy = 26;
      interest = 7;
      hush = 0;
    },
    bat() {
      if (watching !== 'ball') return;
      const a = picha.root.yaw + (Math.random() - 0.5) * 1.6;
      const v = 3.5 + Math.random() * 3.5;
      speed.set(Math.sin(a) * v, 1 + Math.random() * 2, Math.cos(a) * v);
      o.onContact('bat', 0.6, at);
    },
    dot(on: boolean) {
      dotOn = on;
      dotAlone = 9;
      if (on) {
        dot.set(...picha.toWorld([0.8, 0.06, 3.2]));
        onRug(dot, 4.4);
        dotAim.copy(dot);
        interest = hush = 0;
      }
      prey(on ? 'dot' : null);
    },
    point(ndc: THREE.Vector2, cam: THREE.Camera) {
      const p = floorAt(ndc, cam);
      if (!p) return;
      dotAim.copy(onRug(p, 4.6)).setY(0.06);
      dotAlone = 0;
    },
    /** Drop a treat where she can walk to it in full view; if one is lying there, remind her. */
    treat(cam: THREE.Camera): boolean {
      hush = 0;
      if (snack !== 'none') {
        if (snack === 'there') fetchHer();
        return false;
      }
      const { x, z, yaw } = picha.root;
      let best = -Infinity;
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * 6.2832;
        const r = Math.sqrt(Math.random()) * 4;
        const px = RUG.x + Math.sin(a) * r;
        const pz = RUG.z + Math.cos(a) * r;
        const d = Math.hypot(px - x, pz - z);
        const ahead = Math.cos(Math.atan2(px - x, pz - z) - yaw);
        const shown = ((px - x) * (cam.position.x - x) + (pz - z) * (cam.position.z - z)) / (d * 16 || 1);
        const score = ahead * 1.5 + shown - Math.abs(d - 4) - (Math.hypot(px - at.x, pz - at.z) < 1.1 ? 2 : 0);
        if (score > best) {
          best = score;
          plate.set(px, 0, pz);
        }
      }
      snack = 'falling';
      fall = 0.2;
      eaten = 0;
      return true;
    },
    /** she was asked for something else */
    quiet(seconds = 5) {
      interest = 0;
      hush = seconds;
      if (watching === 'ball') prey(null);
    },
    update(dt: number) {
      clock += dt;
      hush = Math.max(0, hush - dt);
      const flat = roll(Math.min(dt, 0.033));
      ball.position.copy(at);
      room.uniforms.uBall.value.set(at.x, at.y, at.z, R);

      // she hears it roll
      if (flat > 1 && !held && Math.floor(clock * 2.5) !== Math.floor((clock - dt) * 2.5)) o.onContact('roll', Math.min(1, flat / 7), at);
      if (flat > 1.2 && energy > 0) interest = Math.max(interest, 4);
      energy = Math.max(0, energy - dt);
      if (watching === 'ball' && interest > 0 && interest <= dt && energy === 0) o.onSay('bored');
      interest = Math.max(0, interest - dt);
      const busy = snack !== 'none' && picha.doing?.name === 'sniff';
      if (dotOn) prey('dot');
      else if (picha.layer === 'coat' && interest > 0 && !hush && !busy && snack === 'none') prey('ball');
      else if (!interest || snack !== 'none') prey(null);

      const u = room.uniforms.uDot.value;
      if (dotOn) {
        dotAlone += dt;
        if (dotAlone > 2.5 && !o.reduced) {
          // left alone, the dot has ideas of its own: it darts, waits, and darts again,
          // now after a moment and now after long enough for her to pounce
          const k = Math.floor((Math.floor(clock / 1.5) * 2) / 3);
          const a = k * 2.4;
          const r = 1.6 + 2.4 * Math.abs(Math.sin(k * 1.7));
          dotAim.set(RUG.x + Math.sin(a) * r, 0.06, RUG.z + 0.8 + Math.cos(a) * r);
          onRug(dotAim, 3.8);
        }
        dot.lerp(dotAim, 1 - Math.exp(-dt * (dotAlone > 2.5 ? 6 : 22)));
        const shake = 0.02;
        u.set(dot.x + Math.sin(clock * 31) * shake, dot.z + Math.cos(clock * 27) * shake, 1);
      } else u.z = Math.max(0, u.z - dt * 8);

      if (snack === 'falling') {
        const heard = fall > 0.55;
        fall += dt;
        const t = fall - 0.55;
        // off she goes at the sound of it, still bouncing
        if (t > 0 && !heard) {
          fetchHer();
          o.onContact('treat', 0.6, plate);
        }
        const y = t < 0 ? 18 * t * t + 0 : Math.max(0, 2.4 * t - 9 * t * t);
        plate.y = y;
        if (t > 0.45) {
          plate.y = 0;
          snack = 'there';
        }
      }
      const eating = snack === 'there' && picha.doing?.name === 'sniff' ? picha.doing.t : 0;
      if (eating) eaten = Math.max(eaten, eating > 3.5 ? 3 : eating > 2.75 ? 2 : eating > 2 ? 1 : 0);
      bites.forEach((b, i) => {
        b.visible = snack !== 'none' && i >= eaten;
        b.position.set(plate.x + Math.sin(i * 2.1) * 0.15, plate.y, plate.z + Math.cos(i * 2.1) * 0.15);
      });
      room.uniforms.uSnack.value.set(plate.x, plate.y, plate.z, snack === 'none' ? 0 : ((3 - eaten) / 3) * Math.max(0, 1 - plate.y));
      if (eaten === 3) {
        snack = 'none';
        eaten = 0;
        o.onSay('treat');
      }
    },
    dispose() {
      ball.geometry.dispose();
      bites[0].geometry.dispose();
    },
  };
}
export type Toys = ReturnType<typeof createToys>;
