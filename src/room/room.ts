/** One room: two-tone painted walls, a mosaic counter, and what the shiny things in it reflect. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { LAMPLIGHT, noLamps, type Lamps } from "./light";
import { layers, normals, rng, values } from "./noise";
import { DEEP, EYE, GAP, HALF, LINE, SLAB, type RoomSpec } from "./rooms";
import { blank, type Lettering } from "./title";

/** Layers: 0 is seen by everyone, 1 only by the reflections, 2 by everyone but the mirror in the counter. */
export const ONLY_REFLECTED = 1,
  NOT_MIRRORED = 2;

export const lin = (c: string, k = 1) => new THREE.Color(c).multiplyScalar(k);

/** Textures every room shares. */
export type Shared = {
  plaster: THREE.Texture;
  patches: THREE.Texture;
  mosaic: THREE.Texture;
  wear: THREE.Texture;
  bricks: THREE.Texture;
  polish: Polish;
};

/** The picture of the room upside down, for the polished counter, and what stands on it (x, z, radius, height). */
export type Polish = {
  tMirror: { value: THREE.Texture | null };
  tFar: { value: THREE.Texture | null };
  uSize: { value: THREE.Vector2 };
  uOn: { value: number };
  uFeet: { value: THREE.Vector4[] };
  uLens: { value: THREE.Vector4 };
};
export const FEET = 6;

export function shared(): Shared {
  const fine = layers([24, 24], 4, 3, 0.62),
    broad = layers([5, 5], 4, 11),
    stroke = layers([3, 40], 3, 29);
  const spots = layers([4, 4], 5, 41, 0.55),
    smear = layers([7, 3], 4, 57);
  return {
    plaster: normals(512, (u, v) => 0.5 * fine(u, v) + 0.9 * broad(u, v) + 0.4 * stroke(u, v), 0.014),
    patches: values(256, (u, v) => spots(u, v)),
    mosaic: mosaic(),
    wear: values(256, (u, v) => smear(u, v)),
    bricks: bricks(),
    polish: {
      tMirror: { value: null },
      tFar: { value: null },
      uSize: { value: new THREE.Vector2(1, 1) },
      uOn: { value: 0 },
      uFeet: { value: Array.from({ length: FEET }, () => new THREE.Vector4()) },
      uLens: { value: new THREE.Vector4(1, 80, 1, 1) },
    },
  };
}

/** A wall sawn through: one brick thick, plaster on both sides. */
function bricks() {
  const W = 128,
    H = 2048,
    u = W,
    cv = document.createElement("canvas"),
    r = rng(5);
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#b9b0a1";
  c.fillRect(0, 0, W, H);
  const n = Math.round(H / (0.86 * u)),
    h = H / n;
  for (let i = 0; i < n; i++) {
    const g = 6,
      x = 0.13 * u + r() * 3,
      w = 0.74 * u - r() * 5,
      y = i * h + g + r() * 2,
      k = h - 2 * g - r() * 3,
      tone = [168 + r() * 34, 74 + r() * 26, 48 + r() * 16];
    c.fillStyle = `rgb(${tone})`;
    c.beginPath();
    c.roundRect(x, y, w, k, 5);
    c.fill();
    c.save();
    c.clip();
    for (let j = 0; j < 520; j++) {
      const d = r() < 0.55;
      c.fillStyle = d ? `rgba(70,24,14,${0.08 + r() * 0.2})` : `rgba(250,200,160,${0.06 + r() * 0.18})`;
      const s = 1 + r() * (r() < 0.08 ? 7 : 2.4);
      c.fillRect(x + r() * w, y + r() * k, s, s * (0.5 + r()));
    }
    c.restore();
  }
  for (let j = 0; j < 9000; j++) {
    c.fillStyle = r() < 0.5 ? "rgba(60,50,40,.10)" : "rgba(255,250,240,.12)";
    c.fillRect(r() * W, r() * H, 1.6, 1.6);
  }
  // plaster, in two coats
  for (const side of [0, 1])
    for (const [t, tone] of [
      [0.12, "#cfc8ba"],
      [0.045, "#f3f0e8"],
    ] as const) {
      c.fillStyle = tone;
      c.beginPath();
      const edge = (y: number) => t * u + Math.sin(y * 0.021 + side) * 1.2 + Math.sin(y * 0.094 + 2 * side) * 0.9;
      c.moveTo(side ? W : 0, 0);
      for (let y = 0; y <= H; y += 8) c.lineTo(side ? W - edge(y) : edge(y), y);
      c.lineTo(side ? W : 0, H);
      c.fill();
    }
  const t = new THREE.CanvasTexture(cv);
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The floor tile of a million Indian homes: marble chips in cement, ground flat. */
function mosaic() {
  const S = 1024,
    cv = document.createElement("canvas"),
    r = rng(77);
  cv.width = cv.height = S;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#cfc6b4";
  c.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? "120,108,90" : "250,245,232"},${0.12 + r() * 0.2})`;
    c.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }
  const tones = ["#f4efe4", "#f4efe4", "#e9dfcb", "#3a3532", "#3a3532", "#8d4a36", "#a97a52", "#6f6a62", "#fbf8f0", "#4f6a5c"];
  const chip = (x: number, y: number, size: number, tone: string) => {
    const n = 4 + Math.floor(r() * 3),
      turn = r() * 6.28,
      flat = 0.55 + r() * 0.45,
      tilt = r() * 3.14;
    const pts = Array.from({ length: n }, (_, k) => {
      const a = turn + ((k + (r() - 0.5) * 0.55) / n) * 6.283,
        d = size * (0.72 + r() * 0.36),
        px = Math.cos(a) * d,
        py = Math.sin(a) * d * flat;
      return [px * Math.cos(tilt) - py * Math.sin(tilt), px * Math.sin(tilt) + py * Math.cos(tilt)];
    });
    c.fillStyle = tone;
    for (const ox of [-S, 0, S])
      for (const oy of [-S, 0, S]) {
        if (x + ox < -60 || x + ox > S + 60 || y + oy < -60 || y + oy > S + 60) continue;
        c.beginPath();
        pts.forEach(([a, b], k) => (k ? c.lineTo(x + ox + a, y + oy + b) : c.moveTo(x + ox + a, y + oy + b)));
        c.closePath();
        c.fill();
      }
  };
  // big chips first, spaced apart, then smaller ones in the gaps
  const placed: [number, number, number][] = [];
  for (const [tries, lo, hi] of [
    [900, 15, 24],
    [4200, 7, 13],
    [9000, 2.5, 6],
  ])
    for (let i = 0; i < tries; i++) {
      const x = r() * S,
        y = r() * S,
        s = lo + r() * (hi - lo);
      if (
        placed.some(([a, b, t]) => {
          const dx = Math.min(Math.abs(a - x), S - Math.abs(a - x)),
            dy = Math.min(Math.abs(b - y), S - Math.abs(b - y));
          return dx * dx + dy * dy < (s + t) ** 2 * 0.92;
        })
      )
        continue;
      placed.push([x, y, s]);
      chip(x, y, s, tones[Math.floor(r() * tones.length)]);
    }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The counter is ground flat and polished: at this angle it is half a mirror. */
const POLISHED = /* glsl */ `
  uniform sampler2D tMirror, tFar;
  uniform vec2 uSize;
  uniform vec4 uLens, uFeet[ ${FEET} ];
  uniform float uOn;
  // How much of the light from above is hidden by the things standing here, each taken as an upright cylinder.
  float feet( vec2 p ) {
    float open = 1.0;
    for ( int i = 0; i < ${FEET}; i ++ ) {
      vec4 f = uFeet[ i ];
      if ( f.w <= 0.0 ) continue;
      float d = distance( p, f.xy ), over = max( d - f.z, 0.0 );
      open *= 1.0 - ( d < f.z ? 0.5 + 0.42 * smoothstep( 0.0, 0.3, f.z - d ) : asin( f.z / d ) / 3.14159 ) * f.w * f.w / ( f.w * f.w + over * over );
    }
    return open;
  }
  vec3 polished( float rough ) {
    vec2 uv = vec2( gl_FragCoord.x / uSize.x, 1.0 - gl_FragCoord.y / uSize.y );
    float here = vViewPosition.z, raw = textureLod( tFar, uv, 0.0 ).r, there = uLens.x * uLens.y / ( uLens.y - raw * ( uLens.y - uLens.x ) );
    // the further away the reflected thing, the more the scratches smear it, mostly up and down
    float smear = rough * rough * clamp( there - here, 0.02, 5.0 ) / there * uLens.z, turn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    vec3 sum = vec3( 0.0 );
    for ( int i = 0; i < 8; i ++ ) {
      float t = ( float( i ) + turn ) / 8.0 * 2.0 - 1.0, s = sign( t ) * t * t;
      vec2 at = uv + vec2( ( fract( turn * 7.0 + float( i ) * 0.618 ) - 0.5 ) * 0.22, s ) * smear * vec2( uSize.y / uSize.x, 1.0 );
      sum += min( textureLod( tMirror, at, clamp( log2( smear * uSize.y * 0.09 ), 0.0, 5.0 ) ).rgb, vec3( 6.0 ) );
    }
    float c = 1.0 - max( normalize( vViewPosition ).y, 0.0 );
    return sum / 8.0 * ( 0.04 + 0.96 * c * c * c * c * c ) * mix( 0.95, 0.5, rough );
  }
`;

export class Room {
  readonly group = new THREE.Group();
  readonly x: number;
  env: THREE.Texture | null = null;
  readonly paint: THREE.MeshStandardMaterial[] = [];
  private shell = new THREE.Group();
  /** the name of the room, painted on its back wall */
  readonly title: Lettering = blank();
  /** open flames on the counter of this room */
  readonly lamps: Lamps = noLamps();
  readonly cut: THREE.MeshBasicMaterial;

  constructor(
    readonly spec: RoomSpec,
    readonly index: number,
    private tex: Shared,
  ) {
    this.x = index * GAP;
    this.group.position.x = this.x;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    // walls, their texture laid out in real units
    const flat = (w: number, h: number) => {
      const g = new THREE.PlaneGeometry(w, h),
        uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 7, (uv.getY(i) * h) / 7);
      return g;
    };
    add(flat(HALF * 2, 22), this.wall("back"), 0, 3, 0);
    const side = flat(6, 22);
    add(side, this.wall("side"), -HALF, 3, 3, Math.PI / 2);
    add(side, this.wall("side"), HALF, 3, 3, -Math.PI / 2);
    // where the partition is sawn through
    const face = new THREE.PlaneGeometry(GAP - HALF * 2, 24),
      fuv = face.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < fuv.count; i++) fuv.setY(i, (fuv.getY(i) * 24) / 16);
    this.cut = new THREE.MeshBasicMaterial({ map: tex.bricks });
    add(face, this.cut, GAP / 2, 2, 6);
    // the counter
    const top = new RoundedBoxGeometry(HALF * 2, SLAB, DEEP, 3, 0.05),
      p = top.attributes.position,
      uv = top.attributes.uv as THREE.BufferAttribute,
      nm = top.attributes.normal;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 4.4, (Math.abs(nm.getZ(i)) > 0.7 ? p.getY(i) + DEEP / 2 : -p.getZ(i)) / 4.4);
    const stone = new THREE.MeshStandardMaterial({
      map: tex.mosaic,
      roughness: 0.42,
      roughnessMap: tex.wear,
      color: lin("#ffffff").lerp(lin(spec.upper), 0.32),
    });
    this.patch(stone, "counter");
    this.paint.push(stone);
    add(top, stone, 0, -SLAB / 2, DEEP / 2).layers.set(NOT_MIRRORED);
    add(flat(HALF * 2, 12), this.wall("front"), 0, -SLAB - 6, DEEP - 0.35).layers.set(NOT_MIRRORED);
    this.build();
  }

  /** Paint on plaster: matt above the line, oil paint below it. */
  private wall(kind: "back" | "side" | "front") {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, normalMap: this.tex.plaster, normalScale: new THREE.Vector2(0.55, 0.55) });
    this.patch(m, kind);
    this.paint.push(m);
    return m;
  }

  private patch(m: THREE.MeshStandardMaterial, kind: "back" | "side" | "front" | "counter") {
    const s = this.spec,
      tex = this.tex;
    m.onBeforeCompile = (sh) => {
      if (kind === "counter") Object.assign(sh.uniforms, tex.polish, this.lamps);
      if (kind === "back") Object.assign(sh.uniforms, this.title);
      Object.assign(sh.uniforms, {
        uUpper: { value: lin(s.upper) },
        uLower: { value: lin(s.lower) },
        uLine: { value: lin(s.line) },
        uX: { value: this.x },
        tPatches: { value: tex.patches },
      });
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying vec3 vW;\nuniform vec3 uUpper, uLower, uLine;\nuniform float uX;\nuniform sampler2D tPatches;\nfloat gLow = 0.0, gDark = 1.0;${kind === "counter" ? POLISHED + LAMPLIGHT : kind === "back" ? "uniform sampler2D tTitle; uniform vec4 uTitle; uniform vec3 uFace, uShade; uniform float uDim; float gLetter = 0.0;" : ""}`,
        )
        .replace(
          "#include <color_fragment>",
          kind === "counter"
            ? `#include <color_fragment>
          gDark = ( 1.0 - 0.62 * exp( - max( vW.z, 0.0 ) / 0.34 ) ) * ( 1.0 - 0.4 * exp( - ( ${HALF.toFixed(1)} - abs( vW.x - uX ) ) / 0.6 ) );
          if ( vW.y < -0.06 ) gDark *= 0.86; else gDark *= feet( vW.xz );
          float flames = 0.0;
          for ( int i = 0; i < 6; i ++ ) flames += uFlame[ i ].w;
          if ( flames > 0.0 && vW.y > -0.05 ) gShared = 0.0;`
            : `#include <color_fragment>
          vec2 q = ${kind === "side" ? "vec2( vW.z + 40.0, vW.y )" : "vec2( vW.x, vW.y )"};
          float n1 = texture2D( tPatches, q * 0.061 ).g, n2 = texture2D( tPatches, q * 0.31 + 0.37 ).g;
          // the line was painted by hand
          float y = vW.y - ${LINE.toFixed(2)} - ( n2 - 0.5 ) * 0.035 - ( n1 - 0.5 ) * 0.03;
          float up = smoothstep( 0.035, 0.05, y ), low = 1.0 - smoothstep( -0.05, -0.035, y );
          ${kind === "front" ? "up = 0.0; low = 1.0;" : ""}
          gLow = low;
          vec3 tone = up * uUpper + low * uLower + ( 1.0 - up - low ) * uLine;
          tone *= mix( 0.9, 1.07, smoothstep( 0.25, 0.75, n1 ) ) * mix( 0.965, 1.03, n2 );
          diffuseColor.rgb = tone;
          ${
            kind === "back"
              ? `if ( uTitle.z > 0.0 ) {
            vec2 t = ( vec2( vW.x - uX, vW.y ) - uTitle.xy ) / uTitle.zw;
            if ( t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0 ) {
              vec2 m = texture2D( tTitle, t ).rg * ( 1.0 - 0.22 * smoothstep( 0.5, 0.74, n2 ) );
              diffuseColor.rgb = mix( mix( diffuseColor.rgb, uShade, m.g ), uFace * mix( 0.92, 1.08, n1 ), m.r );
              gLetter = m.r * uDim;
            }
          }`
              : ""
          }
          ${
            kind === "front"
              ? `gDark = mix( 0.34, 0.92, smoothstep( 0.0, 1.5, - vW.y - ${SLAB.toFixed(2)} ) );`
              : `gDark = 1.0 - 0.55 * exp( - max( vW.y, 0.0 ) / 0.42 );`
          }
          ${kind === "back" ? `gDark *= 1.0 - 0.42 * exp( - ( ${HALF.toFixed(1)} - abs( vW.x - uX ) ) / 0.8 );` : kind === "side" ? "gDark *= 1.0 - 0.42 * exp( - vW.z / 0.8 );" : ""}`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          kind === "counter"
            ? "#include <roughnessmap_fragment>\nroughnessFactor = 0.2 + 0.32 * texelRoughness.g;"
            : `#include <roughnessmap_fragment>\nroughnessFactor = mix( 0.94, 0.34 + 0.2 * n2, gLow );`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          kind === "counter"
            ? "#include <normal_fragment_maps>"
            : THREE.ShaderChunk.normal_fragment_maps.replace("mapN.xy *= normalScale;", "mapN.xy *= normalScale * mix( 1.0, 0.55, gLow );"),
        )
        .replace(
          "#include <emissivemap_fragment>",
          kind === "back"
            ? "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uFace * gLetter;"
            : "#include <emissivemap_fragment>",
        )
        .replace(
          "#include <aomap_fragment>",
          `reflectedLight.indirectDiffuse *= gDark;\nreflectedLight.indirectSpecular *= gDark * gDark;\nreflectedLight.directDiffuse *= mix( 1.0, gDark, 0.35 );${
            kind === "counter"
              ? `
          if ( gShared < 0.5 ) reflectedLight.directDiffuse += lamplight( vec3( vW.x, 0.0, vW.z ) ) * diffuseColor.rgb;
          if ( vW.y > -0.02 && uOn > 0.5 ) reflectedLight.indirectSpecular = polished( roughnessFactor );`
              : ""
          }`,
        );
    };
    m.customProgramCacheKey = () => "room-" + kind;
  }

  /** The rest of the room, which only the reflections see: a bright window with bars, a door, the other walls. */
  private build() {
    const s = this.spec,
      k = 0.46 * s.fill.power,
      side = Math.sign(s.sun.from[0]) || 1,
      plain = (c: THREE.Color) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false });
    const put = (w: number, h: number, c: THREE.Color, x: number, y: number, z: number, rx = 0, ry = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), plain(c));
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      this.shell.add(m);
      return m;
    };
    const wood = lin("#54443a", 0.42 * k),
      upper = lin(s.upper, 0.7 * k),
      lower = lin(s.lower, 0.5 * k).lerp(wood, 0.5),
      high = 11,
      floor = -8,
      far = 20;
    for (const x of [-HALF, HALF]) {
      put(far - 6, high - LINE, upper, x, (high + LINE) / 2, (far + 6) / 2, 0, Math.PI / 2);
      put(far - 6, LINE - floor, lower, x, (LINE + floor) / 2, (far + 6) / 2, 0, Math.PI / 2);
    }
    // the wall behind the visitor lies in its own shade
    put(HALF * 2, high - LINE, upper.clone().multiplyScalar(0.62), 0, (high + LINE) / 2, far);
    put(HALF * 2, LINE - floor, lower.clone().multiplyScalar(0.5), 0, (LINE + floor) / 2, far);
    put(HALF * 2, far, lin("#f2efe6", k * 0.62), 0, high, far / 2, Math.PI / 2);
    put(HALF * 2, far - DEEP, lin("#4a4038", k * 0.6), 0, floor, (far + DEEP) / 2, Math.PI / 2);
    put(3, 11, lin("#1d1a19", k), -side * 3.2, -1.2, far - 0.1); // an open door into a dark passage
    put(1.6, 9, lin(s.sun.color, s.glare * 0.16), -side * (HALF - 0.1), 0.5, 8.2, 0, Math.PI / 2); // and a brighter one
    if (s.sun.window === "lamp") {
      // the bulb, and the circle it throws on the ceiling
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), plain(lin(s.sun.color, 60)));
      bulb.position.set(1.6, 8.6, 6);
      this.shell.add(bulb);
      put(9, 9, lin(s.sun.color, 1.3), 1.6, high - 0.1, 6, Math.PI / 2);
    } else {
      const w = 7.4,
        h = 9.4,
        z = 9.8,
        y = 3.2,
        x = side * (HALF - 0.08),
        bar = lin("#26221f", 0.3);
      put(w, h, lin(s.sun.color, s.glare), x, y, z, 0, Math.PI / 2);
      const strip = (t: number, v: number, zz: number, yy: number) => put(t, v, bar, x - side * 0.05, yy, zz, 0, Math.PI / 2);
      if (s.sun.window === "slats") for (let i = 0; i <= 9; i++) strip(w, 0.3, z, y - h / 2 + (i * h) / 9);
      else if (s.sun.window !== "bare") for (let i = 1; i < 12; i++) strip(0.13, h, z - w / 2 + (i * w) / 12, y);
      strip(0.5, h, z, y);
      strip(w, 0.4, z, y + h * 0.18);
      strip(w, 0.6, z, y - h / 2);
      strip(0.5, h, z - w / 2, y);
      strip(0.5, h, z + w / 2, y);
    }
    this.shell.traverse((o) => o.layers.set(ONLY_REFLECTED));
    this.group.add(this.shell);
  }

  /** Take a picture of the room from where the exhibit stands. Metal lives off this.
      The second picture is taken in the light of the first, so that the walls also light each other. */
  capture(r: THREE.WebGLRenderer, scene: THREE.Scene, pmrem: THREE.PMREMGenerator) {
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false }),
      eye = new THREE.CubeCamera(0.2, 60, rt);
    for (const c of eye.children) {
      c.layers.enable(ONLY_REFLECTED);
      c.layers.enable(NOT_MIRRORED);
    }
    eye.position.set(this.x, EYE.y, EYE.z);
    eye.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      eye.update(r, scene);
      const old = this.env;
      this.env = pmrem.fromCubemap(rt.texture).texture;
      old?.dispose();
      for (const m of this.paint) {
        m.envMap = this.env;
        m.envMapIntensity = 0.5;
        m.needsUpdate = i === 0;
      }
    }
    rt.dispose();
    return this.env;
  }
}
