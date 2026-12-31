/** The tiffin: four boxes, a lid, and one long clasp that holds them shut. */
import * as THREE from "three";
import { NOT_MIRRORED } from "../room/room";
import { shade, strip, turn, type Corner } from "../room/turn";
import { dal, okra, rice, roti } from "./food";
import { make, steel } from "./materials";
import { clamp, mix, ramp, rattle, Timeline, touchable, type Play, type Thing } from "./thing";

const PITCH = 0.585,
  BACK = -0.42,
  LID = 4 * PITCH + 0.045;
/** where each box ends up, from the bottom one: x, z, and when it leaves the pile */
const PLACES: [number, number, number][] = [
  [0, BACK, 0],
  [-1.42, 0.42, 1.95],
  [0.12, 1.2, 1.5],
  [1.46, 0.36, 1.05],
];
const TRIP = 0.85;

export class Tiffin implements Thing {
  readonly group = new THREE.Group();
  feet: [number, number, number, number][] = [];
  lean = 0;
  reach = 1;
  readonly hits: THREE.Object3D[] = [];
  readonly line: Timeline;
  private boxes: THREE.Group[] = [];
  private lunch: THREE.Group[] = [];
  private lid = new THREE.Group();
  private bail = new THREE.Group();
  private clasps: THREE.Group[] = [];
  private shake: number[] = [9, 9, 9, 9, 9];
  private still = true;

  constructor(
    private play: Play,
    fine: boolean,
  ) {
    const bright = steel(),
      plain = steel({ turned: false, rough: 0.3 }),
      segments = fine ? 128 : 72;
    // one box: foot, wall, two pressed rings, a rolled rim, and back down the inside
    const box: Corner[] = [
      [0, 0.045],
      [0.585, 0.045, 0.02],
      [0.61, 0, 0.012],
      [0.645, 0, 0.012],
      [0.655, 0.085, 0.03],
      [0.7, 0.115, 0.03],
      [0.702, 0.4, 0.01],
      [0.712, 0.42, 0.008],
      [0.703, 0.44, 0.01],
      [0.703, 0.47, 0.01],
      [0.713, 0.49, 0.008],
      [0.704, 0.51, 0.01],
      [0.704, 0.585, 0.02],
      [0.745, 0.592, 0.018],
      [0.752, 0.628, 0.018],
      [0.715, 0.638, 0.014],
      [0.69, 0.6, 0.02],
      [0.688, 0.13, 0.06],
      [0.62, 0.07, 0.03],
      [0, 0.065],
    ];
    const shape = shade(turn(box, segments, 5), (p, n) => {
      const r = Math.hypot(p.x, p.z),
        inside = n.x * p.x + n.z * p.z < -0.02 || (r < 0.6 && p.y > 0.055);
      return inside
        ? mix(0.22, 1, clamp((p.y - 0.1) / 0.5))
        : mix(0.35, 1, ramp(0.0, 0.17, p.y)) * mix(1, 0.62, ramp(0.54, 0.592, p.y) * (r < 0.73 ? 1 : 0));
    });
    const lunch = (this.lunch = [rice(fine), dal(), okra(), roti()]);
    // nobody can see into the boxes from below the counter
    for (const l of lunch) l.traverse((o) => o.layers.set(NOT_MIRRORED));
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Group();
      b.add(make(shape, bright), lunch[i]);
      this.boxes.push(b);
      this.group.add(b);
    }
    // the lid
    const lid: Corner[] = [
      [0, -0.02],
      [0.6, -0.05, 0.02],
      [0.665, -0.09, 0.01],
      [0.672, -0.085, 0.004],
      [0.675, 0.0, 0.012],
      [0.742, 0.006, 0.016],
      [0.75, 0.05, 0.016],
      [0.69, 0.06, 0.012],
      [0.655, 0.05, 0.02],
      [0.61, 0.115, 0.04],
      [0.44, 0.15, 0.03],
      [0.42, 0.128, 0.012],
      [0.395, 0.128, 0.012],
      [0.375, 0.158, 0.02],
      [0, 0.17],
    ];
    this.lid.add(
      make(
        shade(turn(lid, segments, 5), (p) => (Math.hypot(p.x, p.z) > 0.39 && Math.hypot(p.x, p.z) < 0.425 ? 0.7 : 1)),
        bright,
      ),
    );
    this.group.add(this.lid);
    // the long clasp: a steel band over the top, turning on two rivets at the bottom box
    const side: [number, number][] = [
      [0.785, 0.02],
      [0.785, 0.5],
      [0.785, 1.2],
      [0.785, 1.95],
      [0.78, 2.22],
      [0.7, 2.5],
      [0.5, 2.66],
      [0.24, 2.71],
    ];
    this.bail.add(
      make(
        strip([...side, [0, 2.715], ...side.map(([x, y]) => [-x, y] as [number, number]).reverse()], 0.2, 0.024, fine ? 160 : 90),
        plain,
      ),
    );
    const grip = turn(
      [
        [0, -0.46],
        [0.05, -0.46, 0.01],
        [0.062, -0.44, 0.01],
        [0.074, -0.2, 0.05],
        [0.078, 0, 0.1],
        [0.074, 0.2, 0.05],
        [0.062, 0.44, 0.01],
        [0.05, 0.46, 0.01],
        [0, 0.46],
      ],
      28,
    );
    grip.rotateZ(Math.PI / 2);
    const handle = make(grip, steel({ rough: 0.3 }));
    handle.position.y = 2.705;
    this.bail.add(handle);
    const head = new THREE.SphereGeometry(0.055, 20, 10, 0, 6.3, 0, 1.4);
    head.scale(1, 0.5, 1);
    for (const s of [1, -1]) {
      const rivet = make(head, plain);
      rivet.position.set(s * 0.795, 0.06, 0);
      rivet.rotation.z = (-s * Math.PI) / 2;
      this.bail.add(rivet);
      // the ear on the bottom box that the rivet goes through
      const ear = make(new THREE.CylinderGeometry(0.11, 0.11, 0.085, 28).rotateZ(Math.PI / 2), plain);
      ear.position.set(s * 0.735, 0.34, 0);
      this.boxes[0].add(ear);
      // the lever that pulls the band tight over the lid
      const c = new THREE.Group(),
        lever = strip(
          [
            [0, 0],
            [0.018, -0.1],
            [0.022, -0.26],
            [0.05, -0.38],
            [0.1, -0.43],
          ],
          0.15,
          0.022,
          24,
        );
      if (s < 0) lever.rotateY(Math.PI);
      c.add(make(lever, plain));
      const pin = make(new THREE.CylinderGeometry(0.026, 0.026, 0.24, 14).rotateX(Math.PI / 2), plain);
      c.add(pin);
      c.position.set(s * 0.812, 1.98, 0);
      this.clasps.push(c);
      this.bail.add(c);
    }
    this.bail.position.set(0, 0.28, 0);
    this.boxes[0].add(this.bail);
    const land = (i: number) => (back: boolean) => {
      this.shake[i] = 0;
      this.play(back ? "clack" : "clink", 0.8, 1.16 - i * 0.07);
    };
    this.line = new Timeline(3.1, [
      [0.1, () => this.play("snap", 0.7, 1)],
      [0.2, () => this.play("snap", 0.6, 1.12)],
      [0.86, (b) => (b ? this.play("scrape", 0.3) : this.play("clang", 0.55, 0.8))],
      [0.9 + TRIP * 0.93, land(4)],
      ...PLACES.slice(1).map(([, , at], i) => [at + TRIP * 0.93, land(i + 1)] as [number, (b: boolean) => void]),
    ]);
    this.boxes.forEach((b, i) => {
      const h = touchable("box" + i, new THREE.CylinderGeometry(0.78, 0.72, 0.68, 14), 0, 0.33, 0);
      b.add(h);
      this.hits.push(h);
    });
    const top = touchable("lid", new THREE.CylinderGeometry(0.78, 0.78, 0.3, 14)),
      band = touchable("clasp", new THREE.BoxGeometry(1.9, 0.75, 0.4), 0, 2.4, 0);
    this.lid.add(top);
    this.bail.add(band);
    this.hits.push(top, band);
    this.pose();
  }

  get open() {
    return this.line.open;
  }
  press() {
    this.line.toggle();
  }

  /** Shut, it opens wherever you touch it. Open, a box rings, and the lid or the clasp shuts it again. */
  tap(part: string) {
    if (!this.open || !part.startsWith("box")) return this.press();
    const i = Number(part.slice(3));
    this.shake[i] = 0;
    this.play("ting", 0.7, 1.1 - i * 0.06);
    this.onRing?.(i);
  }
  onRing: ((box: number) => void) | null = null;

  private pose() {
    const t = this.line.t;
    for (const l of this.lunch) l.visible = t > 0.6;
    this.clasps.forEach((c, i) => {
      c.rotation.z = (i ? -1 : 1) * 1.9 * ramp(i * 0.1, 0.22 + i * 0.1, t);
    });
    // the band falls back against the wall, and bounces once
    const fall = clamp((t - 0.3) / 0.56);
    this.bail.rotation.x = -0.66 * (fall < 1 ? fall * fall : 1 - 0.05 * Math.abs(Math.sin((t - 0.86) * 15)) * Math.exp(-(t - 0.86) * 7));
    const fly = (o: THREE.Object3D, y0: number, x: number, z: number, y1: number, at: number, i: number, up: number) => {
      const p = clamp((t - at) / TRIP),
        over = ramp(0.14, 0.86, p),
        top = y0 + up;
      o.position.set(mix(0, x, over), p < 0.4 ? mix(y0, top, ramp(0, 0.4, p)) : mix(top, y1, ramp(0.36, 1, p) ** 1.3), mix(BACK, z, over));
      const s = this.shake[i],
        w = 0.035 * rattle(s);
      o.rotation.set(w * 0.7 + 0.1 * Math.sin(Math.PI * p), 0, w - 0.13 * Math.sin(Math.PI * p) * Math.sign(x || 1));
      if (p >= 1 || p <= 0) o.position.y += 0.02 * Math.abs(rattle(s, 9, 26));
    };
    this.boxes[0].position.set(0, 0, BACK);
    this.boxes[0].rotation.z = 0.015 * rattle(this.shake[0]);
    for (let i = 1; i < 4; i++) fly(this.boxes[i], i * PITCH, PLACES[i][0], PLACES[i][1], 0, PLACES[i][2], i, 0.42);
    // the lid ends up leaning against the wall
    const p = clamp((t - 0.62) / TRIP),
      lean = ramp(0.3, 1, p);
    fly(this.lid, LID, -1.62, -1.62, 0.7, 0.62, 4, 0.5);
    this.lid.rotation.x += 1.22 * lean;
    this.lid.rotation.z *= 1 - lean;
    this.lean = ramp(0.35, 1.7, t);
    this.feet = this.boxes.map((b, i) => [
      b.position.x,
      b.position.z,
      0.64,
      Math.max(0.02, (i ? 0.64 : mix(2.4, 0.64, ramp(0.9, 2.4, t))) * clamp(1 - b.position.y * 2.2)),
    ]);
    this.feet.push([-1.62, -1.86, 0.4, 0.5 * lean]);
  }

  update(dt: number) {
    const moving = this.line.step(dt, this.line.open ? 1 : 1.35);
    const shaking = this.shake.some((s) => s < 1);
    this.shake = this.shake.map((s) => s + dt);
    if (!moving && !shaking) {
      const first = this.still;
      this.still = false;
      return first;
    }
    this.pose();
    this.still = moving || shaking;
    return true;
  }
}
