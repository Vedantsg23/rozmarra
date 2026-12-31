/** The spinning top, a length of string, and a few marbles. */
import * as THREE from "three";
import { layers, rng } from "../room/noise";
import { profile, shade, turn, wire, type Corner } from "../room/turn";
import { dress, make, steel } from "./materials";
import { clamp, mix, ramp, touchable, type Play, type Thing } from "./thing";

const SIZE = 1.12,
  BELLY = { r: 0.6, y: 0.86 },
  LYING = Math.atan(BELLY.y / BELLY.r);
/** The slowest it can turn and still stand, in radians per second. */
const LIMIT = 30;

export class Lattu implements Thing {
  readonly group = new THREE.Group();
  feet: [number, number, number, number][] = [];
  lean = 0.3;
  reach = 0.3;
  readonly hits: THREE.Object3D[] = [];
  speed = 0;
  private top = new THREE.Group();
  private body: THREE.Mesh;
  private blur = { value: 0 };
  /** lean of the axis, the way it points, the turn of the body, and where the nail stands */
  private tilt = LYING;
  private way = 0.5;
  private roll = 0;
  private tip = new THREE.Vector2(0.3, 0.1);
  private high = 0;
  private fall = 0;
  private rolling = 0;
  private wide = 0;
  private hum = 0;
  private axis = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private r = new THREE.Quaternion();
  onFall: (() => void) | null = null;

  constructor(
    private play: Play,
    fine: boolean,
  ) {
    const line: Corner[] = [
      [0.045, 0.1],
      [0.13, 0.17, 0.02],
      [0.17, 0.26, 0.02],
      [0.36, 0.5, 0.2],
      [0.565, 0.74, 0.14],
      [0.605, 0.88, 0.1],
      [0.56, 1.03, 0.14],
      [0.36, 1.13, 0.12],
      [0.2, 1.17, 0.03],
      [0.155, 1.2, 0.02],
      [0.15, 1.27, 0.03],
      [0.185, 1.33, 0.04],
      [0.13, 1.39, 0.05],
      [0, 1.4],
    ];
    const g = turn(line, fine ? 120 : 72, 7),
      length = profile(line, 7).reduce((n, p, i, a) => n + (i ? p.distanceTo(a[i - 1]) : 0), 0),
      uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) / length);
    shade(g, (p) => mix(0.5, 1, ramp(0.1, 0.5, p.y)) * (p.y > 1.12 && p.y < 1.3 ? 0.75 : 1));
    // the same paint twice: as it is, and as the eye sees it at full speed
    const still = lacquer(false),
      fast = lacquer(true);
    const paint = dress(
      new THREE.MeshPhysicalMaterial({ map: still, roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
      (sh) => {
        Object.assign(sh.uniforms, { tFast: { value: fast }, uBlur: this.blur });
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <map_pars_fragment>", "#include <map_pars_fragment>\nuniform sampler2D tFast; uniform float uBlur;")
          .replace("#include <map_fragment>", "diffuseColor *= mix( texture2D( map, vMapUv ), texture2D( tFast, vMapUv ), uBlur );");
      },
      "lacquer",
    );
    this.body = make(g, paint);
    const nail = make(
      turn(
        [
          [0, 0],
          [0.018, 0.012, 0.008],
          [0.03, 0.06, 0.02],
          [0.036, 0.16],
        ],
        20,
      ),
      steel({ rough: 0.45, tone: "#8f8d8a" }),
    );
    this.top.add(this.body, nail);
    this.top.scale.setScalar(SIZE);
    this.group.add(this.top);
    // the string it is thrown with
    const cord = dress(
        new THREE.MeshStandardMaterial({ color: "#e9e0cc", roughness: 0.95, normalMap: twist(), normalScale: new THREE.Vector2(1.4, 1.4) }),
      ),
      w = 0.036;
    const pts: [number, number, number][] = [
      [-2.3, w, 0.75],
      [-2.05, w, 0.42],
      [-1.62, w, 0.52],
      [-1.5, w, 0.95],
      [-1.86, w * 1.1, 1.14],
      [-2.16, w * 3, 0.86],
      [-1.86, w * 3.1, 0.5],
      [-1.38, w * 3, 0.68],
      [-1.3, w * 1.4, 1.12],
      [-0.95, w, 1.36],
      [-0.5, w, 1.2],
      [-0.12, w, 1.42],
      [0.32, w, 1.52],
      [0.6, w, 1.38],
      [0.62, w * 1.2, 1.2],
      [0.46, w * 2.4, 1.16],
      [0.36, w * 3, 1.34],
      [0.44, w * 3, 1.5],
    ];
    const rope = wire(pts, w, false, 320, 9),
      ruv = rope.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < ruv.count; i++) ruv.setX(i, ruv.getX(i) * 90);
    this.group.add(
      make(
        shade(rope, (_, n) => 0.6 + 0.4 * n.y),
        cord,
      ),
    );
    this.group.add(
      marbles([
        [1.35, 0.95, 0.24, 0],
        [1.72, 0.55, 0.2, 1],
        [0.98, 1.36, 0.19, 2],
        [1.86, 1.12, 0.21, 3],
        [1.36, 1.5, 0.17, 4],
      ]),
    );
    const h = touchable("top", new THREE.CylinderGeometry(0.75, 0.75, 1.5, 12), 0, 0.75, 0),
      glass = touchable("marbles", new THREE.BoxGeometry(1.5, 0.55, 1.2), 1.45, 0.25, 1.0);
    this.top.add(h);
    this.group.add(glass);
    this.hits.push(h, glass);
    this.pose();
  }

  /** Throw it. `force` is 1 for a good throw. */
  press(force = 1) {
    this.speed = 115 * clamp(force, 0.45, 1.15);
    this.high = 1.5;
    this.fall = 0;
    this.rolling = 0;
    this.tilt = 0.24;
    this.way = 2.2;
    this.wide = 0.3;
    this.tip.set(0.1, 0.0);
    this.play("throw", 0.6);
  }
  /** A flick with the finger throws it, or whips it on if it is still turning. */
  drop(part: string, speed: number) {
    const v = Math.abs(speed) / 11;
    if (part !== "top" || v < 0.12) return;
    if (this.rolling || this.tilt > 0.9 || this.speed < 8) this.press(clamp(v, 0.45, 1.15));
    else this.speed = Math.min(130, this.speed + 24 * Math.min(2, v));
  }
  tap(part = "top") {
    if (part === "marbles") return this.play("glass", 0.6);
    if (this.speed > 8) {
      this.tilt += 0.16;
      this.wide += 0.08;
      this.play("tok", 0.35, 1.5);
    } else this.press();
  }

  private pose() {
    const a = this.axis.set(Math.sin(this.tilt) * Math.cos(this.way), Math.cos(this.tilt), Math.sin(this.tilt) * Math.sin(this.way));
    this.q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, a);
    this.r.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.roll);
    this.top.quaternion.copy(this.q).multiply(this.r);
    // lying down, it rests on its belly and its nail
    const x = this.tip.x + Math.cos(this.way * 0.93 + 1) * this.wide,
      z = this.tip.y + Math.sin(this.way * 0.93 + 1) * this.wide;
    this.top.position.set(x, this.high, z);
    this.blur.value = ramp(10, 34, this.speed);
    const h = SIZE * (BELLY.y * Math.cos(this.tilt) - BELLY.r * Math.sin(this.tilt)),
      mid = SIZE * BELLY.y * Math.sin(this.tilt);
    this.feet = [
      [x, z, 0.05, 0.12 * clamp(1 - this.high * 3)],
      [x + Math.cos(this.way) * mid, z + Math.sin(this.way) * mid, 0.5, 0.75 * clamp(1 - h * 0.75 - this.high)],
    ];
  }

  update(dt: number, _time: number, here: boolean) {
    if (this.high > 0 || this.fall) {
      // on its way down
      this.fall += dt * 26;
      this.high -= this.fall * dt;
      if (this.high <= 0) {
        this.high = 0;
        const v = this.fall;
        this.fall = v > 3 ? -v * 0.16 : 0;
        if (this.fall) this.high = 0.0001;
        this.play("tok", 0.6);
      }
      this.roll += this.speed * dt;
      this.way += dt * 2;
      this.pose();
      return true;
    }
    if (this.speed <= 0.02) return false;
    if (!this.rolling) {
      this.speed *= Math.exp(-dt * (this.speed > LIMIT ? 0.105 : 0.16));
      this.roll += this.speed * dt;
      // gravity can't pull it over, only around: the slower it turns, the faster it circles
      this.way += dt * Math.min(9, 175 / this.speed);
      const weak = clamp((LIMIT - this.speed) / LIMIT);
      if (weak > 0) this.tilt += dt * (0.05 + this.tilt * 5.2 * weak + 2.2 * weak * weak);
      else {
        this.tilt += (0.035 - this.tilt) * dt * 0.75;
      }
      this.wide += (0.05 + 0.1 * weak - this.wide) * dt * 0.5;
      if (here && (this.hum -= dt) < 0) {
        this.play("hum", 0.16 * ramp(6, 60, this.speed), 0.4 + this.speed / 120);
        this.hum = 0.4;
      }
      if (this.tilt >= LYING) {
        this.tilt = LYING;
        this.rolling = 5.4 + this.speed * 0.05;
        this.play("tok", 0.8, 0.8);
        this.onFall?.();
      }
    } else {
      // down, and rolling round its own nail
      this.rolling -= dt * (2.2 + this.rolling * 0.9);
      if (this.rolling <= 0) {
        this.rolling = 0;
        this.speed = 0;
      }
      this.way += this.rolling * dt;
      this.roll -= this.rolling * dt * 1.35;
      this.speed = Math.max(0.03, this.rolling);
      if (!this.rolling) this.speed = 0;
    }
    this.pose();
    return true;
  }
}

/** Bands of lacquer, put on while the top turns on the lathe. */
function lacquer(blurred: boolean) {
  const W = 1024,
    H = 512,
    cv = document.createElement("canvas"),
    r = rng(17),
    n = layers([6, 3], 4, 9);
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  const bands: [number, string][] = [
    [0, "#7b4a24"],
    [0.09, "#c02a1c"],
    [0.2, "#e9a81c"],
    [0.27, "#1f5c46"],
    [0.385, "#e9a81c"],
    [0.41, "#c02a1c"],
    [0.56, "#1a1714"],
    [0.575, "#f0e2bd"],
    [0.6, "#1a1714"],
    [0.615, "#c02a1c"],
    [0.7, "#e9a81c"],
    [0.755, "#1f5c46"],
    [0.84, "#c02a1c"],
    [0.9, "#1a1714"],
    [0.93, "#c02a1c"],
  ];
  bands.forEach(([v, tone], i) => {
    const y0 = H * (1 - (bands[i + 1]?.[0] ?? 1)),
      y1 = H * (1 - v);
    c.fillStyle = tone;
    c.fillRect(0, y0, W, y1 - y0);
  });
  // tool marks run round and round, so they stay sharp at any speed
  for (let y = 0; y < H; y++) {
    c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.1})` : `rgba(255,240,200,${r() * 0.08})`;
    c.fillRect(0, y, W, 1);
  }
  if (!blurred) {
    const chip = (x: number, y: number, k: number) => {
      c.fillStyle = r() < 0.7 ? "#a9713c" : "#c98f52";
      c.beginPath();
      for (let j = 0; j < 9; j++) {
        const a = (j / 9) * 6.28,
          d = k * (0.5 + r() * 0.7);
        c.lineTo(x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * 0.7);
      }
      c.fill();
    };
    for (let i = 0; i < 60; i++) chip(r() * W, H * (1 - (0.5 + (r() - 0.5) * 0.22)), 2 + r() * r() * 11);
    for (let i = 0; i < 46; i++) chip(r() * W, H * (1 - (0.1 + r() * 0.85)), 1 + r() * r() * 7);
    // flowers dabbed on by hand
    for (let i = 0; i < 8; i++) {
      const x = (i + 0.5) * (W / 8),
        y = H * (1 - 0.655);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.28 + i;
        c.fillStyle = "#f3e4b8";
        c.beginPath();
        c.arc(x + Math.cos(a) * 9, y + Math.sin(a) * 9, 6, 0, 7);
        c.fill();
      }
      c.fillStyle = "#1f5c46";
      c.beginPath();
      c.arc(x, y, 5, 0, 7);
      c.fill();
    }
    const d = c.getImageData(0, 0, W, H);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) {
      const k = 0.86 + 0.26 * n((i % W) / W, Math.floor(i / W) / H);
      d.data[p] *= k;
      d.data[p + 1] *= k;
      d.data[p + 2] *= k;
    }
    c.putImageData(d, 0, 0);
  } else {
    c.fillStyle = "rgba(243,228,184,.17)";
    c.fillRect(0, H * (1 - 0.69), W, H * 0.07);
    c.fillStyle = "rgba(169,113,60,.16)";
    c.fillRect(0, H * 0.4, W, H * 0.2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Three strands of cotton twisted together. */
function twist() {
  const S = 64,
    d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const a = ((x / S + (y / S) * 3) % 1) * Math.PI * 2,
        k = (y * S + x) * 4;
      d[k] = 127 + 90 * Math.cos(a);
      d[k + 1] = 127 + 40 * Math.cos(a);
      d[k + 2] = 225;
      d[k + 3] = 255;
    }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const GLASS: [string, string, string][] = [
  ["#f2b01e", "#d8371b", "#dff0ea"],
  ["#2f7fd6", "#f4f6f8", "#d8ecf2"],
  ["#2c9c56", "#f3d13a", "#def0d8"],
  ["#e8e4da", "#c8321f", "#e2eeee"],
  ["#ef7a1a", "#2b5fc0", "#d9eef0"],
];
/** Glass marbles. Each ray is bent into the ball, walked through the twist of coloured glass, and bent out again. */
function marbles(list: [x: number, z: number, r: number, look: number][]) {
  const out = new THREE.Group();
  for (const [x, z, r, look] of list) {
    const [a, b, tint] = GLASS[look].map((c) => new THREE.Color(c));
    const m = new THREE.ShaderMaterial({
      uniforms: {
        envMap: { value: null },
        uA: { value: a },
        uB: { value: b },
        uTint: { value: tint },
        uTurn: {
          value: new THREE.Matrix3().setFromMatrix4(
            new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(look * 1.7 + 0.5, look * 2.3, look * 0.9)),
          ),
        },
        uRoom: { value: new THREE.Vector3() },
        uSun: { value: new THREE.Vector3(-0.7, 0.34, 0.63).normalize() },
      },
      vertexShader: `varying vec3 vN, vP; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec3 vN, vP; uniform samplerCube envMap; uniform vec3 uA, uB, uTint, uSun; uniform mat3 uTurn;
        vec3 room( vec3 d, float lod ) { return textureLod( envMap, d, lod ).rgb; }
        void main() {
          vec3 n = normalize( vN ), v = normalize( vP - cameraPosition ), r = refract( v, n, 1.0 / 1.5 );
          float path = - 2.0 * dot( r, n ), f = 0.04 + 0.96 * pow( 1.0 - max( dot( - v, n ), 0.0 ), 5.0 );
          vec3 p = uTurn * n, d = uTurn * r, sum = vec3( 0.0 ); float open = 1.0;
          for ( int i = 0; i < 22; i ++ ) { // three twisted leaves of colour in the middle
            vec3 q = p + d * path * ( float( i ) + 0.5 ) / 22.0; float rad = length( q.xz ), ang = atan( q.z, q.x ) + q.y * 2.1, blade = abs( sin( ang * 1.5 ) );
            float in1 = smoothstep( 0.2, 0.05, blade * ( 0.35 + rad ) ) * smoothstep( 0.8, 0.62, length( vec3( q.x * 1.15, q.y, q.z * 1.15 ) ) );
            float k = in1 * 0.42; sum += open * k * mix( uA, uB, smoothstep( 0.25, 0.5, rad + 0.2 * sin( q.y * 5.0 ) ) ) * ( 0.42 + 0.75 * max( dot( normalize( q + 0.001 ), uTurn * uSun ), 0.0 ) + 0.25 ); open *= 1.0 - k;
          }
          vec3 n2 = normalize( n + r * path ), o = refract( r, - n2, 1.5 ); if ( dot( o, o ) < 0.01 ) o = reflect( r, - n2 );
          vec3 behind = room( o, 1.2 ) * uTint * 0.92;
          vec3 c = sum + behind * open, h = reflect( v, n );
          c = mix( c, room( h, 0.0 ), f );
          c += vec3( 1.0, 0.86, 0.66 ) * 26.0 * pow( max( dot( h, uSun ), 0.0 ), 900.0 );
          c *= 0.42 + 0.58 * smoothstep( -1.0, -0.35, n.y );
          gl_FragColor = vec4( c, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    // so that the room can hand it its photograph like any other material
    Object.defineProperty(m, "envMap", { get: () => m.uniforms.envMap.value, set: (t) => (m.uniforms.envMap.value = t) });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m);
    ball.position.set(x, r, z);
    ball.castShadow = true;
    out.add(ball);
    // sunlight gathered by the ball, thrown into its own shadow
    const spot = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { uC: { value: a.clone().lerp(tint, 0.55) } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main() { vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
        fragmentShader: `varying vec2 vUv; uniform vec3 uC; void main() { vec2 p = vUv * 2.0; float d = length( p ), arc = smoothstep( 0.55, 0.0, abs( length( p - vec2( -0.55, 0.0 ) ) - 0.62 ) * 5.0 ) * smoothstep( 0.9, 0.2, abs( p.y ) * 1.5 ); float c = exp( - d * d * 9.0 ) * 0.9 + arc * 0.35; gl_FragColor = vec4( uC * c * smoothstep( 1.0, 0.7, d ) * 0.75, 1.0 ); }`,
      }),
    );
    spot.scale.set(r * 3.4, 1, r * 2);
    spot.position.set(x + (0.7 / 0.34) * r * 1.02, 0.004, z - (0.63 / 0.34) * r * 1.02);
    spot.rotation.y = Math.atan2(0.63, 0.7);
    spot.renderOrder = 2;
    out.add(spot);
  }
  return out;
}
