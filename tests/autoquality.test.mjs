/* Auto quality: steps down when the frame rate stays low, never up, ignores stalls. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AutoQuality } from "../src/ui/autoquality.mjs";

const run = (aq, fps, seconds) => { const out = []; for (let t = 0; t < seconds; t += 1 / fps) { const r = aq.frame(1 / fps); if (r) out.push(r); } return out; };

test("a slow computer goes high → medium → low, with a warm-up after each step", () => {
  const seen = [];
  const aq = new AutoQuality({ level: "high", onChange: (l) => seen.push(l) });
  assert.deepEqual(run(aq, 60, 20), [], "60 fps: stays");
  assert.deepEqual(run(aq, 20, 7.9), ["medium"], "two slow windows after the warm-up");
  assert.deepEqual(run(aq, 20, 8), ["low"]);
  assert.deepEqual(run(aq, 10, 30), [], "low is the floor");
  assert.deepEqual(seen, ["medium", "low"]);
});

test("one slow window, a tab switch or a stall doesn't change anything", () => {
  const aq = new AutoQuality({ level: "high" });
  run(aq, 60, 3);
  assert.deepEqual(run(aq, 20, 3.2), []);
  assert.deepEqual(run(aq, 60, 4), [], "back to normal resets the count");
  for (let i = 0; i < 50; i++) assert.equal(aq.frame(2), null, "2 s frames: a hidden tab");
  assert.equal(aq.level, "high");
  assert.equal(new AutoQuality({ level: "medium" }).frame(-1), null);
});
