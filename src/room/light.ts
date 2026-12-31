/** Light: soft shadows, one window per room, and reflections that know where the walls are. */
import * as THREE from "three";
import { rng } from "./noise";
import { DEEP, EYE, GAP, HALF, type RoomSpec } from "./rooms";

export const NEAR = 18,
  FAR = 52,
  THROW = 34,
  REACH = 7.6;
const f = (n: number) => n.toFixed(2);

/** Rewrites a few pieces of three.js's own shader code. Call it once, before anything is drawn. */
export function patchShaders(fine: boolean) {
  const lib = THREE.ShaderChunk as Record<string, string>;
  const swap = (name: string, a: string, b: string) => {
    if (!lib[name].includes(a)) throw new Error("three.js changed: " + name);
    lib[name] = lib[name].replace(a, b);
  };

  // Shadows that are sharp where things touch and blur with distance, the way a window makes them.
  // The last of three's three versions is the one for BasicShadowMap, which leaves the depth map readable.
  const chunk = lib.shadowmap_pars_fragment,
    from = chunk.lastIndexOf("float getShadow( sampler2D shadowMap");
  let to = chunk.indexOf("{", from),
    open = 0;
  do {
    if (chunk[to] === "{") open++;
    if (chunk[to] === "}") open--;
    to++;
  } while (open);
  const look = fine ? 14 : 8,
    blur = fine ? 26 : 12;
  lib.shadowmap_pars_fragment =
    chunk.slice(0, from) +
    /* glsl */ `
    float grain( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
    vec2 disk( int i, int n, float turn ) { float t = float( i ) * 2.399963 + turn; return vec2( cos( t ), sin( t ) ) * sqrt( ( float( i ) + 0.5 ) / float( n ) ); }
    float away( float z ) { return ${f(NEAR * FAR)} / ( ${f(FAR)} - z * ${f(FAR - NEAR)} ); }
    float getShadow( sampler2D shadowMap, vec2 size, float shadowIntensity, float shadowBias, float shadowRadius, vec4 at ) {
      at.xyz /= at.w;
      if ( at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0 ) return 1.0;
      float turn = grain( gl_FragCoord.xy ) * 6.2831853, here = away( at.z ), sum = 0.0, n = 0.0;
      // how far in front of this point is whatever stands in the light?
      for ( int i = 0; i < ${look}; i ++ ) {
        float d = away( textureLod( shadowMap, at.xy + disk( i, ${look}, turn ) * 0.022, 0.0 ).r );
        if ( d < here - 0.05 ) { sum += d; n += 1.0; }
      }
      if ( n < 0.5 ) return 1.0;
      float wide = clamp( ( here - sum / n ) * shadowRadius, 0.0009, 0.03 ), lit = 0.0;
      for ( int i = 0; i < ${blur}; i ++ ) lit += step( here - 0.035 - wide * 2.0, away( textureLod( shadowMap, at.xy + disk( i, ${blur}, turn ) * wide, 0.0 ).r ) );
      return mix( 1.0, lit / ${f(blur)}, shadowIntensity );
    }
  ` +
    chunk.slice(to);

  // Each room only gets its own window. Light 0 serves the even rooms, light 1 the odd ones.
  swap(
    "lights_fragment_begin",
    "SpotLight spotLight;",
    `SpotLight spotLight;\nint ownLight = int( mod( floor( ( cameraPosition + geometryPosition * mat3( viewMatrix ) ).x / ${f(GAP)} + 0.5 ), 2.0 ) );`,
  );
  swap(
    "lights_fragment_begin",
    "getSpotLightInfo( spotLight, geometryPosition, directLight );",
    "getSpotLightInfo( spotLight, geometryPosition, directLight );\nif ( ownLight != UNROLLED_LOOP_INDEX ) { directLight.visible = false; directLight.color = vec3( 0.0 ); }",
  );
  swap(
    "lights_fragment_begin",
    "directLight.color * spotColor.rgb : directLight.color;",
    "directLight.color * spotColor.rgb : vec3( 0.0 );",
  );

  // three.js lets shiny things reflect the fill light as a plain sky. They have a photograph of the room for that.
  swap("lights_pars_begin", "radiance += getHemisphereLightRadiance( hemisphereLights[ i ], radianceVec, roughness );", "");

  // Something that is lit by each lamp on its own can switch the shared light off for itself.
  swap("lights_pars_begin", "struct PointLight {", "float gShared = 1.0;\n\tstruct PointLight {");
  swap(
    "lights_fragment_begin",
    "getPointLightInfo( pointLight, geometryPosition, directLight );",
    "getPointLightInfo( pointLight, geometryPosition, directLight );\ndirectLight.color *= gShared;",
  );

  // A photograph of the room only reflects correctly from the spot where it was taken. Follow each ray to the wall, the counter or
  // the ceiling it would really hit, and look that up instead.
  swap(
    "envmap_physical_pars_fragment",
    "vec3 getIBLRadiance(",
    /* glsl */ `vec3 inRoom( vec3 r ) {
      vec3 p = cameraPosition - vViewPosition * mat3( viewMatrix );
      p.x -= floor( p.x / ${f(GAP)} + 0.5 ) * ${f(GAP)};
      p.y = max( p.y, 0.002 );
      p.z = max( p.z, 0.002 );
      vec3 lo = vec3( ${f(-HALF)}, 0.0, 0.0 ), hi = vec3( ${f(HALF)}, 11.0, 20.0 );
      if ( r.y < 0.0 && p.z - r.z * p.y / r.y > ${f(DEEP)} ) lo.y = -8.0;
      vec3 t = max( ( hi - p ) / r, ( lo - p ) / r );
      return p + r * min( min( t.x, t.y ), t.z ) - vec3( 0.0, ${f(EYE.y)}, ${f(EYE.z)} );
    }
    vec3 getIBLRadiance(`,
  );
  swap(
    "envmap_physical_pars_fragment",
    "textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );",
    "textureLod( envMap, normalize( inRoom( reflectVec ) ), roughnessToMip( roughness ) );",
  );
}

/** Lamps standing on the counter: each flame lights it, and every bowl throws its shadow, darkest under its own flame. */
export const LAMPS = 6;
export type Lamps = { uFlame: { value: THREE.Vector4[] }; uBowl: { value: THREE.Vector4[] }; uWarm: { value: THREE.Color } };
export const noLamps = (): Lamps => ({
  uFlame: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) },
  uBowl: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) },
  uWarm: { value: new THREE.Color("#ff9a45") },
});
export const LAMPLIGHT = /* glsl */ `
  uniform vec4 uFlame[ ${LAMPS} ], uBowl[ ${LAMPS} ];
  uniform vec3 uWarm;
  vec3 lamplight( vec3 p ) {
    float sum = 0.0;
    for ( int i = 0; i < ${LAMPS}; i ++ ) {
      vec4 f = uFlame[ i ];
      if ( f.w < 0.004 ) continue;
      vec3 l = f.xyz - p; float d2 = dot( l, l ), open = 1.0;
      for ( int j = 0; j < ${LAMPS}; j ++ ) {
        vec4 b = uBowl[ j ];
        if ( b.w <= 0.0 ) continue;
        vec2 q = p.xz + l.xz * min( b.w / max( l.y, 0.01 ), 1.0 );
        open *= smoothstep( b.z * 0.86, b.z * 1.12, distance( q, b.xy ) );
      }
      sum += f.w * open * l.y / ( sqrt( d2 ) * ( d2 + 0.12 ) );
    }
    return uWarm * sum;
  }
`;

/** A window as the light sees it: bars that stay still, and the shadows of a tree that don't. */
export class Pane {
  readonly rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false });
  private scene = new THREE.Scene();
  private u: Record<string, { value: unknown }>;
  private static eye = new THREE.Camera();
  private static leaves: THREE.Texture | null = null;
  private drawn = "";
  constructor() {
    Pane.leaves ??= foliage();
    this.u = { tBars: { value: null }, tLeaves: { value: Pane.leaves }, uTree: { value: 0 }, uSide: { value: 1 }, uTime: { value: 0 } };
    this.scene.add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          uniforms: this.u,
          depthTest: false,
          depthWrite: false,
          vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }",
          fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tBars, tLeaves; uniform float uTree, uSide, uTime;
        float leaf( vec2 p, float at, float reach ) { // a branch bends from where it grows, and every leaf shivers on its own
          vec2 q = p + vec2( sin( uTime * 0.8 + at ) * 0.6 + sin( uTime * 1.7 + at * 3.0 ), sin( uTime * 1.1 + at * 2.0 ) ) * 0.008 * reach;
          q += vec2( sin( q.y * 34.0 + uTime * 2.6 + at ), cos( q.x * 31.0 + uTime * 3.1 ) ) * 0.0022 * reach;
          return texture2D( tLeaves, q ).r;
        }
        void main() {
          vec3 c = texture2D( tBars, vUv ).rgb;
          if ( uTree > 0.0 && c.r > 0.01 ) {
            vec2 p = vec2( uSide > 0.0 ? vUv.x : 1.0 - vUv.x, vUv.y );
            float near = leaf( p * 1.25 + vec2( 0.1, 0.35 ), 0.0, 1.0 ), far = leaf( p * 2.0 + 0.41, 4.0, 1.6 );
            float cover = smoothstep( 0.25, 1.05, p.y * 0.95 + p.x * 0.55 - 0.1 ) * uTree;
            c *= mix( 1.0, near, clamp( cover * 1.5, 0.0, 1.0 ) ) * mix( 1.0, 0.45 + 0.55 * far, cover );
          }
          gl_FragColor = vec4( c, 1.0 );
        }`,
        }),
      ),
    );
  }
  draw(r: THREE.WebGLRenderer, bars: THREE.Texture, sun: RoomSpec["sun"], tree: number, time: number, id: string) {
    if (this.drawn === id && !tree) return;
    this.drawn = id;
    Object.assign(this.u.tBars, { value: bars });
    this.u.uTree.value = tree;
    this.u.uSide.value = sun.from[0];
    this.u.uTime.value = time;
    const to = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.render(this.scene, Pane.eye);
    r.setRenderTarget(to);
  }
}

/** The shadow of a mango branch, out of focus. */
function foliage() {
  const S = 1024,
    cv = document.createElement("canvas"),
    r = rng(8);
  cv.width = cv.height = S;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, S, S);
  c.filter = "blur(4px)";
  c.fillStyle = c.strokeStyle = "#000";
  const leaf = (x: number, y: number, a: number, l: number) => {
    for (const ox of [-S, 0, S])
      for (const oy of [-S, 0, S]) {
        c.save();
        c.translate(x + ox, y + oy);
        c.rotate(a);
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(l * 0.4, -l * 0.17, l, 0);
        c.quadraticCurveTo(l * 0.4, l * 0.17, 0, 0);
        c.fill();
        c.restore();
      }
  };
  for (let b = 0; b < 7; b++) {
    let x = r() * S,
      y = r() * S,
      a = r() * 6.28;
    for (let i = 0; i < 12; i++) {
      const nx = x + Math.cos(a) * 34,
        ny = y + Math.sin(a) * 34;
      c.lineWidth = 7 - i * 0.45;
      for (const ox of [-S, 0, S])
        for (const oy of [-S, 0, S]) {
          c.beginPath();
          c.moveTo(x + ox, y + oy);
          c.lineTo(nx + ox, ny + oy);
          c.stroke();
        }
      for (let k = 0; k < 2; k++) leaf(nx, ny, a + (k ? 1 : -1) * (0.5 + r() * 0.8), 70 + r() * 66);
      x = nx;
      y = ny;
      a += (r() - 0.5) * 0.6;
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** What the window lets through, as a picture to shine the light through. Drawn where it should land on the back wall. */
export function windowPattern(sun: RoomSpec["sun"], target: THREE.Vector3) {
  const S = 1024,
    cv = document.createElement("canvas"),
    kind = sun.window;
  cv.width = cv.height = S;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#000";
  c.fillRect(0, 0, S, S);
  if (kind === "lamp") {
    // a round pool of light
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.5, "#c4c4c4");
    g.addColorStop(0.8, "#626262");
    g.addColorStop(1, "#000");
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    return finish(cv);
  }
  // from a point on the wall to a point on the picture
  const d = new THREE.Vector3(...sun.from).normalize(),
    right = new THREE.Vector3(d.z, 0, -d.x).normalize(),
    up = new THREE.Vector3().crossVectors(d, right),
    k = S / (2 * REACH),
    z = -target.z;
  c.setTransform(
    right.x * k,
    -(up.x + up.y * sun.slope) * k,
    0,
    -up.y * k,
    S / 2 + (right.z * z - right.x * target.x) * k,
    S / 2 - (up.z * z - up.x * target.x - up.y * target.y) * k,
  );
  const [x0, x1, y0, y1] = sun.patch,
    w = x1 - x0,
    h = y1 - y0;
  c.filter = "blur(2.5px)";
  c.fillStyle = "#fff";
  c.fillRect(x0, y0, w, h);
  c.strokeStyle = c.fillStyle = "#000";
  const bar = (a: number, b: number, a1: number, b1: number, t: number) => {
    c.lineWidth = t;
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(a1, b1);
    c.stroke();
  };
  if (kind !== "bare") {
    bar(x0 + w / 2, y0, x0 + w / 2, y1, 0.42);
    bar(x0, y0 + h * 0.72, x1, y0 + h * 0.72, 0.3);
  }
  if (kind === "bare") {
    bar(x0 + w / 2, y0, x0 + w / 2, y1, 0.3);
    bar(x0, y0 + h * 0.6, x1, y0 + h * 0.6, 0.22);
  }
  if (kind === "rods") for (let i = 1; i < 14; i++) if (i !== 7) bar(x0 + (i * w) / 14, y0, x0 + (i * w) / 14, y1, 0.1);
  if (kind === "slats") for (let i = 1; i < 10; i++) bar(x0, y0 + (i * h) / 10, x1, y0 + (i * h) / 10, 0.27);
  if (kind === "diamonds") {
    const n = 6,
      sx = w / n,
      sy = sx * 1.25,
      m = Math.ceil(h / sy);
    c.save();
    c.beginPath();
    c.rect(x0, y0, w, h);
    c.clip();
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const cx = x0 + (i + 0.5) * sx,
          cy = y0 + (j + 0.5) * sy;
        c.lineWidth = 0.1;
        c.beginPath();
        c.moveTo(cx, cy - sy / 2);
        c.lineTo(cx + sx / 2, cy);
        c.lineTo(cx, cy + sy / 2);
        c.lineTo(cx - sx / 2, cy);
        c.closePath();
        c.stroke();
        c.beginPath();
        c.arc(cx, cy, sx * 0.17, 0, 7);
        c.stroke();
      }
    c.restore();
  }
  return finish(cv);
}

function finish(cv: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
