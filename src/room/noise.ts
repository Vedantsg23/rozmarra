/** Small tileable noise, and the textures made from it. Nothing on this site is downloaded as a picture. */
import * as THREE from "three";

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise that repeats after `px` by `py` cells. */
export function grid(px: number, py: number, seed: number) {
  const r = rng(seed),
    v = Float32Array.from({ length: px * py }, r);
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = s(x - xi),
      fy = s(y - yi);
    const at = (a: number, b: number) => v[(((b % py) + py) % py) * px + (((a % px) + px) % px)];
    return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
  };
}

/** Several layers of noise, tileable over 0..1. */
export function layers(cells: [number, number], octaves: number, seed: number, fade = 0.5) {
  const g = Array.from({ length: octaves }, (_, o) => grid(cells[0] << o, cells[1] << o, seed + o * 17));
  return (u: number, v: number) => {
    let sum = 0,
      amp = 1,
      total = 0;
    g.forEach((n, o) => {
      sum += amp * n(u * (cells[0] << o), v * (cells[1] << o));
      total += amp;
      amp *= fade;
    });
    return sum / total;
  };
}

type Heights = (u: number, v: number) => number;

function texture(data: Uint8ClampedArray, size: number, color: boolean) {
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** A bump map drawn as heights, turned into a normal map. `alpha` can carry a second map along. */
export function normals(size: number, h: Heights, strength: number) {
  const a = new Float32Array(size * size),
    out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) a[y * size + x] = h(x / size, y / size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (i: number, j: number) => a[((j + size) % size) * size + ((i + size) % size)];
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength * size * 0.5,
        dy = (at(x, y + 1) - at(x, y - 1)) * strength * size * 0.5,
        l = 1 / Math.hypot(dx, dy, 1),
        k = (y * size + x) * 4;
      out[k] = 127.5 * (1 - dx * l);
      out[k + 1] = 127.5 * (1 - dy * l);
      out[k + 2] = 127.5 * (1 + l);
      out[k + 3] = 255;
    }
  return texture(out, size, false);
}

/** A map of one value per point, for roughness and the like (three.js reads roughness from green). */
export function values(size: number, h: Heights) {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      out[k] = out[k + 1] = out[k + 2] = 255 * h(x / size, y / size);
      out[k + 3] = 255;
    }
  return texture(out, size, false);
}

/** A colour map. The function returns red, green and blue as 0..255. */
export function colors(size: number, c: (u: number, v: number) => [number, number, number]) {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4,
        p = c(x / size, y / size);
      out[k] = p[0];
      out[k + 1] = p[1];
      out[k + 2] = p[2];
      out[k + 3] = 255;
    }
  return texture(out, size, true);
}
