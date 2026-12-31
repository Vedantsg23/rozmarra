/** The pressure cooker, on a one-burner gas stove. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { loft, shade, strip, turn, wire } from "../room/turn";
import { Burner, Steam } from "./fire";
import { bakelite, dress, make, steel } from "./materials";
import { clamp, mix, ramp, touchable, type Play, type Thing } from "./thing";

const TOP = 0.5,
  BASE = 0.87;
/** The weight holds about one bar. Water boils at 121 °C under that, instead of 100. */
const FULL = 121;

export class Cooker implements Thing {
  readonly group = new THREE.Group();
  feet: [number, number, number, number][] = [
    [-0.85, 0, 0.9, 0.42],
    [0.85, 0, 0.9, 0.42],
    [0, 0, 1.15, 0.42],
  ];
  lean = 0.12;
  reach = 0.12;
  readonly hits: THREE.Object3D[] = [];
  on = false;
  /** degrees inside */
  heat = 88;
  whistles = 0;
  onWhistle: ((n: number) => void) | null = null;
  private knob = new THREE.Group();
  private weight = new THREE.Group();
  readonly glow = { at: new THREE.Vector3(0, BASE - 0.12, 0), color: new THREE.Color("#5b86ff"), power: 0 };
  private pot = new THREE.Group();
  private flame = new Burner(0.44, 44, 0.42);
  private steam = new Steam();
  private high = 0;
  private turnTo = 0;
  private blowing = 0;
  private up = 0;
  private hiss = 0;

  constructor(
    private play: Play,
    fine: boolean,
  ) {
    const seg = fine ? 128 : 72,
      alu = steel({ rough: 0.27, tone: "#dcdad6", rings: 0.7 }),
      sheet = steel({ turned: false, rough: 0.5, tone: "#cfd0d1" }),
      black = bakelite(),
      iron = dress(new THREE.MeshStandardMaterial({ color: "#1b1a1a", roughness: 0.5, metalness: 0.4 }));
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = make(g, m);
      o.position.set(x, y, z);
      to.add(o);
      return o;
    };

    // the stove
    const box = new RoundedBoxGeometry(3.3, 0.4, 2.7, 4, 0.06);
    shade(box, (p) => mix(0.45, 1, ramp(-0.2, 0.0, p.y)) * (p.y > 0.19 ? mix(0.4, 1, ramp(0.55, 1.35, Math.hypot(p.x, p.z))) : 1));
    add(this.group, box, sheet, 0, TOP - 0.2, 0);
    for (const x of [-1.4, 1.4])
      for (const z of [-1.1, 1.1])
        add(
          this.group,
          turn(
            [
              [0, 0],
              [0.11, 0, 0.01],
              [0.13, 0.1],
              [0, 0.1],
            ],
            24,
          ),
          iron,
          x,
          0,
          z,
        );
    add(
      this.group,
      shade(
        turn(
          [
            [0.5, 0.012],
            [0.98, 0.012, 0.02],
            [1.0, 0.05, 0.02],
            [1.05, 0.05, 0.02],
            [1.07, 0, 0.01],
          ],
          seg,
        ),
        (p) => mix(0.3, 1, ramp(0.5, 1.02, Math.hypot(p.x, p.z))),
      ),
      alu,
      0,
      TOP,
      0,
    );
    const brass = steel({ rough: 0.36, tone: "#c79a4d" });
    add(
      this.group,
      turn(
        [
          [0, 0],
          [0.5, 0, 0.02],
          [0.5, 0.05, 0.02],
          [0.42, 0.08],
          [0.42, 0.15, 0.01],
          [0.38, 0.18, 0.03],
          [0.12, 0.2, 0.04],
          [0, 0.18],
        ],
        64,
      ),
      brass,
      0,
      TOP,
      0,
    );
    this.flame.mesh.position.set(0, TOP + 0.12, 0);
    this.group.add(this.flame.mesh);
    // the iron ring that carries the pot
    add(this.group, new THREE.TorusGeometry(1.0, 0.035, 10, seg).rotateX(Math.PI / 2), iron, 0, TOP + 0.05, 0);
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Group();
      add(
        arm,
        strip(
          [
            [1.0, 0.04],
            [1.02, 0.2],
            [0.98, 0.32],
            [0.86, 0.34],
            [0.62, 0.34],
            [0.36, 0.33],
          ],
          0.075,
          0.05,
          30,
        ),
        iron,
      );
      arm.position.y = TOP;
      arm.rotation.y = (i / 6) * Math.PI * 2 + 0.28;
      this.group.add(arm);
    }
    // the knob, with a line that says where it points
    const k = new THREE.CylinderGeometry(0.2, 0.225, 0.13, 40, 1).rotateX(Math.PI / 2);
    add(this.knob, k, black, 0, 0, 0.065);
    add(this.knob, new RoundedBoxGeometry(0.1, 0.38, 0.15, 3, 0.035), black, 0, 0, 0.17);
    add(
      this.knob,
      new THREE.BoxGeometry(0.022, 0.13, 0.01),
      dress(new THREE.MeshStandardMaterial({ color: "#f4efe2", roughness: 0.6 })),
      0,
      0.105,
      0.245,
    );
    this.knob.position.set(0, TOP - 0.21, 1.35);
    this.group.add(this.knob);
    add(
      this.group,
      turn(
        [
          [0.225, 0],
          [0.27, 0, 0.004],
          [0.27, 0.02, 0.008],
          [0.225, 0.02],
        ],
        48,
      ).rotateX(Math.PI / 2),
      alu,
      0,
      TOP - 0.21,
      1.345,
    );
    // the gas pipe
    add(
      this.group,
      shade(
        wire(
          [
            [-1.6, 0.28, -0.9],
            [-1.95, 0.27, -0.95],
            [-2.5, 0.075, -1.1],
            [-3.4, 0.07, -1.0],
            [-4.4, 0.07, -1.35],
            [-5.6, 0.07, -1.2],
            [-7.2, 0.07, -1.5],
            [-9.6, 0.07, -1.35],
          ],
          0.07,
          false,
          120,
          14,
        ),
        (_, n) => 0.62 + 0.38 * n.y,
      ),
      dress(new THREE.MeshStandardMaterial({ color: "#a83e14", roughness: 0.6 })),
    );

    // the pot
    const pot = this.pot;
    pot.position.y = BASE;
    pot.rotation.y = -0.98;
    add(
      pot,
      shade(
        turn(
          [
            [0, 0],
            [0.78, 0, 0.03],
            [0.86, 0.045, 0.07],
            [0.89, 0.2, 0.06],
            [0.892, 0.96, 0.01],
            [0.93, 1.0, 0.02],
            [0.93, 1.06, 0.01],
            [0.88, 1.06],
          ],
          seg,
        ),
        (p) => mix(0.35, 1, ramp(-0.02, 0.3, p.y)) * mix(1, 0.45, ramp(0.8, 0.98, p.y)),
      ),
      alu,
    );
    // the lid closes over the outside
    const lid = turn(
      [
        [0.955, 0.98],
        [0.985, 0.98, 0.008],
        [0.992, 1.0, 0.008],
        [0.992, 1.17, 0.045],
        [0.93, 1.235, 0.03],
        [0.905, 1.232, 0.01],
        [0.885, 1.25, 0.02],
        [0.72, 1.325, 0.05],
        [0.705, 1.318, 0.01],
        [0.69, 1.337, 0.01],
        [0.42, 1.4, 0.05],
        [0.4, 1.392, 0.01],
        [0.385, 1.406, 0.01],
        [0.16, 1.425, 0.03],
        [0.14, 1.45, 0.02],
        [0.075, 1.455, 0.01],
        [0.06, 1.5, 0.01],
        [0, 1.5],
      ],
      seg,
    );
    add(
      pot,
      shade(lid, (p) => mix(0.55, 1, ramp(0.98, 1.05, p.y)) * mix(0.5, 1, ramp(0.1, 0.26, Math.hypot(p.x, p.z)))),
      alu,
    );
    // the safety plug
    const plug = add(
      pot,
      turn(
        [
          [0, 0],
          [0.085, 0, 0.005],
          [0.085, 0.03, 0.01],
          [0.055, 0.035, 0.005],
          [0.05, 0.065, 0.015],
          [0, 0.07],
        ],
        32,
      ),
      brass,
      -0.34,
      1.355,
      0.4,
    );
    plug.rotation.set(0.2, 0, 0.17);
    // handles: one long pair, one short pair opposite
    const long = (y: number, x0: number, thick: number) =>
      loft(
        [
          { x: x0, y, w: 0.3, h: thick, round: 0.2 },
          { x: x0 + 0.05, y, w: 0.33, h: thick * 1.05, round: 0.24 },
          { x: 1.35, y: y + 0.01, w: 0.3, h: thick * 0.95, round: 0.28 },
          { x: 1.8, y: y + 0.015, w: 0.27, h: thick * 0.9, round: 0.3 },
          { x: 2.25, y: y + 0.01, w: 0.3, h: thick, round: 0.3 },
          { x: 2.52, y, w: 0.3, h: thick * 0.95, round: 0.32 },
          { x: 2.62, y, w: 0.2, h: thick * 0.7, round: 0.4 },
          { x: 2.64, y, w: 0.02, h: 0.02, round: 0.5 },
        ],
        36,
        8,
      );
    add(pot, long(0.93, 1.0, 0.19), black);
    add(pot, long(1.14, 1.03, 0.19), black);
    add(pot, new RoundedBoxGeometry(0.24, 0.12, 0.24, 3, 0.02), sheet, 0.98, 0.93, 0);
    add(pot, new RoundedBoxGeometry(0.2, 0.06, 0.2, 3, 0.02), sheet, 1.02, 1.225, 0);
    for (const x of [1.22, 1.22]) add(pot, new THREE.SphereGeometry(0.035, 16, 8), sheet, x, 1.235, 0);
    const short = new THREE.Group();
    short.rotation.y = Math.PI;
    add(
      short,
      loft(
        [
          { x: 0.96, y: 0.93, w: 0.4, h: 0.16, round: 0.2 },
          { x: 1.05, y: 0.93, w: 0.44, h: 0.17, round: 0.25 },
          { x: 1.2, y: 0.93, w: 0.44, h: 0.16, round: 0.3 },
          { x: 1.29, y: 0.93, w: 0.36, h: 0.12, round: 0.35 },
          { x: 1.31, y: 0.93, w: 0.02, h: 0.02, round: 0.5 },
        ],
        32,
        6,
      ),
      black,
    );
    pot.add(short);
    // the weight everyone in the building listens for
    const w = this.weight;
    w.position.y = 1.47;
    add(
      w,
      turn(
        [
          [0, 0],
          [0.12, 0, 0.01],
          [0.145, 0.025, 0.015],
          [0.15, 0.17, 0.01],
          [0.13, 0.2, 0.01],
          [0.1, 0.205],
          [0.095, 0.25, 0.01],
          [0.13, 0.26],
        ],
        48,
      ),
      alu,
    );
    add(
      w,
      turn(
        [
          [0, 0.245],
          [0.14, 0.245, 0.02],
          [0.17, 0.285, 0.03],
          [0.168, 0.36, 0.05],
          [0.11, 0.41, 0.05],
          [0, 0.42],
        ],
        48,
      ),
      black,
    );
    pot.add(w);
    this.group.add(pot);
    this.steam.mesh.position.set(0, BASE + 1.5, 0.02);
    this.group.add(this.steam.mesh);
    for (const h of [
      touchable("knob", new THREE.BoxGeometry(0.75, 0.6, 0.4), 0, TOP - 0.2, 1.4),
      touchable("pot", new THREE.CylinderGeometry(0.98, 0.9, 1.4, 16), 0, BASE + 0.7, 0),
      touchable("weight", new THREE.BoxGeometry(0.6, 0.8, 0.6), 0, BASE + 1.75, 0),
      touchable("stove", new THREE.BoxGeometry(3.3, 0.5, 2.7), 0, 0.25, 0),
    ]) {
      this.group.add(h);
      this.hits.push(h);
    }
    this.pose(0);
  }

  /** Turn the gas on or off. */
  press(on = !this.on) {
    if (on === this.on) return;
    this.on = on;
    this.turnTo = on ? 1 : 0;
    this.play("knob", 0.7);
    if (on) {
      this.whistles = 0;
      this.heat = Math.max(this.heat, 88);
      this.play("light", 0.7);
    }
  }
  /** The knob and the stove work the gas. Lifting the weight lets the steam out early, as everybody does. */
  tap(part: string) {
    if (part === "knob" || part === "stove") return this.press();
    if (part === "weight" && this.heat > 104 && this.blowing <= 0) {
      this.blowing = 1.1;
      this.steam.blow(true);
      this.play("whistle", 0.6, 1.08);
      return;
    }
    this.play("ting", 0.5, 0.62);
  }

  private pose(time: number) {
    // it trembles as the pressure comes up, and lifts when it can't hold any more
    const nervous = ramp(112, FULL, this.heat) * 0.35 + this.up,
      w = this.weight;
    w.position.y = 1.47 + 0.085 * this.up + 0.012 * nervous * Math.sin(time * 71);
    w.rotation.set(0.05 * nervous * Math.sin(time * 57), time * 0.9 * this.up, 0.05 * nervous * Math.sin(time * 63 + 1));
    this.knob.rotation.z = mix(0, -Math.PI / 2, this.high > 0.001 || this.on ? ramp(0, 1, this.spin) : 0);
    this.pot.position.x = 0.004 * this.up * Math.sin(time * 83);
  }
  private spin = 0;

  update(dt: number, time: number, here: boolean) {
    this.spin += clamp(this.turnTo - this.spin, -dt * 5, dt * 5);
    this.high += ((this.on && this.spin > 0.5 ? 1 : 0) - this.high) * (1 - Math.exp(-dt * 7));
    this.flame.set(time, this.high);
    this.glow.power = this.high * (1.5 + 0.1 * Math.sin(time * 19));
    // time runs faster in here: a whistle every few seconds instead of every few minutes
    if (this.blowing > 0) {
      this.blowing -= dt;
      this.heat -= dt * 2.1;
      if (this.blowing <= 0) this.steam.blow(false);
    } else {
      this.heat += this.on ? dt * (this.heat < 112 ? 5.5 : 3.1) : (30 - this.heat) * dt * 0.05;
      if (this.heat >= FULL) {
        this.heat = FULL;
        this.blowing = 2.5;
        this.whistles++;
        this.steam.blow(true);
        if (here) this.play("whistle", 0.9);
        this.onWhistle?.(this.whistles);
      }
    }
    const blowing = this.blowing > 0;
    this.up += ((blowing ? 1 : 0) - this.up) * (1 - Math.exp(-dt * 14));
    const wisp = !blowing && this.heat > 99 ? 0.06 + 0.12 * ramp(108, FULL, this.heat) : 0;
    const steaming = this.steam.update(dt, blowing ? 1 : wisp, blowing || wisp > 0);
    if (here && this.on && !blowing && this.heat > 113 && (this.hiss -= dt) < 0) {
      this.play("hiss", 0.25 * ramp(112, FULL, this.heat));
      this.hiss = 0.34 + 0.2 * Math.sin(time * 3);
    }
    const moving = this.high > 0.01 || steaming || Math.abs(this.spin - this.turnTo) > 0.001;
    if (moving) this.pose(time);
    return moving;
  }
}
