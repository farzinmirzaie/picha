/**
 * When she goes off to use her furniture the camera goes with her: it swings
 * round to where she can be seen, slowly, and comes back when she does. A hand
 * on the view stops it until she sets off again.
 */
import * as THREE from 'three';
import type { Picha, PichaPlace } from './picha/picha';
import type { Room } from './room';

/** where to look from: angle round the thing (0 = from where she stands), height above the floor (angle), distance, and what at */
interface Shot {
  turn: number;
  pitch: number;
  far: number;
  up: number;
}
const SHOTS: Record<PichaPlace, Shot> = {
  throne: { turn: 0.42, pitch: 0.2, far: 15.5, up: 1.5 },
  post: { turn: -1.2, pitch: 0.17, far: 16.5, up: 2.7 },
};

export function createFollow(picha: Picha, room: Room, cam: THREE.PerspectiveCamera) {
  let bound: PichaPlace | null = null;
  let hands = false;
  let quick = 0;
  /** the view she left, to go back to */
  let home: { turn: number; pitch: number; far: number } | null = null;
  const v = [0, 0, 0, 0, 0, 0];
  const s = new THREE.Spherical();
  const arm = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const near = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
  return {
    /** the visitor has taken the view over */
    take() {
      hands = true;
      home = null;
    },
    /** moves camera and target; false if there is nothing to follow and the usual rules apply */
    update(dt: number, target: THREE.Vector3): boolean {
      const now = picha.bound;
      if (now !== bound) {
        if (now) {
          hands = false;
          if (!bound) {
            s.setFromVector3(arm.copy(cam.position).sub(target));
            home = { turn: s.theta, pitch: s.phi, far: s.radius };
          }
        }
        bound = now;
      }
      if (hands || (!now && !home)) {
        v.fill(0);
        return false;
      }
      s.setFromVector3(arm.copy(cam.position).sub(target));
      const wide = Math.max(1, 1 / cam.aspect) * (cam.aspect < 0.75 ? 0.74 : 1);
      const at = mid.copy(picha.joint('hips')).add(picha.joint('chest')).multiplyScalar(0.5);
      let to: [number, number, number];
      if (now) {
        const p = room.places[now];
        const shot = SHOTS[now];
        // still far away: only walk along; closer by, swing round
        const k = THREE.MathUtils.smoothstep(Math.hypot(at.x - p.x, at.z - p.z), 4, 9);
        // asleep she curls up round her left side: her face is over there
        const nap = picha.pose === 'sleep' ? 1 : 0;
        const swing = near(p.yaw + shot.turn + nap * 0.8 - s.theta);
        to = [s.theta + swing * (1 - k), Math.PI / 2 - shot.pitch - nap * 0.2, shot.far * wide];
        // about to jump: leave her room to go up
        const leap = now === 'throne' && !picha.perch ? 1 - k : 0;
        at.y = Math.max(shot.up + leap, at.y * 0.55 + shot.up * 0.45 + 0.25);
        // the page's own message sits over the top of a wide picture
        if (cam.aspect > 1 && now === 'throne') at.y += 0.6 * (1 - k);
        // the post belongs in the picture too
        if (now === 'post') at.lerp(arm.set(p.x, at.y, p.z), 0.3 * (1 - k));
      } else {
        to = [s.theta + near(home!.turn - s.theta), home!.pitch, home!.far];
        at.y = 1.6;
        // back on her rug: from here on it is the visitor's view again
        if (Math.abs(to[0] - s.theta) < 0.03 && Math.abs(s.radius - home!.far) < 0.2 && picha.pose !== 'walk') home = null;
      }
      const n = Math.max(1, Math.ceil(dt / 0.017));
      const h = dt / n;
      const x = [s.theta, s.phi, s.radius, target.x, target.y, target.z];
      const goal = [...to, at.x, at.y, at.z];
      // on the way there it has to keep up with a trot
      quick += ((picha.pose === 'walk' ? 1 : 0) - quick) * (1 - Math.exp(-dt * 4));
      const along = 3.2 + 3.8 * quick;
      const pace = [1.5, 1.6, 1.4, along, 2.4, along];
      for (let i = 0; i < n; i++)
        for (let k = 0; k < 6; k++) {
          const w = pace[k];
          v[k] = (v[k] + (goal[k] - x[k]) * w * w * h) / (1 + 2 * w * h);
          x[k] += v[k] * h;
        }
      target.set(x[3], x[4], x[5]);
      s.set(x[2], x[1], x[0]);
      cam.position.copy(target).add(arm.setFromSpherical(s));
      return true;
    },
  };
}
