/**
 * The stranglet's approach, as the party knows it: built only from the forecast the GM has published on the Darkstar
 * Solar Line (its public projection), never from the GM's private schedule. It mirrors the party's strip:
 *   none      direction of approach only (no scale, distance, date or window)
 *   forecast  direction and the arrival window
 *   exact     direction, the impact date and countdown; the stranglet's distance when the Solar Line discloses it
 *             (milestones shown, or an approach reference published)
 *   impact    nothing: the threat leaves the map
 *
 * Physics follows the Solar Line's canon (radial path, constant speed): launch 2505-12-25 04:12 UTC, impact
 * 2529-12-25 19:33 UTC, 23.96 light-years, so about 0.998 c. Instants here are Julian dates; the Foundry layer
 * converts the Solar Line's world-time seconds.
 */
import { AU_KM } from "../ephemeris/ephemeris.mjs";

const C = 299_792.458; // km/s
const LY_KM = C * 365.25 * 86400;
const SUN_KM = 695_700;
const greg = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h, mi) / 1000;
const TRAVEL_S = greg(2529, 12, 25, 19, 33) - greg(2505, 12, 25, 4, 12);
const DIST_KM = 23.96 * LY_KM;
/** Canon speed (km/s) and the same in AU per day. */
export const SPEED_KM_S = (DIST_KM - SUN_KM) / TRAVEL_S;
export const SPEED_AU_DAY = (SPEED_KM_S * 86400) / AU_KM;
export const LAUNCH_AU = DIST_KM / AU_KM;

/**
 * Direction the stranglet comes from: in the plane of the ecliptic (the GM's choice), from ecliptic longitude
 * 266.8°, the direction of the galactic centre in Sagittarius.
 */
export const FROM_LONGITUDE = 266.8;
const L = (FROM_LONGITUDE * Math.PI) / 180;
export const FROM = Object.freeze({ x: Math.cos(L), y: Math.sin(L), z: 0 });

/** The Solar Line's distance milestones (AU), as on its strip. */
export const CROSSINGS = Object.freeze([
  { id: "oortOuter", au: 100_000, name: "Outer Oort cloud" }, { id: "oortInner", au: 2_000, name: "Inner Oort cloud" },
  { id: "heliopause", au: 120, name: "Heliopause" }, { id: "kuiper", au: 50, name: "Kuiper belt" },
  { id: "neptune", au: 30.07, name: "Neptune's orbit" }, { id: "jupiter", au: 5.2044, name: "Jupiter's orbit" },
  { id: "earth", au: 1, name: "Earth's orbit" }, { id: "mercury", au: 0.387098, name: "Mercury's orbit" }
]);

/**
 * What the party calls it. The Solar Line names the stranglet only once an exact date is published; before that it is
 * an unknown object on its way in.
 */
export const threatName = (state) => (state === "exact" ? "Stranglet" : "Unknown incoming object");

const STATES = new Set(["none", "forecast", "exact", "impact"]);
const num = (x) => typeof x === "number" && Number.isFinite(x);

/**
 * Normalize the Solar Line's public projection. `toJd` turns its instants (world-time seconds) into Julian dates.
 * Returns null when there is nothing to draw (no projection, an invalid one, or after impact).
 */
export function readThreat(projection, toJd) {
  if (!projection || typeof projection !== "object" || !STATES.has(projection.state)) return null;
  if (projection.v !== undefined && projection.v !== 1) return null; // a Solar Line format this map doesn't know
  const d = projection.data && typeof projection.data === "object" ? projection.data : {};
  const jd = (k) => (num(d[k]) ? toJd(d[k]) : null);
  switch (projection.state) {
    case "none": return { state: "none" };
    case "forecast": {
      const start = jd("start"), end = jd("end");
      if (start == null || end == null) return null;
      return { state: "forecast", start, end, revised: projection.revised === true };
    }
    case "exact": {
      const impact = jd("impact");
      if (impact == null) return null;
      return { state: "exact", impact, origin: jd("origin"), milestones: projection.milestones === true };
    }
    default: return null; // after impact the threat leaves the map
  }
}

/** Distance from the Sun's centre (AU) at a date, from the impact and the canon speed. */
export function distanceAU(impact, jd) {
  const r = SUN_KM / AU_KM + SPEED_AU_DAY * (impact - jd);
  return Math.min(LAUNCH_AU, Math.max(SUN_KM / AU_KM, r));
}

/** What the map shows at a date. */
export function threatAt(threat, jd) {
  if (!threat) return null;
  const out = { state: threat.state, from: FROM, position: null, distanceAU: null, phase: null, left: null, next: null };
  if (threat.state === "forecast") {
    out.phase = jd < threat.start ? "before" : jd <= threat.end ? "inside" : "closed";
    out.left = out.phase === "before" ? (threat.start - jd) * 86400 : out.phase === "inside" ? (threat.end - jd) * 86400 : 0;
  } else if (threat.state === "exact") {
    out.left = Math.max(0, (threat.impact - jd) * 86400);
    out.phase = out.left > 0 ? "approaching" : "reached";
    if (threat.milestones || threat.origin != null) { // the Solar Line discloses where it is
      const r = distanceAU(threat.impact, jd);
      out.distanceAU = r;
      out.position = out.left > 0 ? { x: FROM.x * r, y: FROM.y * r, z: 0 } : null;
    }
    if (threat.milestones && out.left > 0) {
      const next = CROSSINGS.map((c) => ({ ...c, jd: threat.impact - (c.au - SUN_KM / AU_KM) / SPEED_AU_DAY })).find((c) => c.jd > jd);
      out.next = next ?? null;
    }
  }
  return out;
}
