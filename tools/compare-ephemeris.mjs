import * as A from "astronomy-engine";
import { position, julianDate } from "/home/claude/darkstar-system-map/src/ephemeris/ephemeris.mjs";
const rot = A.Rotation_EQJ_ECL();
const map = { mercury: "Mercury", venus: "Venus", earth: "Earth", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune", pluto: "Pluto", moon: "Moon" };
for (const y of [1950, 2000, 2025, 2526, 2527, 2529, 2990]) {
  const jd = julianDate({ year: y, month: 12, day: 10 });
  const t = A.MakeTime(jd - 2451545.0);
  const row = [];
  for (const [k, B] of Object.entries(map)) {
    const v = A.RotateVector(rot, A.HelioVector(A.Body[B], t));
    const p = position(k, jd);
    const lonA = Math.atan2(v.y, v.x), lonB = Math.atan2(p.y, p.x);
    let d = (lonB - lonA) * 180 / Math.PI; d = ((d + 540) % 360) - 180;
    const rA = Math.hypot(v.x, v.y, v.z), rB = Math.hypot(p.x, p.y, p.z);
    row.push(`${k}:${d.toFixed(3)}°/${((rB - rA) / rA * 100).toFixed(2)}%`);
  }
  console.log(y, row.join(" "));
}
