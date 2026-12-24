import type { Camera, Group, IUniform, Mesh, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';

export type PichaPose = 'stand' | 'walk' | 'sit' | 'lie' | 'loaf' | 'sleep' | 'knead' | 'stretch' | 'crouch';
/** furniture she knows how to use */
export type PichaPlace = 'throne' | 'post';
/** Anything she can be asked to do. She may take the scenic route. */
export type PichaAct = PichaPose | 'groom' | 'yawn' | 'play';
/** 'coat' is her as she is; the rest download the first time they are shown */
export type PichaLayer = 'coat' | 'muscles' | 'deep' | 'bones' | 'organs' | 'vessels' | 'nerves';
export type PichaSystem = 'bone' | 'muscle' | 'organ' | 'artery' | 'vein' | 'nerve' | 'ligament' | 'pad';
/** `note` is one plain English sentence, or '' */
export interface PichaPart {
  name: string;
  system: PichaSystem;
  note: string;
}
/** paws on the floor, pushing off, coming down, claws in the rope, kneading, teeth in a treat */
export type PichaTouch = 'step' | 'leap' | 'land' | 'claw' | 'knead' | 'bite' | 'lap';
export type PichaZone = 'head' | 'back' | 'hips' | 'belly' | 'paw' | 'tail';
/** kg for weight, cm for the rest */
export interface PichaMeasurements {
  weight?: number;
  back?: number;
  chest?: number;
  belly?: number;
  neck?: number;
  leg?: number;
}
export type PichaAssets = Record<string, unknown>;

export interface PichaOptions {
  assets: PichaAssets;
  /** hairs to grow: 160 000 suits a phone, 420 000 a desktop with a real GPU */
  strands?: number;
  lowDetail?: boolean;
  reducedMotion?: boolean;
  measurements?: PichaMeasurements;
  /** gives up building her when the visitor leaves */
  signal?: AbortSignal;
  onStage?: (step: 'coat' | 'face' | 'ready') => void;
  /** she reacted to being touched; the page decides on the words */
  onSay?: (about: PichaZone | 'purr' | 'throned' | 'scratched') => void;
  onPose?: (pose: PichaPose) => void;
}

export interface Picha {
  group: Group;
  keyLight: [number, number, number];
  uniforms: Record<string, IUniform>;
  shadowGLSL: string;
  contacts: IUniform<Vector4[]>;
  update(dt: number, eye: Vector3, pointer: Vector2): void;
  /** prepare the shaders of renderShadow() in the background */
  compile(renderer: WebGLRenderer): Promise<void>;
  renderShadow(renderer: WebGLRenderer, camera: Camera): void;
  act(name: PichaAct): void;
  hit(ndc: Vector2, camera: Camera): PichaZone | null;
  stroke(ndc: Vector2, camera: Camera): PichaZone | null;
  endStroke(): void;
  tap(ndc: Vector2, camera: Camera): PichaZone | null;
  setToy(position: Vector3 | null): void;
  onBat: () => void;
  // ---- for the playground around her ----
  /** Walk to a spot on the floor, stop `near` short of it, then do `then` in order ('sniff' eats what is there, 'drink' laps it up). */
  goTo(x: number, z: number, near?: number, then?: (PichaAct | 'sniff' | 'drink')[]): void;
  /** Like setToy, for something on the floor: she walks after it when it gets away. */
  setPrey(position: Vector3 | null): void;
  // ---- her furniture ----
  /** The height of whatever is underfoot at (x, z) for a paw at height y, in world units. Paws, fur and shadows go by it. Default: 0 everywhere. */
  set ground(height: (x: number, z: number, y?: number) => number);
  /**
   * Where her furniture stands. `yaw` is the direction from the thing to where she stands to use it.
   * front: how far the throne's cushion reaches that way; r: the radius of the post.
   */
  settle(places: {
    throne: { x: number; z: number; yaw: number; front: number };
    post: { x: number; z: number; yaw: number; r: number };
    /** how far she may go: a circle; `home` is the part of it she spends most time on. Default: a small rug. */
    yard?: { x: number; z: number; r: number; home: number };
    /** where she goes when nobody asks: stop `near` short of it, facing it, do `then`, stay there at least `stay` seconds */
    haunts?: { name: string; x: number; z: number; at?: (from: { x: number; z: number }) => { x: number; z: number }; near: number; then: string[]; stay: number; when: () => boolean }[];
    /** what she must not walk, sit or swing her tail through: distance of p from it (negative inside), n = the way out; r: how far from (x, z) it reaches */
    solids?: { name: string; x: number; z: number; r: number; sd: (p: Vector3, n: Vector3) => number }[];
  }): void;
  /** Moves a ball (p, radius r) out of her and out of the furniture; returns how far it went. flat: along the floor only. */
  push(p: Vector3, r: number, flat: boolean): number;
  /** Something small lying about that she walks round (moved by the scene). */
  loose: Vector3 | null;
  /** Off to use it: up onto the throne, or a proper scratch. False if there is none. Any later request gets her down first. */
  visit(name: PichaPlace): boolean;
  /** What she is sitting on, or null for the floor. */
  readonly perch: 'throne' | null;
  /** What she is on her way to, on, or using. */
  readonly bound: PichaPlace | null;
  /** How far she pulls the post over (world x, z per height squared). */
  readonly lean: { x: number; z: number };
  /** The act she is in the middle of (acts, not poses) and how far along in seconds, or null. */
  readonly doing: { name: string; t: number; of: number } | null;
  /** The hand on her head is under the chin. */
  chin: boolean;
  /** She has had enough of being stroked: the tail lashes. */
  huff(): void;
  /** day: 1 in daylight, 0 at night; her pupils go by it */
  setLight(key: [number, number, number], ambient: [number, number, number], day?: number): void;
  /** Something made a sound there; loud 0..1. Her ears turn to it, and her head as well if it is loud. */
  listen(p: { x: number; z: number }, loud?: number): void;
  /** Told whenever some part of her meets something, with how hard (0..1). For sound and vibration. */
  set onFeel(f: ((what: PichaTouch, force: number) => void) | null);
  /** She blinks, twitches or dreams: worth drawing at full rate even though she stays where she is. */
  readonly stirring: boolean;
  setBelow(below: boolean): void;
  setDensity(share: number): void;
  measure(m: PichaMeasurements): void;
  makeFur(count: number): {
    add(...args: unknown[]): void;
    build(segments: number): Mesh;
  };
  /** resolves false if another layer was asked for before this one arrived */
  showLayer(
    layer: PichaLayer,
    options?: { signal?: AbortSignal; onProgress?: (share: number) => void },
  ): Promise<boolean>;
  readonly layer: PichaLayer;
  pickPart(
    renderer: WebGLRenderer,
    camera: Camera,
    x: number,
    y: number,
    width: number,
    height: number,
  ): PichaPart | null;
  clearPart(): void;
  random(): number;
  readonly pose: PichaPose | 'leap' | 'land' | 'scratch';
  readonly root: { x: number; y: number; z: number; yaw: number };
  headPoint(): Vector3;
  toWorld(local: [number, number, number]): [number, number, number];
  joint(name: string): Vector3;
  size: { B: number; L: number; H: number };
  /** `ctx` exists once she has been touched: browsers keep pages silent until then */
  purr: { on: boolean; wakeUp(): void; readonly ctx: AudioContext | null };
  /** love: 0..1, how much she is enjoying your hand right now */
  life: { auto: boolean; readonly love: number };
  dispose(): void;
}

export function createPicha(options: PichaOptions): Promise<Picha>;
