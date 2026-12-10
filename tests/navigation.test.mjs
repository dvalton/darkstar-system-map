import { test } from "node:test";
import assert from "node:assert/strict";
import { lightRuler, planRoute, burnFraction, sunClearance, shipPosition, endpointPosition, tickDays, PROFILES } from "../src/ephemeris/navigation.mjs";
import { julianDate, position, distance, brachistochrone, AU_KM } from "../src/ephemeris/ephemeris.mjs";
import { PLACE } from "../src/data/places.mjs";
import { ROUTES } from "../src/data/routes.mjs";
import { BODY } from "../src/data/bodies.mjs";

const jd = julianDate({ year: 2527, month: 12, day: 10 });
const body = (id) => ({ kind: "body", id });
const site = (id) => ({ kind: "site", place: PLACE[id] });

test("profiles match the Campaign Setting's calculator", () => {
  assert.equal(PROFILES.liner.g, 0.0185); assert.equal(PROFILES.courier.g, 0.1); assert.equal(PROFILES.military.g, 1);
});

test("light ruler: Sun–Earth ≈ 8.3 min, symmetric, round trip doubles", () => {
  const r = lightRuler(body("sun"), body("earth"), jd);
  assert.ok(r.oneWay > 485 && r.oneWay < 510);
  assert.equal(r.roundTrip, 2 * r.oneWay);
  assert.ok(Math.abs(lightRuler(body("earth"), body("sun"), jd).oneWay - r.oneWay) < 1e-9);
});

test("a site on a body measures from the body; L2 sits ~5 s of light beyond Earth", () => {
  assert.deepEqual(endpointPosition(site("arecibo-hq"), jd), position("earth", jd));
  const s = lightRuler(body("earth"), site("temporal-observatory"), jd).oneWay;
  assert.ok(s > 4.8 && s < 5.2, `${s}`);
});

test("burn profile: half the distance at the flip, symmetric, monotonic", () => {
  assert.equal(burnFraction(50, 100), 0.5);
  assert.ok(Math.abs(burnFraction(25, 100) + burnFraction(75, 100) - 1) < 1e-12);
  let prev = 0;
  for (let t = 0; t <= 100; t += 5) { const f = burnFraction(t, 100); assert.ok(f >= prev); prev = f; }
  assert.equal(burnFraction(-5, 100), 0); assert.equal(burnFraction(500, 100), 1);
});

test("a planned route equals the closed form over the distance actually flown", () => {
  const p = planRoute(body("earth"), body("mars"), jd, 0.1);
  assert.ok(Math.abs(p.seconds - brachistochrone(p.au, 0.1).seconds) < 1e-6);
  assert.ok(Math.abs(p.flip - p.seconds / 2) < 1e-9);
  assert.ok(Math.abs(p.dvKmS - 2 * p.peakKmS) < 1e-9, "Δv is twice the peak speed");
  // aimed at Mars on arrival, within a second of convergence
  assert.ok(distance(p.arrive, position("mars", p.arrivalJd)) < 1e-12);
  assert.ok(Math.abs(brachistochrone(distance(p.depart, position("mars", p.arrivalJd)), 0.1).seconds - p.seconds) < 1);
});

test("the liner takes the guides' 2–4 weeks Earth–Mars at a close approach", () => {
  // Find the closest Earth–Mars approach in the campaign years and plan a liner trip from it.
  let best = { jd, au: 9 };
  for (let d = 0; d < 1100; d += 2) { const au = distance(position("earth", jd + d), position("mars", jd + d)); if (au < best.au) best = { jd: jd + d, au }; }
  const days = planRoute(body("earth"), body("mars"), best.jd, PROFILES.liner.g).seconds / 86400;
  assert.ok(days > 14 && days < 35, `${days.toFixed(1)} days`);
});

test("ticks: daily, weekly or monthly; bunched at both ends because the ship accelerates then brakes", () => {
  assert.equal(tickDays(10), 1); assert.equal(tickDays(60), 7); assert.equal(tickDays(400), 30);
  const p = planRoute(body("earth"), body("mars"), jd, 0.1);
  const gaps = p.ticks.slice(1).map((t, i) => t.f - p.ticks[i].f);
  const mid = Math.floor(gaps.length / 2);
  assert.ok(gaps[mid] > gaps[0] && gaps[mid] > gaps.at(-1));
});

test("ship position follows the plan: departure, flip at mid-distance, arrival", () => {
  const p = planRoute(site("dsc-mars-orbit-base"), site("port-ceres"), jd, 0.1);
  assert.ok(distance(shipPosition(p, p.departJd), p.depart) < 1e-12);
  assert.ok(Math.abs(shipPosition(p, p.departJd + p.flip / 86400).f - 0.5) < 1e-9);
  assert.ok(distance(shipPosition(p, p.arrivalJd), p.arrive) < 1e-12);
});

test("Sun clearance: a line through the Sun's side is flagged, an outward one is not", () => {
  assert.ok(sunClearance({ x: -1, y: 0.05, z: 0 }, { x: 1, y: 0.05, z: 0 }) < 0.051);
  assert.ok(sunClearance({ x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }) === 1);
});

test("every route links two known endpoints", () => {
  for (const r of ROUTES) for (const id of [r.from, r.to]) assert.ok(BODY[id] || PLACE[id], id);
  assert.equal(ROUTES.length, 13);
  for (const r of ROUTES) assert.ok([1, 2, 3].includes(r.traffic));
  assert.ok(AU_KM > 0);
});
