/** Every sound here is worked out by the browser as you hear it. There are no recordings. */
import { STATIONS } from "./stations";

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Sound {
  on = false;
  private ac: AudioContext | null = null;
  private out!: GainNode;
  private dry!: GainNode;
  private noise!: AudioBuffer;
  private gas!: GainNode;
  private spin!: { gain: GainNode; tone: OscillatorNode; air: BiquadFilterNode };
  private radio!: Tuner;

  /** Browsers only let a page make sound after it has been touched, so this has to be called from a click. */
  async set(on: boolean) {
    this.on = on;
    if (on && !this.ac) this.build();
    if (!this.ac) return;
    if (on) await this.ac.resume();
    this.out.gain.setTargetAtTime(on ? 1 : 0, this.ac.currentTime, 0.06);
    if (!on) setTimeout(() => !this.on && this.ac?.suspend(), 400);
  }
  /** Nobody wants to hear a tab they can't see. */
  hush(hidden: boolean) {
    if (this.ac && this.on) void (hidden ? this.ac.suspend() : this.ac.resume());
  }

  private build() {
    const ac = (this.ac = new AudioContext()),
      limit = ac.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 8;
    limit.attack.value = 0.002;
    limit.release.value = 0.18;
    this.out = ac.createGain();
    this.out.gain.value = 0;
    this.out.connect(limit).connect(ac.destination);
    // a small room with hard walls
    const room = ac.createConvolver(),
      len = Math.floor(ac.sampleRate * 0.55),
      ir = ac.createBuffer(2, len, ac.sampleRate),
      wet = ac.createGain();
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 5 * (i < 200 ? i / 200 : 1);
    }
    room.buffer = ir;
    wet.gain.value = 0.16;
    this.dry = ac.createGain();
    this.dry.gain.value = 1.8;
    this.dry.connect(this.out);
    this.dry.connect(room).connect(wet).connect(this.out);
    this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    // things that sound for as long as they run
    this.gas = ac.createGain();
    this.gas.gain.value = 0;
    const g = this.hissing("bandpass", 1900, 0.5);
    g.connect(this.gas).connect(this.dry);
    const gain = ac.createGain(),
      tone = ac.createOscillator(),
      air = this.hissing("bandpass", 420, 3),
      soft = ac.createBiquadFilter(),
      low = ac.createGain();
    gain.gain.value = 0;
    tone.type = "sawtooth";
    tone.frequency.value = 90;
    soft.type = "lowpass";
    soft.frequency.value = 240;
    low.gain.value = 0.34;
    tone.connect(soft).connect(low).connect(gain);
    air.connect(gain);
    gain.connect(this.dry);
    tone.start();
    this.spin = { gain, tone, air };
    this.radio = new Tuner(ac, this.out, this.noise);
  }

  private hissing(type: BiquadFilterType, freq: number, q: number, at?: number, long?: number) {
    const ac = this.ac!,
      s = ac.createBufferSource(),
      f = ac.createBiquadFilter();
    s.buffer = this.noise;
    s.loop = true;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    s.connect(f);
    s.start(at ?? ac.currentTime, Math.random());
    if (long) s.stop((at ?? ac.currentTime) + long);
    return f;
  }
  private shape(points: [t: number, v: number][], at: number) {
    const g = this.ac!.createGain();
    g.gain.setValueAtTime(0.0001, at);
    for (const [t, v] of points) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v), at + t);
    g.connect(this.dry);
    return g;
  }
  private burst(type: BiquadFilterType, freq: number, q: number, points: [number, number][], at = this.ac!.currentTime, to?: number) {
    const end = points[points.length - 1][0],
      f = this.hissing(type, freq, q, at, end + 0.05);
    if (to) f.frequency.exponentialRampToValueAtTime(to, at + end);
    f.connect(this.shape(points, at));
  }
  /** Something hard and hollow, struck: a handful of tones that don't agree with each other, each dying at its own speed. */
  private struck(base: number, ratios: number[], long: number, gain: number, at = this.ac!.currentTime) {
    ratios.forEach((r, i) => {
      const o = this.ac!.createOscillator(),
        d = long / (1 + i * 0.55);
      o.frequency.value = base * r * rand(0.996, 1.004);
      o.connect(
        this.shape(
          [
            [0.0015, (gain * 0.34) / (1 + i * 0.6)],
            [d, 0.0001],
          ],
          at,
        ),
      );
      o.start(at);
      o.stop(at + d + 0.02);
    });
    this.burst(
      "highpass",
      3200,
      0.7,
      [
        [0.001, gain * 0.14],
        [0.018, 0.0001],
      ],
      at,
    );
  }

  play = (name: string, gain = 1, pitch = 1) => {
    if (!this.on || !this.ac || this.ac.state !== "running") return;
    const t = this.ac.currentTime,
      STEEL = [1, 2.31, 4.17, 6.2, 8.9],
      WOOD = [1, 2.4, 3.9];
    switch (name) {
      case "ting":
        return this.struck(1180 * pitch, STEEL, 1.5, gain, t);
      case "clink":
        this.struck(1320 * pitch, STEEL, 0.55, gain, t);
        return this.struck(1010 * pitch, STEEL, 0.3, gain * 0.6, t + 0.055);
      case "clack":
        this.struck(980 * pitch, STEEL, 0.2, gain, t);
        return this.burst(
          "lowpass",
          700,
          0.6,
          [
            [0.002, gain * 0.4],
            [0.07, 0.0001],
          ],
          t,
        );
      case "clang":
        this.struck(640 * pitch, [1, 1.52, 2.73, 4.4, 6.8], 1.1, gain, t);
        return this.struck(655 * pitch, STEEL, 0.4, gain * 0.35, t + 0.13);
      case "snap":
        this.burst(
          "highpass",
          2400,
          0.8,
          [
            [0.001, gain * 0.55],
            [0.022, 0.0001],
          ],
          t,
        );
        return this.struck(2300 * pitch, [1, 1.63, 2.8], 0.12, gain * 0.7, t + 0.004);
      case "scrape":
        return this.burst(
          "bandpass",
          2600,
          3,
          [
            [0.05, gain * 0.35],
            [0.24, gain * 0.2],
            [0.32, 0.0001],
          ],
          t,
          4200,
        );
      case "knob":
        this.burst(
          "bandpass",
          1500,
          1.5,
          [
            [0.001, gain * 0.7],
            [0.028, 0.0001],
          ],
          t,
        );
        return this.burst(
          "bandpass",
          900,
          1.5,
          [
            [0.001, gain * 0.6],
            [0.04, 0.0001],
          ],
          t + 0.085,
        );
      case "light":
        for (let i = 0; i < 4; i++)
          this.burst(
            "highpass",
            4200,
            1,
            [
              [0.0008, gain * 0.4],
              [0.011, 0.0001],
            ],
            t + 0.1 + i * 0.075,
          );
        return this.burst(
          "lowpass",
          240,
          0.8,
          [
            [0.05, gain * 1.1],
            [0.42, gain * 0.2],
            [0.6, 0.0001],
          ],
          t + 0.36,
          900,
        );
      case "hiss":
        return this.burst(
          "bandpass",
          5200,
          1.2,
          [
            [0.03, gain * 0.4],
            [0.09 + Math.random() * 0.08, 0.0001],
          ],
          t,
        );
      case "whistle": {
        // steam through a narrow gap, with the weight rattling in it
        const long = gain > 0.7 ? 2.5 : 1.1,
          body: [number, number][] = [
            [0.05, gain * 0.34],
            [0.3, gain * 0.5],
            [long - 0.35, gain * 0.46],
            [long + 0.35, 0.0001],
          ],
          shake = this.ac.createGain(),
          lfo = this.ac.createOscillator(),
          depth = this.ac.createGain(),
          env = this.shape(body, t);
        shake.gain.value = 0.68;
        lfo.frequency.value = 27;
        depth.gain.value = 0.3;
        lfo.connect(depth).connect(shake.gain);
        shake.connect(env);
        lfo.start(t);
        lfo.stop(t + long + 0.5);
        for (const [f, q, g] of [
          [2850, 9, 2.1],
          [3420, 14, 1.3],
          [1150, 1.4, 0.4],
          [6200, 0.7, 0.42],
        ]) {
          const n = this.hissing("bandpass", f * pitch, q, t, long + 0.5),
            k = this.ac.createGain();
          k.gain.value = g;
          n.frequency.setValueAtTime(f * 0.8 * pitch, t);
          n.frequency.exponentialRampToValueAtTime(f * pitch, t + 0.22);
          n.frequency.setTargetAtTime(f * 0.86 * pitch, t + long - 0.2, 0.18);
          n.connect(k).connect(shake);
        }
        return;
      }
      case "throw":
        return this.burst(
          "bandpass",
          500,
          0.9,
          [
            [0.09, gain * 0.55],
            [0.24, 0.0001],
          ],
          t,
          1900,
        );
      case "tok":
        this.struck(520 * pitch, WOOD, 0.09, gain, t);
        return this.burst(
          "lowpass",
          900,
          0.7,
          [
            [0.001, gain * 0.5],
            [0.05, 0.0001],
          ],
          t,
        );
      case "glass":
        for (let i = 0; i < 3; i++)
          this.struck(rand(2600, 3500) * pitch, [1, 2.7, 5.1], 0.16, gain * (0.7 - i * 0.18), t + i * rand(0.05, 0.09));
        return;
      case "match":
        this.burst(
          "bandpass",
          3600,
          0.8,
          [
            [0.02, gain * 0.42],
            [0.16, gain * 0.3],
            [0.24, 0.0001],
          ],
          t,
          5200,
        );
        return this.burst(
          "lowpass",
          500,
          0.6,
          [
            [0.07, gain * 0.8],
            [0.4, 0.0001],
          ],
          t + 0.17,
        );
      case "blow":
        return this.burst(
          "lowpass",
          900,
          0.5,
          [
            [0.1, gain * 0.7],
            [0.36, 0.0001],
          ],
          t,
          260,
        );
      case "click":
        this.burst(
          "bandpass",
          2100 * pitch,
          2,
          [
            [0.001, gain * 0.8],
            [0.016, 0.0001],
          ],
          t,
        );
        return this.struck(720 * pitch, WOOD, 0.05, gain * 0.6, t + 0.012);
      case "knock":
        return this.struck(210, [1, 1.7, 2.9], 0.16, gain * 1.6, t);
      case "switch":
        this.burst(
          "bandpass",
          1700 * pitch,
          1.6,
          [
            [0.001, gain],
            [0.02, 0.0001],
          ],
          t,
        );
        this.struck(430 * pitch, WOOD, 0.08, gain * 1.2, t + 0.016);
        return this.struck(2900 * pitch, [1, 1.48], 0.14, gain * 0.22, t + 0.018);
      case "creak":
        for (let i = 0; i < 5; i++)
          this.struck(rand(2700, 4600), [1, 1.6, 2.7], 0.07, gain * rand(0.15, 0.4), t + i * 0.09 + rand(0, 0.05));
        return;
    }
  };

  /** The things that sound for as long as they run: gas, a spinning top, a radio. Called for every picture. */
  steady(gas: number, spin: number, station: number, signal: number, off: number) {
    if (!this.on || !this.ac) return;
    const t = this.ac.currentTime;
    this.gas.gain.setTargetAtTime(gas * 0.028, t, 0.08);
    this.spin.gain.gain.setTargetAtTime(spin > 6 ? 0.05 + 0.08 * Math.min(1, spin / 110) : 0, t, 0.08);
    this.spin.tone.frequency.setTargetAtTime(24 + spin * 0.75, t, 0.05);
    this.spin.air.frequency.setTargetAtTime(180 + spin * 5, t, 0.05);
    this.radio.set(station, signal, off);
  }
}

/** The scales, as steps above the tonic, and how each station plays them. All of it is made up on the spot. */
const SHOWS: { tonic: number; scale: number[]; voice: "pluck" | "reed" | "flute" | "band"; beat: number; low?: boolean }[] = [
  { tonic: 185, scale: [0, 2, 4, 5, 7, 9, 10], voice: "reed", beat: 0.62 }, // Lucknow: Khamaj, on a harmonium
  { tonic: 147, scale: [0, 2, 4, 7, 9], voice: "pluck", beat: 0.34, low: true }, // Madras: Mohanam, on a veena
  { tonic: 208, scale: [0, 2, 3, 5, 7, 9, 10], voice: "reed", beat: 0.5 }, // Bombay: Kafi
  { tonic: 220, scale: [0, 2, 4, 5, 7, 9, 11], voice: "band", beat: 0.36 }, // Ceylon: something from a film nobody made
  { tonic: 196, scale: [0, 2, 4, 5, 7, 10], voice: "flute", beat: 0.7 }, // Calcutta: Desh, on a flute
  { tonic: 139, scale: [0, 2, 4, 6, 7, 9, 11], voice: "pluck", beat: 0.42 }, // Delhi: Yaman, on a sitar
  { tonic: 165, scale: [0, 2, 4, 7, 11], voice: "flute", beat: 0.56 }, // Tiruchi: Hamsadhwani
];

class Tuner {
  private bus: GainNode;
  private hiss: GainNode;
  private squeal: OscillatorNode;
  private wail: GainNode;
  private crackle: GainNode;
  private string: AudioBuffer;
  private playing = -1;
  private clock = 0;
  private step = 0;
  private note = 4;
  private heading = 1;
  private timer = 0;
  private drone: { stop(): void } | null = null;

  constructor(
    private ac: AudioContext,
    out: AudioNode,
    noise: AudioBuffer,
  ) {
    // a small loudspeaker in a wooden box
    const box = ac.createBiquadFilter(),
      top = ac.createBiquadFilter(),
      body = ac.createBiquadFilter(),
      drive = ac.createWaveShaper(),
      all = ac.createGain();
    box.type = "highpass";
    box.frequency.value = 240;
    top.type = "lowpass";
    top.frequency.value = 3300;
    body.type = "peaking";
    body.frequency.value = 780;
    body.gain.value = 5;
    body.Q.value = 0.9;
    drive.curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh((i / 127.5 - 1) * 1.9));
    all.gain.value = 0.46;
    box.connect(drive).connect(top).connect(body).connect(all).connect(out);
    this.bus = ac.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(box);
    const s = ac.createBufferSource(),
      f = ac.createBiquadFilter();
    s.buffer = noise;
    s.loop = true;
    f.type = "bandpass";
    f.frequency.value = 1500;
    f.Q.value = 0.4;
    this.hiss = ac.createGain();
    this.hiss.gain.value = 0;
    s.connect(f).connect(this.hiss).connect(box);
    s.start();
    this.squeal = ac.createOscillator();
    this.wail = ac.createGain();
    this.wail.gain.value = 0;
    this.squeal.connect(this.wail).connect(box);
    this.squeal.start();
    this.crackle = ac.createGain();
    this.crackle.gain.value = 0;
    this.crackle.connect(box);
    // one plucked string, worked out once and played at every pitch
    const rate = ac.sampleRate,
      n = Math.floor(rate * 3),
      buf = ac.createBuffer(1, n, rate),
      d = buf.getChannelData(0),
      period = Math.round(rate / 196),
      line = Float32Array.from({ length: period }, () => Math.random() * 2 - 1);
    let last = 0;
    for (let i = 0, k = 0; i < n; i++, k = (k + 1) % period) {
      const v = line[k];
      line[k] = (v + last) * 0.4985;
      last = v;
      d[i] = Math.tanh(v * 1.6) * Math.min(1, (n - i) / 9000);
    }
    this.string = buf;
  }

  set(station: number, signal: number, off: number) {
    const t = this.ac.currentTime,
      on = station >= 0;
    this.bus.gain.setTargetAtTime(on ? signal * 0.62 : 0, t, 0.05);
    this.hiss.gain.setTargetAtTime(on ? 0.012 + 0.13 * (1 - signal) : 0, t, 0.05);
    // two waves close together beat against each other: the whine you hear just before a station
    const near = on ? Math.exp(-((off / 0.05) ** 2)) * (1 - signal) : 0;
    this.squeal.frequency.setTargetAtTime(120 + Math.min(1, Math.abs(off) / 0.05) * 2900, t, 0.02);
    this.wail.gain.setTargetAtTime(near * 0.035, t, 0.03);
    if (on && signal < 0.9 && Math.random() < 0.06 * (1.1 - signal)) this.pop(t);
    const want = on && signal > 0.04 ? station : -1;
    if (want === this.playing) return;
    this.playing = want;
    clearInterval(this.timer);
    this.drone?.stop();
    this.drone = null;
    if (want < 0) return;
    this.clock = t + 0.08;
    this.step = Math.floor(Math.random() * 16);
    this.note = 4;
    if (SHOWS[want].voice !== "band") this.drone = this.tanpura(SHOWS[want].tonic / 2);
    this.timer = window.setInterval(() => {
      while (this.clock < this.ac.currentTime + 0.4) this.clock += this.phrase(SHOWS[want], this.clock);
    }, 120);
  }

  private pop(t: number) {
    const o = this.ac.createOscillator(),
      g = this.ac.createGain();
    o.type = "square";
    o.frequency.value = rand(60, 400);
    g.gain.setValueAtTime(rand(0.05, 0.24), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + rand(0.004, 0.02));
    o.connect(g).connect(this.crackle);
    this.crackle.gain.value = 1;
    o.start(t);
    o.stop(t + 0.03);
  }
  private hz(show: (typeof SHOWS)[number], n: number) {
    const k = show.scale.length,
      o = Math.floor(n / k);
    return show.tonic * 2 ** (o + show.scale[((n % k) + k) % k] / 12);
  }

  /** Wander up and down the scale, resting on the tonic and the fifth more often than not. Returns how long that took. */
  private phrase(show: (typeof SHOWS)[number], t: number) {
    const i = this.step++,
      k = show.scale.length,
      high = show.low ? k : k + 3,
      home = i % 16 === 15;
    if (this.note > high) this.heading = -1;
    else if (this.note < 1) this.heading = 1;
    else if (Math.random() < 0.24) this.heading *= -1;
    this.note += this.heading * (Math.random() < 0.8 ? 1 : 2);
    if (home) this.note = Math.round(this.note / k) * k;
    const f = this.hz(show, this.note),
      from = this.hz(show, this.note - this.heading),
      rest = Math.random() < 0.14 && !home;
    let long = show.beat * (home ? 3 : Math.random() < 0.22 ? 2 : Math.random() < 0.3 ? 0.5 : 1);
    if (show.voice === "band") {
      // three beats: one low, two light, and a tune on top
      const b = i % 3,
        bar = Math.floor(i / 3) % 4,
        root = [0, 3, 4, 0][bar];
      this.pluck(this.hz(show, root + (b ? 2 : 0)) / (b ? 1 : 2), t, b ? 0.14 : 0.36, 0.7);
      if (b) this.reed(this.hz(show, root + 4), t, show.beat * 0.4, 0.05);
      if (b !== 1 || Math.random() < 0.5) this.reed(f * 2, t, show.beat * (b === 2 ? 0.8 : 1.6), 0.15, from * 2);
      return show.beat;
    }
    if (rest) return long;
    if (show.voice === "pluck") {
      this.pluck(f, t, 0.36, long * 2.4, Math.random() < 0.4 ? from : f);
      if (Math.random() < 0.3) this.pluck(show.tonic * 2, t + long * 0.5, 0.12, 0.8);
    } else if (show.voice === "reed") this.reed(f, t, long * 1.02, 0.25, from);
    else {
      long *= 1.1;
      this.flute(f * 2, t, long, 0.17, from * 2);
    }
    return long;
  }
  private pluck(f: number, t: number, gain: number, long: number, from = f) {
    const s = this.ac.createBufferSource(),
      g = this.ac.createGain();
    s.buffer = this.string;
    s.playbackRate.setValueAtTime(from / 196, t);
    s.playbackRate.exponentialRampToValueAtTime(f / 196, t + 0.09);
    g.gain.setValueAtTime(gain, t);
    g.gain.setTargetAtTime(0, t + long * 0.6, long * 0.3);
    s.connect(g).connect(this.bus);
    s.start(t);
    s.stop(t + long * 1.8);
  }
  private voice(
    types: [OscillatorType, number, number][],
    f: number,
    t: number,
    long: number,
    gain: number,
    from: number,
    cut: number,
    rise: number,
  ) {
    const g = this.ac.createGain(),
      lp = this.ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + rise);
    g.gain.setValueAtTime(gain, t + long * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + long + 0.06);
    lp.connect(g).connect(this.bus);
    const wob = this.ac.createOscillator(),
      depth = this.ac.createGain();
    wob.frequency.value = 5.4;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(f * 0.007, t + 0.3);
    wob.connect(depth);
    wob.start(t);
    wob.stop(t + long + 0.1);
    for (const [type, ratio, level] of types) {
      const o = this.ac.createOscillator(),
        k = this.ac.createGain();
      o.type = type;
      k.gain.value = level;
      o.frequency.setValueAtTime(from * ratio, t);
      o.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.07);
      depth.connect(o.frequency);
      o.connect(k).connect(lp);
      o.start(t);
      o.stop(t + long + 0.1);
    }
  }
  private reed(f: number, t: number, long: number, gain: number, from = f) {
    this.voice(
      [
        ["sawtooth", 1, 0.5],
        ["sawtooth", 1.004, 0.4],
        ["square", 0.5, 0.16],
      ],
      f,
      t,
      long,
      gain,
      from,
      2100,
      0.045,
    );
  }
  private flute(f: number, t: number, long: number, gain: number, from = f) {
    this.voice(
      [
        ["sine", 1, 0.8],
        ["triangle", 1, 0.25],
        ["sine", 2, 0.12],
      ],
      f,
      t,
      long,
      gain,
      from,
      3000,
      0.07,
    );
  }
  /** Four strings under everything: fifth, tonic, tonic, and the tonic below. */
  private tanpura(f: number) {
    let live = true,
      t = this.ac.currentTime + 0.1,
      i = 0;
    const id = window.setInterval(() => {
      while (live && t < this.ac.currentTime + 0.5) {
        this.pluck(f * [1.5, 2, 2, 1][i++ % 4], t, 0.15, 2.6);
        t += 0.74;
      }
    }, 150);
    return {
      stop: () => {
        live = false;
        clearInterval(id);
      },
    };
  }
}

/** How far the needle is from the nearest station. */
export const offStation = (tune: number) => STATIONS.reduce((a, s) => (Math.abs(tune - s.at) < Math.abs(a) ? tune - s.at : a), 1);
