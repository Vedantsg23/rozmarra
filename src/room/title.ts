/** The names of the rooms, lettered on the wall the way a sign painter does it: a face, a thin gap, and a shade. */
import * as THREE from "three";
import { rng } from "./noise";

/** `dim` is how much of its own light a title gets in a dark room, so that it can still be read. `keep` leaves room beside it on a tall screen. */
export type Title = { latin: string[]; hindi: string; face: string; shade: string; dim?: number; keep?: number };
export type Lettering = {
  tTitle: { value: THREE.Texture | null };
  uTitle: { value: THREE.Vector4 };
  uFace: { value: THREE.Color };
  uShade: { value: THREE.Color };
  uDim: { value: number };
};

const DECK = "'Rozha One', serif";

const SIZE = 300,
  GAP = SIZE * 0.24,
  PAD = 46;

/** The ways a title can be set: both scripts on one line, or one above the other. */
export const settings = (t: Title): string[][][] => [
  [[t.latin.join(" "), t.hindi]],
  [[t.latin.join(" ")], [t.hindi]],
  ...(t.latin.length > 1 ? [[...t.latin.map((l) => [l]), [t.hindi]]] : []),
];

/** Draw a title in rows. Returns the picture, its shape, and where its lowest line of letters stands. */
export function letter(rows: string[][]) {
  const cv = document.createElement("canvas"),
    c = cv.getContext("2d")!;
  const pen = () => {
    c.font = `400 ${SIZE}px ${DECK}`;
    c.lineJoin = "round";
  };
  pen();
  const size = rows.map((r) => {
    const m = r.map((w) => c.measureText(w));
    return {
      wide: m.reduce((n, k, i) => n + k.width + (i ? GAP : 0), 0),
      up: Math.max(...m.map((k) => k.actualBoundingBoxAscent)),
      down: Math.max(...m.map((k) => k.actualBoundingBoxDescent)),
    };
  });
  const at: number[] = [];
  size.forEach((s, i) => at.push(i ? at[i - 1] + Math.max(SIZE * 0.84, size[i - 1].down + s.up + SIZE * 0.1) : PAD + s.up));
  const last = size.length - 1;
  cv.width = Math.ceil(Math.max(...size.map((s) => s.wide)) + PAD * 2);
  cv.height = Math.ceil(at[last] + size[last].down + PAD);
  c.fillStyle = "#000";
  c.fillRect(0, 0, cv.width, cv.height);
  pen();
  const each = (f: (w: string, x: number, y: number) => void) =>
    rows.forEach((r, i) => {
      let x = PAD;
      for (const w of r) {
        f(w, x, at[i]);
        x += c.measureText(w).width + GAP;
      }
    });
  c.fillStyle = "#0f0";
  for (let k = 7; k <= 19; k++) each((w, x, y) => c.fillText(w, x + k, y + k));
  c.strokeStyle = c.fillStyle = "#000";
  c.lineWidth = 12;
  each((w, x, y) => {
    c.strokeText(w, x, y);
    c.fillText(w, x, y);
  });
  c.fillStyle = "#f00";
  each((w, x, y) => c.fillText(w, x, y));
  // a loaded brush leaves its edge a little uneven
  const r = rng(cv.width);
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 480; i++) {
    c.globalAlpha = 0.12 + r() * 0.3;
    c.beginPath();
    c.ellipse(r() * cv.width, r() * cv.height, 1 + r() * 9, 0.7 + r() * 1.6, 0, 0, 7);
    c.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 8;
  tex.premultiplyAlpha = true;
  return {
    tex,
    ratio: cv.width / cv.height,
    base: at[last] / cv.height,
    pad: PAD / cv.width,
    em: SIZE / cv.height,
    drop: size[last].down / cv.height,
  };
}

export const blank = (): Lettering => ({
  tTitle: { value: null },
  uTitle: { value: new THREE.Vector4(0, 0, 0, 0) },
  uFace: { value: new THREE.Color() },
  uShade: { value: new THREE.Color() },
  uDim: { value: 0 },
});
