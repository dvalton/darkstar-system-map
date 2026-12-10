/**
 * "Auto" quality that watches the frame rate: after a short warm-up it measures frames per second and, if two windows
 * in a row stay under the target, steps the quality down one level (high → medium → low). It never steps up by
 * itself, so a busy moment can't make the map flicker between levels; the level it settles on is remembered on
 * that computer by the host.
 */
export const LEVELS = ["low", "medium", "high"];

export class AutoQuality {
  constructor({ level = "high", minFps = 30, warmup = 2, window = 3, onChange = () => {} } = {}) {
    this.level = LEVELS.includes(level) ? level : "high";
    Object.assign(this, { minFps, warmup, window, onChange });
    this.reset();
  }

  reset() { this.wait = this.warmup; this.frames = 0; this.t = 0; this.bad = 0; }

  /** Feed one frame's duration (s). Returns the new level when it steps down, otherwise null. */
  frame(dt) {
    if (!(dt > 0) || dt > 0.5) return null; // a hidden tab or a stall is not the map's frame rate
    if (this.wait > 0) { this.wait -= dt; return null; }
    this.frames++; this.t += dt;
    if (this.t < this.window) return null;
    const fps = this.frames / this.t;
    this.frames = 0; this.t = 0;
    this.bad = fps < this.minFps ? this.bad + 1 : 0;
    if (this.bad < 2 || this.level === "low") return null;
    this.level = LEVELS[LEVELS.indexOf(this.level) - 1];
    this.reset();
    this.onChange(this.level);
    return this.level;
  }
}
