/** The last things in the house to be touched every day: a bulb on a wire, and its switch. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { shade, turn, wire } from "../room/turn";
import { bakelite, dress, halo, make, steel } from "./materials";
import { wood } from "./radio";
import { mix, rattle, touchable, type Play, type Thing } from "./thing";

const WALL = -2.35,
  HANG = 9.2;

export class Switch implements Thing {
  readonly group = new THREE.Group();
  feet: [number, number, number, number][] = [];
  on = true;
  readonly hits: THREE.Object3D[] = [];
  sun = 1;
  fill = 1;
  dark = 0;
  glow = { at: new THREE.Vector3(0, 3.1, 0.2), color: new THREE.Color("#ffb45e"), power: 0 };
  private lever = new THREE.Group();
  private bulb = new THREE.Group();
  /** the bulb hangs clear of the title */
  private side = 1.62;
  private hot = 1;
  private flip = 1;
  private since = 9;
  private swing = 0.0;
  private speed = 0.22;
  private halo: { uOn: { value: number } } = { uOn: { value: 1 } };
  private coil: THREE.MeshStandardMaterial;
  private glass: { uOn: { value: number }; envMap: { value: THREE.Texture | null } };
  onFlip: ((on: boolean) => void) | null = null;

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
    const teak = wood([88, 48, 22], [168, 106, 54]),
      black = bakelite(),
      brass = steel({ rough: 0.3, tone: "#cfa552" }),
      white = dress(new THREE.MeshPhysicalMaterial({ color: "#efeadf", roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 }));
    // the board on the wall
    const board = new THREE.Group();
    board.position.set(0, 1.62, WALL + 0.01);
    this.group.add(board);
    const soft = halo(1.75, 2.35, 0.1, 0.34, 0.6);
    soft.position.set(0, -0.1, -0.004);
    board.add(soft);
    add(
      shade(new RoundedBoxGeometry(1.75, 2.35, 0.22, 4, 0.05), (p) => (p.z < 0 ? 0.4 : 1)),
      teak,
      0,
      0,
      0.11,
      board,
    );
    for (const x of [-0.74, 0.74])
      for (const y of [-1.02, 1.02])
        add(new THREE.SphereGeometry(0.045, 16, 8, 0, 6.3, 0, 1.3).rotateX(Math.PI / 2).scale(1, 1, 0.6), brass, x, y, 0.215, board);
    // a round switch with a brass lever
    const dome = turn(
      [
        [0, 0],
        [0.5, 0, 0.01],
        [0.52, 0.05, 0.02],
        [0.5, 0.12, 0.05],
        [0.38, 0.23, 0.07],
        [0.2, 0.27, 0.04],
        [0.17, 0.26, 0.01],
        [0, 0.26],
      ],
      fine ? 96 : 60,
    ).rotateX(Math.PI / 2);
    add(dome, black, 0, 0.42, 0.22, board);
    add(
      turn(
        [
          [0.1, 0],
          [0.165, 0, 0.004],
          [0.165, 0.04, 0.02],
          [0.1, 0.05, 0.01],
        ],
        48,
      ).rotateX(Math.PI / 2),
      brass,
      0,
      0.42,
      0.475,
      board,
    );
    this.lever.position.set(0, 0.42, 0.44);
    add(
      turn(
        [
          [0, 0],
          [0.055, 0],
          [0.05, 0.14, 0.02],
          [0.07, 0.28, 0.05],
          [0.085, 0.35, 0.04],
          [0.06, 0.41, 0.04],
          [0, 0.42],
        ],
        36,
      ).rotateX(Math.PI / 2),
      brass,
      0,
      0,
      0,
      this.lever,
    );
    board.add(this.lever);
    // and a two-pin socket nobody has used for years
    add(
      turn(
        [
          [0, 0],
          [0.33, 0, 0.01],
          [0.34, 0.06, 0.02],
          [0.32, 0.11, 0.03],
          [0.12, 0.13, 0.02],
          [0, 0.13],
        ],
        72,
      ).rotateX(Math.PI / 2),
      white,
      0,
      -0.62,
      0.22,
      board,
    );
    for (const x of [-0.11, 0.11])
      add(
        new THREE.CylinderGeometry(0.042, 0.042, 0.01, 24).rotateX(Math.PI / 2),
        dress(new THREE.MeshStandardMaterial({ color: "#1a120c", roughness: 0.9 })),
        x,
        -0.62,
        0.352,
        board,
        false,
      );
    // the wooden strip that hides the wires
    add(
      shade(new RoundedBoxGeometry(0.24, 0.5, 0.12, 3, 0.025), (p) => (p.z < 0 ? 0.4 : 1)),
      teak,
      0,
      -1.4,
      0.06,
      board,
    );

    // the bulb, hung from the ceiling by its own twisted wire
    const b = this.bulb;
    b.position.set(this.side, HANG, 0.35);
    this.group.add(b);
    const cloth = dress(new THREE.MeshStandardMaterial({ color: "#6b4a2e", roughness: 0.95 })),
      drop = 5.25,
      twist = (o: number) =>
        Array.from({ length: 90 }, (_, i) => {
          const a = i * 0.9 + o;
          return [Math.cos(a) * 0.026, -(i / 89) * drop, Math.sin(a) * 0.026] as [number, number, number];
        });
    for (const o of [0, Math.PI]) add(wire(twist(o), 0.024, false, fine ? 500 : 260, 6), cloth, 0, 0, 0, b);
    const holder = turn(
      [
        [0, 0],
        [0.05, 0, 0.01],
        [0.075, -0.05, 0.02],
        [0.15, -0.12, 0.03],
        [0.155, -0.36, 0.01],
        [0.18, -0.37, 0.01],
        [0.18, -0.43, 0.01],
        [0.13, -0.44],
        [0, -0.44],
      ].map(([r, y, k]) => [r, y, k] as [number, number, number?]),
      48,
    );
    add(holder, brass, 0, -drop, 0, b);
    const shell = turn(
      [
        [0.13, 0],
        [0.135, -0.1, 0.05],
        [0.2, -0.24, 0.12],
        [0.33, -0.46, 0.16],
        [0.35, -0.64, 0.17],
        [0.23, -0.86, 0.16],
        [0, -0.9],
      ],
      64,
    );
    this.glass = { uOn: { value: 1 }, envMap: { value: null } };
    const glass = new THREE.ShaderMaterial({
      uniforms: this.glass,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader:
        "varying vec3 vN, vP; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: /* glsl */ `varying vec3 vN, vP; uniform samplerCube envMap; uniform float uOn; void main() { vec3 v = normalize( vP - cameraPosition ), n = normalize( vN ); if ( dot( n, v ) > 0.0 ) n = - n; float c = 1.0 - max( dot( - v, n ), 0.0 ), f = 0.05 + 0.75 * c * c * c * c;
        vec3 r = textureLod( envMap, reflect( v, n ), 0.0 ).rgb * f * mix( 0.12, 1.0, uOn ) + vec3( 1.0, 0.62, 0.24 ) * uOn * ( 0.16 + 0.4 * c * c ); gl_FragColor = vec4( r, f * 0.6 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    Object.defineProperty(glass, "envMap", { get: () => this.glass.envMap.value, set: (t) => (this.glass.envMap.value = t) });
    const pane = new THREE.Mesh(shell, glass);
    pane.position.y = -drop - 0.42;
    pane.renderOrder = 6;
    b.add(pane);
    this.coil = dress(new THREE.MeshStandardMaterial({ color: "#2a1c12", emissive: "#ffb347", emissiveIntensity: 40 }));
    const loop: [number, number, number][] = Array.from({ length: 60 }, (_, i) => {
      const a = -2.1 + (i / 59) * 4.2;
      return [Math.sin(a) * 0.16, -0.62 + 0.05 * Math.cos(a * 3), Math.cos(a) * 0.1 - 0.05];
    });
    add(wire(loop, 0.008, false, 120, 5), this.coil, 0, -drop - 0.42 + 0.12, 0, b, false);
    for (const s of [-1, 1])
      add(
        wire(
          [
            [0.03 * s, 0, 0],
            [0.04 * s, -0.25, 0],
            [0.138 * s, -0.5, 0],
          ],
          0.006,
          false,
          20,
          5,
        ),
        steel({ turned: false, rough: 0.4 }),
        0,
        -drop - 0.42,
        0,
        b,
        false,
      );
    // its light in the air
    const air = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 7),
      new THREE.ShaderMaterial({
        uniforms: this.halo,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader:
          "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
        fragmentShader:
          "varying vec2 vP; uniform float uOn; void main() { float d = length( vP ); gl_FragColor = vec4( vec3( 1.0, 0.68, 0.32 ) * uOn * ( 0.62 * exp( - d * 6.5 ) + 0.16 * exp( - d * 1.5 ) ) * smoothstep( 3.5, 2.0, d ), 1.0 ); }",
      }),
    );
    const h = touchable("board", new THREE.BoxGeometry(1.75, 2.35, 0.5), 0, 0, 0.3),
      round = touchable("bulb", new THREE.SphereGeometry(0.6, 10, 8), 0, -drop - 0.9, 0);
    board.add(h);
    b.add(round);
    this.hits.push(h, round);
    air.position.y = -drop - 0.98;
    air.renderOrder = 7;
    b.add(air);
  }

  arrange(wide: boolean) {
    this.side = wide ? -1.66 : 1.62;
    this.bulb.position.x = this.side;
    this.since = 0;
  }
  press(on = !this.on) {
    if (on === this.on) return;
    this.on = on;
    this.since = 0;
    this.play("switch", 0.9, on ? 1.05 : 0.95);
    this.onFlip?.(on);
  }
  /** Give the bulb a push, or work the switch. */
  tap(part: string) {
    if (part !== "bulb") return this.press();
    this.speed += 0.9;
    this.play("ting", 0.25, 1.7);
  }
  drop(part: string, speed: number) {
    if (part === "bulb") this.speed += Math.max(-1.6, Math.min(1.6, speed * 0.25));
  }

  update(dt: number) {
    this.since += dt;
    this.flip += ((this.on ? 1 : 0) - this.flip) * (1 - Math.exp(-dt * 38));
    // a filament cools slowly enough to see
    this.hot += ((this.on ? 1 : 0) - this.hot) * (1 - Math.exp(-dt * (this.on ? 26 : 8)));
    if (this.hot < 0.001) this.hot = 0;
    this.lever.rotation.x = mix(0.52, -0.52, this.flip) + 0.04 * rattle(this.since, 16, 70);
    this.speed += (-this.swing * 2.6 - this.speed * 0.16) * dt;
    this.swing += this.speed * dt;
    this.bulb.rotation.z = this.swing * 0.14;
    const p = this.hot;
    this.sun = p;
    this.fill = mix(0.6, 1, p);
    this.dark = 1 - p;
    this.halo.uOn.value = this.glass.uOn.value = p;
    this.coil.emissiveIntensity = 40 * p * p;
    this.coil.emissive.setRGB(1, 0.18 + 0.5 * p, 0.02 + 0.26 * p);
    this.glow.power = 7 * p;
    this.glow.at.set(this.side + Math.sin(this.bulb.rotation.z) * 6.2, HANG - 6.1, 0.55);
    return Math.abs(this.speed) > 0.004 || Math.abs(this.hot - (this.on ? 1 : 0)) > 0.002 || this.since < 0.6;
  }
}
