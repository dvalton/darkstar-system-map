/**
 * Navigation, pure: light lag and flip-and-burn between any two endpoints (a body or a site), with the target
 * aimed at where it will be on arrival. Straight-line burns, the Sun's gravity ignored — the same physics as the
 * Campaign Setting's light-lag calculator (travelSeconds = 2√(d/a)).
 */
import { position, distance, lightSeconds, brachistochrone, AU_KM, G0 } from "./ephemeris.mjs";
import { heliocentric, lagrangeOffset, siteLevel } from "../data/sites.mjs";

/** Same profiles as the Campaign Setting (scripts/core/orbits.mjs PROFILES). */
export const PROFILES = {
  liner: { label: "Commercial liner", note: "Commercial liner: about 0.02 g on average; Earth–Mars in 2–4 weeks", g: 0.0185 },
  courier: { label: "Fast courier", note: "Fast courier; crew comfortable at a tenth of a g", g: 0.1 },
  military: { label: "Military burn", note: "Military burn: a full g, all the way", g: 1 }
};

/**
 * Heliocentric position (au) of an endpoint: { kind: "body", id } or { kind: "site", place }.
 * Sites on or around a body use the body (the difference is under a second of light), except Lagrange points
 * near a body, which sit a million kilometres or more away.
 */
export function endpointPosition(ep, jd) {
  if (ep.kind === "body") return position(ep.id, jd);
  const a = ep.place.anchor;
  if (siteLevel(a) === "system") return heliocentric(a, jd);
  const p = position(a.body, jd);
  if (a.type === "lagrange") {
    const o = lagrangeOffset(a, jd), k = o.km / AU_KM;
    return { x: p.x + o.dir.x * k, y: p.y + o.dir.y * k, z: p.z + o.dir.z * k };
  }
  return p;
}

/** Light between two endpoints at a date. */
export function lightRuler(a, b, jd) {
  const au = distance(endpointPosition(a, jd), endpointPosition(b, jd));
  const s = lightSeconds(au);
  return { au, km: au * AU_KM, oneWay: s, roundTrip: 2 * s };
}

/** Fraction of the distance covered at time t of a flip-and-burn lasting T. */
export function burnFraction(t, T) {
  const u = Math.min(Math.max(t / T, 0), 1);
  return u <= 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
}

/** Closest approach (au) of the straight segment p→q to the Sun. */
export function sunClearance(p, q) {
  const d = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z };
  const L2 = d.x * d.x + d.y * d.y + d.z * d.z || 1;
  const t = Math.min(1, Math.max(0, -(p.x * d.x + p.y * d.y + p.z * d.z) / L2));
  return Math.hypot(p.x + d.x * t, p.y + d.y * t, p.z + d.z * t);
}

/** Tick spacing (days) for position marks along a burn of `days`. */
export const tickDays = (days) => (days <= 21 ? 1 : days <= 150 ? 7 : 30);

/**
 * Flip-and-burn from a to b leaving at jd with constant acceleration `gees`, aimed at b's place on arrival.
 * Returns the burn (seconds, flip, peak speed, Δv), its endpoints in au, the arrival date, the light lag on arrival,
 * the closest pass to the Sun and position ticks along the way.
 */
export function planRoute(a, b, jd, gees) {
  const p0 = endpointPosition(a, jd);
  let t = brachistochrone(distance(p0, endpointPosition(b, jd)), gees).seconds;
  for (let k = 0; k < 20; k++) {
    const next = brachistochrone(distance(p0, endpointPosition(b, jd + t / 86400)), gees).seconds;
    if (Math.abs(next - t) < 0.5) { t = next; break; }
    t = next;
  }
  const arrivalJd = jd + t / 86400;
  const p1 = endpointPosition(b, arrivalJd);
  const au = distance(p0, p1);
  const burn = brachistochrone(au, gees);
  const days = burn.seconds / 86400, step = tickDays(days);
  const ticks = [];
  for (let d = step; d < days; d += step) {
    const f = burnFraction(d * 86400, burn.seconds);
    ticks.push({ day: d, f, at: { x: p0.x + (p1.x - p0.x) * f, y: p0.y + (p1.y - p0.y) * f, z: p0.z + (p1.z - p0.z) * f } });
  }
  return {
    ...burn, gees, au, km: au * AU_KM, depart: p0, arrive: p1, departJd: jd, arrivalJd,
    dvKmS: (gees * G0 * burn.seconds) / 1000,
    lagOnArrival: lightRuler(a, b, arrivalJd).oneWay,
    sunClearanceAU: sunClearance(p0, p1),
    tickDays: step, ticks
  };
}

/** Where the ship is (au) on a planned route at a date. */
export function shipPosition(plan, jd) {
  const f = burnFraction((jd - plan.departJd) * 86400, plan.seconds);
  const { depart: p, arrive: q } = plan;
  return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, f };
}
