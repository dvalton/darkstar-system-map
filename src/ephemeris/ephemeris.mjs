/**
 * Ephemeris: where things are, how long light takes, how long a burn takes.
 * Pure functions, no Foundry, no Three.js. Heliocentric, mean ecliptic and equinox of J2000, au.
 */
import { PLANETS, SMALL_BODIES, MOONS, EARTH_MOON_MASS_RATIO } from "./elements.mjs";

export const AU_KM = 149_597_870.7;
export const C_KM_S = 299_792.458;
export const G0 = 9.80665;
export const J2000 = 2451545.0;
const RAD = Math.PI / 180;

/** Julian date (UTC treated as TDB: the minutes between them do not matter on a map). */
export function julianDate({ year, month = 1, day = 1, hour = 12, minute = 0 }) {
  const d = new Date(0); // setUTCFullYear, unlike Date.UTC, keeps years below 100 as written
  d.setUTCFullYear(year, month - 1, day);
  d.setUTCHours(hour, minute, 0, 0);
  return d.getTime() / 86_400_000 + 2440587.5;
}

/** Calendar date for a Julian date (UTC). */
export function calendarDate(jd) {
  const d = new Date((jd - 2440587.5) * 86_400_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}

const wrap180 = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Solve M = E − e sin E (radians). */
export function eccentricAnomaly(M, e) {
  let E = M + Math.sign(Math.sin(M)) * 0.85 * e; // Danby start: converges for any e < 1
  for (let i = 0; i < 50; i++) {
    const dE = (M - (E - e * Math.sin(E))) / (1 - e * Math.cos(E));
    E += dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

/** Position in space from elements (a au; angles in degrees; M in degrees). */
export function keplerPosition(a, e, I, node, peri, Mdeg) {
  const E = eccentricAnomaly(wrap180(Mdeg) * RAD, e);
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = peri * RAD, O = node * RAD, i = I * RAD;
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i);
  return {
    x: (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp,
    y: (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp,
    z: sw * si * xp + cw * si * yp
  };
}

/** Elements of a planet at a Julian date: { a, e, I, node, peri, M } (degrees). */
export function planetElements(name, jd) {
  const p = PLANETS[name];
  const T = (jd - J2000) / 36525;
  const v = (k) => p[k][0] + p[k][1] * T;
  const a = v("a"), e = v("e"), I = v("I"), L = v("L"), varpi = v("varpi"), node = v("node");
  let M = L - varpi;
  if (p.f) M += p.b * T * T + p.c * Math.cos(p.f * T * RAD) + p.s * Math.sin(p.f * T * RAD);
  return { a, e, I, node, peri: varpi - node, M };
}

function smallBodyElements(name, jd) {
  const b = SMALL_BODIES[name];
  return { a: b.a, e: b.e, I: b.I, node: b.node, peri: b.peri, M: (360 * (jd - b.tp)) / b.P };
}

/** Elements of any heliocentric orbit the map draws (planets, Earth–Moon barycentre, small bodies). */
export function elements(name, jd) {
  if (PLANETS[name]) return planetElements(name, jd);
  if (SMALL_BODIES[name]) return smallBodyElements(name, jd);
  return null;
}

const OBLIQUITY = 23.4392911 * RAD;

/** Unit vector, ecliptic J2000, of a direction given as right ascension / declination (deg). */
export function raDecToEcliptic([raDeg, decDeg]) {
  const ra = raDeg * RAD, dec = decDeg * RAD;
  const x = Math.cos(dec) * Math.cos(ra), y = Math.cos(dec) * Math.sin(ra), z = Math.sin(dec);
  return { x, y: y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), z: -y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY) };
}

/** Orthonormal basis of a plane given its pole: X along the ascending node on the ecliptic. */
export function equatorBasis(pole) {
  const P = raDecToEcliptic(pole);
  const n = Math.hypot(P.x, P.y) || 1;
  const X = { x: -P.y / n, y: P.x / n, z: 0 };
  const Y = { x: P.y * X.z - P.z * X.y, y: P.z * X.x - P.x * X.z, z: P.x * X.y - P.y * X.x };
  return { X, Y, P };
}

/** Moon position relative to its parent (au). */
export function moonOffset(name, jd) {
  const m = MOONS[name];
  const d = jd - J2000;
  const L = (m.L0 + (360 * d) / m.P) * RAD;
  if (m.equator) {
    const { X, Y } = equatorBasis(m.equator);
    const r = m.a / AU_KM, c = Math.cos(L) * r, s = Math.sin(L) * r;
    return { x: c * X.x + s * Y.x, y: c * X.y + s * Y.y, z: c * X.z + s * Y.z };
  }
  const node = name === "moon" ? (125.0445 - 0.0529538083 * d) * RAD : 0;
  const i = (m.I ?? 0) * RAD;
  const u = L - node; // argument of latitude
  const r = m.a / AU_KM;
  const xo = Math.cos(u), yo = Math.sin(u);
  return {
    x: r * (Math.cos(node) * xo - Math.sin(node) * yo * Math.cos(i)),
    y: r * (Math.sin(node) * xo + Math.cos(node) * yo * Math.cos(i)),
    z: r * yo * Math.sin(i)
  };
}

/** Heliocentric position (au) of any body by id: sun, planets, small bodies, moons. */
export function position(name, jd) {
  if (name === "sun") return { x: 0, y: 0, z: 0 };
  if (MOONS[name]) {
    const p = position(MOONS[name].parent, jd);
    const o = moonOffset(name, jd);
    return { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z };
  }
  const el = elements(name, jd);
  if (!el) throw new Error(`Unknown body: ${name}`);
  const b = keplerPosition(el.a, el.e, el.I, el.node, el.peri, el.M);
  if (name === "earth") {
    const m = moonOffset("moon", jd);
    const k = 1 / (1 + EARTH_MOON_MASS_RATIO);
    return { x: b.x - m.x * k, y: b.y - m.y * k, z: b.z - m.z * k };
  }
  return b;
}

/** Points along a heliocentric orbit at a date, for drawing (au). */
export function orbitPath(name, jd, segments = 360) {
  const el = elements(name, jd);
  const pts = [];
  for (let k = 0; k <= segments; k++) pts.push(keplerPosition(el.a, el.e, el.I, el.node, el.peri, (360 * k) / segments));
  return pts;
}

export const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
export const distanceAU = (a, b, jd) => (a === b ? 0 : distance(position(a, jd), position(b, jd)));
export const lightSeconds = (au) => (au * AU_KM) / C_KM_S;

/**
 * Flip-and-burn (brachistochrone) over a straight distance: accelerate to the midpoint, flip, decelerate.
 * Returns seconds of travel, seconds to the flip and peak speed (km/s).
 */
export function brachistochrone(au, gees) {
  const d = au * AU_KM * 1000;
  const acc = gees * G0;
  const t = 2 * Math.sqrt(d / acc);
  return { seconds: t, flip: t / 2, peakKmS: (acc * t) / 2 / 1000 };
}

/**
 * A burn from one body to another leaving at jd: the target is aimed at where it will be on arrival.
 * Fixed-point iteration on the arrival date; converges in a few steps at any realistic acceleration.
 */
export function transfer(from, to, jd, gees) {
  const p0 = position(from, jd);
  let t = brachistochrone(distance(p0, position(to, jd)), gees).seconds;
  for (let k = 0; k < 12; k++) {
    const next = brachistochrone(distance(p0, position(to, jd + t / 86400)), gees).seconds;
    if (Math.abs(next - t) < 1) { t = next; break; }
    t = next;
  }
  const p1 = position(to, jd + t / 86400);
  const au = distance(p0, p1);
  return { ...brachistochrone(au, gees), au, depart: p0, arrive: p1, arrivalJd: jd + t / 86400 };
}

/** Human duration, map style: "8 min 19 s", "3.2 days". */
export function fmtDuration(s) {
  if (!Number.isFinite(s)) return "—";
  if (s < 1) return "<1 s";
  if (s < 60) return `${Math.round(s)} s`;
  if (s < 3600) { const m = Math.floor(s / 60); return `${m} min ${String(Math.round(s % 60)).padStart(2, "0")} s`; }
  if (s < 48 * 3600) { const h = Math.floor(s / 3600); return `${h} h ${String(Math.round((s % 3600) / 60)).padStart(2, "0")} min`; }
  const d = s / 86400;
  return d < 60 ? `${d.toFixed(1)} days` : `${(d / 30.4375).toFixed(1)} months`;
}
