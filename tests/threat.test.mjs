/* The threat layer: built only from the Solar Line's published projection, following its canon physics. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readThreat, threatAt, distanceAU, SPEED_KM_S, FROM, CROSSINGS, threatName } from "../src/data/threat.mjs";
import { julianDate } from "../src/ephemeris/ephemeris.mjs";

const id = (x) => x;
const IMPACT = julianDate({ year: 2529, month: 12, day: 25, hour: 19, minute: 33 });

test("canon speed: 23.96 ly between the 2505 launch and the 2529 impact, about 0.998 c", () => {
  const beta = SPEED_KM_S / 299_792.458;
  assert.ok(beta > 0.998 && beta < 0.9985, String(beta));
});

test("the four Solar Line states: none, forecast and exact are drawn; after impact the threat leaves the map", () => {
  assert.deepEqual(readThreat({ v: 1, state: "none", data: {} }, id), { state: "none" });
  assert.equal(readThreat({ v: 1, state: "forecast", data: { start: 10, end: 20 } }, id).end, 20);
  assert.equal(readThreat({ v: 1, state: "forecast", data: { start: 10 } }, id), null, "incomplete forecast");
  assert.equal(readThreat({ v: 1, state: "impact", data: { impact: 10, ejection: 30 } }, id), null);
  assert.equal(readThreat(null, id), null);
  assert.equal(readThreat({ v: 2, state: "none", data: {} }, id), null, "unknown format");
  assert.equal(readThreat({ v: 1, state: "bogus", data: {} }, id), null);
});

test("no forecast and forecast: direction only, never a position or distance", () => {
  const none = threatAt(readThreat({ v: 1, state: "none", data: {} }, id), IMPACT - 1);
  assert.equal(none.position, null); assert.equal(none.distanceAU, null);
  const th = readThreat({ v: 1, state: "forecast", data: { start: 100, end: 200 }, revised: true }, id);
  assert.equal(th.revised, true);
  assert.equal(threatAt(th, 50).phase, "before"); assert.equal(threatAt(th, 50).left, 50 * 86400);
  assert.equal(threatAt(th, 150).phase, "inside");
  assert.equal(threatAt(th, 250).phase, "closed");
  assert.equal(threatAt(th, IMPACT).position, null);
});

test("exact date: a countdown; the distance only when the Solar Line discloses it", () => {
  const blind = readThreat({ v: 1, state: "exact", data: { impact: IMPACT }, milestones: false }, id);
  const at = threatAt(blind, IMPACT - 1);
  assert.equal(at.left, 86400); assert.equal(at.distanceAU, null); assert.equal(at.position, null);
  const ms = readThreat({ v: 1, state: "exact", data: { impact: IMPACT }, milestones: true }, id);
  // Neptune's orbit about 4 h before impact, Earth's about 8 min before: the Solar Line's canon
  const nep = threatAt(ms, IMPACT - 4.17 / 24);
  assert.ok(Math.abs(nep.distanceAU - 30.07) < 0.3, String(nep.distanceAU));
  assert.ok(Math.abs(distanceAU(IMPACT, IMPACT - 8.3 / 1440) - 1) < 0.02);
  assert.ok(Math.abs(Math.hypot(nep.position.x, nep.position.y) - nep.distanceAU) < 1e-9);
  assert.equal(nep.position.z, 0, "in the plane of the ecliptic");
  assert.equal(nep.next.id, "jupiter");
  assert.equal(threatAt(ms, IMPACT + 0.01).phase, "reached");
  assert.equal(threatAt(ms, IMPACT + 0.01).position, null);
  const ref = readThreat({ v: 1, state: "exact", data: { impact: IMPACT, origin: IMPACT - 8000 } }, id);
  assert.ok(threatAt(ref, IMPACT - 0.1).distanceAU > 0, "an approach reference discloses it too");
  assert.equal(threatAt(ref, IMPACT - 0.1).next, null, "milestones only when shown");
  assert.ok(Math.abs(Math.hypot(FROM.x, FROM.y) - 1) < 1e-12);
  assert.equal(CROSSINGS.length, 8);
});

test("named the stranglet only with an exact date; before that, an unknown incoming object", () => {
  assert.equal(threatName("none"), "Unknown incoming object");
  assert.equal(threatName("forecast"), "Unknown incoming object");
  assert.equal(threatName("exact"), "Stranglet");
});
