/**
 * The scene around Picha for the "Her Majesty" page: a blush rug on a paper
 * sweep, the app's colours in light and dark, the camera and the hands.
 * She is imported whole from ./picha and never touched from here.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createPicha,
  type PichaAct,
  type PichaLayer,
  type PichaPart,
  type PichaMeasurements,
  type PichaZone,
} from './picha/picha';
import { loadPicha } from './picha/assets';
import { createFeather } from './feather';

export type StageView = 'full' | 'face' | 'paws';

export interface StageOptions {
  canvas: HTMLCanvasElement;
  measurements: PichaMeasurements;
  signal: AbortSignal;
  /** 0..1 over the download, then the building steps */
  onProgress: (share: number) => void;
  onSay: (about: PichaZone | 'purr') => void;
  onView: (view: StageView) => void;
  /** a part was tapped while looking inside (null: a tap on nothing) */
  onPart: (part: PichaPart | null) => void;
  onLost: () => void;
}

type RGB = [number, number, number];
interface Theme {
  /** backdrop: top, bottom, the halo behind her */
  top: string;
  low: string;
  halo: string;
  rug: string;
  weave: string;
  trim: string;
  shadow: string;
  key: RGB;
  ambient: RGB;
  sun: number;
  env: number;
}

// Her coat is as white as the paper, so the backdrop stays a few shades deeper than the page.
const LIGHT: Theme = {
  top: '#f3cddc',
  low: '#f0d9d2',
  halo: '#e9a5c1',
  rug: '#c9547f',
  weave: '#d9729a',
  trim: '#e9b45e',
  shadow: '#6b2c48',
  key: [1, 0.985, 0.97],
  ambient: [1, 0.97, 0.985],
  sun: 2,
  env: 0.55,
};
const DARK: Theme = {
  top: '#1d131b',
  low: '#2b1c29',
  halo: '#5c2a45',
  rug: '#6f2a4a',
  weave: '#84385a',
  trim: '#b87f35',
  shadow: '#0c070b',
  key: [0.94, 0.8, 0.7],
  ambient: [0.62, 0.55, 0.62],
  sun: 1.4,
  env: 0.34,
};

const BACKDROP = `uniform vec3 uTop,uLow,uHalo;uniform vec4 uDisc;uniform float uK;varying vec2 u;
void main(){vec3 c=mix(uLow,uTop,smoothstep(.15,.85,u.y));vec2 p=(gl_FragCoord.xy-uDisc.xy)/uDisc.z;float r=length(p);
 float px=1.5/uDisc.z;c=mix(c,uHalo,(1.-smoothstep(1.-px,1.+px,r))*.92*uK);
 c=mix(c,uHalo,(smoothstep(1.07-px,1.07+px,r)-smoothstep(1.085-px,1.085+px,r))*.75*uK);
 gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;

// Rug and shadow in one sheet; bare floor is see-through so the backdrop shows.
const floorFrag = (shadow: string, n: number) => `${shadow}
uniform vec3 uRug,uWeave,uTrim,uShade;uniform vec4 uBl[${n}];uniform vec2 uAt;varying vec3 W;
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
float toe(vec2 p,vec2 c,vec2 s){return length((p-c)/s)-1.;}
float paw(vec2 p){float d=toe(p,vec2(0.,-.18),vec2(.34,.28));d=min(d,toe(p,vec2(-.42,.12),vec2(.13,.18)));d=min(d,toe(p,vec2(-.16,.36),vec2(.13,.19)));d=min(d,toe(p,vec2(.16,.36),vec2(.13,.19)));return min(d,toe(p,vec2(.42,.12),vec2(.13,.18)));}
void main(){vec2 p=W.xz-vec2(0.,.5);float r=length(p),a=atan(p.y,p.x),R=5.6;
 float w=fwidth(r)*.75+.004,edge=R+.07*abs(cos(a*36.));
 float on=1.-smoothstep(edge-w,edge+w,r);
 float pile=nn(W.xz*9.+nn(W.xz*3.)*3.)*.6+nn(W.xz*31.)*.4;
 vec3 c=mix(uRug,uWeave,.25+.5*nn(W.xz*1.3));
 // a ring of paw prints between two bands of trim
 float seg=6.28318/24.,k=mod(a+seg*.5,seg)-seg*.5;vec2 q=vec2(k*4.55,r-4.55)/.36;q.x=-q.x;q.y=-q.y;float pw=fwidth(q.x)+.02;
 c=mix(c,mix(uWeave,vec3(1.),.42),(1.-smoothstep(-pw,pw,paw(q)))*.85);
 float b=1.-smoothstep(.035,.035+w,abs(r-5.22));b=max(b,1.-smoothstep(.022,.022+w,abs(r-3.86)));b=max(b,smoothstep(R-.14-w,R-.14+w,r));
 c=mix(c,uTrim,b*.92);c*=.80+.34*pile;
 float o=1.;for(int i=0;i<${n};i++){vec3 d=uBl[i].xyz-W;float s=uBl[i].w,l=dot(d,d);o*=1.-.62*clamp(max(d.y,.05)*s*s/(l*sqrt(l))*1.1,0.,1.);}
 float s=0.;for(int i=0;i<3;i++)s+=shade(W,.003,.014+.016*float(i));s/=3.;
 float dark=mix(1.,mix(.55,1.,s),smoothstep(4.6,3.4,length(W.xz-uAt)))*mix(.34,1.,o);
 vec3 col=mix(uShade,c*mix(uShade/max(max(uShade.r,uShade.g),uShade.b)*.35,vec3(1.),dark),on);
 float al=mix((1.-dark)*.62,1.,on);
 gl_FragColor=vec4(col,al);
#include <colorspace_fragment>
}`;

const FULL_TRI = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

export async function createStage(o: StageOptions) {
  const { canvas, signal } = o;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = matchMedia('(max-width: 767px)').matches || matchMedia('(pointer: coarse)').matches;
  const modest = phone || (navigator.hardwareConcurrency || 8) <= 4;

  // Ask for the graphics first: no point downloading her for a device that cannot draw her.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.93;

  const off = new AbortController();
  let heading = 'sit';
  let picha: Awaited<ReturnType<typeof createPicha>>;
  try {
    const assets = await loadPicha({ signal, onProgress: (p) => o.onProgress(p * 0.7) });
    picha = await createPicha({
      assets,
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

  const floorU = {
    ...picha.uniforms,
    uRug: colour(),
    uWeave: colour(),
    uTrim: colour(),
    uShade: colour(),
    uAt: { value: new THREE.Vector2() },
  };
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.ShaderMaterial({
      uniforms: floorU,
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec3 W;void main(){W=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);}',
      fragmentShader: floorFrag(picha.shadowGLSL, picha.contacts.value.length),
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -5;
  scene.add(floor);

  const feather = createFeather(picha);
  scene.add(feather.group);

  // ---------- light and dark ----------
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const applyTheme = () => {
    const t = dark.matches ? DARK : LIGHT;
    backU.uTop.value.set(t.top);
    backU.uLow.value.set(t.low);
    backU.uHalo.value.set(t.halo);
    floorU.uRug.value.set(t.rug);
    floorU.uWeave.value.set(t.weave);
    floorU.uTrim.value.set(t.trim);
    floorU.uShade.value.set(t.shadow);
    picha.setLight(t.key, t.ambient);
    sun.intensity = t.sun;
    scene.environmentIntensity = t.env;
  };
  applyTheme();
  dark.addEventListener('change', applyTheme, { signal: off.signal });

  // ---------- camera ----------
  const ctl = new OrbitControls(cam, canvas);
  ctl.enableDamping = true;
  ctl.enablePan = false;
  ctl.minDistance = 2.6;
  ctl.maxDistance = 26;
  ctl.rotateSpeed = 0.8;

  let view: StageView = 'full';
  let fly: { to: THREE.Vector3; at: THREE.Vector3; pace: number } | null = null;
  const camV = [new THREE.Vector3(), new THREE.Vector3()];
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
    if (k === 'face') {
      const at = picha.headPoint();
      return { at, to: at.clone().add(turned(0.55, 0.2, 5).multiplyScalar(Math.max(1, 0.8 / cam.aspect))) };
    }
    if (k === 'paws') {
      const mid = picha.joint('chest').clone().add(picha.joint('hips')).multiplyScalar(0.5);
      const at = new THREE.Vector3(mid.x, 0.3, mid.z);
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
    view = k;
    const below = k === 'paws';
    picha.setBelow(below);
    ctl.maxPolarAngle = below ? 2.95 : 1.5;
    ctl.minPolarAngle = below ? 1.75 : 0.35;
    ctl.minDistance = k === 'face' ? 2.6 : 4;
    const f = framing(k);
    if (now || reduced) {
      cam.position.copy(f.to);
      ctl.target.copy(f.at);
      ctl.update();
      fly = null;
    } else fly = { ...f, pace: 4.4 };
    o.onView(k);
  };
  let touching = false;
  let asked = false;
  /** she changed position: reframe if someone asked for it, otherwise just drift along */
  function refocus() {
    if (!picha || view !== 'full' || touching) return;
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
    { dpr: Math.min(DPR, 1.5), fur: 0.8 },
    { dpr: Math.min(DPR, 1.15), fur: 0.62 },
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
    cam.setViewOffset(width, height, 0, Math.min(46, height * 0.06), width, height);
    cam.updateProjectionMatrix();
    const r = Math.min(width * 0.46, height * 0.36);
    backU.uDisc.value.set((width / 2) * dpr, height * 0.6 * dpr, r * dpr, 1);
  };
  size();
  const watcher = new ResizeObserver(() => {
    const [w, h] = [width, height];
    size();
    // turning the phone reframes her; a browser bar sliding away does not
    if (width !== w || Math.abs(height - h) > h * 0.15) look(view, true);
  });
  look('full', true);
  watcher.observe(canvas.parentElement!);

  // ---------- hands ----------
  // A touch that starts on her strokes her; one that starts beside her turns the view. Two fingers always zoom.
  const ndc = new THREE.Vector2();
  const gaze = new THREE.Vector2();
  const fingers = new Set<number>();
  let press: { id: number; x: number; y: number; on: boolean } | null = null;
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
      fly = null;
      picha.endStroke();
      if (fingers.size > 1) {
        press = null;
        ctl.enableRotate = false;
        return;
      }
      point(e);
      // under the coat there is nothing to stroke: drags turn her, taps name a part
      const on = feather.on || (picha.layer === 'coat' && picha.hit(ndc, cam) !== null);
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, on };
      ctl.enableRotate = !on;
      if (feather.on) feather.follow(ndc, cam, ctl.target);
    },
    true,
  );
  listen('pointermove', (e) => {
    point(e);
    gaze.copy(ndc);
    if (feather.on) return feather.follow(ndc, cam, ctl.target);
    if (press?.on && press.id === e.pointerId) picha.stroke(ndc, cam);
  });
  const lift = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    if (press?.id === e.pointerId) {
      const still = Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8;
      if (e.type === 'pointerup' && still && press.on && !feather.on) picha.tap(point(e), cam);
      if (e.type === 'pointerup' && still && picha.layer !== 'coat') {
        const b = canvas.getBoundingClientRect();
        o.onPart(picha.pickPart(renderer, cam, e.clientX - b.left, e.clientY - b.top, b.width, b.height));
      }
      press = null;
    }
    picha.endStroke();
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
    const { x, z } = picha.root;
    const before = head.copy(picha.headPoint()).clone();
    picha.update(dt, cam.position, gaze);
    // the camera walks along with her; up close it keeps to her head
    const step =
      view === 'face'
        ? picha.headPoint().sub(before)
        : new THREE.Vector3(picha.root.x - x, 0, picha.root.z - z);
    if (step.lengthSq() && step.length() < 0.5) {
      cam.position.add(step);
      ctl.target.add(step);
      fly?.to.add(step);
      fly?.at.add(step);
    }
    floorU.uAt.value.set(picha.root.x, picha.root.z);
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
    ctl.update(dt);
  };
  const draw = () => {
    floor.visible = cam.position.y > 0.05;
    picha.renderShadow(renderer);
    renderer.render(scene, cam);
  };

  // Frame pacing: smooth out the clock, and shed pixels then hairs if the phone struggles.
  let last = performance.now();
  let smooth = 16.7;
  let debt = 0;
  let sum = 0;
  let count = 0;
  let fur = 1;
  const frame = (now: number) => {
    const ms = now - last;
    last = now;
    if (ms < 400 && clock > 1.5) {
      sum += ms;
      if (++count === 45) {
        if (sum / count > 30 && level < LEVELS.length - 1) {
          level++;
          size();
        }
        sum = count = 0;
      }
    }
    if (fur > LEVELS[level].fur) {
      fur = Math.max(LEVELS[level].fur, fur - Math.min(ms, 50) / 6000);
      picha.setDensity(fur);
    }
    const m = Math.min(ms, 50);
    smooth += (m - smooth) * 0.12;
    debt = Math.max(-40, Math.min(40, debt + m - smooth));
    const u = Math.max(4, Math.min(50, smooth + debt * 0.08));
    debt -= u - smooth;
    advance(u / 1000);
    draw();
  };
  const run = () => {
    last = performance.now();
    renderer.setAnimationLoop(document.hidden ? null : frame);
  };
  document.addEventListener('visibilitychange', run, { signal: off.signal });
  advance(0.001);
  draw();
  run();

  return {
    picha,
    act(name: PichaAct) {
      if (feather.on) feather.show(false);
      // up close only the small things fit
      if (view === 'paws' || (view === 'face' && name !== 'yawn' && name !== 'groom')) look('full');
      asked = true;
      picha.act(name);
      asked = false;
    },
    look,
    feather(on: boolean) {
      if (on && view !== 'full') look('full');
      feather.show(on);
    },
    /** Coat off, down to `name`. Resolves false if a later request overtook it. */
    async layer(name: PichaLayer, onProgress?: (share: number) => void) {
      if (name !== 'coat' && feather.on) feather.show(false);
      return picha.showLayer(name, { signal, onProgress });
    },
    clearPart: () => picha.clearPart(),
    sound(on: boolean) {
      picha.purr.on = on;
      if (on) picha.purr.wakeUp();
    },
    /** for tests: run the clock by hand */
    debug: { advance, draw, cam, ctl, pause: () => renderer.setAnimationLoop(null), level: () => level },
    dispose() {
      renderer.setAnimationLoop(null);
      off.abort();
      watcher.disconnect();
      ctl.dispose();
      feather.dispose();
      picha.dispose();
      env.dispose();
      for (const m of [backdrop, floor]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export type Stage = Awaited<ReturnType<typeof createStage>>;
