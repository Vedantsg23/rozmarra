/** The seven rooms along the wall, in the order of a day. */
import type { Title } from "./title";

export type RoomSpec = {
  id: string;
  title: Title;
  /** the wall above the line, below it, and the line itself */
  upper: string;
  lower: string;
  line: string;
  /** The light. `from` points towards it. We face north, so the sun moves from the right in the morning to the left at night.
      `patch` is where the window lands on the wall: left, right, bottom, top. `slope` is how much its crossbars lean. */
  sun: {
    from: [number, number, number];
    color: string;
    power: number;
    window: "rods" | "slats" | "diamonds" | "bare" | "lamp";
    patch: [number, number, number, number];
    slope: number;
  };
  /** everything the sun doesn't reach */
  fill: { sky: string; ground: string; power: number };
  /** a tree outside, and how much of the window it covers */
  tree?: number;
  /** how bright the window is in the reflections */
  glare: number;
};

export const GAP = 20; // from one room to the next, in units of 10 cm
export const LINE = 2.05; // where the two paints meet, above the counter
export const DEEP = 4.6; // the counter
export const SLAB = 0.3;
export const HALF = 9.5; // half a room, up to the face of the partition
export const EYE = { y: 1.4, z: 2.35 }; // where each room is photographed for its reflections

export const ROOMS: RoomSpec[] = [
  {
    id: "door",
    title: { latin: ["Rozmarra"], hindi: "रोज़मर्रा", face: "#23456b", shade: "#d8762f" },
    upper: "#d3e1ea",
    lower: "#2f5277",
    line: "#f2f1e6",
    sun: { from: [0.74, 0.3, 0.6], color: "#ffd2a1", power: 4.2, window: "rods", patch: [-6.4, 1.4, -1.6, 5.2], slope: 0.24 },
    fill: { sky: "#cfe0fb", ground: "#a49c98", power: 1.25 },
    glare: 11,
  },
  {
    id: "tiffin",
    title: { latin: ["Tiffin"], hindi: "डब्बा", face: "#175a43", shade: "#d5662b" },
    upper: "#cfe9d2",
    lower: "#1c694f",
    line: "#f6eed6",
    sun: { from: [0.64, 0.44, 0.63], color: "#ffe2b8", power: 4.7, window: "rods", patch: [-5.6, 1.5, -2.4, 5.6], slope: 0.3 },
    fill: { sky: "#e4f0fa", ground: "#aab3a4", power: 1.25 },
    tree: 0.75,
    glare: 15,
  },
  {
    id: "cooker",
    title: { latin: ["Pressure", "cooker"], hindi: "कुकर", face: "#97331f", shade: "#fff6df" },
    upper: "#fbdf7f",
    lower: "#a53c27",
    line: "#fff4d6",
    sun: { from: [0.3, 0.74, 0.6], color: "#fff3df", power: 4.9, window: "slats", patch: [-4.6, 2.2, -3.4, 4.4], slope: 0 },
    fill: { sky: "#fff6e4", ground: "#c39b6a", power: 1.25 },
    glare: 17,
  },
  {
    id: "lattu",
    title: { latin: ["Lattu"], hindi: "लट्टू", face: "#24429a", shade: "#e2572e" },
    upper: "#c3dff0",
    lower: "#2747a0",
    line: "#f8f2df",
    sun: { from: [-0.7, 0.34, 0.63], color: "#ffb765", power: 5.4, window: "diamonds", patch: [-3.0, 6.0, -1.7, 4.9], slope: -0.26 },
    fill: { sky: "#bdd6ff", ground: "#9fb4d8", power: 1.25 },
    tree: 1,
    glare: 13,
  },
  {
    id: "diya",
    title: { latin: ["Diya"], hindi: "दीया", face: "#ffe7cf", shade: "#3a0b2a", dim: 0.3 },
    upper: "#e59ab0",
    lower: "#6d1a4c",
    line: "#f7d9c9",
    sun: { from: [-0.72, 0.36, 0.6], color: "#8b86dc", power: 0.55, window: "bare", patch: [-2.6, 5.6, -1.5, 4.9], slope: -0.26 },
    fill: { sky: "#7a70c0", ground: "#4a2c50", power: 0.55 },
    glare: 1.5,
  },
  {
    id: "radio",
    title: { latin: ["Radio"], hindi: "रेडियो", face: "#e9e2c8", shade: "#0b2b33", dim: 0.26 },
    upper: "#a3c6bf",
    lower: "#12464e",
    line: "#dcdcc8",
    sun: { from: [-0.62, 0.5, 0.6], color: "#a9c4f2", power: 1.7, window: "rods", patch: [-4.4, 4.2, -2.2, 5.0], slope: -0.3 },
    fill: { sky: "#5b7fb4", ground: "#3a4656", power: 0.95 },
    glare: 2.4,
  },
  {
    id: "switch",
    title: { latin: ["Good night"], hindi: "शुभ रात्रि", face: "#352f60", shade: "#d9793a", keep: 0.76 },
    upper: "#cbc3e2",
    lower: "#3a3566",
    line: "#e6dfee",
    sun: { from: [-0.05, 0.86, 0.5], color: "#ffd391", power: 2.9, window: "lamp", patch: [-9, 9, -4, 8], slope: 0 },
    fill: { sky: "#f0d6ae", ground: "#6b5753", power: 1.05 },
    glare: 5,
  },
];
