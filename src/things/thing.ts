import * as THREE from "three";

export type Play = (sound: string, gain?: number, pitch?: number) => void;

/** An exhibit: what stands on the counter, and what it does when it is touched. */
export interface Thing {
  readonly group: THREE.Group;
  /** Move on by `dt` seconds. Returns whether anything moved. `here` is true while we stand in front of it. */
  update(dt: number, time: number, here: boolean): boolean;
  /** what touches the counter: x, z, radius and height, as seen from the exhibit's own spot */
  feet: [number, number, number, number][];
  /** Some things stand differently on a wide screen than on a tall one. */
  arrange?(wide: boolean): void;
  /** how far the visitor leans over it, 0 to 1, and the furthest that ever gets */
  lean?: number;
  reach?: number;
  /** The parts that can be touched. They are simple shapes nobody sees; `userData.part` says what they stand for. */
  readonly hits?: THREE.Object3D[];
  tap?(part: string, at: THREE.Vector3): void;
  /** Drag a part sideways, and let go of it. Distances are in the size of the room, not of the screen. */
  drag?(part: string, dx: number): void;
  drop?(part: string, speed: number): void;
  /** something in it that gives light of its own */
  glow?: { at: THREE.Vector3; color: THREE.Color; power: number };
  /** open flames: x, y, z and strength, and the bowls they stand in: x, z, radius and height of the rim */
  flames?: { fire: THREE.Vector4[]; bowls: THREE.Vector4[] };
  /** how much of the room's daylight and fill light is on, when the exhibit has a say in it */
  sun?: number;
  fill?: number;
  /** how much of the light it has put out: 1 is a room at night with the lamp off */
  dark?: number;
}

/** A shape to catch fingers with. */
export function touchable(part: string, g: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(g, HIDDEN);
  m.position.set(x, y, z);
  m.userData.part = part;
  m.visible = false;
  return m;
}
const HIDDEN = new THREE.MeshBasicMaterial();

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before `a`, 1 after `b`, smooth in between. */
export const ramp = (a: number, b: number, t: number) => {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** A little shake that dies away, starting at `t` = 0. */
export const rattle = (t: number, fade = 9, speed = 52) => (t < 0 ? 0 : Math.exp(-t * fade) * Math.sin(t * speed));

/** A movement that can run forwards, backwards or stop anywhere: everything in it is a function of `t`. */
export class Timeline {
  t = 0;
  private aim = 0;
  constructor(
    readonly length: number,
    private marks: [at: number, go: (back: boolean) => void][] = [],
  ) {}
  get open() {
    return this.aim > 0;
  }
  toggle(open = !this.open) {
    this.aim = open ? this.length : 0;
  }
  /** Jump to the end without the show. */
  jump(open: boolean) {
    this.toggle(open);
    this.t = this.aim;
  }
  step(dt: number, speed = 1) {
    if (this.t === this.aim) return false;
    const was = this.t,
      back = this.aim < was;
    this.t = back ? Math.max(this.aim, was - dt * speed) : Math.min(this.aim, was + dt * speed);
    for (const [at, go] of this.marks) if (back ? was > at && this.t <= at : was < at && this.t >= at) go(back);
    return true;
  }
}
