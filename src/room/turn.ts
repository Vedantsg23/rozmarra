/** Turning on a lathe: a profile with rounded corners, spun around the middle. */
import * as THREE from "three";

/** A corner of the profile: how far from the middle, how high, and how round. */
export type Corner = [r: number, y: number, round?: number];

/** The profile with its corners rounded, as points close enough to look smooth. */
export function profile(corners: Corner[], steps = 6): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  corners.forEach(([r, y, round = 0], i) => {
    const p = new THREE.Vector2(r, y),
      a = corners[i - 1],
      b = corners[i + 1];
    if (!round || !a || !b) return void out.push(p);
    const da = new THREE.Vector2(a[0], a[1]).sub(p),
      db = new THREE.Vector2(b[0], b[1]).sub(p);
    const half = Math.acos(THREE.MathUtils.clamp(da.dot(db) / (da.length() * db.length()), -1, 1)) / 2;
    if (half > 1.55) return void out.push(p);
    const cut = Math.min(round / Math.tan(half), da.length() * 0.49, db.length() * 0.49);
    const s = p.clone().add(da.setLength(cut)),
      e = p.clone().add(db.setLength(cut));
    for (let k = 0; k <= steps; k++) {
      // a quadratic curve is close enough to an arc
      const t = k / steps;
      out.push(
        new THREE.Vector2(
          (1 - t) ** 2 * s.x + 2 * t * (1 - t) * p.x + t * t * e.x,
          (1 - t) ** 2 * s.y + 2 * t * (1 - t) * p.y + t * t * e.y,
        ),
      );
    }
  });
  return out;
}

/** Spin a profile. The second texture coordinate follows the length of the profile. */
export function turn(corners: Corner[], segments = 96, steps = 6): THREE.BufferGeometry {
  const pts = profile(corners, steps).filter((p, i, a) => !i || p.distanceTo(a[i - 1]) > 1e-5);
  const g = new THREE.LatheGeometry(pts, segments),
    len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, len[i % pts.length]);
  return g;
}

/** A tube along points, for wire, string and handles. */
export function wire(points: [number, number, number][], radius: number, closed = false, segments = 96, sides = 12) {
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      closed,
      "centripetal",
    ),
    segments,
    radius,
    sides,
    closed,
  );
}

/** A flat strip of metal bent along points in the x/y plane, `width` across and `thick` through. */
export function strip(points: [number, number][], width: number, thick: number, segments = 80) {
  const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
      false,
      "centripetal",
    ),
    n = segments + 1;
  // across: both flat sides, with the edges rounded off
  const across: [number, number, number, number][] = [],
    r = thick / 2,
    w = width / 2 - r;
  for (const [side, from] of [
    [1, -Math.PI / 2],
    [-1, Math.PI / 2],
  ] as const)
    for (let k = 0; k <= 6; k++) {
      const a = from + (k / 6) * Math.PI;
      across.push([Math.sin(a) * r * 1, side * w + Math.cos(a) * r, Math.sin(a), Math.cos(a)]);
    }
  across.push([...across[0]]);
  const pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    m = across.length,
    p = new THREE.Vector3(),
    t = new THREE.Vector3(),
    len = curve.getLength();
  for (let i = 0; i < n; i++) {
    curve.getPointAt(i / segments, p);
    curve.getTangentAt(i / segments, t);
    for (const [a, z, na, nz] of across) {
      pos.push(p.x - t.y * a, p.y + t.x * a, z);
      nor.push(-t.y * na, t.x * na, nz);
      uv.push((i / segments) * len, z + a);
    }
  }
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j;
      idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A smooth body along the x axis: at each station a rounded box `h` high and `w` deep, its middle at `y`. Both ends are closed. */
export function loft(stations: { x: number; y?: number; w: number; h: number; round?: number }[], sides = 32, steps = 6) {
  const pts: { x: number; y: number; w: number; h: number; round: number }[] = [],
    full = stations.map((s) => ({ y: 0, round: 0.4, ...s }));
  const curve = (k: "x" | "y" | "w" | "h" | "round") => {
    // Catmull-Rom through the stations, one value at a time
    const v = full.map((s) => s[k]);
    return (t: number) => {
      const i = Math.min(v.length - 2, Math.floor(t)),
        f = t - i,
        a = v[Math.max(0, i - 1)],
        b = v[i],
        c = v[i + 1],
        d = v[Math.min(v.length - 1, i + 2)];
      return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
    };
  };
  const [x, y, w, h, round] = (["x", "y", "w", "h", "round"] as const).map(curve);
  const last = (full.length - 1) * steps;
  for (let i = 0; i <= last; i++) {
    const t = i / steps;
    pts.push({ x: x(t), y: y(t), w: Math.max(0.001, w(t)), h: Math.max(0.001, h(t)), round: THREE.MathUtils.clamp(round(t), 0.02, 0.5) });
  }
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    m = sides + 1;
  for (const p of pts)
    for (let j = 0; j <= sides; j++) {
      // a superellipse: 0.5 is an ellipse, smaller is squarer
      const a = (j / sides) * Math.PI * 2,
        e = 2 * p.round,
        c = Math.cos(a),
        s = Math.sin(a);
      pos.push(p.x, p.y + (Math.sign(s) * Math.abs(s) ** e * p.h) / 2, (Math.sign(c) * Math.abs(c) ** e * p.w) / 2);
      uv.push(p.x, (j / sides) * (p.w + p.h) * 2);
    }
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * m + j;
      idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1);
    }
  for (const [end, dir] of [
    [0, 1],
    [pts.length - 1, -1],
  ] as const) {
    const c = pos.length / 3,
      p = pts[end];
    pos.push(p.x, p.y, 0);
    uv.push(p.x, 0);
    for (let j = 0; j < sides; j++) {
      const a = end * m + j;
      dir > 0 ? idx.push(c, a, a + 1) : idx.push(c, a + 1, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // close the seam
  const n = g.attributes.normal,
    v = new THREE.Vector3(),
    q = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    v.fromBufferAttribute(n, i * m)
      .add(q.fromBufferAttribute(n, i * m + sides))
      .normalize();
    n.setXYZ(i * m, v.x, v.y, v.z);
    n.setXYZ(i * m + sides, v.x, v.y, v.z);
  }
  return g;
}

/** Shade the parts of a shape the light of the room can't reach. 1 is open, 0 is black. */
export function shade(g: THREE.BufferGeometry, f: (p: THREE.Vector3, n: THREE.Vector3) => number) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    v = new THREE.Vector3(),
    w = new THREE.Vector3(),
    out = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) out[i] = f(v.fromBufferAttribute(p, i), w.fromBufferAttribute(n, i));
  g.setAttribute("shade", new THREE.BufferAttribute(out, 1));
  return g;
}
