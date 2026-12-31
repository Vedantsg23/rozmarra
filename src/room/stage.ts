/** The camera that walks along the wall, the light of each room, and the loop that draws it. */
import * as THREE from "three";
import { FAR, NEAR, Pane, patchShaders, REACH, THROW, windowPattern } from "./light";
import { FEET, NOT_MIRRORED, Room, shared, type Shared } from "./room";
import { EYE, GAP, LINE, ROOMS } from "./rooms";
import { letter, settings, type Lettered } from "./title";
import type { Clock } from "../things/clock";
import type { Thing } from "../things/thing";
import { FOV, onWall, paper, scaleAt, standAt, T, viewFor, wallY, type View } from "./view";

const CLOSE = 1,
  DISTANT = 80;
/** where an exhibit stands on the counter */
export const SPOT = new THREE.Vector3(0, 0, EYE.z);
/** what each window's light is aimed at */
const AIM = new THREE.Vector3(0, 1.6, 0.9);
const NIGHT = new THREE.Color("#4d6aa8");

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, CLOSE, DISTANT);
  private under = new THREE.PerspectiveCamera(FOV, 1, CLOSE, DISTANT);
  private mirror = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    depthTexture: new THREE.DepthTexture(4, 4),
  });
  private tex: Shared;
  readonly rooms: Room[];
  readonly things: (Thing | null)[] = ROOMS.map(() => null);
  view: View = viewFor(1440, 900);
  private lettered = new Map<number, Lettered[]>();
  /** the clock we pass on the way to the next room */
  clock: Clock | null = null;
  /** where along the wall we stand, in rooms */
  at = 0;
  /** the pointer, from -1 to 1, for a little parallax */
  look = new THREE.Vector2();
  private leaning = new THREE.Vector2();
  /** how far we bend over the exhibit */
  private over = 0;
  private suns: { light: THREE.SpotLight; room: number; pane: Pane }[] = [];
  /** whatever burns or glows in the room we are in */
  private glow = new THREE.PointLight("#fff", 0, 14, 1.5);
  private fill = new THREE.HemisphereLight("#fff", "#888", 1);
  private patterns = new Map<string, THREE.Texture>();
  private shiny = new Map<number, THREE.MeshStandardMaterial[]>();
  private dimmed = false;
  private pmrem: THREE.PMREMGenerator;
  private broken = false;
  time = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly fine: boolean,
  ) {
    patchShaders(fine);
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
    r.debug.onShaderError = (gl, _program, vs, fs) => {
      this.broken = true;
      if (import.meta.env.DEV) console.log("shader", gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
    };
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.BasicShadowMap; // rewritten in patchShaders()
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NeutralToneMapping;
    r.setClearColor("#ddd");
    this.pmrem = new THREE.PMREMGenerator(r);
    this.tex = shared();
    this.tex.polish.tMirror.value = this.mirror.texture;
    this.tex.polish.tFar.value = this.mirror.depthTexture;
    this.camera.layers.enable(NOT_MIRRORED);
    this.under.matrixAutoUpdate = false;
    this.rooms = ROOMS.map((s, i) => {
      const room = new Room(s, i, this.tex);
      this.scene.add(room.group);
      return room;
    });
    this.scene.add(this.fill);
    for (let i = 0; i < 2; i++) {
      const light = new THREE.SpotLight("#fff", 1, 0, Math.atan(REACH / THROW), 0, 0);
      light.castShadow = true;
      light.shadow.mapSize.setScalar(fine ? 2048 : 1024);
      light.shadow.camera.near = NEAR;
      light.shadow.camera.far = FAR;
      light.shadow.radius = 0.0095;
      light.shadow.bias = 0;
      light.shadow.normalBias = 0.02;
      this.scene.add(light, light.target);
      const pane = new Pane();
      light.map = pane.rt.texture;
      this.suns.push({ light, room: -1, pane });
    }
    this.scene.add(this.glow);
    this.suns.forEach((s, i) => this.shine(s, i));
  }

  /** Give a sun to a room. */
  private shine(s: (typeof this.suns)[number], room: number) {
    if (s.room === room) return;
    s.room = room;
    const spec = ROOMS[room].sun,
      l = s.light,
      dir = new THREE.Vector3(...spec.from).normalize();
    l.target.position.copy(AIM).setX(room * GAP + AIM.x);
    l.position.copy(l.target.position).addScaledVector(dir, THROW);
    l.color.set(spec.color);
    const id = ROOMS[room].id;
    if (!this.patterns.has(id)) this.patterns.set(id, windowPattern(spec, AIM));
    l.updateMatrixWorld();
    l.target.updateMatrixWorld();
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Light the rooms around a place on the wall. */
  private lightUp(at: number) {
    const a = Math.min(ROOMS.length - 1, Math.max(0, Math.round(at))),
      b = Math.min(ROOMS.length - 1, Math.max(0, at > a ? a + 1 : a - 1)),
      pair = a === b ? [a, a ? a - 1 : a + 1] : [a, b];
    for (const n of pair) this.shine(this.suns[n % 2], n);
    for (const s of this.suns) {
      const spec = ROOMS[s.room];
      s.light.intensity = spec.sun.power * (this.things[s.room]?.sun ?? 1);
      s.pane.draw(this.renderer, this.patterns.get(spec.id)!, spec.sun, spec.tree ?? 0, this.time, spec.id);
    }
    const g0 = this.things[a]?.glow,
      near = 1 - THREE.MathUtils.smoothstep(Math.abs(at - a), 0.3, 0.5);
    this.glow.intensity = g0 ? g0.power * near : 0;
    this.things.forEach((t, i) => {
      // flames, from the exhibit's own place to the room's
      if (!t?.flames) return;
      const u = this.rooms[i].lamps,
        x = i * GAP + SPOT.x;
      t.flames.fire.forEach((f, k) => u.uFlame.value[k].set(f.x + x, f.y, f.z + SPOT.z, f.w));
      t.flames.bowls.forEach((b, k) => u.uBowl.value[k].set(b.x + x, b.y + SPOT.z, b.z, b.w));
    });
    if (g0) {
      this.glow.position.copy(g0.at).add(this.things[a]!.group.position);
      this.glow.color.copy(g0.color);
    }
    const i = Math.min(ROOMS.length - 2, Math.max(0, Math.floor(at))),
      k = THREE.MathUtils.smoothstep(at - i, 0.25, 0.75),
      f = ROOMS[i].fill,
      g = ROOMS[i + 1].fill,
      on = (n: number) => this.things[n]?.fill ?? 1;
    this.fill.color.set(f.sky).lerp(new THREE.Color(g.sky), k);
    this.fill.groundColor.set(f.ground).lerp(new THREE.Color(g.ground), k);
    this.fill.intensity = f.power * on(i) * (1 - k) + g.power * on(i + 1) * k;
    // with the lamp out, only the night is left, and nothing shiny has anything to reflect
    const dark = this.things[a]?.dark ?? 0;
    if (dark > 0 || this.dimmed) {
      this.fill.color.lerp(NIGHT, dark * near);
      this.fill.groundColor.lerp(NIGHT, dark * near * 0.8);
      for (const m of [...this.rooms[a].paint, ...(this.shiny.get(a) ?? [])])
        m.envMapIntensity = (m.userData.shine ??= m.envMapIntensity) * (1 - 0.93 * dark);
      this.dimmed = dark > 0;
    }
    for (const r of this.rooms)
      r.cut.color
        .set("#ffffff")
        .lerp(this.fill.color, 0.4)
        .multiplyScalar(0.12 + 0.4 * this.fill.intensity);
  }

  /** Tell the counter what is standing on it, for the soft dark around the foot of each thing. */
  private stood(room: number) {
    const feet = this.tex.polish.uFeet.value,
      on = this.things[room]?.feet ?? [];
    for (let i = 0; i < FEET; i++) {
      const f = on[i];
      f ? feet[i].set(room * GAP + SPOT.x + f[0], SPOT.z + f[1], f[2], f[3]) : feet[i].set(0, 0, 0, 0);
    }
  }

  add(room: number, thing: Thing) {
    this.things[room] = thing;
    thing.group.position.set(room * GAP + SPOT.x, SPOT.y, SPOT.z);
    this.scene.add(thing.group);
    thing.arrange?.(this.view.wide);
    this.lettering();
  }

  /** Photograph a room for its reflections, without the exhibit standing in the way. */
  ready(room: number) {
    const r = this.rooms[room],
      thing = this.things[room];
    if (r.env) return;
    // rooms further along the wall are switched off while we walk: this one has to be there for its own picture
    const all = [...this.rooms, ...this.things.filter((t) => t !== null), ...(this.clock ? [this.clock] : [])].map((o) => o.group),
      seen = all.map((g) => g.visible);
    all.forEach((g) => (g.visible = g === r.group));
    this.lightUp(room);
    this.renderer.shadowMap.needsUpdate = true;
    this.tex.polish.uOn.value = 0;
    this.stood(-1);
    const env = r.capture(this.renderer, this.scene, this.pmrem);
    this.tex.polish.uOn.value = this.reflecting ? 1 : 0;
    all.forEach((g, i) => (g.visible = seen[i]));
    const shiny = new Set<THREE.MeshStandardMaterial>();
    thing?.group.traverse((o) => {
      for (const m of [(o as THREE.Mesh).material ?? []].flat())
        if ("envMap" in m) {
          m.envMap = env;
          m.needsUpdate = true;
          if ("envMapIntensity" in m) shiny.add(m as THREE.MeshStandardMaterial);
        }
    });
    this.shiny.set(room, [...shiny]);
    this.renderer.shadowMap.needsUpdate = true;
  }

  resize(w: number, h: number) {
    this.view = viewFor(w, h);
    for (const t of this.things) t?.arrange?.(this.view.wide);
    this.lettering();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.pixels));
    this.last[0] = NaN;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.under.aspect = w / h;
    const px = this.renderer.getDrawingBufferSize(new THREE.Vector2()),
      p = this.tex.polish;
    this.mirror.setSize(Math.ceil(px.x / 2), Math.ceil(px.y / 2));
    p.uSize.value.copy(px);
    p.uLens.value.set(CLOSE, DISTANT, 1 / T, 0);
  }

  /** Paint the names of the rooms, each in the setting that gives the largest letters, with room to spare for when we lean over. */
  private lettering() {
    const v = this.view,
      px = scaleAt(v, 0),
      top = wallY(v, LINE);
    this.rooms.forEach((r, i) => {
      const u = r.title,
        t = ROOMS[i].title,
        room = v.wide ? Math.min(v.w * 0.42, v.h * 0.84) : (v.w - v.edge - 74) * (t.keep ?? 1),
        bent = top - wallY(v, LINE, this.things[i]?.reach ?? 0),
        over = v.wide ? (top - bent) * 0.93 : top * (v.w / v.h > 0.7 ? 0.32 : 0.42),
        low = v.h * 0.03;
      if (!this.lettered.has(i)) this.lettered.set(i, settings(t).map(letter));
      const fit = (l: Lettered) =>
          v.wide
            ? Math.min(room / l.ratio, (over - low) / l.base, (over - 6) / (l.base + l.drop))
            : Math.min(room / l.ratio, over / l.base),
        made = this.lettered.get(i)!.reduce((a, b) => (fit(b) * b.em > fit(a) * a.em ? b : a)),
        high = fit(made),
        wide = high * made.ratio;
      // in pixels first, then back to the wall
      const left = v.edge - made.pad * wide,
        foot = v.wide ? top - Math.max(low, made.drop * high + 6) : Math.max(high * made.base + 18 + bent, top * 0.42);
      u.tTitle.value = made.paint();
      u.uFace.value.set(t.face);
      u.uShade.value.set(t.shade);
      u.uDim.value = t.dim ?? 0;
      u.uTitle.value.set((left - v.w / 2) / px + standAt(v, i) - i * GAP, onWall(v, foot + high * (1 - made.base)), wide / px, high / px);
    });
  }
  /** How far the paint on a room's wall has moved from where it is when we stand in front of it. On tall screens, the paint below the counter. */
  moved(i: number): [number, number] {
    const v = this.view,
      [px, py] = this.toScreen(this.probe.set(standAt(v, i), v.wide ? LINE : -1, paper(v)));
    return [px - v.w / 2, v.wide ? py - wallY(v, LINE) : 0];
  }
  private probe = new THREE.Vector3();

  private aim() {
    const v = this.view,
      c = this.camera,
      eye = v.eye + this.over * v.lift + this.leaning.y * 0.16,
      far = v.dist - SPOT.z;
    c.position.set(standAt(v, this.at) + this.leaning.x * 0.35, eye, v.dist);
    c.rotation.set(0, 0, 0);
    c.updateProjectionMatrix();
    // slide the lens instead of tilting the camera, so that walls stay upright and the foot of the exhibit stays where it is
    c.projectionMatrix.elements[9] = -v.shift - (eye - v.eye) / (far * T);
    c.projectionMatrix.elements[8] = -(this.leaning.x * 0.35) / (far * T * c.aspect);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    c.updateMatrixWorld(true);
    // the same view from below the counter, for its polish
    const u = this.under;
    u.position.set(c.position.x, -c.position.y, c.position.z);
    u.projectionMatrix.copy(c.projectionMatrix);
    u.projectionMatrix.elements[9] *= -1;
    u.projectionMatrixInverse.copy(u.projectionMatrix).invert();
    u.updateMatrix();
    u.updateMatrixWorld(true);
  }

  /** A point of an exhibit in screen pixels. */
  toScreen(p: THREE.Vector3): [number, number] {
    const q = p.clone().project(this.camera);
    return [((q.x + 1) / 2) * this.view.w, ((1 - q.y) / 2) * this.view.h];
  }

  step(dt: number) {
    this.time += dt;
    this.leaning.lerp(this.look, 1 - Math.exp(-dt * 4));
    let moved = false;
    this.things.forEach((t, i) => {
      if (!t) return;
      const near = Math.abs(this.at - i);
      t.group.visible = near < 0.7; // further away than that it is out of sight on any screen
      if (near < 0.75 && t.update(dt, this.time, near < 0.4)) moved = true;
    });
    if (moved) this.renderer.shadowMap.needsUpdate = true;
    this.stirred = moved;
    const i = Math.round(this.at),
      want = (this.things[i]?.lean ?? 0) * (1 - THREE.MathUtils.smoothstep(Math.abs(this.at - i), 0.12, 0.45));
    this.over += (want - this.over) * (1 - Math.exp(-dt * 9));
  }

  draw() {
    this.lightUp(this.at);
    this.rooms.forEach((r, i) => (r.group.visible = Math.abs(this.at - i) < 1.6));
    if (this.clock) {
      const was = this.clock.group.visible;
      this.clock.set(this.at, GAP, (i) => this.rooms[i].env);
      if (was || this.clock.group.visible) this.renderer.shadowMap.needsUpdate = true;
    }
    this.aim();
    this.stood(Math.min(ROOMS.length - 1, Math.max(0, Math.round(this.at))));
    const r = this.renderer;
    if (this.reflecting) {
      r.setRenderTarget(this.mirror);
      r.render(this.scene, this.under);
      r.setRenderTarget(null);
    }
    r.render(this.scene, this.camera);
    if (this.broken) {
      this.broken = false;
      this.onBroken?.("its shaders don't run here");
    }
  }

  /** One turn of the loop. Pictures that would look the same as the last one aren't drawn. */
  frame(dt: number, now: number) {
    this.step(dt);
    const i = Math.min(ROOMS.length - 1, Math.max(0, Math.round(this.at))),
      state = [this.at, this.over, this.leaning.x, this.leaning.y],
      walking = state.some((v, k) => Math.abs(v - this.last[k]) > 0.0004),
      moved = this.stirred || walking;
    // sixty pictures a second are plenty for things that move by themselves, and thirty for leaves
    if (!walking && now - this.drawn < (this.stirred ? 14 : ROOMS[i].tree ? 30 : Infinity)) return;
    this.last = state;
    this.draw();
    // if this machine can't keep up, draw fewer pixels
    if (now - this.drawn < 200 && moved) {
      this.slow = this.slow * 0.94 + (now - this.drawn) * 0.06;
      if (this.slow > 27 && now - this.eased > 1500) {
        this.eased = now;
        this.slow = 16;
        this.ease();
      }
    }
    this.drawn = now;
  }
  private last = [NaN, 0, 0, 0];
  private drawn = 0;
  private slow = 16;
  private eased = 0;
  private stirred = true;
  private pixels = 2;
  private ease() {
    if (this.pixels > 1) {
      this.pixels = this.pixels > 1.5 ? 1.5 : this.pixels > 1.25 ? 1.25 : 1;
      this.resize(this.view.w, this.view.h);
    } else if (this.reflecting) {
      this.reflecting = false;
      this.tex.polish.uOn.value = 0;
    }
  }
  private reflecting = true;
  get fails() {
    return this.broken;
  }
  /** Called once if this device turns out not to be able to draw the museum. */
  onBroken: ((why: string) => void) | null = null;
}
