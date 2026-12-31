/** Where the camera stands for a screen of any shape. The words on the page use the same sums, so they can be in place before anything is drawn. */
import { DEEP, EYE, GAP, SLAB } from "./rooms";

export const FOV = 24,
  T = Math.tan((FOV / 2) * (Math.PI / 180));
/** `lift` is how far the eye can rise to look into things, `side` how far to the right of us an exhibit stands,
    `shift` how far the picture is slid up, `text` how much of a tall screen is kept for words, and `edge` the margin of the words. */
export type View = {
  w: number;
  h: number;
  wide: boolean;
  dist: number;
  eye: number;
  shift: number;
  side: number;
  lift: number;
  text: number;
  edge: number;
};

export function viewFor(w: number, h: number): View {
  const across = (w / h) * 2 * T;
  if (w / h > 1.05)
    return {
      w,
      h,
      wide: true,
      eye: 1.95,
      dist: Math.max(15.6, 8.9 / across + 2.4),
      shift: 0.2,
      side: Math.min(1.95, (w / h) * 1.22),
      lift: 3.6,
      text: 0,
      edge: Math.round(Math.max(w * 0.062, w / 2 - h * 0.93)),
    };
  // the longest text on the wall has some 260 letters: how many lines is that here, with a button under it and the time below?
  const type = Math.min(21, Math.max(14.5, Math.min(w * 0.0415, h * 0.0198))),
    edge = Math.round(Math.max(20, w * 0.05)),
    lines = Math.ceil(262 / ((w - 2 * edge) / (type * 0.475))),
    text = Math.round(130 + type * (0.8 + lines * 1.44));
  const eye = 2.6,
    lift = 3.2,
    // far enough back to fit the widest thing across, and the tallest between the title and the words
    dist = Math.max(17, 4.75 / across + 2.4, (4.4 * h) / (2 * T * Math.max(120, h - text - h * 0.085)) + EYE.z);
  // words go below the counter: slide the picture up until its lower edge clears them, even when we lean over
  return {
    w,
    h,
    wide: false,
    eye,
    lift,
    dist,
    text,
    edge,
    side: 0,
    shift: 1 - (2 * (h - text)) / h + (SLAB + eye + lift) / ((dist - DEEP) * T) - lift / ((dist - EYE.z) * T),
  };
}

/** Screen pixels per unit, at a depth. */
export const scaleAt = (v: View, z: number) => v.h / (2 * T * (v.dist - z));
/** The camera's place on the x axis when it stands in front of a room. */
export const standAt = (v: View, at: number) => at * GAP - v.side;
/** Where a height on the back wall is on the screen, standing up straight or leaning over by `over`. */
export const wallY = (v: View, y: number, over = 0) =>
  ((1 - ((y - v.eye - over * v.lift) / (v.dist * T) + v.shift + (over * v.lift) / ((v.dist - EYE.z) * T))) / 2) * v.h;
/** And the way back, standing up straight. */
export const onWall = (v: View, py: number) => (1 - (2 * py) / v.h - v.shift) * v.dist * T + v.eye;
/** The depth of the paint the words are on: the back wall, or on tall screens the wall below the counter. */
export const paper = (v: View) => (v.wide ? 0 : DEEP - 0.35);
