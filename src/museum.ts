/** Everything in three dimensions. The page loads this after it has shown itself. */
import * as THREE from "three";
import { Stage, SPOT } from "./room/stage";
import { scaleAt } from "./room/view";
import type { Sound } from "./sound";
import type { Things } from "./exhibits";
import { Clock } from "./things/clock";
import { Cooker } from "./things/cooker";
import { Diya } from "./things/diya";
import { Lattu } from "./things/lattu";
import { Radio } from "./things/radio";
import { Sign } from "./things/sign";
import { Switch } from "./things/switch";
import type { Thing } from "./things/thing";
import { Tiffin } from "./things/tiffin";

/** Give the browser a moment, so that the page keeps answering while the museum is being built. */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/** Builds the museum around the room we stand in. `rest` finishes the others while we look at it. */
export async function build(canvas: HTMLCanvasElement, sound: Sound, fine: boolean, size: [number, number], first: number) {
  await Promise.all([document.fonts.load("400 40px 'Rozha One'", "Rozmarra रोज़मर्रा"), document.fonts.load("700 40px Mukta", "DO नहीं १२")]);
  const stage = new Stage(canvas, fine),
    play = sound.play;
  const makers: (() => Thing)[] = [
    () => new Sign(play, fine),
    () => new Tiffin(play, fine),
    () => new Cooker(play, fine),
    () => new Lattu(play, fine),
    () => new Diya(play, fine),
    () => new Radio(play, fine),
    () => new Switch(play, fine),
  ];
  const open = async (i: number) => {
    stage.add(i, makers[i]());
    await breathe();
    stage.ready(i);
    if (stage.fails) throw new Error("its shaders don't run here");
    await breathe();
  };
  stage.resize(...size);
  stage.at = first;
  await breathe();
  await open(first);
  const rest = async () => {
    const order = makers.map((_, i) => i).sort((a, b) => Math.abs(a - first) - Math.abs(b - first));
    for (const i of order.slice(1)) await open(i);
    stage.clock = new Clock(fine);
    stage.clock.group.visible = false;
    stage.scene.add(stage.clock.group);
    return stage.things as unknown as Things;
  };
  return { stage, rest };
}

/** Fingers and mice on the wall. */
export function touches(stage: Stage, canvas: HTMLCanvasElement, here: () => number, used: () => void, walk: (rooms: number) => void) {
  const ray = new THREE.Raycaster(),
    p = new THREE.Vector2();
  const find = (e: PointerEvent) => {
    const i = here(),
      t = stage.things[i];
    if (i < 0 || !t?.hits) return null;
    p.set((e.clientX / stage.view.w) * 2 - 1, 1 - (e.clientY / stage.view.h) * 2);
    ray.setFromCamera(p, stage.camera);
    const hit = ray.intersectObjects(t.hits, false)[0];
    return hit ? { thing: t, part: hit.object.userData.part as string, at: hit.point } : null;
  };
  let held:
      (NonNullable<ReturnType<typeof find>> & { id: number; x: number; from: number; when: number; speed: number; moved: boolean }) | null =
      null,
    last = 0;
  /** a finger on the bare wall, which pulls the wall along */
  let pull: { id: number; x: number; y: number } | null = null;
  const unit = () => scaleAt(stage.view, SPOT.z);
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    const f = find(e);
    if (!f) return void (pull = { id: e.pointerId, x: e.clientX, y: e.clientY });
    held = { ...f, id: e.pointerId, x: e.clientX, from: e.clientX, when: e.timeStamp, speed: 0, moved: false };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  });
  canvas.addEventListener("pointermove", (e) => {
    if (held && e.pointerId === held.id) {
      const dx = (e.clientX - held.x) / unit(),
        dt = Math.max(1, e.timeStamp - held.when) / 1000;
      if (Math.abs(e.clientX - held.from) > 7) held.moved = true;
      if (held.moved) {
        held.thing.drag?.(held.part, dx);
        used();
      }
      held.speed = held.speed * 0.5 + (dx / dt) * 0.5;
      held.x = e.clientX;
      held.when = e.timeStamp;
    } else if (e.pointerType === "mouse" && !e.buttons && e.timeStamp - last > 50) {
      last = e.timeStamp;
      canvas.style.cursor = find(e) ? "pointer" : "";
    }
  });
  const end = (e: PointerEvent, tap: boolean) => {
    if (pull && e.pointerId === pull.id) {
      const dx = e.clientX - pull.x;
      if (tap && Math.abs(dx) > 48 && Math.abs(dx) > 1.6 * Math.abs(e.clientY - pull.y)) walk(dx < 0 ? 1 : -1);
      pull = null;
    }
    if (!held || e.pointerId !== held.id) return;
    const h = held;
    held = null;
    canvas.style.cursor = "";
    if (h.moved) h.thing.drop?.(h.part, e.timeStamp - h.when > 90 ? 0 : h.speed);
    else if (tap) {
      h.thing.tap?.(h.part, h.at);
      used();
    }
  };
  canvas.addEventListener("pointerup", (e) => end(e, true));
  canvas.addEventListener("pointercancel", (e) => end(e, false));
}
