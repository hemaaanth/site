// 13×7 dot-matrix audio renderer (26×14 px) with OKLCH 4-stop ramps, 4×4 Bayer dithering,
// adaptive dBFS voice fitting, rounded capsule mask, and Bayer-staggered state morphing.

export type MatrixPhase = "idle" | "hover" | "loading" | "speaking" | "error";

export type Bands = readonly [number, number, number, number];
export type Rgb = readonly [number, number, number];

export interface MatrixCell {
  size: number;
  rgb: Rgb;
  alpha: number;
}

interface Ramp {
  low: Rgb;
  mid: Rgb;
  high: Rgb;
  core: Rgb;
}

interface ThemeRamps {
  ember: Ramp;
  ash: Ramp;
  error: Ramp;
}

export const MATRIX_COLS = 13;
export const MATRIX_ROWS = 7;
export const MATRIX_PITCH = 1.85;
export const MATRIX_PAD = 0.5;
export const MATRIX_CSS_WIDTH = Math.ceil(MATRIX_COLS * MATRIX_PITCH + MATRIX_PAD * 2); // 26px
export const MATRIX_CSS_HEIGHT = Math.ceil(MATRIX_ROWS * MATRIX_PITCH + MATRIX_PAD * 2); // 14px

// Directional morph timings: snappy attack into Speaking so the opening syllable
// ("He-" at 80 ms) lands in full Ember Matrix, warm settle back out.
export const MORPH_TO_SPEAKING_MS = 95;
export const MORPH_FROM_SPEAKING_MS = 200;
export const MORPH_DEFAULT_MS = 150;

const TAU = Math.PI * 2;
// Site forest green accent tokens (styles/highcharts.css & styles/globals.css).
const ACCENT_LIGHT_RGB: Rgb = [0x2f, 0x6b, 0x45]; // #2f6b45
const ACCENT_DARK_RGB: Rgb = [0x74, 0xb9, 0x8a]; // #74b98a
const ASH_RGB: Rgb = [116, 119, 122];
const ERROR_RGB: Rgb = [255, 69, 58];
const EMPTY_CELL: MatrixCell = { size: 0, rgb: [0, 0, 0], alpha: 0 };
const SILENCE: Bands = [0, 0, 0, 0];

const BAYER: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// Centered 13×7 Speaker + Sound Arcs bitmap (1-column gap between cone and arcs):
// '1' = speaker cone, '2' = inner arc, '3' = outer arc.
const SPEAKER_GLYPH: readonly string[] = [
  ".....1...3...",
  "....11.2..3..",
  "..1111..2..3.",
  "..1111..2..3.",
  "..1111..2..3.",
  "....11.2..3..",
  ".....1...3...",
];

// Full 7-row centered Error X matching the speaker icon's optical height.
const ERROR_GLYPH: readonly string[] = [
  "...1.....1...",
  "....1...1....",
  ".....1.1.....",
  "......1......",
  ".....1.1.....",
  "....1...1....",
  "...1.....1...",
];

// 60 fps 4-band envelope (<400, 400–1200, 1200–3000, >3000 Hz) extracted from
// public/audio/hemanth-soni.mp3 for the <audio> fallback and reduced-motion state.
export const VOICE_ENVELOPE: readonly Bands[] = [
  [0.0, 0.0, 0.0, 0.0],
  [0.0, 0.41, 0.84, 0.64],
  [0.29, 0.75, 0.93, 0.86],
  [0.35, 0.88, 1.0, 0.91],
  [0.6, 0.9, 1.0, 0.96],
  [1.0, 1.0, 1.0, 0.98],
  [1.0, 1.0, 1.0, 0.7],
  [1.0, 1.0, 0.95, 0.59],
  [1.0, 1.0, 0.96, 0.6],
  [1.0, 1.0, 0.62, 0.21],
  [1.0, 0.92, 0.42, 0.0],
  [1.0, 0.68, 0.32, 0.0],
  [1.0, 0.72, 0.3, 0.0],
  [1.0, 1.0, 0.47, 0.07],
  [1.0, 1.0, 0.64, 0.26],
  [0.97, 1.0, 0.71, 0.36],
  [0.98, 1.0, 0.74, 0.46],
  [0.96, 1.0, 0.65, 0.36],
  [0.85, 0.77, 0.29, 0.05],
  [0.86, 0.58, 0.12, 0.0],
  [0.83, 0.5, 0.0, 0.0],
  [0.6, 0.13, 0.0, 0.0],
  [0.36, 0.0, 0.01, 0.05],
  [0.25, 0.28, 0.18, 0.42],
  [0.13, 0.0, 0.14, 0.5],
  [0.0, 0.0, 0.12, 0.81],
  [0.04, 0.0, 0.19, 0.96],
  [0.0, 0.0, 0.16, 0.9],
  [0.0, 0.0, 0.14, 0.9],
  [0.0, 0.0, 0.16, 0.91],
  [0.0, 0.0, 0.15, 0.91],
  [0.0, 0.19, 0.38, 0.73],
  [0.29, 0.38, 0.18, 0.26],
  [0.91, 1.0, 0.61, 0.3],
  [0.79, 1.0, 0.42, 0.23],
  [0.8, 0.95, 0.38, 0.17],
  [0.81, 0.87, 0.34, 0.12],
  [0.84, 0.85, 0.39, 0.11],
  [0.85, 0.82, 0.38, 0.08],
  [0.76, 0.67, 0.42, 0.0],
  [0.64, 0.31, 0.0, 0.0],
  [0.56, 0.26, 0.0, 0.0],
  [0.61, 0.66, 0.37, 0.15],
  [0.7, 0.67, 0.54, 0.24],
  [0.48, 0.26, 0.38, 0.03],
  [0.57, 0.33, 0.2, 0.0],
  [0.68, 0.72, 0.72, 0.3],
  [0.5, 0.58, 0.48, 0.0],
  [0.35, 0.25, 0.0, 0.0],
  [0.54, 0.44, 0.28, 0.0],
  [0.48, 0.0, 0.0, 0.0],
  [0.26, 0.0, 0.0, 0.0],
  [0.0, 0.0, 0.0, 0.0],
  [0.0, 0.0, 0.0, 0.0],
  [0.0, 0.0, 0.0, 0.0],
  [0.0, 0.0, 0.0, 0.0],
];

function unit(v: number): number {
  return Number.isNaN(v) ? 0 : Math.min(1, Math.max(0, v));
}

export function smoothstep(v: number): number {
  const x = unit(v);
  return x * x * (3 - 2 * x);
}

function mix(a: number, b: number, u: number): number {
  return (1 - u) * a + u * b;
}

function triangle(distance: number, width: number): number {
  return unit(1 - Math.abs(distance) / width);
}

function rem(value: number, base: number): number {
  return ((value % base) + base) % base;
}

function loopDistance(left: number, right: number): number {
  return rem(left - right + 0.5, 1) - 0.5;
}

function centeredRatio(index: number, count: number): number {
  return (2 * index + 1 - count) / Math.max(count - 1, 1);
}

function bayerThreshold(col: number, row: number): number {
  return (BAYER[row % 4][col % 4] + 0.5) / 16;
}

function srgbToLinear(channel: number): number {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgbToOklch(rgb: Rgb): [number, number, number] {
  const r = srgbToLinear(rgb[0]);
  const g = srgbToLinear(rgb[1]);
  const b = srgbToLinear(rgb[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), Math.atan2(bb, a)];
}

function oklchToRgb(L: number, C: number, H: number): Rgb {
  const sinH = Math.sin(H);
  const cosH = Math.cos(H);
  const convert = (chroma: number): [number, number, number] => {
    const a = chroma * cosH;
    const b = chroma * sinH;
    const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
    const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
    const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  };
  const inGamut = (c: [number, number, number]) => c.every((v) => v >= -1e-7 && v <= 1 + 1e-7);
  let linear = convert(C);
  if (!inGamut(linear)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) * 0.5;
      if (inGamut(convert(mid))) lo = mid;
      else hi = mid;
    }
    linear = convert(lo);
  }
  const encode = (v: number) => {
    const x = Math.min(1, Math.max(0, v));
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
  };
  return [encode(linear[0]), encode(linear[1]), encode(linear[2])];
}

function buildRamp(base: Rgb, light: boolean): Ramp {
  const [L, C, H] = rgbToOklch(base);
  const warm = smoothstep(1 - Math.abs((H * 180) / Math.PI - 36.174) / 48);
  if (light) {
    return {
      low: oklchToRgb(0.72, C * 0.42, H),
      mid: oklchToRgb(0.56, C * 0.9, H),
      high: oklchToRgb(0.43, C * 0.78, H - 0.06 * warm),
      core: oklchToRgb(0.31, C * 0.57, H - 0.11 * warm),
    };
  }
  return {
    low: oklchToRgb(0.39, C * 0.56, H - 0.05 * warm),
    mid: oklchToRgb(Math.min(0.7, Math.max(0.59, L)), C, H),
    high: oklchToRgb(0.794, C * 0.67, H + 0.383 * warm),
    core: oklchToRgb(0.951, C * 0.166, H + 0.569 * warm),
  };
}

function buildThemeRamps(light: boolean): ThemeRamps {
  const ember = buildRamp(light ? ACCENT_LIGHT_RGB : ACCENT_DARK_RGB, light);
  const ash = buildRamp(ASH_RGB, light);
  const error = buildRamp(ERROR_RGB, light);
  if (!light) {
    // Calm readable Dark Ash leaving generous luminance headroom for Hover & Speaking.
    ash.mid = [92, 96, 100];
    ash.high = [138, 142, 146];
    const [, ashC, ashH] = rgbToOklch(ash.high);
    ash.core = oklchToRgb(0.76, ashC, ashH);
    // Keep Dark Error saturated crimson-red (not washed salmon).
    const [, errC, errH] = rgbToOklch(error.mid);
    error.high = oklchToRgb(0.68, errC, errH);
    error.core = oklchToRgb(0.77, errC * 0.85, errH);
  }
  return { ember, ash, error };
}

const RAMPS: { light: ThemeRamps; dark: ThemeRamps } = {
  light: buildThemeRamps(true),
  dark: buildThemeRamps(false),
};

// Adaptive dBFS voice level fitter (36 dB window, 5 dB headroom).
const VOICE_FLOOR = -50;
const VOICE_GATE = 8;
const VOICE_NOISE_START = -54;
const VOICE_NOISE_MIN = -60;
const VOICE_NOISE_MAX = -30;
const VOICE_WINDOW = 36;
const VOICE_HEADROOM = 5;

export class VoiceLevel {
  private reference: number | null = null;
  private noise = VOICE_NOISE_START;
  private hi = VOICE_NOISE_START;
  private lo = VOICE_NOISE_START;

  reset(): void {
    this.reference = null;
    this.noise = VOICE_NOISE_START;
    this.hi = VOICE_NOISE_START;
    this.lo = VOICE_NOISE_START;
  }

  push(dtSeconds: number, allDb: number, bandDb: Bands): Bands {
    if (!Number.isFinite(allDb)) return SILENCE;
    const gate = (n: number) => Math.max(VOICE_FLOOR, n + VOICE_GATE);
    if (Number.isFinite(dtSeconds) && dtSeconds > 0) {
      const ease = (tau: number) => 1 - Math.exp(-dtSeconds / tau);
      const env = Math.max(VOICE_NOISE_MIN, Math.min(0, allDb));
      this.hi += (env - this.hi) * ease(env > this.hi ? 0.05 : 2.0);
      this.lo += (env - this.lo) * ease(env < this.lo ? 0.05 : 2.0);
      if (allDb < this.noise) {
        this.noise += (allDb - this.noise) * ease(0.4);
      } else if (allDb <= VOICE_NOISE_MAX && this.hi - this.lo < 1.5) {
        this.noise += (allDb - this.noise) * ease(1.0);
      }
      this.noise = Math.max(VOICE_NOISE_MIN, Math.min(VOICE_NOISE_MAX, this.noise));
      if (allDb >= gate(this.noise)) {
        const ref =
          this.reference === null
            ? allDb
            : this.reference + (allDb - this.reference) * ease(allDb > this.reference ? 0.2 : allDb < this.reference - 14 ? 0.6 : 2.0);
        this.reference = Math.max(-40, Math.min(0, ref));
      }
    }
    if (this.reference === null) return SILENCE;
    const open = smoothstep((allDb - gate(this.noise)) / 4);
    const bottom = this.reference + VOICE_HEADROOM - VOICE_WINDOW;
    const level = (db: number) => (Number.isFinite(db) ? unit((db - bottom) / VOICE_WINDOW) * open : 0);
    return [level(bandDb[0]), level(bandDb[1]), level(bandDb[2]), level(bandDb[3])];
  }
}

function morphDurationMs(from: MatrixPhase, to: MatrixPhase): number {
  if (to === "speaking") return MORPH_TO_SPEAKING_MS;
  if (from === "speaking") return MORPH_FROM_SPEAKING_MS;
  return MORPH_DEFAULT_MS;
}

// Tracks current + previous state with directional durations and in-place reversal.
export class MatrixMotion {
  current: MatrixPhase = "idle";
  previous: MatrixPhase | null = null;
  since = 0;
  previousSince = 0;
  changedAt = 0;
  durationMs = MORPH_DEFAULT_MS;

  constructor(now = 0) {
    this.since = now;
    this.changedAt = now - MORPH_DEFAULT_MS;
  }

  set(next: MatrixPhase, now: number): boolean {
    if (this.current === next) return false;
    const elapsed = Math.min(this.durationMs, Math.max(0, now - this.changedAt));
    const nextDur = morphDurationMs(this.current, next);
    if (this.previous === next && elapsed < this.durationMs) {
      const ratio = elapsed / Math.max(1, this.durationMs);
      const prevPhase = this.current;
      const prevSince = this.since;
      this.current = next;
      this.since = this.previousSince;
      this.previous = prevPhase;
      this.previousSince = prevSince;
      this.durationMs = nextDur;
      this.changedAt = now - (1 - ratio) * nextDur;
    } else {
      this.previous = this.current;
      this.previousSince = this.since;
      this.current = next;
      this.since = now;
      this.durationMs = nextDur;
      this.changedAt = now;
    }
    return true;
  }

  morphProgress(now: number, reducedMotion: boolean): number {
    if (reducedMotion || !this.previous) return 1;
    return smoothstep(Math.min(1, Math.max(0, (now - this.changedAt) / Math.max(1, this.durationMs))));
  }

  isSettled(now: number, reducedMotion: boolean): boolean {
    return this.morphProgress(now, reducedMotion) >= 1;
  }
}

interface FrameContext {
  phase: MatrixPhase;
  dark: boolean;
  ramp: Ramp;
  bands: Bands;
  peaks: readonly [number, number, number, number];
  time: number;
  tide: number;
  ripple: number;
  errPulse: number;
}

function buildFrameContext(
  phase: MatrixPhase,
  seconds: number,
  age: number,
  bands: Bands,
  dark: boolean
): FrameContext {
  const theme = dark ? RAMPS.dark : RAMPS.light;
  const ramp = phase === "idle" ? theme.ash : phase === "error" ? theme.error : theme.ember;
  const cycle = (period: number) => (seconds % period) / period;
  const errCycle = age % 1.5;
  return {
    phase,
    dark,
    ramp,
    bands: [unit(bands[0]), unit(bands[1]), unit(bands[2]), unit(bands[3])],
    peaks: [
      0.18 + 0.03 * Math.sin(TAU * cycle(5.2)),
      0.39 + 0.03 * Math.sin(TAU * cycle(4.4) + 1.7),
      0.62 + 0.03 * Math.sin(TAU * cycle(3.8) + 3.4),
      0.83 + 0.03 * Math.sin(TAU * cycle(3.2) + 5.1),
    ],
    time: seconds,
    tide: 0.5 - 0.5 * Math.cos(TAU * cycle(2.5)),
    ripple: cycle(1.5),
    // Double-beat error pulse (0.74..0.98) so the 13-dot X stays crisp at 1×.
    errPulse: Math.max(triangle(errCycle - 0.12, 0.12), triangle(errCycle - 0.39, 0.12)) * 0.24 + 0.74,
  };
}

// Lifted visibility curve (intensity^0.72) preserves crisp dot area & opacity at 1× (1.85 px pitch)
// while keeping the 4-stop OKLCH ramp thresholds intact.
function cellFromPower(ramp: Ramp, power: number, fade: number): MatrixCell {
  if (power <= 0 || fade <= 0) return EMPTY_CELL;
  const intensity = unit(power);
  const rgb =
    intensity < 0.27 ? ramp.low : intensity < 0.6 ? ramp.mid : intensity < 0.86 ? ramp.high : ramp.core;
  const vis = Math.pow(intensity, 0.72);
  return {
    size: 0.42 + 0.5 * vis,
    rgb,
    alpha: (0.28 + 0.72 * vis) * unit(fade),
  };
}

function glyphValue(glyph: readonly string[], col: number, row: number): number {
  const ch = glyph[row]?.[col] ?? ".";
  return ch === "1" ? 1 : ch === "2" ? 2 : ch === "3" ? 3 : 0;
}

// True rounded-capsule SDF in grid coordinates: center (6, 3), half-length 3.0.
// Drops extreme corners cleanly to 0 so Speaking and Loading always read as a pill, never a brick.
function capsuleSdfMask(col: number, row: number): number {
  const dx = Math.max(0, Math.abs(col - 6) - 3.0);
  const dy = Math.abs(row - 3);
  const dist = Math.hypot(dx, dy);
  return 1 - smoothstep((dist - 2.65) / 0.85);
}

// Unified 13×7 cell sampler across every state.
function sampleCell(frame: FrameContext, col: number, row: number): MatrixCell {
  const cx = centeredRatio(col, MATRIX_COLS);
  const cy = centeredRatio(row, MATRIX_ROWS);
  const radY = Math.abs(cy);
  const pos = (col + 0.5) / MATRIX_COLS;
  const capsule = capsuleSdfMask(col, row);
  const pillFade = Math.min(1, capsule * 1.15);

  let power = 0;
  let fade = 1;

  if (frame.phase === "idle") {
    const g = glyphValue(SPEAKER_GLYPH, col, row);
    if (frame.dark) {
      if (g === 1) power = 0.74;
      else if (g === 2) power = 0.58;
      else if (g === 3) power = 0.45;
      else {
        power = 0.08 * capsule;
        fade = 0.28 * capsule;
      }
    } else {
      if (g === 1) power = 0.72;
      else if (g === 2) power = 0.54;
      else if (g === 3) power = 0.42;
      else {
        power = 0.07 * capsule;
        fade = 0.24 * capsule;
      }
    }
  } else if (frame.phase === "hover") {
    // Unmistakably warmer, brighter, and larger-dotted than Idle in both Dark and Light.
    const g = glyphValue(SPEAKER_GLYPH, col, row);
    const waveA = 0.58 + 0.26 * triangle(loopDistance(frame.ripple, 0.22), 0.34);
    const waveB = 0.48 + 0.28 * triangle(loopDistance(frame.ripple, 0.52), 0.34);
    if (g === 1) power = 0.72 + 0.12 * frame.tide;
    else if (g === 2) power = waveA;
    else if (g === 3) power = waveB;
    else {
      power = (0.08 + 0.04 * frame.tide) * capsule;
      fade = 0.26 * capsule;
    }
  } else if (frame.phase === "loading") {
    // Single diagonal Ember sweep inside the rounded pill silhouette (never resembles Pause ||).
    const sweep = (frame.time % 1.1) / 1.1;
    const wave = triangle(loopDistance(pos + cy * 0.22, sweep), 0.34);
    const bed = 0.26 * (1 - radY * 0.25);
    power = bed + 0.62 * wave * (1 - radY * 0.28);
    fade = pillFade;
  } else if (frame.phase === "speaking") {
    if (capsule <= 0.005) return EMPTY_CELL;
    const [bass, body, high, air] = frame.bands;
    // Respect sibilants ('th/S') and lift mid-to-quiet syllables so the pill stays vibrant across 0.935s.
    const voice = Math.max(bass, body, high * 0.85, air * 0.85);
    const voiced = Math.pow(voice, 0.68);

    // Four overlapping spectral plumes + symmetric high/air flanks for continuous full-pill presence.
    let plume = 0;
    for (let b = 0; b < 4; b++) {
      const dx = (pos - frame.peaks[b]) / 0.17;
      plume = Math.max(plume, frame.bands[b] * Math.exp(-dx * dx));
    }
    const driftWave = 0.5 + 0.5 * Math.sin(pos * 8.5 - frame.time * 8.5 + cy * 1.2);
    const airFlanks = (high * 0.38 + air * 0.58) * (0.45 + 0.55 * Math.abs(cx)) * (0.65 + 0.35 * driftWave);
    const colEnergy = unit(0.16 * voiced + 0.82 * plume + 0.14 * airFlanks + 0.08 * voiced * driftWave);

    // Center-out vertical bloom keeping outer rows warm mid/high Ember and center spine fiery.
    const spread = 0.42 + 0.5 * colEnergy;
    const vertical = Math.exp(-Math.pow(radY / spread, 2.0));
    const sparkle = 0.15 * (high * 0.4 + air * 0.6) * smoothstep((radY - 0.2) / 0.8) * (0.5 + 0.5 * driftWave);
    const rawLevel = unit((colEnergy * vertical + sparkle) * (0.75 + 0.25 * capsule));

    // Vibrant Bayer-dithered Ember lattice with wide syllable modulation and interior-biased core sparks.
    const level = 0.1 + 0.86 * Math.pow(rawLevel, 0.9);
    const phaseShift = Math.floor(frame.time * 8);
    const movingBayer = bayerThreshold(col + phaseShift, row);
    const basePower = Math.min(
      0.84,
      0.06 + 0.36 * level + 0.5 * smoothstep((level - 0.2) / 0.3) * smoothstep((level - movingBayer) * 5 + 0.2)
    );
    const hotSpark =
      rawLevel > 0.66 && radY < 0.55 && Math.abs(cx) < 0.78
        ? 0.14 * smoothstep((rawLevel - 0.66) / 0.34) * smoothstep((0.28 - movingBayer) * 8)
        : 0;
    power = basePower + hotSpark;
    fade = pillFade;
  } else if (frame.phase === "error") {
    const g = glyphValue(ERROR_GLYPH, col, row);
    if (g) {
      power = frame.errPulse;
    } else {
      power = 0.08 * capsule;
      fade = 0.24 * capsule;
    }
  }

  return cellFromPower(frame.ramp, power, fade);
}

function lerpCell(a: MatrixCell, b: MatrixCell, u: number): MatrixCell {
  if (u <= 0) return a;
  if (u >= 1) return b;
  const rgb: Rgb =
    a.alpha === 0
      ? b.rgb
      : b.alpha === 0
        ? a.rgb
        : [
            Math.round(mix(a.rgb[0], b.rgb[0], u)),
            Math.round(mix(a.rgb[1], b.rgb[1], u)),
            Math.round(mix(a.rgb[2], b.rgb[2], u)),
          ];
  return {
    size: mix(a.size, b.size, u),
    rgb,
    alpha: mix(a.alpha, b.alpha, u),
  };
}

export function renderEmberMatrix(
  ctx: CanvasRenderingContext2D,
  motion: MatrixMotion,
  now: number,
  t0: number,
  bands: Bands,
  dark: boolean,
  reducedMotion: boolean,
  cssWidth: number,
  cssHeight: number,
  deviceWidth: number,
  deviceHeight: number
): void {
  const scaleX = deviceWidth / cssWidth;
  const scaleY = deviceHeight / cssHeight;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const seconds = reducedMotion ? 0.25 : Math.max(0, (now - t0) / 1000);
  const toAge = reducedMotion ? 0.12 : Math.max(0, (now - motion.since) / 1000);
  const fromAge = reducedMotion ? 0.12 : Math.max(0, (now - motion.previousSince) / 1000);
  const u = motion.morphProgress(now, reducedMotion);

  const activeBands = motion.current === "speaking" ? (reducedMotion ? VOICE_ENVELOPE[15] : bands) : SILENCE;
  const prevBands = motion.previous === "speaking" ? (reducedMotion ? VOICE_ENVELOPE[15] : bands) : SILENCE;

  const toFrame = buildFrameContext(motion.current, seconds, toAge, activeBands, dark);
  const fromFrame =
    u < 1 && motion.previous ? buildFrameContext(motion.previous, seconds, fromAge, prevBands, dark) : null;

  for (let row = 0; row < MATRIX_ROWS; row++) {
    for (let col = 0; col < MATRIX_COLS; col++) {
      const target = sampleCell(toFrame, col, row);
      let cell = target;
      if (fromFrame) {
        // Bayer-staggered per-cell morph dissolves dots in ordered matrix steps instead of double-exposure.
        const cellU = smoothstep(u * 1.45 - bayerThreshold(col, row) * 0.45);
        cell = lerpCell(sampleCell(fromFrame, col, row), target, cellU);
      }
      if (cell.alpha <= 0.005 || cell.size <= 0) continue;
      const cx = MATRIX_PAD + col * MATRIX_PITCH + MATRIX_PITCH / 2;
      const cy = MATRIX_PAD + row * MATRIX_PITCH + MATRIX_PITCH / 2;
      const r = (cell.size * MATRIX_PITCH) / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = `rgba(${cell.rgb[0]},${cell.rgb[1]},${cell.rgb[2]},${Math.round(unit(cell.alpha) * 1000) / 1000})`;
      ctx.fill();
    }
  }
}

const BAND_SPLITS_HZ: readonly (readonly [number, number])[] = [
  [60, 400],
  [400, 1200],
  [1200, 3000],
  [3000, 10000],
];

export function sampleAnalyserBands(
  analyser: AnalyserNode,
  sampleRate: number,
  timeData: Float32Array<ArrayBuffer>,
  freqData: Float32Array<ArrayBuffer>,
  voiceLevel: VoiceLevel,
  dtSeconds: number
): Bands {
  analyser.getFloatTimeDomainData(timeData);
  let sumSq = 0;
  for (let i = 0; i < timeData.length; i++) {
    const s = timeData[i];
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, timeData.length));
  const allDb = 20 * Math.log10(Math.max(rms, 1e-7));

  analyser.getFloatFrequencyData(freqData);
  const binHz = sampleRate / analyser.fftSize;
  const maxBin = freqData.length;
  const bandDb: [number, number, number, number] = [-100, -100, -100, -100];
  for (let i = 0; i < 4; i++) {
    const [loHz, hiHz] = BAND_SPLITS_HZ[i];
    const lo = Math.max(1, Math.floor(loHz / binHz));
    const hi = Math.min(maxBin, Math.max(lo + 1, Math.ceil(hiHz / binHz)));
    let power = 0;
    for (let bin = lo; bin < hi; bin++) {
      const db = freqData[bin];
      if (Number.isFinite(db) && db > -140) {
        power += Math.pow(10, db / 10);
      }
    }
    bandDb[i] = power > 0 ? 10 * Math.log10(power) + 10 : -100;
  }

  return voiceLevel.push(dtSeconds, allDb, bandDb);
}
