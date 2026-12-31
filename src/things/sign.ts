/** The sign at the entrance, corrected by somebody, and the first tea of the day under it. */
import * as THREE from "three";
import { layers, normals, rng } from "../room/noise";
import { shade, turn } from "../room/turn";
import { Steam } from "./fire";
import { dress, halo, make, steel } from "./materials";
import { touchable, type Play, type Thing } from "./thing";

const W = 3.7,
  H = 1.95,
  WALL = -2.35;

export class Sign implements Thing {
  readonly group = new THREE.Group();
  feet: [number, number, number, number][] = [[0.55, 0.55, 0.36, 0.8]];
  lean = 0.1;
  reach = 0.1;
  readonly hits: THREE.Object3D[] = [];
  private hung = new THREE.Group();
  private plate = new THREE.Group();
  private tea = new THREE.Group();
  private swing = 0.05;
  private speed = 0;
  private steam = new Steam(1.9, 2.7);
  private steaming = false;

  constructor(
    private play: Play,
    fine: boolean,
  ) {
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, to: THREE.Object3D = this.group, cast = true) => {
      const o = make(g, m, cast);
      o.position.set(x, y, z);
      to.add(o);
      return o;
    };
    const iron = steel({ turned: false, rough: 0.55, tone: "#6d6560" });
    // everything swings from one nail
    const nail = [0, 3.62, WALL + 0.12] as const;
    this.plate.position.set(...nail);
    this.hung.add(this.plate);
    this.group.add(this.hung);
    const n = add(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 16).rotateX(Math.PI / 2), iron, nail[0], nail[1], nail[2] - 0.02, this.hung);
    n.rotation.x = -0.25;
    add(new THREE.SphereGeometry(0.075, 16, 10).scale(1, 1, 0.5), iron, nail[0], nail[1] + 0.03, nail[2] + 0.13, this.hung);
    // a plate of steel, pressed a little hollow, dipped in enamel and baked
    const g = new THREE.PlaneGeometry(W, H, 60, 34),
      p = g.attributes.position,
      round = 0.16;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i);
      const cx = Math.max(0, Math.abs(x) - (W / 2 - round)),
        cy = Math.max(0, Math.abs(y) - (H / 2 - round)),
        d = Math.hypot(cx, cy);
      if (cx > 0 && cy > 0) {
        const k = Math.max(cx, cy) / d;
        x = Math.sign(x) * (W / 2 - round + cx * k);
        y = Math.sign(y) * (H / 2 - round + cy * k);
      }
      const edge = Math.min(W / 2 - Math.abs(x), H / 2 - Math.abs(y));
      p.setXYZ(i, x, y, 0.09 * (1 - Math.exp(-Math.max(0, edge) / 0.1)) + 0.03 * Math.cos((x / W) * 3.1) * Math.cos((y / H) * 3.1));
    }
    g.computeVertexNormals();
    const art = enamel(),
      ripple = layers([4, 3], 3, 12),
      face = dress(
        new THREE.MeshPhysicalMaterial({
          map: art.color,
          roughnessMap: art.rough,
          roughness: 1,
          clearcoat: 1,
          clearcoatMap: art.gloss,
          clearcoatRoughness: 0.07,
          normalMap: normals(128, (u, v) => ripple(u, v), 0.02),
          side: THREE.DoubleSide,
        }),
      );
    face.clearcoatNormalMap = face.normalMap;
    face.clearcoatNormalScale.setScalar(0.5);
    const drop = -1.62;
    add(g, face, 0, drop, 0.06, this.plate);
    const soft = halo(W, H, 0.16, 0.36, 0.5);
    soft.position.set(0, drop - 0.1, -0.1);
    this.plate.add(soft);
    const chain = (s: number) => {
      // links of wire, each turned a quarter from the last
      const a = new THREE.Vector3(0, -0.02, 0.05),
        b = new THREE.Vector3(s * (W / 2 - 0.34), drop + H / 2 - 0.13, 0.15),
        len = a.distanceTo(b),
        n = Math.round(len / 0.115),
        link = new THREE.TorusGeometry(0.058, 0.014, 7, 18).scale(1, 0.62, 1),
        many = new THREE.InstancedMesh(link, iron, n),
        o = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        o.position.lerpVectors(a, b, (i + 0.5) / n);
        o.rotation.set(0, 0, Math.atan2(b.y - a.y, b.x - a.x));
        o.rotateX(i % 2 ? Math.PI / 2 : 0.2);
        o.updateMatrix();
        many.setMatrixAt(i, o.matrix);
      }
      many.castShadow = true;
      this.plate.add(many);
    };
    chain(1);
    chain(-1);

    // tea, in the small ribbed glass it is always sold in
    const t = this.tea,
      seg = fine ? 128 : 84;
    t.position.set(0.55, 0, 0.55);
    this.group.add(t);
    const ribbed = (r: number, y: number) => (g: THREE.BufferGeometry) => {
      const q = g.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const d = Math.hypot(q.getX(i), q.getZ(i)),
          a = Math.atan2(q.getZ(i), q.getX(i)),
          h = q.getY(i),
          k =
            1 +
            r *
              Math.abs(Math.cos(a * 8)) *
              Math.min(1, Math.max(0, (h - 0.1) / 0.08)) *
              Math.min(1, Math.max(0, (y - h) / 0.08)) *
              (d > 0.05 ? 1 : 0);
        q.setX(i, q.getX(i) * k);
        q.setZ(i, q.getZ(i) * k);
      }
      g.computeVertexNormals();
      return g;
    };
    const milky = dress(
      new THREE.MeshPhysicalMaterial({
        color: "#a0683e",
        roughness: 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        emissive: "#7a4018",
        emissiveIntensity: 0.18,
      }),
    );
    add(
      shade(
        ribbed(
          0.035,
          0.6,
        )(
          turn(
            [
              [0, 0.14],
              [0.255, 0.14, 0.03],
              [0.275, 0.2, 0.03],
              [0.318, 0.66],
              [0.3, 0.665, 0.01],
              [0, 0.66],
            ],
            seg,
          ),
        ),
        (q) => 0.55 + 0.45 * Math.min(1, q.y / 0.4),
      ),
      milky,
      0,
      0,
      0,
      t,
    );
    add(
      shade(new THREE.TorusGeometry(0.3, 0.012, 8, seg).rotateX(Math.PI / 2), () => 1),
      dress(new THREE.MeshPhysicalMaterial({ color: "#d9a56c", roughness: 0.5 })),
      0,
      0.665,
      0,
      t,
      false,
    );
    const u = { envMap: { value: null as THREE.Texture | null } },
      clear = new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader:
          "varying vec3 vN, vP; varying float vY; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vY = position.y; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: /* glsl */ `varying vec3 vN, vP; varying float vY; uniform samplerCube envMap; void main() { vec3 v = normalize( vP - cameraPosition ), n = normalize( vN ); if ( dot( n, v ) > 0.0 ) n = - n; float c = 1.0 - max( dot( - v, n ), 0.0 ), f = 0.045 + 0.9 * c * c * c * c;
        vec3 r = textureLod( envMap, reflect( v, n ), 0.0 ).rgb * f, base = textureLod( envMap, refract( v, n, 0.67 ), 1.0 ).rgb * vec3( 0.86, 0.95, 0.92 ); float foot = smoothstep( 0.14, 0.09, vY );
        r += base * foot * 0.55; r += vec3( 0.75, 0.9, 0.85 ) * 0.05 * c; gl_FragColor = vec4( r, clamp( f * 0.7 + foot * 0.55 + 0.03, 0.0, 1.0 ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      });
    Object.defineProperty(clear, "envMap", { get: () => u.envMap.value, set: (m) => (u.envMap.value = m) });
    const glass = new THREE.Mesh(
      ribbed(
        0.045,
        0.62,
      )(
        turn(
          [
            [0, 0],
            [0.24, 0, 0.02],
            [0.265, 0.03, 0.02],
            [0.35, 0.86, 0.01],
            [0.338, 0.875, 0.008],
            [0.325, 0.86, 0.008],
          ],
          seg,
        ),
      ),
      clear,
    );
    glass.renderOrder = 2;
    t.add(glass);
    const plate = touchable("sign", new THREE.BoxGeometry(W, H + 0.3, 0.2), 0, drop, 0.05),
      cup = touchable("tea", new THREE.CylinderGeometry(0.42, 0.34, 1, 12), 0, 0.45, 0);
    this.plate.add(plate);
    this.hits.push(plate, cup);
    this.steam.mesh.position.set(0, 0.72, 0.01);
    t.add(cup, this.steam.mesh);
  }

  /** On a tall screen the title is right above the sign, so the sign hangs lower and the tea moves out of its way. */
  arrange(wide: boolean) {
    this.hung.position.y = wide ? 0 : -0.52;
    this.tea.position.x = wide ? 0.55 : 1.25;
    this.feet = [[this.tea.position.x, 0.55, 0.36, 0.8]];
  }

  /** Give it a push. */
  press(v = 1) {
    this.speed += 1.5 * v;
    this.play("creak", 0.4);
  }
  tap(part: string) {
    if (part === "tea") return this.play("glass", 0.5, 0.8);
    this.press(this.swing > 0 ? -1 : 1);
  }
  drag(part: string, dx: number) {
    if (part === "sign") {
      this.swing = Math.max(-1, Math.min(1, this.swing + dx * 0.5));
      this.speed = 0;
    }
  }
  drop(part: string, speed: number) {
    if (part === "sign") {
      this.speed = Math.max(-3, Math.min(3, speed * 0.35));
      this.play("creak", 0.4);
    }
  }

  update(dt: number) {
    if (!this.steaming) {
      this.steam.blow(true);
      this.steaming = true;
    }
    this.steam.update(dt, 0.1, true);
    this.speed += (-this.swing * 9 - this.speed * 0.42) * dt;
    this.swing += this.speed * dt;
    this.plate.rotation.z = this.swing * 0.34;
    return true;
  }
}

/** The sign's paint: baked enamel, chips and rust, and two corrections in red. */
function enamel() {
  const w = 1480,
    h = 780,
    r = rng(23),
    mk = () => {
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      return [cv, cv.getContext("2d")!] as const;
    };
  const [a, c] = mk(),
    [b, k] = mk(),
    [gl, q] = mk();
  c.fillStyle = "#f3f0e4";
  c.fillRect(0, 0, w, h);
  k.fillStyle = "rgb(0,120,0)";
  k.fillRect(0, 0, w, h);
  q.fillStyle = "#fff";
  q.fillRect(0, 0, w, h);
  c.strokeStyle = "#1f3f7d";
  c.lineWidth = 26;
  c.beginPath();
  c.roundRect(38, 38, w - 76, h - 76, 46);
  c.stroke();
  c.fillStyle = "#1f3f7d";
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.font = "400 218px 'Rozha One', serif";
  c.fillText("छूना मना है", w / 2, 342);
  c.font = "700 150px Mukta, sans-serif";
  c.save();
  c.translate(w / 2, 606);
  c.scale(1.02, 1);
  c.fillText("DO NOT TOUCH", 0, 0);
  c.restore();
  // brush and red oil paint, some other day
  const wide = (x: number, y: number, x1: number, y1: number, t: number) => {
    c.save();
    c.strokeStyle = "#c4231a";
    c.lineCap = "round";
    for (let i = 0; i < 9; i++) {
      c.globalAlpha = 0.55 + r() * 0.4;
      c.lineWidth = t * (0.18 + r() * 0.2);
      const o = (i / 8 - 0.5) * t * 0.8;
      c.beginPath();
      c.moveTo(x + r() * 12, y + o);
      c.quadraticCurveTo((x + x1) / 2, (y + y1) / 2 + o + 12, x1 - r() * 26, y1 + o + (r() - 0.5) * 3);
      c.stroke();
    }
    c.restore();
  };
  c.font = "700 150px Mukta, sans-serif";
  const full = c.measureText("DO NOT TOUCH").width * 1.02,
    part = c.measureText("DO NOT").width * 1.02,
    x0 = w / 2 - full / 2;
  wide(x0 - 22, 566, x0 + part + 20, 540, 36);
  c.font = "400 218px 'Rozha One', serif";
  const line = c.measureText("छूना मना है").width,
    upto = c.measureText("छूना मना ").width,
    at = w / 2 - line / 2 + upto - 12;
  c.save();
  c.strokeStyle = c.fillStyle = "#c4231a";
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = 13;
  c.beginPath();
  c.moveTo(at - 30, 398);
  c.lineTo(at, 352);
  c.lineTo(at + 26, 396);
  c.stroke();
  c.font = "700 122px Mukta, sans-serif";
  c.translate(at + 6, 152);
  c.rotate(-0.055);
  c.lineWidth = 5;
  c.fillText("नहीं", 0, 0);
  c.strokeText("नहीं", 0, 0);
  c.restore();
  // chips: black where the steel shows, rust running down from it
  const chip = (x: number, y: number, s: number) => {
    const pts = Array.from({ length: 12 }, (_, i) => {
      const t = (i / 12) * 6.283,
        d = s * (0.55 + r() * 0.55);
      return [x + Math.cos(t) * d, y + Math.sin(t) * d] as const;
    });
    const path = (ctx: CanvasRenderingContext2D, grow: number) => {
      ctx.beginPath();
      pts.forEach(([px, py]) => ctx.lineTo(x + (px - x) * grow, y + (py - y) * grow));
      ctx.closePath();
    };
    const g = c.createLinearGradient(0, y, 0, y + s * 5);
    g.addColorStop(0, "rgba(140,70,24,.5)");
    g.addColorStop(1, "rgba(140,70,24,0)");
    c.fillStyle = g;
    c.fillRect(x - s * 0.45, y, s * 0.9, s * 5);
    c.fillStyle = "rgba(120,58,22,.55)";
    path(c, 1.45);
    c.fill();
    c.fillStyle = "#5b3521";
    path(c, 1.1);
    c.fill();
    c.fillStyle = "#241a16";
    path(c, 0.85);
    c.fill();
    for (let i = 0; i < s * 3; i++) {
      c.fillStyle = r() < 0.5 ? "rgba(168,88,36,.7)" : "rgba(60,34,22,.7)";
      c.fillRect(x + (r() - 0.5) * s * 1.6, y + (r() - 0.5) * s * 1.6, 2.2, 2.2);
    }
    k.fillStyle = "rgb(0,225,0)";
    path(k, 1.3);
    k.fill();
    q.fillStyle = "#000";
    path(q, 1.35);
    q.fill();
  };
  for (const [x, y, s] of [
    [26, 420, 24],
    [30, 60, 34],
    [w - 24, 250, 22],
    [w - 40, h - 34, 40],
    [420, h - 18, 20],
    [960, 18, 18],
    [1210, 118, 13],
    [205, 690, 11],
    [w - 130, 470, 8],
  ])
    chip(x, y, s);
  for (const x of [138, w - 138]) {
    c.fillStyle = "rgba(130,66,26,.4)";
    c.fillRect(x - 11, 96, 22, 90);
    chip(x, 78, 20);
    c.fillStyle = "#0d0a09";
    c.beginPath();
    c.arc(x, 78, 14, 0, 7);
    c.fill();
  }
  // years of dust
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(110,90,60,${r() * 0.09})`;
    const s = 1 + r() * 4;
    c.fillRect(r() * w, r() * h, s, s);
  }
  const tex = (cv: HTMLCanvasElement, color: boolean) => {
    const t = new THREE.CanvasTexture(cv);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { color: tex(a, true), rough: tex(b, false), gloss: tex(gl, false) };
}
