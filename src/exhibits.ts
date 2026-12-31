/** What the page says and does about each thing: the word on its button, the line beside it, and what happens if nobody touches it. */
import type { Sound } from "./sound";
import { STATIONS } from "./stations";
import type { Cooker } from "./things/cooker";
import type { Diya } from "./things/diya";
import type { Lattu } from "./things/lattu";
import type { Radio } from "./things/radio";
import type { Sign } from "./things/sign";
import type { Switch } from "./things/switch";
import type { Tiffin } from "./things/tiffin";

export type Things = [Sign, Tiffin, Cooker, Lattu, Diya, Radio, Switch];
export type Exhibit = {
  label(): string;
  line(): string;
  act(): void;
  /** shown by itself, `t` seconds after we arrive; return true when done */ alone?(t: number): boolean;
};

const DISHES = ["Rice, with a little cumin", "Dal, with a fried red chilli", "Okra", "Chapatis"];

export function exhibits([sign, tiffin, cooker, lattu, diya, radio, light]: Things, sound: Sound): Exhibit[] {
  let dish = -1,
    thrown = false;
  tiffin.onRing = (i) => {
    dish = i;
  };
  return [
    { label: () => "", line: () => "", act: () => sign.press() },
    {
      label: () => (tiffin.open ? "Close the tiffin" : "Open the tiffin"),
      line: () => (tiffin.open ? (dish < 0 ? "Rice, dal, okra and chapatis" : DISHES[dish]) : ""),
      act: () => {
        dish = -1;
        tiffin.press();
      },
      alone: (t) => t > 1.5 && (tiffin.open || tiffin.press(), true),
    },
    {
      label: () => (cooker.on ? "Turn off the gas" : "Light the stove"),
      line: () => {
        const n = cooker.whistles,
          w = n === 1 ? "1 whistle" : `${n} whistles`;
        if (!cooker.on) return n >= 3 ? `${w}. The dal is ready` : "";
        return n >= 6
          ? `${w}. The dal is paste by now`
          : n >= 3
            ? `${w}. The dal is ready`
            : `${Math.round(cooker.heat)} °C inside${n ? `, ${w}` : ""}`;
      },
      act: () => cooker.press(),
      alone: (t) => t > 1.8 && (cooker.on || cooker.press(true), true),
    },
    {
      label: () => (thrown ? "Throw it again" : "Throw the top"),
      line: () => (lattu.speed > 5 ? `${(Math.round((lattu.speed * 9.549) / 10) * 10).toLocaleString("en-IN")} turns a minute` : ""),
      act: () => {
        thrown = true;
        lattu.press();
      },
      alone: (t) => t > 1.6 && ((thrown = true), lattu.press(0.8), true),
    },
    {
      label: () => (diya.count === 0 ? "Light a lamp" : diya.count < 6 ? "Light the next one" : "Blow them out"),
      line: () => (diya.count ? `${diya.count} of 6 lit` : ""),
      act: () => diya.press(),
      alone: (t) => {
        if (t > 1.5 + diya.count * 0.85 && diya.count < 6) diya.press();
        return diya.count >= 6;
      },
    },
    {
      label: () => (radio.on ? "Next station" : "Switch it on"),
      line: () => {
        if (!radio.on) return "";
        const [i, s] = radio.station,
          name = STATIONS[i].name;
        return (
          (s < 0.5
            ? "Between two stations"
            : name === "CEYLON"
              ? "Radio Ceylon"
              : `All India Radio, ${name === "TIRUCHI" ? "Tiruchirapalli" : name[0] + name.slice(1).toLowerCase()}`) +
          (sound.on ? "" : ". Your sound is off")
        );
      },
      act: () => (radio.on ? radio.go() : radio.press(true)),
      alone: (t) => {
        if (t > 1.6 && !radio.on) radio.press(true);
        if (t > 3) radio.go(3);
        return t > 3;
      },
    },
    { label: () => (light.on ? "Switch off the light" : "Switch it back on"), line: () => "", act: () => light.press() },
  ];
}
