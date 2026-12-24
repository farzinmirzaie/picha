/**
 * The scene around Picha for the "Her Majesty" page: the app's colours in light
 * and dark, the camera and the hands. Her room is room.ts, what moves in it is
 * toys.ts and feather.ts. She is imported whole from ./picha.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createPicha,
  type PichaAct,
  type PichaLayer,
  type PichaPart,
  type PichaPlace,
  type PichaMeasurements,
  type PichaZone,
} from './picha/picha';
import type { loadPicha } from './picha/assets';
import { createFeather } from './feather';
import { RUG, YARD, createRoom, type PropName } from './room';
import { createToys, type ToyRemark } from './toys';
import { createFollow } from './follow';
import { atHour, createAir, type Theme } from './air';
import { createHandheld } from './camera';
import { createSenses } from './senses';

/** free: the camera stays where the visitor puts it */
export type StageView = 'full' | 'face' | 'paws' | 'free';
/** things to do with her */
export type StageGame = 'call' | 'treat' | 'ball' | 'feather' | 'laser' | PichaPlace;
/** everything the page has a line for */
export type StageRemark =
  | PichaZone
  | PropName
  | ToyRemark
  | 'purr'
  | 'throned'
  | 'scratched'
  | 'chin'
  | 'enough'
  | 'go'
  | 'coming'
  | 'ignored'
  | 'here';

export interface StageOptions {
  canvas: HTMLCanvasElement;
  measurements: PichaMeasurements;
  signal: AbortSignal;
  /** her files, already on their way */
  assets: ReturnType<typeof loadPicha>;
  /** the building steps, 0.75..1 */
  onProgress: (share: number) => void;
  onSay: (about: StageRemark) => void;
  onView: (view: StageView) => void;
  /** a part was tapped while looking inside (null: a tap on nothing) */
  onPart: (part: PichaPart | null) => void;
  onLost: () => void;
}

// Her coat is as white as the paper, so the wall stays a few shades deeper than the page.
const LIGHT: Theme = {
  top: '#f3cddc',
  low: '#f0d9d2',
  halo: '#e9a5c1',
  rug: '#c9547f',
  weave: '#d9729a',
  trim: '#e9b45e',
  shadow: '#6b2c48',
  wood: '#d7a27c',
  sky: '#93b7e0',
  dusk: '#f6d6cf',
  hill: '#b9a3bd',
  beam: [0.3, 0.27, 0.2],
  glow: [0, 0, 0],
  night: 0,
  key: [1, 0.985, 0.97],
  ambient: [1, 0.97, 0.985],
  sun: 2,
  env: 0.55,
  day: 1,
};
const DARK: Theme = {
  top: '#1d131b',
  low: '#2b1c29',
  halo: '#5c2a45',
  rug: '#6f2a4a',
  weave: '#84385a',
  trim: '#b87f35',
  shadow: '#0c070b',
  wood: '#5a3a37',
  sky: '#1b1838',
  dusk: '#5a3355',
  hill: '#1c1426',
  beam: [0.2, 0.26, 0.55],
  glow: [0.5, 0.3, 0.14],
  night: 1,
  key: [0.94, 0.8, 0.7],
  ambient: [0.62, 0.55, 0.62],
  sun: 1.4,
  env: 0.34,
  day: 0,
};

const BACKDROP = `uniform vec3 uTop,uLow,uHalo;uniform vec4 uDisc;uniform float uK;varying vec2 u;
void main(){vec3 c=mix(uLow,uTop,smoothstep(.15,.85,u.y));vec2 p=(gl_FragCoord.xy-uDisc.xy)/uDisc.z;float r=length(p);
 float px=1.5/uDisc.z;c=mix(c,uHalo,(1.-smoothstep(1.-px,1.+px,r))*.92*uK);
 c=mix(c,uHalo,(smoothstep(1.07-px,1.07+px,r)-smoothstep(1.085-px,1.085+px,r))*.75*uK);
 gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;

const FULL_TRI = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

export async function createStage(o: StageOptions) {
  const { canvas, signal } = o;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = matchMedia('(max-width: 767px)').matches || matchMedia('(pointer: coarse)').matches;
  const modest = phone || (navigator.hardwareConcurrency || 8) <= 4;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.93;

  const off = new AbortController();
  let heading = 'sit';
  let picha: Awaited<ReturnType<typeof createPicha>>;
  try {
    const assets = await o.assets;
    picha = await createPicha({
      assets,
      signal,
      strands: modest ? 150_000 : 320_000,
      lowDetail: modest,
      reducedMotion: reduced,
      measurements: o.measurements,
      onStage: (s) => o.onProgress({ coat: 0.75, face: 0.88, ready: 0.97 }[s]),
      onSay: o.onSay,
      onPose: (pose) => {
        heading = pose;
        refocus();
      },
    });
    // the visitor may have walked out while she was dressing
    if (signal.aborted) {
      picha.dispose();
      throw new DOMException('left the room', 'AbortError');
    }
  } catch (err) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw err;
  }

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  pmrem.dispose();
  scene.environment = env.texture;
  const sun = new THREE.DirectionalLight(0xfff1e2, 2);
  sun.position.set(...picha.keyLight);
  scene.add(sun, picha.group);

  const colour = () => ({ value: new THREE.Color() });
  const backU = {
    uTop: colour(),
    uLow: colour(),
    uHalo: colour(),
    uDisc: { value: new THREE.Vector4(0, 0, 1, 1) },
    uK: { value: 1 },
  };
  const backG = new THREE.BufferGeometry();
  backG.setAttribute('position', new THREE.BufferAttribute(FULL_TRI, 3));
  const backdrop = new THREE.Mesh(
    backG,
    new THREE.ShaderMaterial({
      uniforms: backU,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader: BACKDROP,
    }),
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  const room = createRoom(picha);
  scene.add(room.group);

  const feather = createFeather(picha);
  const senses = createSenses(picha, cam, (x, z, y) => {
    const h = room.ground(x, z, y);
    return h > 1 ? 'cushion' : h < -0.05 ? 'wood' : 'rug';
  });
  const toys = createToys(picha, room, {
    reduced,
    onSay: o.onSay,
    onContact(what, force, at) {
      // (a rolling ball ticks more often than an ear needs telling)
      if (what !== 'roll' || Math.random() < 0.4) picha.listen(at, what === 'roll' ? 0.3 + 0.2 * force : what === 'treat' ? 0.95 : 0.4 + 0.5 * force);
      senses.feel(what, force, at);
    },
  });
  const air = createAir(picha, room, { modest, reduced });
  scene.add(feather.group, toys.group, air.group);
  picha.onBat = () => {
    if (!feather.on) return toys.bat();
    feather.bat();
    senses.feel('bat', 0.4);
  };
  /** the feather and the red dot go back in the drawer */
  const putAway = () => {
    if (feather.on) feather.show(false);
    if (toys.dotOn) toys.dot(false);
  };

  // ---------- light and dark ----------
  const dark = matchMedia('(prefers-color-scheme: dark)');
  /** for tests: pretend it is this late */
  let hour: number | null = null;
  const applyTheme = () => {
    const now = new Date();
    const t = atHour(dark.matches ? DARK : LIGHT, hour ?? now.getHours() + now.getMinutes() / 60);
    backU.uTop.value.set(t.top);
    backU.uLow.value.set(t.low);
    backU.uHalo.value.set(t.halo);
    room.theme(t);
    air.theme(t);
    // the rug sends a little of its colour back up into the fur under her
    const rug = new THREE.Color(t.rug);
    picha.uniforms.uBo.value.set(rug.r, rug.g, rug.b).multiplyScalar(t.night > 0.5 ? 0.1 : 0.13);
    sun.intensity = t.sun;
    scene.environmentIntensity = t.env;
  };
  applyTheme();
  dark.addEventListener('change', applyTheme, { signal: off.signal });

  // ---------- camera ----------
  const ctl = new OrbitControls(cam, canvas);
  ctl.enableDamping = true;
  ctl.minDistance = 2.6;
  ctl.maxDistance = 30;
  ctl.rotateSpeed = 0.8;
  const hands = createHandheld(cam, ctl, canvas, off.signal, () => {
    fly = null;
    follow.take();
  });

  let view: StageView = 'full';
  let fly: { to: THREE.Vector3; at: THREE.Vector3; pace: number } | null = null;
  const camV = [new THREE.Vector3(), new THREE.Vector3()];
  /** how far she has got ahead of the camera, and how fast it is catching up */
  const trail = new THREE.Vector3();
  const trailV = new THREE.Vector3();
  let flown: { to: THREE.Vector3 } | null = null;
  const head = new THREE.Vector3();
  const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
  /** what the camera looks at in each position, in her own frame */
  // (keyed by the pose she is heading for: a nap goes by way of lying down, and picha.pose says 'lie' meanwhile)
  const CENTRE: Record<string, [number, number, number]> = {
    sit: [0, 1.95, -0.1],
    lie: [0, 1.15, -0.35],
    crouch: [0, 1, -0.35],
    loaf: [0, 1.15, -0.35],
    knead: [0, 1.25, -0.35],
    sleep: [0.83, 0.58, -1.32],
    leap: [0, 1.6, -0.4],
    land: [0, 1.1, -0.35],
  };
  const turned = (x: number, y: number, z: number) => {
    const { yaw } = picha.root;
    return new THREE.Vector3(x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw));
  };
  // a portrait screen needs more distance for her length, but she may touch the edges a little
  const back = () => Math.max(1, 1 / cam.aspect) * (cam.aspect < 0.75 ? 0.7 : 1);
  const framing = (k: StageView) => {
    if (k === 'free') return { at: ctl.target.clone(), to: cam.position.clone() };
    if (k === 'face') {
      const at = picha.headPoint();
      return { at, to: at.clone().add(turned(0.55, 0.2, 5).multiplyScalar(Math.max(1, 0.8 / cam.aspect))) };
    }
    if (k === 'paws') {
      const mid = picha.joint('chest').clone().add(picha.joint('hips')).multiplyScalar(0.5);
      const at = new THREE.Vector3(mid.x, 0.3 + picha.root.y, mid.z);
      return { at, to: at.clone().add(turned(1, -9.6, 1.2).multiplyScalar(back())) };
    }
    const pose = heading;
    // on a wide screen height is what runs out, and her tail stands taller than she does
    const tall = !CENTRE[pose] && cam.aspect > 1;
    const c = CENTRE[pose] ?? [0, tall ? 2.2 : 1.75, -0.75];
    const at = v3(picha.toWorld(c));
    if (pose === 'sleep') return { at, to: at.clone().add(turned(9.4, 3.6, -3.4).multiplyScalar(back())) };
    const low = ['lie', 'crouch', 'loaf', 'knead'].includes(pose);
    const r =
      (low ? 13.4 : pose === 'sit' ? 12.6 : tall ? 17 : 15.4) * Math.max(1, Math.sqrt(picha.size.B * picha.size.L));
    return { at, to: at.clone().add(turned(r * 0.5, r * 0.2, r * 0.85).multiplyScalar(back())) };
  };
  const look = (k: StageView, now = false) => {
    const was = view;
    view = k;
    if (k === 'face' || k === 'paws') putAway();
    const below = k === 'paws';
    hands.free = k === 'free';
    hands.drop();
    picha.setBelow(below);
    ctl.maxPolarAngle = below ? 2.95 : k === 'free' ? 1.62 : 1.5;
    ctl.minPolarAngle = below ? 1.75 : k === 'free' ? 0.04 : 0.35;
    ctl.minDistance = k === 'free' ? 1.4 : k === 'face' ? 2.6 : 4;
    // from under the floor there is no free way up: start from the ordinary view
    if (k === 'free') {
      fly = was === 'paws' ? { ...framing('full'), pace: 4.4 } : null;
      o.onView(k);
      return;
    }
    const f = framing(k);
    if (now || reduced) {
      cam.position.copy(f.to);
      ctl.target.copy(f.at);
      ctl.update();
      fly = null;
    } else fly = { ...f, pace: 4.4 };
    o.onView(k);
  };
  const follow = createFollow(picha, room, cam);
  let touching = false;
  let asked = false;
  /** she changed position: reframe if someone asked for it, otherwise just drift along */
  function refocus() {
    if (!picha || view !== 'full' || touching || picha.bound) return;
    const f = framing('full');
    if (asked) fly = { ...f, pace: 3 };
    else fly = { to: cam.position.clone().add(f.at).sub(ctl.target), at: f.at, pace: 2.3 };
  }

  // ---------- size ----------
  let width = 0;
  let height = 0;
  let level = 0;
  const DPR = Math.min(devicePixelRatio || 1, 2);
  const LEVELS = [
    { dpr: DPR, fur: 1 },
    // small steps, so that nobody sees one happen
    { dpr: Math.min(DPR, 1.75), fur: 0.9 },
    { dpr: Math.min(DPR, 1.5), fur: 0.8 },
    { dpr: Math.min(DPR, 1.3), fur: 0.7 },
    { dpr: Math.min(DPR, 1.15), fur: 0.6 },
    { dpr: 1, fur: 0.42 },
  ];
  const size = () => {
    const box = canvas.parentElement!.getBoundingClientRect();
    if (!box.width || !box.height) return;
    width = box.width;
    height = box.height;
    const dpr = LEVELS[level].dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    cam.aspect = width / height;
    // the buttons sit on the lower edge, so her stage is centred a little above the middle
    cam.setViewOffset(width, height, 0, Math.min(62, height * 0.08), width, height);
    cam.updateProjectionMatrix();
    const r = Math.min(width * 0.46, height * 0.36);
    backU.uDisc.value.set((width / 2) * dpr, height * 0.6 * dpr, r * dpr, 1);
    air.scale = (height * dpr) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / 2;
  };
  size();
  const watcher = new ResizeObserver(() => {
    const [w, h] = [width, height];
    size();
    // turning the phone reframes her; a browser bar sliding away does not
    if (width !== w || Math.abs(height - h) > h * 0.15) {
      if (view !== 'free') look(view, true);
    }
  });
  look('full', true);
  watcher.observe(canvas.parentElement!);

  // ---------- hands ----------
  // A touch that starts on her strokes her; one that starts beside her turns the view. Two fingers always zoom.
  const ndc = new THREE.Vector2();
  const gaze = new THREE.Vector2();
  const fingers = new Set<number>();
  /** on: this touch belongs to her or a toy, not to the camera */
  let press: { id: number; x: number; y: number; t: number; on: boolean } | null = null;
  // how she takes it: seconds of stroking left in her, how long she stays cross, time spent on the belly
  let patience = 16;
  let cross = 0;
  let belly = 0;
  let chinned = 0;
  let snubs = 0;
  let combed = 0;
  let walks = 0;
  /** where she came to when last called: she is not called twice to the same spot */
  const called = new THREE.Vector3(0, -99, 0);
  const probe = new THREE.Vector3();
  const remark = (about: StageRemark, odds = 1) => Math.random() < odds && o.onSay(about);
  /** where you stroke matters: under the chin is best, the belly is a trap, and everything has a limit */
  const handle = (e: PointerEvent) => {
    if (cross > 0) return picha.endStroke();
    const zone = picha.stroke(ndc, cam);
    // fur under a moving finger, until the purr takes over
    combed += Math.hypot(e.movementX, e.movementY);
    if (zone && combed > 34) {
      combed = 0;
      if (picha.life.love < 0.3) senses.feel('fur');
    }
    const dt = Math.min(0.1, (e.timeStamp - strokedAt) / 1000);
    strokedAt = e.timeStamp;
    if (!zone) return;
    if (zone === 'belly') {
      belly += dt;
      if (belly > 0.45) {
        picha.tap(ndc, cam);
        belly = 0;
        cross = 3;
        senses.feel('trap');
      }
      return;
    }
    if (zone === 'head') {
      probe.copy(picha.headPoint());
      probe.y -= 0.16;
      const under = ndc.y < probe.project(cam).y;
      picha.chin = under;
      if (under && !chinned && picha.life.love > 0.3) {
        chinned = 18;
        remark('chin');
      }
    } else picha.chin = false;
    patience -= dt * (zone === 'head' ? 1.1 : 1.8);
    if (patience < 0) {
      patience = 16;
      cross = 4;
      picha.huff();
      senses.feel('huff');
      remark('enough');
    }
  };
  let strokedAt = 0;
  /** her throne and her post she uses, rather than looks at */
  const use = (name: PichaPlace) => {
    if (reduced) return false;
    toys.quiet(25);
    const up = picha.perch === name;
    picha.visit(name);
    remark(up ? 'throned' : name);
    return true;
  };
  /** a tap that was not on her: the rug, or one of her belongings */
  const visit = () => {
    const prop = room.pick(ndc, cam);
    const p = prop ? new THREE.Vector3(prop.x, 0, prop.z) : toys.floorAt(ndc, cam);
    if (!p || (!prop && Math.hypot(p.x - RUG.x, p.z - RUG.z) > YARD + 3)) return;
    if (!prop) room.uniforms.uTap.value.set(p.x, p.z, 0, 1);
    picha.listen(p, 0.75);
    senses.feel('tap');
    if (prop && (prop.name === 'throne' || prop.name === 'post') && use(prop.name)) return;
    toys.quiet();
    if (prop?.name === 'bowls') {
      const b = room.bowlFor(picha.root);
      picha.goTo(b.x, b.z, 2.5, ['crouch', 'drink', 'sit']);
    } else if (prop) picha.goTo(p.x, p.z, prop.r + 2.2, ['sit']);
    else {
      room.clear(p);
      picha.goTo(p.x, p.z, 1, ['sit']);
    }
    if (prop) remark(prop.name);
    else remark('go', walks++ ? 0.2 : 1);
  };
  /** a single tap on her */
  const stroke1 = () => {
    const zone = picha.tap(ndc, cam);
    if (zone) senses.feel(zone === 'belly' ? 'trap' : 'fur');
    return zone;
  };
  // With the free camera a tap waits a moment: a second one means "look at this".
  let second = 0;
  const tapFree = () => {
    if (second) {
      clearTimeout(second);
      second = 0;
      const zone = picha.hit(ndc, cam);
      const at = zone === 'head' ? picha.headPoint() : zone ? picha.joint('sp2').clone() : toys.floorAt(ndc, cam);
      if (!at || Math.hypot(at.x - RUG.x, at.z - RUG.z) > YARD + 2) return;
      if (!zone) at.y = 0.8;
      const arm = cam.position.clone().sub(ctl.target);
      arm.setLength(Math.min(arm.length() * 0.6, Math.max(zone ? 5 : 7, arm.length() * 0.35)));
      fly = { at, to: at.clone().add(arm), pace: 5 };
      senses.feel('tap');
      return;
    }
    const at = ndc.clone();
    second = window.setTimeout(() => {
      second = 0;
      if (off.signal.aborted || !hands.free) return;
      ndc.copy(at);
      if (!stroke1()) visit();
    }, 270);
  };
  off.signal.addEventListener('abort', () => clearTimeout(second));
  const point = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
    return ndc;
  };
  const listen = <K extends keyof HTMLElementEventMap>(
    k: K,
    f: (e: HTMLElementEventMap[K]) => void,
    capture = false,
  ) => canvas.addEventListener(k, f, { signal: off.signal, capture });

  listen(
    'pointerdown',
    (e) => {
      picha.purr.wakeUp();
      fingers.add(e.pointerId);
      touching = true;
      follow.take();
      fly = null;
      picha.endStroke();
      if (fingers.size > 1) {
        press = null;
        toys.release(false);
        ctl.enableRotate = false;
        return;
      }
      point(e);
      // under the coat there is nothing to stroke: drags turn her, taps name a part
      // (with the free camera in hand every drag is about the view; so is any button but the first)
      const view_ = hands.free || e.button > 0;
      const zone = picha.layer === 'coat' && !view_ ? picha.hit(ndc, cam) : null;
      const toy = !view_ && !feather.on && !toys.dotOn && picha.layer === 'coat' && toys.grab(ndc, cam, zone !== null);
      const on = !view_ && (feather.on || toys.dotOn || toy || zone !== null);
      if (toy) senses.feel('grab');
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, on };
      strokedAt = e.timeStamp;
      belly = 0;
      ctl.enableRotate = !on;
      if (on && feather.on) feather.follow(ndc, cam, ctl.target);
      if (on && toys.dotOn) toys.point(ndc, cam);
    },
    true,
  );
  listen('pointermove', (e) => {
    point(e);
    gaze.copy(ndc);
    // (a mouse leads the toy without a button; with the free camera it does so between two drags)
    const leads = !hands.free || !fingers.size;
    if (feather.on && leads) return feather.follow(ndc, cam, ctl.target);
    if (toys.dotOn && leads) return toys.point(ndc, cam);
    if (press?.id !== e.pointerId || !press.on) return;
    if (toys.held) toys.drag(ndc, cam);
    else handle(e);
  });
  const lift = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    if (press?.id === e.pointerId) {
      const still = Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8;
      const tapped = e.type === 'pointerup' && still && e.timeStamp - press.t < 500;
      if (toys.held) toys.release(tapped);
      else if (tapped && picha.layer === 'coat' && !feather.on && !toys.dotOn) {
        point(e);
        if (hands.free) tapFree();
        else if (press.on) stroke1();
        else if (view !== 'paws') visit();
      }
      if (e.type === 'pointerup' && still && picha.layer !== 'coat') {
        const b = canvas.getBoundingClientRect();
        o.onPart(picha.pickPart(renderer, cam, e.clientX - b.left, e.clientY - b.top, b.width, b.height));
      }
      press = null;
    }
    picha.endStroke();
    picha.chin = false;
    if (!fingers.size) {
      touching = false;
      ctl.enableRotate = true;
      if (e.pointerType !== 'mouse') gaze.set(0, 0);
    }
  };
  addEventListener('pointerup', lift, { signal: off.signal });
  addEventListener('pointercancel', lift, { signal: off.signal });
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      renderer.setAnimationLoop(null);
      o.onLost();
    },
    { signal: off.signal },
  );

  // ---------- every frame ----------
  let clock = 0;
  const advance = (dt: number) => {
    clock += dt;
    feather.update(dt, clock);
    toys.update(dt);
    chinned = Math.max(0, chinned - dt);
    patience = Math.min(16, patience + dt * 0.8);
    cross = Math.max(0, cross - dt);
    const { x, y, z } = picha.root;
    const before = head.copy(picha.headPoint()).clone();
    picha.update(dt, cam.position, gaze);
    // the camera walks along with her; up close it keeps to her head
    const step =
      view === 'free'
        ? new THREE.Vector3()
        : view === 'face'
        ? picha.headPoint().sub(before)
        : new THREE.Vector3(picha.root.x - x, picha.root.y - y, picha.root.z - z);
    if (step.length() > 2) step.set(0, 0, 0);
    if (view === 'full' && follow.update(dt, ctl.target)) {
      fly = null;
      trail.set(0, 0, 0);
      trailV.set(0, 0, 0);
    } else {
      if (fly && fly !== flown) {
        // the flight starts from where she is now: whatever the camera still had to catch up on is part of it
        camV.forEach((v) => v.add(trailV));
        trail.set(0, 0, 0);
        trailV.set(0, 0, 0);
      }
      // she is quicker off the mark than a good cameraman: he lets her go a little, then catches up
      trail.add(step);
      const w = view === 'full' && !reduced ? 9 : 60;
      trailV.addScaledVector(trail, w * w * dt).divideScalar((1 + w * dt) ** 2);
      step.copy(trailV).multiplyScalar(dt);
      trail.sub(step);
      cam.position.add(step);
      ctl.target.add(step);
      fly?.to.add(step);
      fly?.at.add(step);
    }
    flown = fly;
    if (fly) {
      const n = Math.max(1, Math.ceil(dt / 0.017));
      const h = dt / n;
      for (let i = 0; i < n; i++)
        for (const [p, v, to] of [
          [cam.position, camV[0], fly.to],
          [ctl.target, camV[1], fly.at],
        ] as const) {
          v.addScaledVector(to.clone().sub(p), fly.pace ** 2 * h).multiplyScalar(1 / (1 + 2 * fly.pace * h));
          p.addScaledVector(v, h);
        }
      if (cam.position.distanceTo(fly.to) < 0.004 && camV[0].length() < 0.01) fly = null;
    } else camV.forEach((v) => v.set(0, 0, 0));
    const under = view === 'paws' || (fly !== null && cam.position.y < 0);
    hands.update(dt, picha.root, under);
    ctl.update(dt);
    if (!under) hands.lift();
    room.update(dt, cam.position);
    air.update(dt, cam.position);
    if (air.stale) applyTheme();
    senses.update(dt, !!press?.on && touching && !toys.held && !feather.on && !toys.dotOn && cross <= 0);
  };
  const draw = () => {
    // under the floor there is no room, only the disc behind her paws
    backU.uK.value = cam.position.y > 0.05 ? 0 : 1;
    picha.renderShadow(renderer, cam);
    renderer.render(scene, cam);
  };

  // Frame pacing: smooth out the clock, draw no more often than it is worth, and trade pixels, then hairs, for speed.
  let last = performance.now();
  let smooth = 16.7;
  let debt = 0;
  let fur = 1;
  let gap = 16.7; // time between frames we aim for
  let tick = 16.7; // one refresh of the screen
  let beat = last;
  let skipped = 0;
  // seconds since anything but her breathing happened: a touch, a toy, a step, the camera
  let quiet = 0;
  let seen = '';
  const ball = new THREE.Vector3();
  const settle = (dt: number) => {
    const { x, z, yaw } = picha.root;
    const p = cam.position;
    const t = ctl.target; // up close the camera breathes with her; only turning it counts
    const now = [x, z, yaw, p.x - t.x, p.y - t.y, p.z - t.z].map((v) => v.toFixed(2)).join() + picha.pose;
    const rolling = ball.distanceToSquared(toys.at) > 1e-6;
    const busy = touching || fly || rolling || feather.on || toys.dotOn || picha.doing || picha.stirring || (picha.bound && !picha.perch) || now !== seen;
    ball.copy(toys.at);
    seen = now;
    quiet = busy ? 0 : quiet + dt;
  };
  let sum = 0;
  let count = 0;
  let good = 0;
  /** how long things must go well before a step back up; doubles each time that turns out to be too much */
  let wait = 8;
  let trial = 0;
  const judge = (ms: number) => {
    sum += ms;
    if (++count < 45 && (sum < 900 || count < 8)) return;
    const mean = sum / count;
    const before = level;
    if (mean > Math.max(30, gap * 1.35) && level < LEVELS.length - 1) {
      if (trial > 0) wait = Math.min(300, wait * 2);
      level = Math.min(LEVELS.length - 1, level + (mean > 90 ? 5 : mean > 45 ? 2 : 1));
      good = trial = 0;
    } else if (gap < 20) {
      // only a full-rate stretch says anything about what the device could do
      good = mean < 19 ? good + sum / 1000 : 0;
      trial = Math.max(0, trial - sum / 1000);
      if (level && good > wait) {
        level--;
        good = 0;
        trial = 10;
      }
    }
    if (level !== before) size();
    sum = count = 0;
  };
  const frame = (now: number) => {
    // the screen's own pace: the shortest recent wait between two calls
    const t = now - beat;
    beat = now;
    if (t > 3) tick = Math.min(t, tick + 0.02);
    // 60 a second is plenty, and half of that while she only breathes
    const goal = quiet > 1.5 ? 33.4 : 16.7;
    if (goal > 20 !== gap > 20) {
      gap = smooth = goal;
      sum = count = debt = 0;
    }
    if (++skipped < Math.floor(goal / tick + 0.1) && now - last < goal - 2) return;
    skipped = 0;
    const ms = now - last;
    last = now;
    if (ms < 400 && clock > 1.5) judge(ms);
    const want = LEVELS[level].fur;
    if (fur !== want) {
      const step = Math.min(ms, 50) / 6000;
      fur = fur > want ? Math.max(want, fur - step) : Math.min(want, fur + step);
      picha.setDensity(fur);
    }
    // a slow device gets fewer pictures, never a slower cat: time that was missed is caught up in small steps
    const m = Math.min(ms, 250);
    smooth += (m - smooth) * (m > 60 ? 0.3 : 0.12);
    debt = Math.max(-40, Math.min(40, debt + m - smooth));
    const u = Math.max(4, Math.min(250, smooth + debt * 0.08));
    debt -= u - smooth;
    const steps = Math.ceil(u / 34);
    for (let i = 0; i < steps; i++) advance(u / steps / 1000);
    settle(u / 1000);
    draw();
  };
  let inView = true;
  const run = () => {
    last = beat = performance.now();
    sum = count = 0;
    renderer.setAnimationLoop(document.hidden || !inView ? null : frame);
  };
  const sight = new IntersectionObserver(([e]) => {
    if (inView === e.isIntersecting) return;
    inView = e.isIntersecting;
    run();
  });

  function dispose() {
    renderer.setAnimationLoop(null);
    off.abort();
    watcher.disconnect();
    sight.disconnect();
    ctl.dispose();
    senses.dispose();
    air.dispose();
    feather.dispose();
    picha.dispose();
    env.dispose();
    toys.dispose();
    room.dispose();
    backG.dispose();
    backdrop.material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  advance(0.001);
  // the programs are built side by side in the background; drawing right away would wait for them one by one
  // (hers first: it settles which materials the scene will use)
  await Promise.all([picha.compile(renderer), renderer.compileAsync(scene, cam)]);
  if (signal.aborted) {
    dispose();
    throw new DOMException('left the room', 'AbortError');
  }
  draw();
  run();
  document.addEventListener('visibilitychange', run, { signal: off.signal });
  sight.observe(canvas);

  return {
    picha,
    act(name: PichaAct) {
      putAway();
      toys.quiet();
      // up close only the small things fit
      if (view === 'paws' || (view === 'face' && name !== 'yawn' && name !== 'groom')) look('full');
      asked = true;
      picha.act(name);
      asked = false;
    },
    look,
    /** Play. The feather and the red dot stay out until put away (on = false); the rest happen once. */
    play(game: StageGame, on = true) {
      if (view === 'face' || view === 'paws') look('full');
      putAway();
      if (game === 'feather') {
        toys.quiet();
        feather.show(on);
      } else if (game === 'laser') toys.dot(on);
      else if (game === 'ball') toys.toss();
      else if (game === 'treat') toys.treat(cam);
      else if (game === 'throne' || game === 'post') {
        if (use(game)) return;
        // a calm visitor gets a calm cat: she only walks over
        const p = room.places[game];
        picha.goTo(p.x, p.z, 6, ['sit']);
        remark(game);
      } else {
        // calling a cat: she hears you every time
        toys.quiet();
        picha.listen(cam.position, 1);
        // towards you, but not so close that you only see an ear
        const p = cam.position.clone().setY(0);
        const from = new THREE.Vector3(picha.root.x, 0, picha.root.z);
        const far = p.distanceTo(from);
        p.sub(from).setLength(Math.min(5, Math.max(0, far - 7))).add(from);
        room.clear(p);
        const near = called.distanceTo(from) < 2.2 || p.distanceTo(from) < 1.7;
        const facing = Math.cos(Math.atan2(cam.position.x - picha.root.x, cam.position.z - picha.root.z) - picha.root.yaw);
        if (near && facing > 0.5) {
          picha.act(picha.pose === 'sit' ? 'yawn' : 'sit');
          remark('here');
        } else if (snubs < 1 && Math.random() < 0.35) {
          snubs++;
          if (picha.pose !== 'sleep') picha.act(Math.random() < 0.6 ? 'groom' : 'yawn');
          remark('ignored');
        } else {
          snubs = 0;
          called.copy(p);
          picha.goTo(p.x, p.z, 1.2, ['sit']);
          remark('coming');
        }
      }
    },
    /** Coat off, down to `name`. Resolves false if a later request overtook it. */
    async layer(name: PichaLayer, onProgress?: (share: number) => void) {
      if (name !== 'coat') {
        putAway();
        toys.quiet();
      }
      return picha.showLayer(name, { signal, onProgress });
    },
    clearPart: () => picha.clearPart(),
    /** vibration; does nothing where there is none (see senses.ts) */
    buzz: (on: boolean) => senses.buzz(on),
    sound(on: boolean) {
      picha.purr.on = on;
      senses.sound(on);
      if (on) picha.purr.wakeUp();
    },
    /** for tests: run the clock by hand */
    debug: { advance, draw, cam, ctl, toys, room, air, senses, renderer, scene, setHour(h: number | null) { hour = h; applyTheme(); }, pause: () => renderer.setAnimationLoop(null), pace: () => ({ level, gap, tick, quiet, fur, wait }), level: () => level },
    dispose,
  };
}

export type Stage = Awaited<ReturnType<typeof createStage>>;
