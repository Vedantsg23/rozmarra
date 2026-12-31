/** The page: walking along the wall, the words on it, and handing over to the 3D once that is ready. */
import { exhibits, type Exhibit, type Things } from "./exhibits";
import type { Stage } from "./room/stage";
import { GAP, LINE, ROOMS } from "./room/rooms";
import { paper, scaleAt, viewFor, wallY, type View } from "./room/view";
import { offStation, Sound } from "./sound";

const root = document.documentElement,
  $ = <E extends Element>(q: string, from: ParentNode = document) => from.querySelector<E>(q)!;
const rooms = [...document.querySelectorAll<HTMLElement>(".room")],
  links = [...document.querySelectorAll<HTMLAnchorElement>("nav a")],
  canvas = $<HTMLCanvasElement>("#wall"),
  N = rooms.length;
const parts = rooms.map((r) => ({
  words: $<HTMLElement>(".words", r),
  still: $<HTMLElement>(".still", r),
  act: r.querySelector<HTMLButtonElement>("[data-do=act]"),
  off: r.querySelector<HTMLButtonElement>("[data-do=off]"),
  line: r.querySelector("output"),
}));
const calm = matchMedia("(prefers-reduced-motion: reduce)"),
  finger = matchMedia("(hover: none) and (pointer: coarse)"),
  query = new URLSearchParams(location.search);
const sound = new Sound(),
  times = links.map((a) => Number(getComputedStyle(a.parentElement!).getPropertyValue("--t")));
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  smooth = (t: number) => t * t * (3 - 2 * t);

let view: View,
  step = 1,
  at = 0,
  want = 0,
  stage: Stage | null = null,
  things: Things | null = null,
  show: Exhibit[] = [];

// ——— walking ———

/** Where the scroll position puts us, in rooms. With a mouse there is a stretch of standing still in front of each thing. */
function walked() {
  const p = clamp(scrollY / step, 0, N - 1),
    i = Math.min(N - 2, Math.floor(p)),
    rest = finger.matches ? 0 : 0.1,
    f = clamp((p - i - rest) / (1 - 2 * rest));
  return i + (finger.matches ? f : smooth(f));
}
const here = () => {
  const i = Math.round(at);
  return Math.abs(at - i) < 0.16 ? i : -1;
};

function layout() {
  if (!root.classList.contains("walk")) return;
  // phones hide and show their address bar while you scroll: that is no reason to move everything
  const w = root.clientWidth,
    h = innerHeight;
  if (view && finger.matches && w === view.w && Math.abs(h - view.h) < 130 && stage) {
    step = rooms[0].offsetHeight;
    return;
  }
  view = viewFor(w, h);
  step = rooms[0].offsetHeight;
  root.classList.toggle("touch", finger.matches);
  root.style.setProperty("--edge", `${view.edge}px`);
  const strip = $("nav").clientHeight || 58;
  const short = view.wide && h <= 540;
  parts.forEach(({ words }) => {
    words.style.top = short ? "" : `${view.wide ? wallY(view, LINE) + h * 0.032 : h - view.text + 12}px`;
    words.style.bottom = short ? `${strip + 12}px` : "";
    if (short) words.style.top = "auto";
  });
  canvas.style.height = `${h}px`;
  stage?.resize(w, h);
  place(true);
}

const mixed = (a: string, b: string, k: number) => {
  const n = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)),
    x = n(a),
    y = n(b);
  return (
    "#" +
    x
      .map((v, i) =>
        Math.round((v + (y[i] - v) * k) * 0.62)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
};
let shown = -1,
  placed = -1;
/** Move the words with the paint they are written on. */
function place(force = false) {
  const far = GAP * scaleAt(view, paper(view)),
    flat = GAP * scaleAt(view, 0);
  parts.forEach(({ words, still }, i) => {
    const off = (i - at) * far,
      near = Math.abs(off) < view.w * 1.15;
    words.style.visibility = near ? "" : "hidden";
    if (near) {
      const [x, y] = stage ? stage.moved(i) : [off, 0];
      words.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
    if (!root.classList.contains("live")) still.style.transform = `translate3d(${((i - at) * flat).toFixed(1)}px, 0, 0)`;
  });
  if (Math.abs(placed - at) < 0.0005 && !force) return;
  placed = at;
  const i = clamp(Math.floor(at), 0, N - 2),
    k = clamp(at - i),
    now = times[i] + (times[i + 1] - times[i]) * k,
    spot = view.wide ? now : (at + 0.5) / N,
    color = mixed(ROOMS[i].lower, ROOMS[i + 1].lower, k);
  root.style.setProperty("--ground", color);
  root.style.setProperty("--now", spot.toFixed(4));
  root.style.setProperty("--night", clamp((at - 3.3) / 0.7).toFixed(3));
  const near = Math.round(at);
  if (near !== shown) {
    shown = near;
    links.forEach((a, j) => (j === near ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    $("meta[name=theme-color]").setAttribute("content", mixed(ROOMS[near].lower, ROOMS[near].lower, 0));
  }
}

let gliding = 0;
/** Walk to a room. */
function go(i: number, quick = calm.matches) {
  i = clamp(i, 0, N - 1);
  cancelAnimationFrame(gliding);
  const from = scrollY,
    to = i * step,
    t0 = performance.now(),
    long = clamp(620 + Math.abs(to - from) * 0.42, 700, 1900);
  if (quick || Math.abs(to - from) < 2) return void scrollTo({ top: to, behavior: "instant" });
  if (finger.matches) return void scrollTo({ top: to, behavior: "smooth" });
  const tick = (t: number) => {
    const k = clamp((t - t0) / long),
      e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    scrollTo({ top: from + (to - from) * e, behavior: "instant" });
    gliding = k < 1 ? requestAnimationFrame(tick) : 0;
  };
  gliding = requestAnimationFrame(tick);
}
const stop = () => {
  cancelAnimationFrame(gliding);
  gliding = 0;
};
let settle = 0,
  before = scrollY,
  way = 1;
addEventListener(
  "scroll",
  () => {
    if (scrollY !== before) way = scrollY > before ? 1 : -1;
    before = scrollY;
    clearTimeout(settle);
    // nobody stops between two rooms for long
    if (!finger.matches && !gliding)
      settle = window.setTimeout(() => {
        const p = scrollY / step,
          i = Math.floor(p),
          f = p - i;
        if (f > 0.01 && f < 0.99) go(way > 0 ? (f > 0.09 ? i + 1 : i) : f < 0.91 ? i : i + 1);
      }, 170);
  },
  { passive: true },
);
addEventListener(
  "wheel",
  (e) => {
    stop();
    // two fingers sideways on a trackpad walk along the wall as well
    if (root.classList.contains("walk") && !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      scrollBy({ top: e.deltaX, behavior: "instant" });
    }
  },
  { passive: false },
);
addEventListener("touchstart", stop, { passive: true });
addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || !root.classList.contains("walk")) return;
  const next: Record<string, number> = { ArrowRight: 1, PageDown: 1, ArrowDown: 1, ArrowLeft: -1, PageUp: -1, ArrowUp: -1 },
    now = Math.round(scrollY / step),
    busy = (e.target as Element).closest?.("button, a, input");
  const to =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? N - 1
        : e.key === " " && !busy
          ? now + (e.shiftKey ? -1 : 1)
          : e.key in next
            ? now + next[e.key]
            : -1;
  if (to < 0 || to >= N) return;
  e.preventDefault();
  go(to);
});
links.forEach((a, i) =>
  a.addEventListener("click", (e) => {
    e.preventDefault();
    go(i);
  }),
);
// somebody walking with the tab key should end up where the focus is
rooms.forEach((r, i) =>
  r.addEventListener("focusin", () => {
    if (Math.round(scrollY / step) !== i) go(i);
  }),
);

// ——— touching ———

const touched = new Set<number>();
let arrived = 0,
  waiting = -1,
  selfMade = -1e4; // when a thing last started by itself: a click that comes just too late meant the same
const used = () => {
  const i = Math.round(at);
  touched.add(i);
};
const hear = (on: boolean) => {
  void sound.set(on);
  $("#sound").setAttribute("aria-pressed", String(on));
};
$("#sound").addEventListener("click", () => hear(!sound.on));
$("[data-do=loud]").addEventListener("click", () => {
  hear(true);
  go(1);
});
$("[data-do=quiet]").addEventListener("click", () => {
  hear(false);
  go(1);
});
parts.forEach(({ act, off }, i) => {
  act?.addEventListener("click", () => {
    const beaten = performance.now() - selfMade < 700;
    touched.add(i);
    if (!beaten) show[i]?.act();
  });
  off?.addEventListener("click", () => {
    touched.add(i);
    things?.[5].press(false);
  });
});
document.addEventListener("visibilitychange", () => {
  sound.hush(document.hidden);
  if (stage) document.hidden ? stop3d() : start3d();
});
addEventListener(
  "pointermove",
  (e) => {
    if (stage && e.pointerType === "mouse") stage.look.set((e.clientX / view.w) * 2 - 1, 1 - (e.clientY / view.h) * 2);
  },
  { passive: true },
);

const said = parts.map(() => ["", ""]);
/** Keep buttons and lines true to what the things are doing. */
function speak() {
  const i = Math.round(at),
    x = show[i],
    p = parts[i];
  if (!x || !p.act) return;
  const label = x.label(),
    line = x.line();
  if (said[i][0] !== label) p.act.textContent = said[i][0] = label;
  if (said[i][1] !== line) p.line!.textContent = said[i][1] = line;
  if (p.off && things) p.off.hidden = !things[5].on;
}

// ——— the loop ———

let raf = 0,
  then = 0;
let noted = 0;
const frame = (now: number) => {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - then) / 1000 || 0.016);
  then = now;
  want = walked();
  at = Math.abs(want - at) < 0.0004 ? want : at + (want - at) * (1 - Math.exp(-dt * (finger.matches ? 26 : 13)));
  if (at === want && here() >= 0 && here() !== noted) {
    noted = here();
    history.replaceState(null, "", noted ? "#" + rooms[noted].id : location.pathname + location.search);
  }
  if (stage) {
    stage.at = at;
    // the first time we stop somewhere and nobody touches anything, the thing shows itself
    const i = here();
    if (i !== waiting) {
      waiting = i;
      arrived = now;
    }
    if (i > 0 && !touched.has(i) && !calm.matches && show[i]?.alone?.((now - arrived) / 1000)) {
      touched.add(i);
      selfMade = now;
    }
    stage.frame(dt, now);
  }
  if (things) {
    speak();
    const [, , cooker, lattu, , radio] = things,
      near = (k: number) => clamp(1.4 - Math.abs(at - k) * 2.2),
      [s, k] = radio.station;
    sound.steady(cooker.on ? near(2) : 0, lattu.speed * near(3), radio.on && near(5) > 0.05 ? s : -1, k * near(5), offStation(radio.tune));
  }
  place();
};
const start3d = () => {
    if (!raf) {
      then = performance.now();
      raf = requestAnimationFrame(frame);
    }
  },
  stop3d = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

/** No 3D here, or no longer. The page underneath has the same words, with pictures. */
function flat(why: unknown) {
  if (!root.classList.contains("walk")) return;
  console.info("Showing the museum as pictures:", why);
  stop3d();
  hear(false);
  const i = Math.round(at);
  root.classList.remove("walk", "live", "touch");
  parts.forEach(({ words, still }) => {
    words.removeAttribute("style");
    still.removeAttribute("style");
  });
  if (i) rooms[i].scrollIntoView();
}

layout();
addEventListener("resize", layout);
finger.addEventListener("change", layout);
const goal = rooms.findIndex((r) => "#" + r.id === location.hash);
if (goal > 0) go(goal, true);
at = walked();
start3d();
root.dataset.state = "page";

async function open() {
  const probe = document.createElement("canvas").getContext("webgl2");
  if (!probe || query.has("flat")) throw new Error(probe ? "asked for" : "no WebGL 2");
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  const { build, touches } = await import("./museum"),
    memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const made = await build(canvas, sound, !finger.matches && memory > 4, [view.w, view.h], Math.round(at));
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    flat("the graphics card gave up");
  });
  stage = made.stage;
  stage.onBroken = flat;
  layout();
  root.classList.add("live");
  things = await made.rest();
  if (!root.classList.contains("walk")) return;
  show = exhibits(things, sound);
  touches(stage, canvas, here, used, (n) => go(Math.round(at) + n));
  layout();
  root.dataset.state = "ready";
  if (import.meta.env.DEV || query.has("still")) Object.assign(window, { stage, show, sound });
}
open().catch(flat);
