import { test } from "node:test";
import assert from "node:assert/strict";
import { radial, radialInverse, toScene, bodyRadius, moonDistance } from "../src/scene/scale.mjs";

test("narrative scale keeps the planets in order and inside the 40 AU ring", () => {
  const au = [0.39, 0.72, 1, 1.52, 2.77, 5.2, 9.54, 19.2, 30.1, 39.5];
  const r = au.map((a) => radial(a));
  for (let i = 1; i < r.length; i++) assert.ok(r[i] > r[i - 1]);
  assert.ok(r.at(-1) <= radial(40));
  for (const a of au) assert.ok(Math.abs(radialInverse(radial(a)) - a) < 1e-9);
});

test("true scale is 100 units per AU, bodies at true size", () => {
  assert.equal(radial(1, "real"), 100);
  assert.ok(Math.abs(bodyRadius("earth", "real") - (6371 / 149_597_870.7) * 100) < 1e-12);
  assert.ok(Math.abs(moonDistance("earth", 384_400, "real") - (384_400 / 149_597_870.7) * 100) < 1e-12);
});

test("the blend is continuous from narrative to real", () => {
  for (const f of [(s) => radial(5.2, s), (s) => bodyRadius("mars", s), (s) => moonDistance("mars", 9376, s)]) {
    assert.equal(f(0), f("narrative"));
    assert.ok(Math.abs(f(1) - f("real")) < 1e-12);
    const span = Math.abs(Math.log(f(1)) - Math.log(f(0)));
    for (let s = 0; s < 1; s += 0.05) assert.ok(Math.abs(Math.log(f(s + 0.01)) - Math.log(f(s))) < span * 0.05, `jump at ${s}`);
  }
});

test("directions survive the mapping (inclinations read true)", () => {
  const p = { x: 3, y: -4, z: 1.2 };
  const [x, y, z] = toScene(p);
  const k = x / p.x;
  assert.ok(Math.abs(z / -p.y - k) < 1e-12 && Math.abs(y / p.z - k) < 1e-12);
});

test("moons stay clear of their planet in the narrative scale", () => {
  assert.ok(moonDistance("mars", 9376) > bodyRadius("mars") * 2);
  assert.ok(moonDistance("earth", 384_400) > bodyRadius("earth") * 5);
});
