/** Clay lamps on a rangoli, lit one by one. */
import * as THREE from "three";
import { LAMPLIGHT, noLamps } from "../room/light";
import { layers, normals, rng } from "../room/noise";
import { profile, shade, wire, type Corner } from "../room/turn";
import { drift } from "./fire";
import { dress, make } from "./materials";
import { clamp, touchable, type Play, type Thing } from "./thing";

/** x, z, which way the spout points, size. The first is the big one in the middle. */
const LAMPS: [number, number, number, number][] = [
  [0, 0.1, 1.35, 1.35],
  ...Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + ((i + 0.5) / 5) * Math.PI * 2;
    return [Math.cos(a) * 1.52, 0.12 + Math.sin(a) * 1.3, -a, 0.92] as [number, number, number, number];
  }),
];

/** How far a lamp's wall is pulled out towards the spout, `up` its height from 0 to 1. */
function pinch(a: number, up: number) {
  const d = Math.atan2(Math.sin(a), Math.cos(a)),
    k = clamp((up - 0.15) / 0.85) ** 1.4;
  return 1 + k * (0.46 * Math.exp(-((d / 0.27) ** 2)) - 0.09 * Math.exp(-(((Math.abs(d) - 0.62) / 0.24) ** 2)));
}

export class Diya implements Thing {
  readonly group = new THREE.Group();
  feet: [number, number, number, number][] = LAMPS.map(([x, z, , k]) => [x, z, 0.24 * k, 0.24]);
  lean = 0.62;
  reach = 0.62;
  readonly hits: THREE.Object3D[] = [];
  fill = 1;
  glow = { at: new THREE.Vector3(0, 0.8, 0.4), color: new THREE.Color("#ff9a3c"), power: 0 };
  readonly flames = {
    fire: LAMPS.map(() => new THREE.Vector4()),
    bowls: LAMPS.map(([x, z, , k]) => new THREE.Vector4(x, z, 0.44 * k, 0.27 * k)),
  };
  private under = noLamps();
  readonly tips: THREE.Vector3[] = [];
  private lit = LAMPS.map(() => 0);
  private aim = LAMPS.map(() => 0);
  private fires: { u: { uTime: { value: number }; uOn: { value: number } }; mesh: THREE.Mesh }[] = [];
  onLit: ((n: number) => void) | null = null;

  constructor(
    private play: Play,
    fine: boolean,
  ) {
    const r = rng(6),
      rough = layers([8, 8], 4, 14, 0.6),
      clay = dress(
        new THREE.MeshStandardMaterial({ color: "#8f4424", roughness: 0.88, normalMap: normals(256, (u, v) => rough(u, v), 0.014) }),
      ),
      soaked = dress(new THREE.MeshPhysicalMaterial({ color: "#7a4a12", roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 })),
      cotton = dress(new THREE.MeshStandardMaterial({ color: "#ead9b4", roughness: 0.95 })),
      burnt = dress(new THREE.MeshStandardMaterial({ color: "#1c120c", roughness: 1, emissive: "#ff5a10", emissiveIntensity: 0 }));
    const line: Corner[] = [
      [0, 0],
      [0.2, 0, 0.02],
      [0.235, 0.035, 0.03],
      [0.35, 0.13, 0.08],
      [0.425, 0.245, 0.02],
      [0.436, 0.268, 0.012],
      [0.41, 0.272, 0.012],
      [0.395, 0.25, 0.02],
      [0.31, 0.13, 0.08],
      [0.16, 0.07, 0.04],
      [0, 0.06],
    ];
    const bowl = shade(
      spout(line, fine ? 96 : 60),
      (p, n) => (n.x * p.x + n.z * p.z < 0 && p.y > 0.055 && p.y < 0.26 ? 0.55 : 1) * (0.35 + 0.65 * clamp(p.y / 0.12)),
    );
    const oil = new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2),
      q = oil.attributes.position,
      level = 0.2;
    for (let i = 0; i < q.count; i++) {
      const a = Math.atan2(q.getZ(i), q.getX(i)),
        d = Math.hypot(q.getX(i), q.getZ(i)) * 0.362 * pinch(a, 0.74);
      q.setXYZ(i, Math.cos(a) * d, level, Math.sin(a) * d);
    }
    const wick = wire(
        [
          [-0.12, 0.205, 0.05],
          [0.05, 0.215, -0.02],
          [0.3, 0.225, 0.015],
          [0.48, 0.262, 0],
          [0.585, 0.3, 0],
        ],
        0.021,
        false,
        40,
        9,
      ),
      end = wire(
        [
          [0.578, 0.297, 0],
          [0.605, 0.318, 0],
          [0.62, 0.345, 0],
        ],
        0.019,
        false,
        8,
        9,
      );
    this.under.uBowl.value = this.flames.bowls;
    this.under.uFlame.value = this.flames.fire;
    this.group.add(rangoli(this.under, this.group));
    LAMPS.forEach(([x, z, turn, k], i) => {
      const one = new THREE.Group();
      one.add(make(bowl, clay), make(oil, soaked, false), make(wick, cotton, false), make(end, burnt, false));
      one.position.set(x, 0.004, z);
      one.rotation.y = turn;
      one.scale.setScalar(k * (0.97 + r() * 0.06));
      const h = touchable("lamp" + i, new THREE.BoxGeometry(1.15, 0.8, 0.95), 0.12, 0.35, 0);
      one.add(h);
      this.hits.push(h);
      this.group.add(one);
      const tip = new THREE.Vector3(0.615, 0.33, 0).multiplyScalar(k).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn).add(one.position);
      this.tips.push(tip);
      const f = flame(i);
      f.mesh.position.copy(tip);
      f.mesh.scale.setScalar(k);
      this.fires.push(f);
      this.group.add(f.mesh);
    });
  }

  get count() {
    return this.aim.reduce((a, b) => a + b, 0);
  }
  /** Light one lamp, or the next one that is dark. When all of them burn, blow them out. */
  press(i = this.aim.indexOf(0)) {
    if (i < 0) {
      this.aim.fill(0);
      this.play("blow", 0.7);
      this.onLit?.(0);
      return;
    }
    if (this.aim[i]) {
      this.aim[i] = 0;
      this.play("blow", 0.4);
    } else {
      this.aim[i] = 1;
      this.play("match", 0.7, 0.95 + i * 0.03);
    }
    this.onLit?.(this.count);
  }
  tap(part: string) {
    this.press(Number(part.slice(4)));
  }

  update(dt: number, time: number) {
    const at = this.glow.at.set(0, 0, 0);
    let sum = 0;
    this.lit.forEach((v, i) => {
      v += (this.aim[i] - v) * (1 - Math.exp(-dt * (this.aim[i] ? 3.2 : 9)));
      this.lit[i] = v < 0.002 ? 0 : v;
      const flick = 1 + 0.06 * Math.sin(time * 11 + i * 9) * Math.sin(time * 3.1 + i) + 0.04 * Math.sin(time * 23 + i * 5),
        w = v * flick * LAMPS[i][3];
      this.fires[i].u.uTime.value = time + i * 7.3;
      this.fires[i].u.uOn.value = v * (0.94 + 0.06 * flick);
      this.fires[i].mesh.visible = v > 0.01;
      this.flames.fire[i].set(this.tips[i].x, this.tips[i].y + 0.26 * LAMPS[i][3], this.tips[i].z, w * 0.82);
      at.addScaledVector(this.tips[i], w);
      sum += w;
    });
    if (sum > 0.001) at.divideScalar(sum);
    else at.set(0, 0.6, 0.1);
    at.y += 1.35;
    at.z += 0.25;
    this.glow.power = 12.5 * Math.pow(sum, 0.48);
    this.fill = 1 + 0.12 * sum;
    return sum > 0.001;
  }
}

/** A turned bowl, pinched into a spout while the clay is soft. */
function spout(corners: Corner[], around: number) {
  const line = profile(corners, 5),
    pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    n = around + 1,
    top = 0.272;
  line.forEach((p, j) => {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2,
        d = p.x * pinch(a, p.y / top),
        lip = 0.045 * Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a)) / 0.3) ** 2)) * clamp((p.y - 0.1) / 0.17);
      pos.push(Math.cos(a) * d, p.y + lip, Math.sin(a) * d);
      uv.push((i / around) * 3, j * 0.07);
    }
  });
  for (let j = 0; j < line.length - 1; j++)
    for (let i = 0; i < around; i++) {
      const a = j * n + i;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** An oil flame: blue where it starts, dark around the wick, yellow above, and its light in the air around it. */
function flame(seed: number) {
  const u = { uTime: { value: seed * 3 }, uOn: { value: 0 }, tDrift: { value: drift() } };
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4( ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz + vec3( position.xy * length( modelMatrix[ 0 ].xyz ), 0.0 ), 1.0 ); }`,
    fragmentShader: /* glsl */ `varying vec2 vP; uniform float uTime, uOn; uniform sampler2D tDrift;
      void main() {
        float high = 0.62 * uOn * ( 1.0 + 0.07 * sin( uTime * 9.0 ) + 0.05 * sin( uTime * 17.0 ) ), y = ( vP.y + 0.035 ) / max( high, 0.02 );
        float n = texture2D( tDrift, vec2( vP.x * 0.4, vP.y * 0.35 - uTime * 0.55 ) ).g - 0.5;
        float x = vP.x - ( sin( uTime * 2.3 ) * 0.022 + sin( uTime * 5.7 ) * 0.01 + n * 0.07 ) * max( y, 0.0 ) * max( y, 0.0 );
        float w = 0.092 * sqrt( uOn ) * pow( max( y, 0.0 ), 0.42 ) * pow( max( 1.0 - y, 0.0 ), 0.62 ) * 1.75, e = abs( x ) / max( w, 0.0001 );
        float body = ( 1.0 - smoothstep( 0.55, 1.0, e ) ) * step( 0.0, y ) * step( y, 1.0 );
        vec3 c = mix( vec3( 1.0, 0.36, 0.05 ), vec3( 1.0, 0.86, 0.5 ), smoothstep( 1.0, 0.25, e ) ) * smoothstep( 0.1, 0.42, y ) * 1.5;
        c *= 1.0 - 0.75 * smoothstep( 0.55, 0.1, e ) * smoothstep( 0.34, 0.12, y );
        c = mix( c, c * vec3( 1.0, 0.72, 0.38 ), smoothstep( 0.55, 1.0, y ) );
        vec3 blue = vec3( 0.08, 0.22, 0.95 ) * smoothstep( 0.32, 0.0, y ) * smoothstep( 0.25, 0.9, e ) * 0.9;
        float d = length( vec2( vP.x, ( vP.y - high * 0.42 ) * 0.86 ) );
        vec3 air = vec3( 1.0, 0.5, 0.16 ) * ( 0.2 * exp( - d * d * 14.0 ) + 0.075 * exp( - d * 2.6 ) ) * uOn * smoothstep( 1.6, 0.8, d );
        gl_FragColor = vec4( ( c + blue ) * body + air, 1.0 );
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).translate(0, 0.25, 0), m);
  mesh.renderOrder = 4;
  return { u, mesh };
}

/** Powder let through the fingers, a pinch at a time. */
function rangoli(lamps: ReturnType<typeof noLamps>, group: THREE.Object3D) {
  const S = 1024,
    cv = document.createElement("canvas"),
    r = rng(31);
  cv.width = cv.height = S;
  const c = cv.getContext("2d")!,
    R = S / 2;
  c.translate(R, R);
  const grain = (x: number, y: number, w: number, tone: string, n: number) => {
    c.fillStyle = tone;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28,
        d = Math.sqrt(-Math.log(1 - r() * 0.995)) * w * 0.62;
      c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.2 + r() * 1.5, 1.2 + r() * 1.5);
    }
  };
  const along = (f: (t: number) => [number, number], w: number, tone: string, steps: number) => {
    c.strokeStyle = tone;
    c.globalAlpha = 0.72;
    c.lineWidth = w * 1.5;
    c.lineJoin = "round";
    c.beginPath();
    for (let i = 0; i <= 60; i++) c.lineTo(...f(i / 60));
    c.stroke();
    c.globalAlpha = 1;
    for (let i = 0; i <= steps; i++) {
      const [x, y] = f(i / steps);
      grain(x, y, w * (0.8 + 0.4 * r()), tone, Math.round(w * 5.2));
    }
  };
  const petal =
    (a: number, from: number, to: number, wide: number) =>
    (t: number): [number, number] => {
      const k = t < 0.5 ? t * 2 : 2 - t * 2,
        side = t < 0.5 ? 1 : -1,
        d = from + (to - from) * k,
        o = side * wide * Math.sin(Math.PI * k ** 0.8);
      return [Math.cos(a) * d - Math.sin(a) * o, Math.sin(a) * d + Math.cos(a) * o];
    };
  const fillPetal = (a: number, from: number, to: number, wide: number, tone: string, n: number) => {
    for (let i = 0; i < n; i++) {
      const k = r(),
        side = (r() * 2 - 1) * 0.9,
        d = from + (to - from) * k,
        o = side * wide * Math.sin(Math.PI * k ** 0.8);
      grain(Math.cos(a) * d - Math.sin(a) * o, Math.sin(a) * d + Math.cos(a) * o, 5, tone, 5);
    }
  };
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.2832 + 0.314;
    fillPetal(a, R * 0.3, R * 0.6, R * 0.075, i % 2 ? "#f29a14" : "#f4c321", 900);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.2832 - Math.PI / 2;
    fillPetal(a, R * 0.6, R * 0.93, R * 0.09, "#e23a63", 950);
  }
  for (let i = 0; i < 10; i++) along(petal((i / 10) * 6.2832 + 0.314, R * 0.29, R * 0.62, R * 0.085), 5.6, "#fffdf8", 210);
  for (let i = 0; i < 5; i++) along(petal((i / 5) * 6.2832 - Math.PI / 2, R * 0.59, R * 0.95, R * 0.1), 5.6, "#fffdf8", 250);
  along((t) => [Math.cos(t * 6.2832) * R * 0.27, Math.sin(t * 6.2832) * R * 0.27], 6, "#fffdf8", 280);
  for (let i = 0; i < 5; i++)
    for (const o of [-0.23, 0.23]) {
      const a = ((i + 0.5) / 5) * 6.2832 - Math.PI / 2 + o;
      grain(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 9, "#fdfaf2", 260);
    }
  for (let i = 0; i < 700; i++) {
    const a = r() * 6.28,
      d = r() * R * 0.97;
    c.fillStyle = "rgba(253,250,242,.5)";
    c.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.4, 1.4);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 3.45).rotateX(-Math.PI / 2),
    dress(
      new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }),
      (sh) => {
        Object.assign(sh.uniforms, lamps, { uHome: { value: group.position } });
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
          .replace("#include <project_vertex>", "#include <project_vertex>\nvW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <map_pars_fragment>", "#include <map_pars_fragment>\nvarying vec3 vW; uniform vec3 uHome;" + LAMPLIGHT)
          .replace("#include <color_fragment>", "#include <color_fragment>\ngShared = 0.0;")
          .replace(
            "#include <opaque_fragment>",
            "outgoingLight += lamplight( vec3( vW.x - uHome.x, 0.0, vW.z - uHome.z ) ) * diffuseColor.rgb;\n#include <opaque_fragment>",
          );
      },
      "rangoli",
    ),
  );
  m.position.set(0, 0.003, 0.12);
  m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}
