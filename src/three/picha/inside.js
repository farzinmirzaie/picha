// @ts-nocheck
/**
 * Under the coat: muscles, bones, organs, vessels and nerves.
 *
 * Loaded on demand by picha.showLayer(); a visitor who never looks inside
 * downloads none of this. Every mesh rides the same skeleton, muscle and growth
 * uniforms as the skin, so it all moves with whatever she is doing.
 */
import * as THREE from 'three';
import * as Gr from './growth.js';
import { loadInside } from './assets.js';
import { ANAT_VS, anatFS, INNER_VS, innerFS, GHOST_VS, ghostFS } from './inside-shaders.js';
import { info } from './part-notes.js';
import PARTS from './parts.json';

// what each layer shows; the names with a file behind them are fetched the first time
const SHOW = {
  muscles: ['muscles', 'core'],
  deep: ['deep', 'bones', 'ligaments'],
  bones: ['bones', 'ligaments'],
  organs: ['organs', 'boneGhost', 'skinGhost'],
  vessels: ['arteries', 'veins', 'heart', 'boneGhost', 'skinGhost'],
  nerves: ['nerves', 'brain', 'boneGhost', 'skinGhost'],
};
const KIND = {
  bones: 'bone',
  muscles: 'muscle',
  deep: 'muscle',
  organs: 'organ',
  brain: 'organ',
  heart: 'organ',
  arteries: 'artery',
  veins: 'vein',
  nerves: 'nerve',
  ligaments: 'lig',
};
const filesOf = (layer) =>
  [...new Set(SHOW[layer].map((n) => (n === 'boneGhost' ? 'bones' : n)))].filter((n) => KIND[n]);
/** finger width, in css pixels, searched around a tap */
const REACH = 22;

export function createInside({ skin, group, U, SKIN, LIT, SHD, unit, zipMu }) {
  const files = {};
  const mesh = {};
  const fitted = new Set();
  let shown = [];

  const add = (name, geometry, material, order = 0) => {
    const o = new THREE.Mesh(geometry, material);
    o.frustumCulled = false;
    o.visible = false;
    o.renderOrder = order;
    if (!order) o.layers.enable(1); // layer 1 is what a tap can hit
    group.add(o);
    mesh[name] = o;
  };
  const geometry = (d) => {
    const G = new THREE.BufferGeometry();
    const at = (k, a, n, norm) => G.setAttribute(k, new THREE.BufferAttribute(a, n, norm));
    at('position', new Float32Array(d.P.length), 3);
    at('normal', d.N, 3);
    at('si', d.si, 4);
    at('sw', unit(d.sw), 4);
    at('aid', Float32Array.from(d.id), 1);
    if (d.mu) {
      at('mu', zipMu(d.mu, d.mw), 4);
      at('uv4', d.uv, 4);
      at('ao', d.occ, 1);
    } else at('col', d.col, 3, true);
    if (d.u) {
      at('tu', d.u, 1);
      at('an', Float32Array.from(d.an), 1);
    }
    G.setIndex(new THREE.BufferAttribute(d.I, 1));
    return G;
  };
  const solid = (kind) => {
    const deepKind = kind === 'bone' || kind === 'muscle' || kind === 'core';
    return new THREE.ShaderMaterial({
      uniforms: U,
      side: kind === 'bone' ? THREE.FrontSide : THREE.DoubleSide,
      vertexShader: SKIN + (deepKind ? ANAT_VS(kind) : INNER_VS),
      fragmentShader: LIT + SHD + (deepKind ? anatFS(kind) : innerFS(kind)),
    });
  };
  const ghost = (core, colour, lo, hi) =>
    new THREE.ShaderMaterial({
      uniforms: { ...U, uC: { value: new THREE.Color(colour) }, uA2: { value: new THREE.Vector2(lo, hi) } },
      transparent: true,
      depthWrite: false,
      vertexShader: SKIN + GHOST_VS(core),
      fragmentShader: ghostFS,
    });
  // fit a part to her current measurements, once per change of size
  const fit = (n) => {
    const d = files[n];
    if (!d || fitted.has(n)) return;
    fitted.add(n);
    const p = mesh[n].geometry.attributes.position;
    Gr.apply(d.P, d.fo ?? null, d.hw, p.array);
    p.needsUpdate = true;
  };

  const probe = new THREE.WebGLRenderTarget(REACH, REACH);
  const px = new Uint8Array(REACH * REACH * 4);

  return {
    /** Fetch and build whatever `layer` still lacks. */
    async load(layer, options) {
      const need = filesOf(layer).filter((n) => !files[n]);
      if (need.length) {
        const got = await loadInside(need, options);
        for (const n of need) {
          if (files[n]) continue;
          files[n] = got[n];
          add(n, geometry(got[n]), solid(KIND[n]));
          if (n === 'bones') add('boneGhost', mesh.bones.geometry, ghost(false, '#fff6e6', 0.02, 0.3), 5);
        }
      }
      if (!mesh.core) {
        add('core', skin, solid('core'));
        add('skinGhost', skin, ghost(true, '#fff4ee', 0.02, 0.34), 5);
      }
    },
    show(layer) {
      shown = SHOW[layer] ?? [];
      if (layer in SHOW) filesOf(layer).forEach(fit);
      for (const n in mesh) mesh[n].visible = shown.includes(n);
    },
    refit() {
      fitted.clear();
      shown.forEach((n) => fit(n === 'boneGhost' ? 'bones' : n));
    },
    /** The part nearest a tap at css pixel x, y; -1 for none. Ids are drawn as colours into a small square. */
    pick(renderer, cam, x, y, width, height) {
      const v = cam.view?.enabled ? { ...cam.view } : null;
      const layers = cam.layers.mask;
      cam.setViewOffset(
        width,
        height,
        (v?.offsetX ?? 0) + x - REACH / 2,
        (v?.offsetY ?? 0) + y - REACH / 2,
        REACH,
        REACH,
      );
      cam.layers.set(1);
      U.uPick.value = 1;
      const clear = renderer.getClearAlpha();
      renderer.setRenderTarget(probe);
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.render(group, cam);
      renderer.readRenderTargetPixels(probe, 0, 0, REACH, REACH, px);
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(clear);
      U.uPick.value = 0;
      cam.layers.mask = layers;
      if (v) cam.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
      else cam.clearViewOffset();
      let best = -1;
      let near = Infinity;
      for (let i = 0; i < REACH * REACH; i++) {
        const id = px[i * 4] + px[i * 4 + 1] * 256 - 1;
        const d = Math.hypot((i % REACH) - REACH / 2 + 0.5, Math.floor(i / REACH) - REACH / 2 + 0.5);
        if (id >= 0 && d < near) [best, near] = [id, d];
      }
      return PARTS[best] ? best : -1;
    },
    /** Light one part up and fade what hides it. */
    choose(id, layer) {
      const part = PARTS[id];
      U.uHi.value = U.uSel.value = part ? id : -1;
      U.uFade.value = part && part[1] !== 'bone' && layer !== 'muscles' ? 1 : 0;
      return part ? { name: part[0], system: part[1], note: info(part[0]) } : null;
    },
    dispose: () => probe.dispose(),
  };
}
