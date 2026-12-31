/** A valve radio in a walnut cabinet, with a cloth on top as every radio had. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { layers, normals, rng } from "../room/noise";
import { shade, turn } from "../room/turn";
import { STATIONS } from "../stations";
import { bakelite, dress, make, steel } from "./materials";
import { clamp, mix, ramp, touchable, type Play, type Thing } from "./thing";

const W = 3.9,
  H = 2.5,
  D = 1.5,
  DIAL = { w: 3.42, h: 0.66, y: 0.98 },
  REACH = 3.02;

export class Radio implements Thing {
  readonly group = new THREE.Group();
  feet: [number, number, number, number][] = [
    [-1.25, 0, 0.72, 2.2],
    [0, 0, 0.75, 2.2],
    [1.25, 0, 0.72, 2.2],
  ];
  lean = 0.05;
  reach = 0.05;
  readonly hits: THREE.Object3D[] = [];
  on = false;
  /** where the needle is, 0 to 1 */
  tune = 0.565;
  glow = { at: new THREE.Vector3(0, 0.95, D / 2 + 0.75), color: new THREE.Color("#ffae52"), power: 0 };
  private dial = new THREE.Group();
  private knobs: THREE.Group[] = [];
  private warm = 0;
  private lit: { value: number } = { value: 0 };
  private eye = { uOn: { value: 0 }, uSignal: { value: 0 } };
  private needle: THREE.Mesh;
  private shown = -1;
  onTune: ((station: number, signal: number) => void) | null = null;

  constructor(
    private play: Play,
    fine: boolean,
  ) {
    const walnut = wood(),
      box = new THREE.Group();
    box.position.y = 0.09;
    this.group.add(box);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, to: THREE.Object3D = box, cast = true) => {
      const o = make(g, m, cast);
      o.position.set(x, y, z);
      to.add(o);
      return o;
    };
    const long = (g: THREE.BufferGeometry) => {
      const p = g.attributes.position,
        n = g.attributes.normal,
        uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++)
        Math.abs(n.getX(i)) > 0.7
          ? uv.setXY(i, p.getZ(i) / 4 + 0.3, p.getY(i) / 2.6)
          : Math.abs(n.getY(i)) > 0.7
            ? uv.setXY(i, p.getX(i) / 4, p.getZ(i) / 2.6 + 0.4)
            : uv.setXY(i, p.getX(i) / 4, p.getY(i) / 2.6);
      return g;
    };
    // the case, and the frame around its front
    add(
      shade(long(new RoundedBoxGeometry(W, H, D, 8, 0.2)), (p) => mix(0.3, 1, ramp(-H / 2, -H / 2 + 0.3, p.y))),
      walnut,
      0,
      H / 2,
      -0.04,
    );
    const frame = rounded(W - 0.02, H - 0.02, 0.22),
      hole = rounded(W - 0.42, H - 0.42, 0.1);
    frame.holes.push(new THREE.Path(hole.getPoints(8)));
    const rim = new THREE.ExtrudeGeometry(frame, {
      depth: 0.07,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 4,
      curveSegments: 10,
    });
    add(long(rim), walnut, 0, H / 2, D / 2 - 0.09);
    for (const x of [-1.5, 1.5]) add(new RoundedBoxGeometry(0.5, 0.12, 1.1, 2, 0.03), bakelite(), x, -0.035, 0);
    // the cloth the sound comes through
    const front = D / 2 - 0.02,
      cloth = add(
        shade(new THREE.PlaneGeometry(W - 0.4, 1.06, 40, 20), (p) =>
          mix(0.42, 1, ramp(0, 0.16, Math.min((W - 0.4) / 2 - Math.abs(p.x), 0.53 - Math.abs(p.y)))),
        ),
        weave(),
        0,
        1.79,
        front,
        box,
        false,
      );
    cloth.receiveShadow = true;
    const brass = steel({ turned: false, rough: 0.3, tone: "#d2a95c" });
    for (const y of [1.55, 1.79, 2.03]) add(new RoundedBoxGeometry(W - 0.42, 0.045, 0.05, 3, 0.02), brass, 0, y, front + 0.035);
    add(new RoundedBoxGeometry(W - 0.42, 0.04, 0.06, 3, 0.018), brass, 0, 1.325, front + 0.02);
    add(new RoundedBoxGeometry(W - 0.42, 0.04, 0.06, 3, 0.018), brass, 0, 0.635, front + 0.02);
    // the dial: names painted on the back of a sheet of glass, with a lamp behind
    const print = dialPrint(),
      face = dress(
        new THREE.MeshPhysicalMaterial({
          map: print.day,
          emissiveMap: print.night,
          emissive: "#ffffff",
          emissiveIntensity: 1,
          roughness: 0.5,
          clearcoat: 1,
          clearcoatRoughness: 0.03,
        }),
        (sh) => {
          Object.assign(sh.uniforms, { uLit: this.lit });
          sh.fragmentShader = sh.fragmentShader
            .replace("#include <emissivemap_pars_fragment>", "#include <emissivemap_pars_fragment>\nuniform float uLit;")
            .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uLit;\ngShared = 0.0;");
        },
        "dial",
      );
    this.dial.position.set(0, DIAL.y, front + 0.015);
    box.add(this.dial);
    add(new THREE.PlaneGeometry(W - 0.42, DIAL.h), face, 0, 0, 0, this.dial, false);
    const wire = dress(new THREE.MeshStandardMaterial({ color: "#b0230f", emissive: "#ff3a12", emissiveIntensity: 0.12, roughness: 0.4 }));
    this.needle = add(new THREE.BoxGeometry(0.018, DIAL.h - 0.1, 0.006), wire, 0, 0, 0.012, this.dial, false);
    // the magic eye: the green closes as the station comes in
    const eye = new THREE.Mesh(
      new THREE.CircleGeometry(0.125, 40),
      new THREE.ShaderMaterial({
        uniforms: this.eye,
        vertexShader:
          "varying vec2 vP; void main() { vP = position.xy / 0.125; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
        fragmentShader: /* glsl */ `varying vec2 vP; uniform float uOn, uSignal; void main() { float d = length( vP ), a = abs( atan( vP.x, - vP.y ) ), gap = mix( 1.15, 0.05, uSignal );
        float g = smoothstep( gap - 0.05, gap + 0.05, a ) * smoothstep( 0.34, 0.42, d ) * smoothstep( 0.92, 0.84, d ); vec3 c = vec3( 0.12, 1.0, 0.42 ) * ( 0.35 + 0.75 * d ) * g * uOn + vec3( 0.02, 0.09, 0.05 ) * uOn * smoothstep( 1.0, 0.8, d );
        c = mix( c, vec3( 0.012 ), smoothstep( 0.33, 0.29, d ) ); c += vec3( 0.16 ) * smoothstep( 0.2, 0.0, length( vP - vec2( -0.42, 0.5 ) ) ) * ( 0.3 + 0.2 * uOn ); gl_FragColor = vec4( c, 1.0 );
        #include <colorspace_fragment>
      }`,
      }),
    );
    eye.position.set(0, 1.79, front + 0.075);
    add(
      turn(
        [
          [0.12, 0],
          [0.165, 0, 0.004],
          [0.17, 0.05, 0.015],
          [0.128, 0.052, 0.008],
          [0.122, 0.0],
        ],
        48,
      ).rotateX(Math.PI / 2),
      brass,
      0,
      1.79,
      front + 0.03,
    );
    box.add(eye);
    // knobs
    const ivory = dress(new THREE.MeshPhysicalMaterial({ color: "#3a2113", roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.15 })),
      ridge = turn(
        [
          [0, 0],
          [0.215, 0, 0.01],
          [0.225, 0.03, 0.01],
          [0.205, 0.16, 0.03],
          [0.15, 0.19, 0.03],
          [0.14, 0.175, 0.01],
          [0, 0.175],
        ],
        96,
      ).rotateX(Math.PI / 2),
      p = ridge.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const d = Math.hypot(p.getX(i), p.getY(i));
      if (d > 0.18) {
        const a = Math.atan2(p.getY(i), p.getX(i)),
          k = 1 + 0.022 * Math.cos(a * 32);
        p.setXY(i, p.getX(i) * k, p.getY(i) * k);
      }
    }
    ridge.computeVertexNormals();
    for (const [x, k] of [
      [-1.38, 1],
      [-0.72, 0.78],
      [0.72, 0.78],
      [1.38, 1],
    ]) {
      const knob = new THREE.Group();
      knob.position.set(x, 0.385, front + 0.01);
      knob.scale.setScalar(k);
      add(ridge, ivory, 0, 0, 0, knob);
      add(new THREE.CircleGeometry(0.135, 40), brass, 0, 0, 0.178, knob, false);
      add(new THREE.BoxGeometry(0.018, 0.09, 0.012), ivory, 0, 0.075, 0.18, knob, false);
      add(
        new THREE.CircleGeometry(0.26, 48),
        dress(new THREE.MeshStandardMaterial({ color: "#1a0f08", roughness: 0.8 })),
        0,
        0,
        0.002,
        knob,
        false,
      );
      this.knobs.push(knob);
      box.add(knob);
    }
    const panel = add(long(new THREE.PlaneGeometry(W - 0.4, 0.44)), walnut, 0, 0.42, front, box, false);
    panel.receiveShadow = true;
    // the crocheted cloth, hanging a little over the front
    const lace = crochet(),
      drape = new THREE.PlaneGeometry(2.9, 1.65, fine ? 60 : 30, 60),
      dp = drape.attributes.position,
      back = -0.62,
      edge = D / 2 - 0.2,
      r = 0.21;
    for (let i = 0; i < dp.count; i++) {
      const x = dp.getX(i),
        s = 0.825 - dp.getY(i),
        flat = edge - back,
        over = s - flat,
        bend = Math.min(1, over / (r * 1.57)); // along the top, round the corner, down
      const wave = over > 0 ? 0.016 * Math.sin(x * 9 + 1) * ramp(0, 0.3, over) : 0.004 * Math.sin(x * 7) * Math.sin(s * 9);
      if (over <= 0) dp.setXYZ(i, x, H + 0.006 + Math.abs(wave), back + s);
      else {
        const a = bend * 1.57;
        dp.setXYZ(
          i,
          x * (1 + wave * 0.1),
          H + 0.006 - (1 - Math.cos(a)) * r - Math.max(0, over - r * 1.57),
          edge + Math.sin(a) * r + 0.012 + wave + 0.01 * ramp(0, 0.2, over),
        );
      }
    }
    drape.computeVertexNormals();
    add(drape, lace, 0, 0, 0);
    for (const h of [
      touchable("dial", new THREE.BoxGeometry(W - 0.3, DIAL.h + 0.1, 0.1), 0, DIAL.y, front + 0.05),
      touchable("power", new THREE.BoxGeometry(0.62, 0.55, 0.2), -1.38, 0.38, front + 0.1),
      touchable("power", new THREE.BoxGeometry(0.5, 0.5, 0.2), -0.72, 0.38, front + 0.1),
      touchable("tuner", new THREE.BoxGeometry(0.5, 0.5, 0.2), 0.72, 0.38, front + 0.1),
      touchable("tuner", new THREE.BoxGeometry(0.62, 0.55, 0.2), 1.38, 0.38, front + 0.1),
      touchable("case", new THREE.BoxGeometry(W, H, D), 0, H / 2, -0.02),
    ]) {
      box.add(h);
      this.hits.push(h);
    }
    this.set(this.tune);
  }

  press(on = !this.on) {
    this.on = on;
    this.play("click", 0.8, on ? 1 : 0.9);
    this.shown = -1;
  }
  /** The left knobs switch it on. Touch the dial and the needle goes there. */
  tap(part: string, at: THREE.Vector3) {
    if (part === "power") return this.press();
    if (part === "case") return this.play("knock", 0.6);
    if (part === "tuner") return this.go();
    if (!this.on) this.press(true);
    const t = (at.x - this.group.position.x) / REACH + 0.5,
      near = STATIONS.reduce((a, b) => (Math.abs(b.at - t) < Math.abs(a.at - t) ? b : a));
    this.goal = Math.abs(near.at - t) < 0.06 ? near.at : clamp(t, 0.02, 0.98);
  }
  drag(part: string, dx: number) {
    if (part !== "dial" && part !== "tuner") return;
    this.goal = -1;
    this.set(this.tune + dx / (part === "dial" ? REACH : 9));
  }
  /** The station under the needle and how well it comes in. */
  get station(): [number, number] {
    let best = 0,
      s = 0;
    STATIONS.forEach((t, i) => {
      const k = Math.exp(-(((this.tune - t.at) / 0.021) ** 2));
      if (k > s) {
        s = k;
        best = i;
      }
    });
    return [best, s];
  }
  /** Move the needle. Close to a station it slips into place by itself when let go. */
  set(t: number) {
    this.tune = clamp(t, 0.02, 0.98);
    this.needle.position.x = (this.tune - 0.5) * REACH;
    this.knobs[3].rotation.z = this.knobs[2].rotation.z = -(this.tune - 0.5) * 14;
    this.shown = -1;
  }
  private goal = -1;
  /** Turn to a station, or to the next one along. */
  go(i = (STATIONS.findIndex((s) => s.at > this.tune + 0.01) + STATIONS.length) % STATIONS.length) {
    this.goal = STATIONS[i]?.at ?? STATIONS[0].at;
    if (!this.on) this.press(true);
  }
  drop() {
    const [i, s] = this.station;
    if (s > 0.12) this.goal = STATIONS[i].at;
  }

  update(dt: number, time: number) {
    if (this.goal >= 0) {
      const d = this.goal - this.tune;
      if (Math.abs(d) < 0.0008) {
        this.set(this.goal);
        this.goal = -1;
      } else this.set(this.tune + clamp(d * (1 - Math.exp(-dt * 7)), -dt * 0.42, dt * 0.42));
    }
    // valves take a moment to warm up
    this.warm += ((this.on ? 1 : 0) - this.warm) * (1 - Math.exp(-dt * (this.on ? 2.2 : 5)));
    if (this.warm < 0.002) this.warm = 0;
    const [i, s] = this.station;
    this.lit.value = this.warm * 1.5;
    this.eye.uOn.value = this.warm ** 2;
    this.eye.uSignal.value +=
      (s * (0.93 + 0.05 * Math.sin(time * 5) * Math.sin(time * 13)) - this.eye.uSignal.value) * (1 - Math.exp(-dt * 10));
    (this.needle.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.12 + this.warm * 1.5;
    this.glow.power = 5.5 * this.warm;
    if (this.shown !== s) {
      this.shown = s;
      this.onTune?.(this.on ? i : -1, this.on ? s : 0);
    }
    return this.warm > 0 || this.goal >= 0;
  }
}

function rounded(w: number, h: number, r: number) {
  const s = new THREE.Shape(),
    x = w / 2 - r,
    y = h / 2 - r;
  s.moveTo(-x, -h / 2);
  s.lineTo(x, -h / 2);
  s.absarc(x, -y, r, -Math.PI / 2, 0);
  s.lineTo(w / 2, y);
  s.absarc(x, y, r, 0, Math.PI / 2);
  s.lineTo(-x, h / 2);
  s.absarc(-x, y, r, Math.PI / 2, Math.PI);
  s.lineTo(-w / 2, -y);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5);
  return s;
}
const sheet = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, color = true) => {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** Walnut under many coats of lacquer. */
export function wood(dark = [52, 25, 12], light = [142, 82, 38]) {
  const S = 1024,
    long = layers([2, 14], 5, 101, 0.55),
    fibre = layers([5, 180], 2, 7),
    broad = layers([2, 3], 3, 55),
    map = sheet(S, S, (c) => {
      const d = c.createImageData(S, S);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const u = x / S,
            v = y / S,
            bow = broad(u, v),
            ring = 0.5 + 0.5 * Math.sin((v * 9 + bow * 3.4 + long(u, v) * 1.5) * 6.2832),
            k = clamp(0.18 + 0.42 * ring ** 1.5 + 0.55 * (long(u, v) - 0.5) + 0.42 * (fibre(u, v) - 0.5) + 0.2 * (bow - 0.5)),
            i = (y * S + x) * 4;
          for (let j = 0; j < 3; j++) d.data[i + j] = dark[j] + (light[j] - dark[j]) * k;
          d.data[i + 3] = 255;
        }
      c.putImageData(d, 0, 0);
    });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return dress(new THREE.MeshPhysicalMaterial({ map, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.08 }));
}

/** Woven cloth with a gold thread in it. */
function weave() {
  const S = 128,
    r = rng(2),
    map = sheet(S, S, (c) => {
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const over = (x + y) % 2,
            gold = x % 8 === 3 || y % 8 === 3,
            k = 0.82 + r() * 0.3;
          c.fillStyle = gold
            ? `rgb(${196 * k},${150 * k},${72 * k})`
            : over
              ? `rgb(${150 * k},${116 * k},${78 * k})`
              : `rgb(${112 * k},${82 * k},${52 * k})`;
          c.fillRect(x * 8, y * 8, 8, 8);
          c.fillStyle = "rgba(20,10,4,.5)";
          over ? c.fillRect(x * 8, y * 8 + 7, 8, 1.5) : c.fillRect(x * 8 + 7, y * 8, 1.5, 8);
        }
    });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(26, 8);
  const n = normals(
    128,
    (u, v) => {
      const x = u * 16,
        y = v * 16,
        over = (Math.floor(x) + Math.floor(y)) % 2;
      return over
        ? Math.sin((x % 1) * Math.PI) * (0.6 + 0.4 * Math.sin((y % 1) * Math.PI))
        : Math.sin((y % 1) * Math.PI) * (0.6 + 0.4 * Math.sin((x % 1) * Math.PI));
    },
    0.02,
  );
  n.repeat.set(26, 8);
  return dress(new THREE.MeshStandardMaterial({ map, normalMap: n, roughness: 0.95 }));
}

/** The dial twice: the paint by daylight, and what shines through it at night. */
function dialPrint() {
  const w = 2048,
    h = Math.round((2048 * DIAL.h) / (W - 0.42)),
    px = (t: number) => w / 2 + (t - 0.5) * REACH * (w / (W - 0.42));
  const draw = (night: boolean) => (c: CanvasRenderingContext2D) => {
    const ink = night ? "#ffcf87" : "#d9c08d",
      faint = night ? "rgba(255,170,80,.75)" : "rgba(217,192,141,.6)";
    c.fillStyle = night ? "#000" : "#150d08";
    c.fillRect(0, 0, w, h);
    if (night)
      for (const x of [0.16, 0.5, 0.84]) {
        const g = c.createRadialGradient(w * x, h * 0.96, 0, w * x, h * 0.96, w * 0.26);
        g.addColorStop(0, "rgba(200,96,24,.42)");
        g.addColorStop(1, "rgba(120,50,8,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }
    c.strokeStyle = faint;
    c.lineWidth = 3;
    for (const y of [0.36, 0.7]) {
      c.beginPath();
      c.moveTo(px(0), h * y);
      c.lineTo(px(1), h * y);
      c.stroke();
    }
    for (let i = 0; i <= 100; i++) {
      const big = i % 10 === 0,
        x = px(i / 100);
      c.lineWidth = big ? 4 : 2;
      c.beginPath();
      c.moveTo(x, h * (big ? 0.88 : 0.905));
      c.lineTo(x, h * 0.94);
      c.stroke();
    }
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    c.fillStyle = ink;
    if (night) {
      c.shadowColor = "rgba(255,150,50,.9)";
      c.shadowBlur = 14;
    }
    for (const s of STATIONS) {
      const y = h * (s.row ? 0.7 : 0.36),
        x = px(s.at),
        us = s.name === "CEYLON";
      c.font = `700 ${us ? 66 : 58}px Mukta, sans-serif`;
      c.fillStyle = us ? (night ? "#ff8d4a" : "#cf7a3c") : ink;
      c.fillText(s.name, x, y - 17);
      c.beginPath();
      c.moveTo(x, y + 4);
      c.lineTo(x - 11, y + 24);
      c.lineTo(x + 11, y + 24);
      c.fill();
    }
    c.shadowBlur = 0;
  };
  return { day: sheet(w, h, draw(false)), night: sheet(w, h, draw(true)) };
}

/** Crochet, by hand, over many afternoons. */
function crochet() {
  const w = 1024,
    h = 584,
    map = sheet(w, h, (c) => {
      c.clearRect(0, 0, w, h);
      const cell = 64,
        thread = (n: number) => {
          c.strokeStyle = "#fbf6ea";
          c.lineWidth = n;
          c.lineCap = "round";
        };
      for (let y = -1; y < 8; y++)
        for (let x = 0; x < w / cell; x++) {
          const cx = (x + 0.5) * cell,
            cy = (y + 0.5) * cell;
          thread(7);
          c.beginPath();
          c.arc(cx, cy, 27, 0, 7);
          c.stroke();
          thread(6);
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * 6.2832;
            c.beginPath();
            c.moveTo(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7);
            c.lineTo(cx + Math.cos(a) * 25, cy + Math.sin(a) * 25);
            c.stroke();
          }
          thread(7);
          c.beginPath();
          c.arc(cx, cy, 8, 0, 7);
          c.stroke();
          c.beginPath();
          c.arc(cx + cell / 2, cy + cell / 2, 7, 0, 7);
          c.stroke();
        }
      thread(13);
      c.beginPath();
      c.moveTo(0, 520);
      c.lineTo(w, 520);
      c.stroke();
      // the scalloped hem
      for (let x = 0; x < w / cell; x++)
        for (const [r, n] of [
          [30, 9],
          [19, 5],
        ]) {
          thread(n);
          c.beginPath();
          c.arc((x + 0.5) * cell, 524, r, 0, Math.PI);
          c.stroke();
        }
      for (let x = 0; x < w / cell; x++) {
        c.fillStyle = "#fbf6ea";
        c.beginPath();
        c.arc((x + 0.5) * cell, 560, 7, 0, 7);
        c.fill();
      }
    });
  return dress(new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }));
}
