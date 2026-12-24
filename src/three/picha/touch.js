// @ts-nocheck
// Nothing goes through anything: she is a set of capsules, the furniture a few solids the scene hands over (picha.settle).
// Each rule is one gentle correction a frame, whatever she is doing: the tail lies along what it meets, a paw in the air
// goes round the other paws, her head comes up off her legs, her middle keeps clear of the furniture, toys are pushed away.
import { ss, clamp } from './sculpt.js';

// bone, where on it (from the joint, in her standing frame) and how thick, at both ends. Her skin; the fur gives way.
const BODY = [
  ['hips', 0, -0.08, -0.38, 0.27, 0, -0.04, 0.32, 0.33],
  ['sp1', 0, -0.13, 0.02, 0.34, 0, -0.17, 0.37, 0.38],
  ['sp2', 0, -0.24, -0.06, 0.4, 0, -0.22, 0.32, 0.4],
  ['dr', 0, -0.1, 0.46, 0.36, 0, -0.38, 0.25, 0.34],
  ['chest', 0, -0.34, 0.55, 0.27, 0, -0.58, 0.19, 0.2],
  ['nk1', 0, -0.22, 0.07, 0.28, 0, 0.18, 0.29, 0.23],
  ['nk2', 0, -0.16, -0.16, 0.36, 0, 0.19, -0.01, 0.22],
  ['head', -0.13, 0.25, 0.29, 0.34, 0.13, 0.25, 0.29, 0.34],
  ['head', -0.2, 0.08, 0.34, 0.24, 0.2, 0.08, 0.34, 0.24],
  ['head', 0, -0.03, 0.55, 0.13, 0, -0.04, 0.68, 0.12],
];
const LEG = [
  ['hum', -0.11, 0, -0.12, 0.19, -0.01, -0.55, -0.5, 0.16],
  ['rad', 0, 0.04, 0.04, 0.12, -0.02, -0.75, 0.19, 0.09],
  ['carp', 0, 0, 0, 0.09, 0, -0.22, 0.07, 0.11],
  ['fpaw', 0, 0.02, -0.04, 0.15, 0, -0.03, 0.17, 0.14],
  ['fem', -0.08, -0.18, -0.1, 0.24, 0.03, -0.83, 0.32, 0.22],
  ['tib', -0.01, 0.01, -0.04, 0.17, -0.05, -0.5, -0.76, 0.12],
  ['hock', 0.01, 0.08, -0.04, 0.11, -0.01, -0.42, 0.19, 0.1],
  ['hpaw', 0, 0.02, -0.03, 0.15, 0.01, -0.03, 0.21, 0.14],
];
const TAIL = 8;
/** her length on the floor while she stands, sits or lies: discs from her rump to her nose, fore and aft of her middle */
const LONG = [[-1.75, 0.42], [-0.8, 0.5], [0.3, 0.5], [1.2, 0.5], [2.0, 0.42]];
/** paws side by side need this much; passing fore and aft of each other they need it over this length */
const APART = 0.3,
  PASS = 0.44,
  LANE = { f: 0.14, h: 0.18 };

export class Touch {
  constructor({ wp, wq, ID, V }) {
    this.wp = wp;
    this.wq = wq;
    this.solids = [];
    /** how far she may go; the scene says so */
    this.yard = { x: 0, z: 0.6, r: 4.1, home: 4.1 };
    this.loose = null;
    this.up = 0;
    this.v = new V();
    this.n = new V();
    const row = ([b, ...q], s = '', m = 1) => ({
      i: ID[b + s],
      leg: s,
      kind: b,
      la: new V(q[0] * m, q[1], q[2]),
      ra: q[3],
      lb: new V(q[4] * m, q[5], q[6]),
      rb: q[7],
      a: new V(),
      b: new V(),
    });
    this.caps = [...BODY.map((q) => row(q)), ...LEG.map((q) => row(q, 'L', 1)), ...LEG.map((q) => row(q, 'R', -1))];
    this.tails = [];
    for (let i = 0; i < TAIL - 1; i++) this.tails.push({ kind: 'tail', a: wp[ID['t' + i]], b: wp[ID['t' + (i + 1)]], ra: 0.13, rb: 0.12 });
    this.all = [...this.caps, ...this.tails];
    this.heads = this.caps.filter((c) => c.kind === 'head');
    this.arms = this.caps.filter((c) => ['rad', 'carp', 'fpaw'].includes(c.kind));
  }
  /** put the capsules where her bones are now */
  place() {
    for (const c of this.caps) this.set(c);
  }
  set(c) {
    const p = this.wp[c.i],
      q = this.wq[c.i];
    c.a.copy(c.la).applyQuaternion(q).add(p);
    c.b.copy(c.lb).applyQuaternion(q).add(p);
  }
  /** how deep a ball (p, r) is in a capsule; this.n is the way out */
  deep(c, p, r) {
    const { a, b } = c,
      ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z,
      t = clamp(((p.x - a.x) * ux + (p.y - a.y) * uy + (p.z - a.z) * uz) / (ux * ux + uy * uy + uz * uz + 1e-6)),
      n = this.n.set(p.x - a.x - ux * t, p.y - a.y - uy * t, p.z - a.z - uz * t),
      d = n.length();
    n.divideScalar(d || 1);
    return r + c.ra + (c.rb - c.ra) * t - d;
  }
  /** the deepest a ball is in any of the furniture; this.n is the way out. `skip`: a place she may touch */
  inside(p, r, skip) {
    let most = 0;
    const { v } = this;
    for (const s of this.solids) {
      if (s.name === skip) continue;
      const x = p.x - s.x,
        z = p.z - s.z,
        R = s.r + r;
      if (x * x + z * z > R * R) continue;
      const d = r - s.sd(p, v);
      if (d > most) {
        most = d;
        this.n.copy(v);
      }
    }
    return most;
  }
  // ---- her tail. One joint: a is where it starts, d its direction (both in her own frame, changed in place), L its length.
  tail(i, a, d, L, RT, low) {
    const c = Math.cos(RT.yaw),
      s = Math.sin(RT.yaw),
      q = (this.q ??= a.clone()),
      w = (this.w ??= a.clone()),
      r = 0.13 - 0.005 * i;
    let hit = false;
    for (let k = 0; k < 3; k++) {
      let on = false;
      q.copy(a).addScaledVector(d, L);
      for (const o of this.caps) {
        // it grows out of her rump, so there it is allowed in
        if (i < 3 && (o.kind === 'hips' || o.kind === 'fem' || (i < 2 && o.kind === 'sp1'))) continue;
        const e = this.deep(o, q, r);
        if (e > 0) {
          q.addScaledVector(this.n, e);
          on = true;
        }
      }
      if (this.solids.length) {
        w.set(RT.x + q.x * c + q.z * s, RT.y + q.y, RT.z - q.x * s + q.z * c);
        const e = this.inside(w, r);
        if (e > 0) {
          const { n } = this;
          q.x += (n.x * c - n.z * s) * e;
          q.y += n.y * e;
          q.z += (n.x * s + n.z * c) * e;
          on = true;
        }
      }
      if (!on) break;
      hit = true;
      d.copy(q).sub(a);
      d.normalize();
      if (d.y < low) {
        const f = Math.sqrt(1 - low * low) / (Math.hypot(d.x, d.z) || 1);
        d.set(d.x * f, low, d.z * f);
      }
    }
    return hit;
  }
  // ---- her paws. One that is in the air gives way to the others: past them on its own side, not through them.
  part(F, name, dt) {
    const free = F.mv?.leap || F.mv?.hop || name === 'loaf' || name === 'sleep' || name === 'scratch',
      c = Math.cos(F.root.yaw),
      s = Math.sin(F.root.yaw),
      S = F.s,
      ease = 1 - Math.exp(-dt * 22);
    for (const f in S) {
      const o = S[f],
        was = o.aside;
      if (!o.sw || free) {
        // down: it stays where it was led. (A stride leaves it there by itself, a single step ends on its mark.)
        if (was && !was.gait && !free) {
          o.x += was.x;
          o.z += was.z;
        }
        o.aside = null;
        continue;
      }
      const own = f[1] === 'L' ? 1 : -1;
      let dx = 0,
        dz = 0;
      const move = (m) => {
        dx += m * c;
        dz -= m * s;
      };
      if (o.sw.gait) {
        // walking: each paw in its own lane, so that shins do not brush through each other
        const w = LANE[f[0]] - own * ((o.x - F.root.x) * c - (o.z - F.root.z) * s);
        if (w > 0) move(own * Math.min(w, 0.35));
      }
      for (const g in S) {
        const p = S[g];
        if (p === o || (p.sw && f > g)) continue;
        const x = o.x + dx - p.x,
          z = o.z + dz - p.z,
          across = x * c - z * s,
          along = x * s + z * c,
          k = clamp(1 - (along / PASS) ** 2) * ss(0.42, 0.2, Math.abs(o.y - p.y));
        // left and right keep to their sides; a hind paw passes a front paw on the outside
        const side = f[1] !== g[1] ? own : f[0] === 'h' ? own : -own,
          most = Math.abs(across) > APART ? 0 : APART * k - across * side;
        if (k && most > 0) move(side * (f[0] !== g[0] && across * side < 0 ? most * 0.5 : most));
      }
      // led aside, never thrown
      const a = was && was.sw === o.sw ? was : { x: 0, z: 0, sw: o.sw, gait: o.sw.gait };
      a.x += (dx - a.x) * ease;
      a.z += (dz - a.z) * ease;
      o.aside = a;
      o.x += a.x;
      o.z += a.z;
      if (o.v && o.v !== o.v0) {
        o.v0 = o.v;
        o.v[0] += a.x / Math.max(dt, 0.001);
        o.v[2] += a.z / Math.max(dt, 0.001);
      }
    }
  }
  /** a front paw on its way to something: past her own head and chest, not through them. F: the paw in her frame, k: how far it reaches */
  reach(F, s, k) {
    const p = (this.r ??= this.v.clone()).set(F[0], F[1], F[2]),
      own = s === 'L' ? 1 : -1;
    for (let j = 0; j < 3; j++) {
      let on = false;
      for (const c of this.caps) {
        if (c.leg || !/chest|nk|head/.test(c.kind)) continue;
        if (!j) this.set(c);
        const e = this.deep(c, p, c.kind === 'head' ? 0.24 : 0.14);
        if (e <= 0) continue;
        on = true;
        // out in front, and to its own side
        this.n.x += own * 0.4;
        this.n.z += 0.3;
        p.addScaledVector(this.n.normalize(), e * k * 1.15);
      }
      if (!on) break;
    }
    F[0] = p.x;
    F[1] = p.y;
    F[2] = p.z;
  }
  // ---- her head: it rises off whatever it is in. Returns how much further back her neck has to go.
  head(dt, st, skip, free, floor) {
    let e = -0.2;
    const soft = st.name === 'sleep' || st.src === 'sleep' ? 0.1 : 0.02;
    for (const h of this.heads) {
      const r = h.ra - soft,
        m = this.v2 ?? (this.v2 = h.a.clone());
      for (let j = 0; j < 3; j++) {
        m.copy(h.a).lerp(h.b, j / 2);
        for (const o of this.arms) if (!free[o.leg]) e = Math.max(e, this.deep(o, m, r));
        e = Math.max(e, this.inside(m, h.ra, skip), floor + h.ra - 0.03 - m.y);
      }
    }
    this.up = clamp(this.up + dt * 12 * clamp(e, -0.1, 0.35), 0, 1.3);
    return this.up;
  }
  // ---- her whole self: how far (x, z) must move for a cat facing yaw to fit between the furniture
  room(at, yaw, skip) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      p = (this.p ??= this.v.clone()),
      o = (this.o ??= { x: 0, z: 0 });
    o.x = o.z = 0;
    for (let k = 0; k < 4; k++) {
      let on = false;
      for (const [l, r] of LONG) {
        p.set(at.x + o.x + s * l, 0.9, at.z + o.z + c * l);
        const e = this.inside(p, r, skip);
        if (e < 0.01) continue;
        const h = Math.hypot(this.n.x, this.n.z);
        if (h < 0.1) continue;
        o.x += (this.n.x / h) * e;
        o.z += (this.n.z / h) * e;
        on = true;
      }
      if (!on) break;
    }
    return o;
  }
  /** On her way from r to `way`: the point to head for so as to walk round what stands (or lies) in between. */
  steer(r, way, chase) {
    const dx = way[0] - r.x,
      dz = way[1] - r.z,
      D = Math.hypot(dx, dz) || 1;
    let near = Infinity,
      out = way;
    const look = (x, z, R) => {
      const cx = x - r.x,
        cz = z - r.z,
        d = Math.hypot(cx, cz) || 0.01,
        ahead = (cx * dx + cz * dz) / D;
      // bound for a place right beside it (or for the thing itself): pass as close as that place is
      R = Math.min(R, 0.97 * Math.hypot(way[0] - x, way[1] - z));
      if (ahead < 0 || d > near || d - R > D) return;
      const side = (cx * dz - cz * dx) / D;
      if (Math.abs(side) >= R) return;
      near = d;
      // along the tangent, on the side she already favours
      const a = Math.asin(Math.min(1, R / d)) * (side < 0 ? -1 : 1),
        ca = Math.cos(a),
        sa = Math.sin(a);
      out = [r.x + ((cx * ca - cz * sa) / d) * D, r.z + ((cx * sa + cz * ca) / d) * D];
    };
    for (const s of this.solids) if (s.r < 9) look(s.x, s.z, s.r + 1.1);
    if (this.loose && !chase && Math.hypot(this.loose.x - r.x, this.loose.z - r.z) > 1.5) look(this.loose.x, this.loose.z, 0.95);
    return out;
  }
  /** how far she can go straight ahead before she must stop. round: she is already walking round what stands there */
  ahead(r, round) {
    const s = Math.sin(r.yaw),
      c = Math.cos(r.yaw),
      Y = this.yard,
      x = r.x - Y.x,
      z = r.z - Y.z,
      b = x * s + z * c,
      q = b * b + Y.r * Y.r - x * x - z * z,
      out = Math.hypot(x, z) > Y.r;
    let most = out ? (b > 0 ? 0 : 9) : Math.sqrt(q) - b;
    if (!round)
      for (const o of this.solids) {
        if (o.r > 9) continue;
        const cx = o.x - r.x,
          cz = o.z - r.z,
          along = cx * s + cz * c,
          R = o.r + 0.55,
          lat = cx * c - cz * s;
        // her nose is two ahead of her middle
        if (along > 0 && Math.abs(lat) < R) most = Math.min(most, Math.max(0, along - Math.sqrt(R * R - lat * lat) - 2));
      }
    return most;
  }
  /** room for all of her at (x, z)? */
  open(x, z) {
    return this.solids.every((o) => o.r > 9 || Math.hypot(x - o.x, z - o.z) > o.r + 2.4);
  }
  /** the spot on a toy that a paw goes for: its near side, or the feathers below the bell */
  face(toy, rolls, side = 'L') {
    const o = (this.f ??= this.v.clone()).copy(toy);
    if (!rolls) return o.setY(Math.max(0.15, toy.y - 0.2));
    const h = this.caps.find((c) => c.kind === 'hum' && c.leg === side).a,
      d = this.w2 ?? (this.w2 = o.clone());
    d.copy(h).sub(o);
    return o.addScaledVector(d, Math.min(1, ((toy.r || 0) + 0.12) / (d.length() || 1)));
  }
  // ---- toys. Moves p out of her (and the furniture); returns how far it had to go. flat: it stays on the floor.
  push(p, r, flat) {
    const x = p.x,
      y = p.y,
      z = p.z;
    for (let k = 0; k < 6; k++) {
      let on = false;
      for (const c of this.all) {
        const e = this.deep(c, p, r);
        if (e <= 0.002) continue;
        on = true;
        const { n } = this;
        if (!flat) p.addScaledVector(n, e);
        else {
          // sideways only: far enough to be clear at this height
          const need = r + (c.ra + c.rb) / 2,
            h = Math.hypot(n.x, n.z) * (need - e);
          let nx = n.x,
            nz = n.z;
          if (h < 0.06 || k > 3) {
            // right under her: out from under, away from her spine
            nx = p.x - this.caps[2].a.x;
            nz = p.z - this.caps[2].a.z;
          }
          const l = Math.hypot(nx, nz) || 1,
            dy = n.y * (need - e),
            m = Math.max(0.01, Math.sqrt(Math.max(0, need * need - dy * dy)) - h);
          p.x += (nx / l) * m;
          p.z += (nz / l) * m;
        }
      }
      const e = this.inside(p, r);
      if (e > 0.002) {
        on = true;
        if (flat) this.n.y = 0;
        p.addScaledVector(this.n, e);
      }
      if (!on) break;
    }
    return Math.hypot(p.x - x, p.y - y, p.z - z);
  }
}
