/** Lunch. */
import * as THREE from "three";
import { layers, normals, rng } from "../room/noise";
import { shade } from "../room/turn";
import { dress, make } from "./materials";

const R = 0.685; // the inside of a box
const paint = (size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  draw(cv.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
/** Scatter copies of a shape. `place` moves a helper to where copy `i` goes and may return its colour. */
function scatter(g: THREE.BufferGeometry, m: THREE.Material, n: number, place: (o: THREE.Object3D, i: number) => THREE.Color | void) {
  const mesh = new THREE.InstancedMesh(g, m, n),
    o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(1);
    const c = place(o, i);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (c) mesh.setColorAt(i, c);
  }
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** A disc with a gently uneven top, darker towards the wall of the box. */
function bed(height: (x: number, z: number) => number, round = 72, rows = 26) {
  const g = new THREE.CircleGeometry(R, round, 0, Math.PI * 2),
    pos: number[] = [0, height(0, 0), 0],
    uv = [0.5, 0.5],
    idx: number[] = [];
  for (let j = 1; j <= rows; j++)
    for (let i = 0; i <= round; i++) {
      const a = (i / round) * Math.PI * 2,
        r = (R * j) / rows,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      pos.push(x, height(x, z), z);
      uv.push(0.5 + x / (2 * R), 0.5 + z / (2 * R));
    }
  const at = (j: number, i: number) => 1 + (j - 1) * (round + 1) + i;
  for (let i = 0; i < round; i++) idx.push(0, at(1, i + 1), at(1, i));
  for (let j = 1; j < rows; j++)
    for (let i = 0; i < round; i++) idx.push(at(j, i), at(j, i + 1), at(j + 1, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i));
  g.setIndex(idx);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return shade(g, (p) => 1 - 0.6 * THREE.MathUtils.smoothstep(Math.hypot(p.x, p.z), R - 0.22, R));
}
const edge = (x: number, z: number) => 1 - 0.55 * THREE.MathUtils.smoothstep(Math.hypot(x, z), R - 0.25, R);
/** A spot in the box, evenly spread. */
const spot = (r: () => number, max = R - 0.05): [number, number] => {
  const a = r() * 6.2832,
    d = Math.sqrt(r()) * max;
  return [Math.cos(a) * d, Math.sin(a) * d];
};

const herb = (() => {
  let m: THREE.MeshStandardMaterial | null = null;
  return () => (m ??= dress(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, side: THREE.DoubleSide })));
})();
function leaf() {
  // a torn bit of coriander
  const s = new THREE.Shape();
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI * 2,
      r = 0.05 * (0.72 + 0.34 * Math.cos(a * 3) + 0.16 * Math.cos(a * 9));
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ShapeGeometry(s, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}
const greens = ["#3f7a24", "#54952e", "#2f6420"];

export function rice(fine: boolean) {
  const out = new THREE.Group(),
    r = rng(3),
    bumps = layers([4, 4], 3, 8),
    top = (x: number, z: number) => 0.47 - 0.16 * ((x * x + z * z) / (R * R)) + 0.07 * (bumps(x + 1, z + 1) - 0.5);
  out.add(
    make(
      bed((x, z) => top(x, z) - 0.03),
      dress(new THREE.MeshStandardMaterial({ color: "#a8987a", roughness: 0.9 })),
      false,
    ),
  );
  const g = new THREE.CapsuleGeometry(0.0125, 0.062, fine ? 3 : 2, fine ? 7 : 5),
    white = new THREE.Color("#fffaf0"),
    warm = new THREE.Color("#efe2c4");
  g.rotateZ(Math.PI / 2);
  // cooked grains are plump and a little bent
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 1.12 + p.getX(i) ** 2 * 2.2);
  g.computeVertexNormals();
  out.add(
    scatter(
      g,
      dress(
        new THREE.MeshPhysicalMaterial({
          color: "#ffffff",
          roughness: 0.42,
          sheen: 0.4,
          sheenColor: new THREE.Color("#fff3dc"),
          sheenRoughness: 0.6,
        }),
      ),
      fine ? 3000 : 1500,
      (o) => {
        const [x, z] = spot(r, R - 0.045),
          lift = r();
        o.position.set(x, top(x, z) - 0.028 + lift * 0.05, z);
        o.rotation.set((r() - 0.5) * 0.9, r() * 6.28, (r() - 0.5) * (0.5 + lift));
        o.scale.setScalar(0.88 + r() * 0.3);
        return white
          .clone()
          .lerp(warm, r() * 0.6)
          .multiplyScalar(edge(x, z) * (0.42 + 0.58 * lift));
      },
    ),
  );
  // a few cumin seeds
  const seed = new THREE.SphereGeometry(0.01, 6, 5);
  seed.scale(2.4, 0.8, 0.8);
  out.add(
    scatter(seed, dress(new THREE.MeshStandardMaterial({ color: "#5d3a1c", roughness: 0.6 })), 26, (o) => {
      const [x, z] = spot(r, R - 0.12);
      o.position.set(x, top(x, z) + 0.03, z);
      o.rotation.set(0, r() * 6.28, r() * 0.6 - 0.3);
    }),
  );
  return out;
}

export function dal() {
  const out = new THREE.Group(),
    r = rng(12),
    soft = layers([6, 6], 4, 30),
    level = 0.44,
    meniscus = (x: number, z: number) => 0.022 * THREE.MathUtils.smoothstep(Math.hypot(x, z), R - 0.05, R);
  const map = paint(1024, (c, s) => {
    c.fillStyle = "#e0a021";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 1500; i++) {
      const x = r() * s,
        y = r() * s,
        k = 5 + r() * 9;
      c.fillStyle = r() < 0.55 ? `rgba(250,196,62,${0.1 + r() * 0.22})` : `rgba(176,104,10,${0.06 + r() * 0.16})`;
      c.beginPath();
      c.ellipse(x, y, k, k * (0.6 + r() * 0.4), r() * 3, 0, 7);
      c.fill();
    }
    // ghee, red with chilli, gathers in pools
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * s * 0.42,
        x = s / 2 + Math.cos(a) * d,
        y = s / 2 + Math.sin(a) * d,
        k = 7 + r() * r() * 62,
        g = c.createRadialGradient(x, y, k * 0.2, x, y, k);
      g.addColorStop(0, "rgba(206,74,8,.62)");
      g.addColorStop(0.82, "rgba(222,96,10,.55)");
      g.addColorStop(1, "rgba(150,50,4,0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, k, 0, 7);
      c.fill();
    }
  });
  const m = dress(
    new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.34,
      clearcoat: 1,
      clearcoatRoughness: 0.07,
      normalMap: normals(256, (u, v) => soft(u, v), 0.02),
    }),
  );
  m.normalScale.setScalar(0.7);
  m.clearcoatNormalMap = normals(256, (u, v) => soft(u * 1, v * 1), 0.006);
  out.add(
    make(
      bed((x, z) => level + meniscus(x, z) + 0.004 * (soft(x + 1, z + 1) - 0.5)),
      m,
      false,
    ),
  );
  const seed = new THREE.SphereGeometry(0.011, 7, 5);
  seed.scale(2.3, 0.8, 0.9);
  out.add(
    scatter(seed, dress(new THREE.MeshStandardMaterial({ color: "#4a2b12", roughness: 0.45 })), 70, (o) => {
      const [x, z] = spot(r, 0.5);
      o.position.set(x, level + 0.004, z);
      o.rotation.y = r() * 6.28;
    }),
  );
  out.add(
    scatter(leaf(), herb(), 22, (o) => {
      const [x, z] = spot(r, 0.55);
      o.position.set(x, level + 0.012, z);
      o.rotation.set((r() - 0.5) * 0.4, r() * 6.28, (r() - 0.5) * 0.4);
      o.scale.setScalar(0.7 + r() * 0.7);
      return new THREE.Color(greens[Math.floor(r() * 3)]);
    }),
  );
  // one dried red chilli, fried whole
  const path = new THREE.CatmullRomCurve3(
      [
        [-0.3, 0, 0.1],
        [-0.12, 0.03, 0.02],
        [0.08, 0.03, 0.05],
        [0.25, 0.01, 0.16],
      ].map((v) => new THREE.Vector3(...(v as [number, number, number]))),
    ),
    pod = new THREE.TubeGeometry(path, 40, 1, 10),
    q = pod.attributes.position,
    c = new THREE.Vector3(),
    v = new THREE.Vector3();
  for (let i = 0; i < q.count; i++) {
    const k = Math.floor(i / 11) / 40;
    path.getPointAt(k, c);
    v.fromBufferAttribute(q, i)
      .sub(c)
      .multiplyScalar(0.05 * Math.sin(Math.PI * Math.min(1, k * 0.86 + 0.16)) ** 0.7 * (1 + 0.16 * Math.sin(k * 40)));
    q.setXYZ(i, c.x + v.x, c.y + v.y * 0.75, c.z + v.z);
  }
  pod.computeVertexNormals();
  const chilli = make(
    pod,
    dress(new THREE.MeshPhysicalMaterial({ color: "#8d130d", roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 })),
  );
  chilli.position.set(0.02, level + 0.012, 0.08);
  chilli.rotation.y = 0.5;
  out.add(chilli);
  return out;
}

export function okra() {
  const out = new THREE.Group(),
    r = rng(44),
    bumps = layers([4, 4], 3, 2),
    top = (x: number, z: number) => 0.44 - 0.1 * ((x * x + z * z) / (R * R)) + 0.09 * (bumps(x + 1, z + 1) - 0.5);
  out.add(
    make(
      bed((x, z) => top(x, z) - 0.09),
      dress(new THREE.MeshStandardMaterial({ color: "#3b3a12", roughness: 0.8 })),
      false,
    ),
  );
  const ring = (a: number) => 0.088 * (1 + 0.1 * Math.cos(a * 5)),
    s = new THREE.Shape();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    i ? s.lineTo(Math.cos(a) * ring(a), Math.sin(a) * ring(a)) : s.moveTo(ring(0), 0);
  }
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.07,
    bevelEnabled: true,
    bevelSize: 0.006,
    bevelThickness: 0.006,
    bevelSegments: 2,
    curveSegments: 4,
  });
  g.translate(0, 0, -0.035);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute,
    p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 0.21, 0.5 + p.getZ(i) / 0.21);
  // the cut face: five chambers with a seed in each
  const face = paint(256, (c, w) => {
    c.fillStyle = "#b9c25a";
    c.fillRect(0, 0, w, w);
    c.translate(w / 2, w / 2);
    const glow = c.createRadialGradient(0, 0, 10, 0, 0, 112);
    glow.addColorStop(0, "#e3e0a0");
    glow.addColorStop(0.75, "#b3c15a");
    glow.addColorStop(1, "#6d8a2a");
    c.fillStyle = glow;
    c.fillRect(-w / 2, -w / 2, w, w);
    for (let i = 0; i < 5; i++) {
      c.save();
      c.rotate((i / 5) * Math.PI * 2);
      c.fillStyle = "#5f6a22";
      c.beginPath();
      c.ellipse(50, 0, 30, 20, 0, 0, 7);
      c.fill();
      c.fillStyle = "#efe6c0";
      c.beginPath();
      c.arc(54, 0, 14, 0, 7);
      c.fill();
      c.fillStyle = "rgba(140,110,50,.4)";
      c.beginPath();
      c.arc(58, 5, 9, 0, 7);
      c.fill();
      c.restore();
    }
  });
  const oily = { roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.25 };
  const mats = [
    dress(new THREE.MeshPhysicalMaterial({ map: face, ...oily })),
    dress(new THREE.MeshPhysicalMaterial({ color: "#4f7a22", ...oily })),
  ];
  const many = new THREE.InstancedMesh(g, mats, 95),
    o = new THREE.Object3D(),
    tone = new THREE.Color();
  for (let i = 0; i < 95; i++) {
    const layer = i < 40 ? 0 : 1,
      [x, z] = spot(r, R - 0.1);
    o.position.set(x, top(x, z) - 0.075 + layer * 0.055 + r() * 0.03, z);
    o.rotation.set((r() - 0.5) * 1.5, r() * 6.28, (r() - 0.5) * 1.5);
    const k = 0.8 + r() * 0.4;
    o.scale.set(k, 0.7 + r() * 0.9, k);
    o.updateMatrix();
    many.setMatrixAt(i, o.matrix);
    many.setColorAt(
      i,
      tone
        .set(r() < 0.25 ? "#d9b27a" : "#ffffff")
        .lerp(new THREE.Color("#c98d3a"), r() * 0.25)
        .multiplyScalar(edge(x, z) * (layer ? 1 : 0.6)),
    );
  }
  many.castShadow = many.receiveShadow = true;
  out.add(many);
  // slivers of fried onion, and red chilli powder clinging to things
  const sliver = new THREE.TorusGeometry(0.075, 0.011, 5, 14, 2.2);
  out.add(
    scatter(sliver, dress(new THREE.MeshPhysicalMaterial({ color: "#a8652a", ...oily })), 26, (q) => {
      const [x, z] = spot(r, R - 0.12);
      q.position.set(x, top(x, z) + 0.02, z);
      q.rotation.set(Math.PI / 2 + (r() - 0.5) * 1.4, r() * 6, r() * 6);
    }),
  );
  out.add(
    scatter(leaf(), herb(), 16, (q) => {
      const [x, z] = spot(r, 0.5);
      q.position.set(x, top(x, z) + 0.045, z);
      q.rotation.set((r() - 0.5) * 0.9, r() * 6.28, (r() - 0.5) * 0.9);
      q.scale.setScalar(0.8 + r() * 0.6);
      return new THREE.Color(greens[Math.floor(r() * 3)]);
    }),
  );
  return out;
}

export function roti() {
  const out = new THREE.Group(),
    r = rng(91),
    soft = layers([5, 5], 4, 70),
    map = paint(1024, (c, s) => {
      c.fillStyle = "#dcb981";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) {
        c.fillStyle = r() < 0.5 ? `rgba(255,236,196,${0.05 + r() * 0.12})` : `rgba(170,120,60,${0.04 + r() * 0.1})`;
        const k = 3 + r() * 16;
        c.beginPath();
        c.ellipse(r() * s, r() * s, k, k * 0.7, r() * 3, 0, 7);
        c.fill();
      }
      // where it puffed up and touched the pan
      for (let i = 0; i < 96; i++) {
        const a = r() * 6.28,
          d = Math.sqrt(r()) * s * 0.47,
          x = s / 2 + Math.cos(a) * d,
          y = s / 2 + Math.sin(a) * d,
          k = 7 + r() * r() * 58;
        for (let j = 0; j < 7; j++) {
          const g = c.createRadialGradient(x, y, 0, x, y, k * (0.6 + j * 0.12));
          g.addColorStop(0, `rgba(${84 - j * 4},${38},${12},${0.3})`);
          g.addColorStop(1, "rgba(150,86,34,0)");
          c.fillStyle = g;
          c.beginPath();
          c.ellipse(x + (r() - 0.5) * k * 0.7, y + (r() - 0.5) * k * 0.7, k, k * (0.55 + r() * 0.4), r() * 3, 0, 7);
          c.fill();
        }
      }
    });
  const skin = dress(
    new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.62,
      sheen: 0.3,
      sheenColor: new THREE.Color("#ffe9c4"),
      clearcoat: 0.18,
      clearcoatRoughness: 0.4,
      normalMap: normals(256, (u, v) => soft(u, v), 0.03),
    }),
  );
  for (let k = 0; k < 6; k++) {
    // a disc that is thin at the edge and never quite flat
    const rows = 14,
      round = 72,
      pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      big = 0.66 - r() * 0.03,
      off = r() * 9;
    const y = (x: number, z: number) =>
      0.022 * (soft((x + off) * 0.7, (z + off) * 0.7) - 0.5) * 2.4 + 0.012 * Math.sin(3 * Math.atan2(z, x) + off) * Math.hypot(x, z) ** 2;
    for (const up of [1, -1])
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= round; i++) {
          const a = (i / round) * Math.PI * 2,
            d = ((big * j) / rows) * (1 + 0.012 * Math.sin(a * 5 + off)),
            x = Math.cos(a) * d,
            z = Math.sin(a) * d;
          pos.push(x, y(x, z) + up * 0.013 * Math.sqrt(1 - (j / rows) ** 6), z);
          uv.push(0.5 + (x / big) * 0.49, 0.5 + (z / big) * 0.49 * up);
        }
    const n = (rows + 1) * (round + 1);
    for (let s = 0; s < 2; s++)
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < round; i++) {
          const a = s * n + j * (round + 1) + i,
            b = a + round + 1;
          s ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    shade(g, (p, m) => (m.y < 0 ? 0.3 : 1) * (k === 5 ? 1 - 0.3 * THREE.MathUtils.smoothstep(Math.hypot(p.x, p.z), 0.45, 0.68) : 0.45));
    const one = make(g, skin);
    one.position.set((r() - 0.5) * 0.03, 0.34 + k * 0.031, (r() - 0.5) * 0.03);
    one.rotation.y = r() * 6.28;
    out.add(one);
  }
  return out;
}
