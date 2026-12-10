/**
 * From the real Solar System to scene units, in two scales and every blend between them. Pure.
 *
 * narrative (s = 0): distance from the Sun compressed logarithmically (r' = K ln(1 + r/R0)), bodies enlarged,
 *                    so Mercury and Neptune fit on one screen. Directions are kept, so inclinations read true.
 * real (s = 1):      100 units per au, bodies at true size (the HUD marks them with reticles).
 * In between, distances blend linearly and sizes blend in log space, so the switch can be animated.
 * Ecliptic (x, y, z) maps to the scene as (x, z, −y): the ecliptic is the scene's horizontal plane.
 */
import { AU_KM } from "../ephemeris/ephemeris.mjs";
import { PHYSICAL } from "../ephemeris/elements.mjs";

export const SCALES = ["narrative", "real"];
const K = 100, R0 = 0.25, REAL = 100;
const sOf = (mode) => (typeof mode === "number" ? mode : mode === "real" ? 1 : 0);
const lerp = (a, b, t) => a + (b - a) * t;
const logLerp = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));

/** Scene distance from the Sun for a real distance in au. mode: "narrative" | "real" | blend 0..1. */
export function radial(au, mode = "narrative") {
  return lerp(K * Math.log1p(au / R0), au * REAL, sOf(mode));
}

/** Inverse of radial() for the two pure scales. */
export function radialInverse(units, mode = "narrative") {
  return sOf(mode) >= 1 ? units / REAL : R0 * Math.expm1(units / K);
}

/** Ecliptic vector (au) to a scene vector [x, y, z]. */
export function toScene(p, mode = "narrative") {
  const r = Math.hypot(p.x, p.y, p.z);
  const k = r === 0 ? 0 : radial(r, mode) / r;
  return [p.x * k, p.z * k, -p.y * k];
}

/** Ecliptic direction (unit) to scene axes, no scaling. */
export const toSceneDir = (v) => [v.x, v.z, -v.y];

function narrativeRadius(id) {
  const km = PHYSICAL[id]?.radius ?? 100;
  if (id === "sun") return 7;
  if (km < 100) return Math.max(0.05, 0.3 * (km / 100) ** 0.5);
  return Math.max(1.2 * (km / 6371) ** 0.42, 0.42);
}

/** Drawn radius of a body in scene units. */
export function bodyRadius(id, mode = "narrative") {
  const real = ((PHYSICAL[id]?.radius ?? 100) / AU_KM) * REAL;
  return logLerp(narrativeRadius(id), real, sOf(mode));
}

/**
 * Drawn distance of a moon (or an orbital site) from its parent. Narrative: compressed in the parent's own radii,
 * so the Moon sits clear of the Earth and Phobos still hugs Mars.
 */
export function moonDistance(parentId, aKm, mode = "narrative") {
  const rp = PHYSICAL[parentId].radius;
  const narrative = narrativeRadius(parentId) * (1.6 + 1.2 * Math.log(aKm / rp));
  return logLerp(narrative, (aKm / AU_KM) * REAL, sOf(mode));
}

/**
 * Drawn distance of an orbiting site from its body's centre. Close orbits (under 3 body radii: low orbits,
 * Saturn's rings) keep their true ratio so they sit where they really are; wider ones compress like moons.
 */
export function orbitDistance(parentId, rKm, mode = "narrative") {
  const rp = PHYSICAL[parentId].radius, ratio = rKm / rp;
  if (ratio >= 3) return moonDistance(parentId, rKm, mode);
  return logLerp(narrativeRadius(parentId) * ratio, (rKm / AU_KM) * REAL, sOf(mode));
}
