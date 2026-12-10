import { test } from "node:test";
import assert from "node:assert/strict";
import * as A from "astronomy-engine";
import {
  julianDate, calendarDate, position, distanceAU, lightSeconds, brachistochrone, transfer, eccentricAnomaly, fmtDuration, J2000
} from "../src/ephemeris/ephemeris.mjs";

// Independent reference: astronomy-engine (VSOP87 / Pluto integration), J2000 ecliptic. Used only by tests.
const ROT = A.Rotation_EQJ_ECL();
const REF = { mercury: "Mercury", venus: "Venus", earth: "Earth", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune", pluto: "Pluto", moon: "Moon" };
const reference = (body, jd) => A.RotateVector(ROT, A.HelioVector(A.Body[REF[body]], A.MakeTime(jd - J2000)));
const lonDiff = (p, q) => { const d = ((Math.atan2(p.y, p.x) - Math.atan2(q.y, q.x)) * 180) / Math.PI; return Math.abs(((d + 540) % 360) - 180); };

test("Julian dates", () => {
  assert.equal(julianDate({ year: 2000, month: 1, day: 1, hour: 12 }), J2000);
  const back = calendarDate(julianDate({ year: 2527, month: 12, day: 10, hour: 6 }));
  assert.deepEqual([back.year, back.month, back.day, back.hour], [2527, 12, 10, 6]);
});

test("Kepler's equation is solved to machine precision, even at high eccentricity", () => {
  for (const e of [0, 0.0167, 0.2056, 0.25, 0.9]) for (const M of [-3, -1, 0.001, 1, 2.5]) {
    const E = eccentricAnomaly(M, e);
    assert.ok(Math.abs(E - e * Math.sin(E) - M) < 1e-10);
  }
});

const years = [1950, 2000, 2025, 2526, 2527, 2528, 2529, 2900];
for (const body of ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "moon"]) {
  test(`${body}: within 0.35° and 0.3% of the reference, 1950–2900 and every campaign year`, () => {
    for (const year of years) for (const month of [1, 5, 9]) {
      const jd = julianDate({ year, month, day: 10 });
      const p = position(body, jd), q = reference(body, jd);
      assert.ok(lonDiff(p, q) < 0.35, `${body} ${year}-${month}: ${lonDiff(p, q).toFixed(3)}°`);
      const rp = Math.hypot(p.x, p.y, p.z), rq = Math.hypot(q.x, q.y, q.z);
      assert.ok(Math.abs(rp - rq) / rq < 0.003, `${body} ${year}: radius`);
      assert.ok(Math.abs(Math.asin(p.z / rp) - Math.asin(q.z / rq)) * 57.3 < 0.35, `${body} ${year}: latitude`);
    }
  });
}

test("Pluto (approximate elements): within 1° in the campaign years", () => {
  for (const year of [2526, 2527, 2528, 2529]) {
    const jd = julianDate({ year, month: 6, day: 1 });
    assert.ok(lonDiff(position("pluto", jd), reference("pluto", jd)) < 1);
  }
});

test("Earth–Moon distance stays near 384,400 km", () => {
  for (const year of [2000, 2527]) {
    const jd = julianDate({ year, month: 3, day: 3 });
    const km = distanceAU("earth", "moon", jd) * 149_597_870.7;
    assert.ok(km > 380_000 && km < 390_000, `${km}`);
  }
});

test("Earth–Mars light lag lies in the physical range, 3 to 22.5 minutes", () => {
  for (let m = 0; m < 48; m++) {
    const jd = julianDate({ year: 2526, month: 1, day: 1 }) + m * 30;
    const s = lightSeconds(distanceAU("earth", "mars", jd));
    assert.ok(s > 3 * 60 && s < 22.5 * 60, `${s}`);
  }
  assert.ok(Math.abs(lightSeconds(1) - 499.0048) < 0.001);
});

test("Flip-and-burn matches the closed form t = 2√(d/a)", () => {
  const { seconds, flip, peakKmS } = brachistochrone(1, 1);
  const d = 149_597_870_700, a = 9.80665;
  assert.ok(Math.abs(seconds - 2 * Math.sqrt(d / a)) < 1e-6);
  assert.equal(flip, seconds / 2);
  assert.ok(Math.abs(peakKmS - (a * seconds) / 2000) < 1e-9);
  // Same physics as the Campaign Setting's travelSeconds(au, g)
  assert.ok(Math.abs(brachistochrone(0.52, 0.0185).seconds - 2 * Math.sqrt((0.52 * d) / (0.0185 * a))) < 1e-6);
});

test("A transfer aims at the target's place on arrival", () => {
  const jd = julianDate({ year: 2527, month: 12, day: 10 });
  const t = transfer("earth", "mars", jd, 0.1);
  const arrive = position("mars", t.arrivalJd);
  assert.ok(Math.hypot(arrive.x - t.arrive.x, arrive.y - t.arrive.y, arrive.z - t.arrive.z) < 1e-9);
  assert.ok(Math.abs(brachistochrone(t.au, 0.1).seconds - t.seconds) < 2);
});

test("Durations read like a terminal", () => {
  assert.equal(fmtDuration(499), "8 min 19 s");
  assert.equal(fmtDuration(3 * 86400), "3.0 days");
});
