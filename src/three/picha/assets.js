// @ts-nocheck
/**
 * Loading and unpacking her files.
 *
 * Every .bin is a gzip stream: a 4-byte header length, a JSON header, then
 * integer arrays. Each array holds differences from the previous vertex, split
 * into byte planes, which is what makes it zip so small. They are fetched as
 * plain bytes and unzipped here, so the host needs no compression settings.
 *
 * Her outside (body, pads, bust and the four pictures) is what loadPicha()
 * fetches. Everything under the skin loads only when it is asked for.
 */
import bodyUrl from './assets/body.bin?url';
import padsUrl from './assets/pads.bin?url';
import bustUrl from './assets/bust.bin?url';
import musclesUrl from './assets/muscles.bin?url';
import deepUrl from './assets/deep.bin?url';
import bonesUrl from './assets/bones.bin?url';
import organsUrl from './assets/organs.bin?url';
import brainUrl from './assets/brain.bin?url';
import heartUrl from './assets/heart.bin?url';
import arteriesUrl from './assets/arteries.bin?url';
import veinsUrl from './assets/veins.bin?url';
import nervesUrl from './assets/nerves.bin?url';
import ligamentsUrl from './assets/ligaments.bin?url';
import bustMapUrl from './assets/bust.webp?url';
import faceUrl from './assets/face.webp?url';
import lidsUrl from './assets/lids.webp?url';
import irisUrl from './assets/iris.webp?url';

const get = async (url, signal) => {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
};

const bin = async (url, signal, onBytes) => {
  const res = await get(url, signal);
  const reader = res.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    onBytes(value.length);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  // a host that serves the file with Content-Encoding: gzip has already unzipped it
  if (all[0] !== 0x1f || all[1] !== 0x8b) return all.buffer;
  const unzipped = new Blob([all]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(unzipped).arrayBuffer();
};

const image = async (url, signal) => {
  const blob = await (await get(url, signal)).blob();
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  try {
    await img.decode();
  } finally {
    URL.revokeObjectURL(img.src);
  }
  return img;
};

/** Roughly what the three .bin files weigh together, for the progress figure. */
const EXPECTED = 1_393_000;

/** Fetch everything she is made of. `onProgress` gets 0..1. */
export async function loadPicha({ signal, onProgress = () => {} } = {}) {
  let got = 0;
  const bytes = (n) => onProgress(Math.min(1, (got += n) / EXPECTED));
  const [body, pads, bust, bustMap, face, lids, iris] = await Promise.all([
    bin(bodyUrl, signal, bytes),
    bin(padsUrl, signal, bytes),
    bin(bustUrl, signal, bytes),
    image(bustMapUrl, signal),
    image(faceUrl, signal),
    image(lidsUrl, signal),
    image(irisUrl, signal),
  ]);
  return { body, pads, bust, bustMap, face, lids, iris };
}

const TYPES = { Int16Array, Int8Array, Uint8Array, Uint16Array, Uint32Array };
// stored integers -> units: positions, normals, head weight, growth offsets, muscle weight, shade, fibre and vessel run
const SCALE = { P: 6000, N: 127, hw: 255, fo: 8000, mw: 200, occ: 255, uv: 250, u: 8000 };

/** Undo the packing: a plain object of typed arrays, plus whatever else the header carried. */
export function unpack(buffer) {
  const n = new DataView(buffer).getUint32(0, true);
  const { head, ...meta } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
  const arrays = {};
  for (const k in head) {
    const [type, offset, length, stride] = head[k];
    const out = new TYPES[type](length);
    const width = out.BYTES_PER_ELEMENT;
    const from = new Uint8Array(buffer, 4 + n + offset, length * width);
    const bytes = new Uint8Array(out.buffer);
    for (let q = 0; q < width; q++)
      for (let i = 0; i < length; i++) bytes[i * width + q] = from[q * length + i];
    // typed arrays wrap on overflow, exactly as the packer's differences did
    for (let i = stride; i < length; i++) out[i] += out[i - stride];
    arrays[k] = out;
    if (SCALE[k]) {
      const f = (arrays[k] = new Float32Array(length));
      for (let i = 0; i < length; i++) f[i] = out[i] / SCALE[k];
    }
  }
  return { meta, arrays };
}

/** s.. = skin, p.. = paw pads, as picha.js names them. */
export function unpackBody(body, pads) {
  const o = {};
  for (const [prefix, file] of [
    ['s', body],
    ['p', pads],
  ]) {
    const { arrays } = unpack(file);
    for (const k in arrays) o[prefix + k] = arrays[k];
  }
  return o;
}

export function unpackBust(buffer) {
  const { meta, arrays } = unpack(buffer);
  return { ...meta, mesh: { ...arrays, n: meta.nv, C: Float32Array.from(arrays.C, (v) => v / 255) } };
}

const INSIDE = {
  muscles: musclesUrl,
  deep: deepUrl,
  bones: bonesUrl,
  organs: organsUrl,
  brain: brainUrl,
  heart: heartUrl,
  arteries: arteriesUrl,
  veins: veinsUrl,
  nerves: nervesUrl,
  ligaments: ligamentsUrl,
};
const SIZES = {
  muscles: 703,
  deep: 486,
  bones: 1354,
  organs: 1528,
  brain: 254,
  heart: 75,
  arteries: 235,
  veins: 224,
  nerves: 336,
  ligaments: 164,
};

/** Fetch some of her insides by name. `onProgress` gets 0..1 over the lot. */
export async function loadInside(names, { signal, onProgress = () => {} } = {}) {
  const total = names.reduce((a, n) => a + SIZES[n] * 1000, 0);
  let got = 0;
  const files = await Promise.all(
    names.map((n) => bin(INSIDE[n], signal, (b) => onProgress(Math.min(1, (got += b) / total)))),
  );
  return Object.fromEntries(names.map((n, i) => [n, unpack(files[i]).arrays]));
}
