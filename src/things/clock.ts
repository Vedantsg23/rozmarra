/** The wall clock between two rooms. Walk past it and the hours go by. */
import * as THREE from "three";
import { rng } from "../room/noise";
import { turn } from "../room/turn";
import { bakelite, dress, halo, make, steel } from "./materials";

/** What the clock says in each room, in minutes after midnight. */
const HOURS = [405, 450, 780, 1020, 1140, 1320, 1380];
const R = 0.86;

export class Clock {
  readonly group = new THREE.Group();
  private hands: THREE.Object3D[] = [];
  private shiny: THREE.MeshStandardMaterial[] = [];

  constructor(fine: boolean) {
    const g = this.group,
      seg = fine ? 96 : 60,
      black = bakelite(),
      brass = steel({ rough: 0.3, tone: "#cfa552" }),
      ink = dress(new THREE.MeshStandardMaterial({ color: "#14110f", roughness: 0.5 })),
      red = dress(new THREE.MeshStandardMaterial({ color: "#b3261a", roughness: 0.5 }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, z: number, to: THREE.Object3D = g) => {
      const o = make(geo, m);
      o.position.z = z;
      to.add(o);
      return o;
    };
    const soft = halo(R * 2.2, R * 2.2, R * 1.1, 0.3, 0.55);
    soft.position.set(0, -0.06, 0.004);
    g.add(soft);
    const face = dress(new THREE.MeshPhysicalMaterial({ map: dial(), roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.06 }));
    add(
      turn(
        [
          [R - 0.06, 0.02],
          [R + 0.02, 0.02],
          [R + 0.12, 0.02, 0.02],
          [R + 0.13, 0.1, 0.05],
          [R + 0.06, 0.2, 0.05],
          [R - 0.02, 0.19, 0.02],
          [R - 0.05, 0.12, 0.02],
          [R - 0.06, 0.08],
        ],
        seg,
      ).rotateX(Math.PI / 2),
      black,
      0,
    );
    add(
      turn(
        [
          [R - 0.055, 0.1],
          [R - 0.03, 0.13, 0.01],
          [R - 0.012, 0.19, 0.01],
          [R + 0.0, 0.2],
        ],
        seg,
      ).rotateX(Math.PI / 2),
      brass,
      0.004,
    );
    add(new THREE.CircleGeometry(R - 0.03, seg), face, 0.09);
    const hand = (w: number, l: number, tail: number, m: THREE.Material, z: number) => {
      const s = new THREE.Shape();
      s.moveTo(-w * 0.6, -tail);
      s.lineTo(w * 0.6, -tail);
      s.lineTo(w, l * 0.12);
      s.lineTo(w * 0.35, l);
      s.lineTo(-w * 0.35, l);
      s.lineTo(-w, l * 0.12);
      s.closePath();
      const o = new THREE.Group();
      add(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), m, z, o);
      g.add(o);
      this.hands.push(o);
    };
    hand(0.04, 0.44, 0.1, ink, 0.115);
    hand(0.03, 0.68, 0.14, ink, 0.135);
    hand(0.009, 0.7, 0.2, red, 0.152);
    add(new THREE.SphereGeometry(0.04, 18, 10), brass, 0.155);
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && "envMap" in m && !this.shiny.includes(m)) this.shiny.push(m);
    });
  }

  /** `at` is where we are along the wall, in rooms. */
  set(at: number, gap: number, env: (room: number) => THREE.Texture | null) {
    const i = Math.min(HOURS.length - 2, Math.max(0, Math.floor(at))),
      k = THREE.MathUtils.smoothstep(at - i, 0.08, 0.92),
      t = HOURS[i] + (HOURS[i + 1] - HOURS[i]) * k;
    this.group.position.set(i * gap + 6.5, 3.32, 0.01);
    this.group.visible = at - i > 0.03 && at - i < 0.75 && at < HOURS.length - 1;
    if (!this.group.visible) return;
    const turn = (m: number) => -(m / 60) * Math.PI * 2;
    this.hands[0].rotation.z = turn(t / 12);
    this.hands[1].rotation.z = turn(t % 60);
    this.hands[2].rotation.z = turn((t * 7) % 60);
    const e = env(i);
    if (e && this.shiny[0].envMap !== e)
      for (const m of this.shiny) {
        const first = !m.envMap;
        m.envMap = e;
        if (first) m.needsUpdate = true;
      }
  }
}

function dial() {
  const S = 1024,
    cv = document.createElement("canvas"),
    r = rng(12);
  cv.width = cv.height = S;
  const c = cv.getContext("2d")!,
    R = S / 2;
  c.fillStyle = "#f2ead6";
  c.fillRect(0, 0, S, S);
  const g = c.createRadialGradient(R, R, R * 0.4, R, R, R);
  g.addColorStop(0, "rgba(180,140,70,0)");
  g.addColorStop(1, "rgba(150,105,45,.34)");
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
  c.translate(R, R);
  c.strokeStyle = c.fillStyle = "#1a1512";
  c.lineWidth = 5;
  c.beginPath();
  c.arc(0, 0, R * 0.93, 0, 7);
  c.stroke();
  c.beginPath();
  c.arc(0, 0, R * 0.86, 0, 7);
  c.stroke();
  for (let i = 0; i < 60; i++) {
    c.save();
    c.rotate((i / 60) * Math.PI * 2);
    c.lineWidth = i % 5 ? 4 : 13;
    c.beginPath();
    c.moveTo(0, -R * 0.93);
    c.lineTo(0, -R * 0.86);
    c.stroke();
    c.restore();
  }
  c.font = "700 150px Mukta, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  ["१२", "१", "२", "३", "४", "५", "६", "७", "८", "९", "१०", "११"].forEach((n, i) => {
    const a = (i / 12) * Math.PI * 2;
    c.fillText(n, Math.sin(a) * R * 0.67, -Math.cos(a) * R * 0.67 + 50);
  });
  c.font = "700 54px Mukta, sans-serif";
  c.fillText("पुणे", 0, -R * 0.26);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = `rgba(90,60,20,${r() * 0.1})`;
    const k = 1 + r() * 3;
    c.fillRect((r() * 2 - 1) * R, (r() * 2 - 1) * R, k, k);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
