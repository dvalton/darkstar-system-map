/**
 * Site rules, pure: where an anchor is, who may see it, how to find it. No Three.js, no Foundry.
 */
import { position, moonOffset, keplerPosition, AU_KM, J2000 } from "../ephemeris/ephemeris.mjs";
import { GM, PHYSICAL, MOONS, orbitPeriodHours } from "../ephemeris/elements.mjs";

const RAD = Math.PI / 180;
const sub = (p, q) => ({ x: p.x - q.x, y: p.y - q.y, z: p.z - q.z });
const len = (p) => Math.hypot(p.x, p.y, p.z);
const norm = (p) => { const l = len(p) || 1; return { x: p.x / l, y: p.y / l, z: p.z / l }; };
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/** Rotate v about unit axis k by angle (Rodrigues). */
export function rotate(v, k, deg) {
  const t = deg * RAD, c = Math.cos(t), s = Math.sin(t), d = v.x * k.x + v.y * k.y + v.z * k.z, x = cross(k, v);
  return { x: v.x * c + x.x * s + k.x * d * (1 - c), y: v.y * c + x.y * s + k.y * d * (1 - c), z: v.z * c + x.z * s + k.z * d * (1 - c) };
}

/**
 * "system": drawn among the planets, seen from the whole-system view (own orbit, Sun–planet L4/L5, free points).
 * "planet": drawn only when its body is in focus (surface, orbit, terminator, L1/L2, planet–moon points).
 */
export function siteLevel(anchor) {
  if (anchor.type === "helio" || anchor.type === "free") return "system";
  if (anchor.type === "lagrange" && anchor.of === "sun" && (anchor.point === "L4" || anchor.point === "L5")) return "system";
  return "planet";
}

/** Heliocentric position (au) of a system-level site. */
export function heliocentric(anchor, jd) {
  if (anchor.type === "free") return { x: anchor.au[0], y: anchor.au[1], z: anchor.au[2] };
  if (anchor.type === "helio") {
    const P = 365.25 * anchor.a ** 1.5, e = anchor.e ?? 0;
    const lambda = anchor.lambda0 + (360 * (jd - J2000)) / P;
    return keplerPosition(anchor.a, e, anchor.inc ?? 0, anchor.node ?? 0, 0, lambda - (anchor.node ?? 0));
  }
  if (anchor.type === "lagrange" && anchor.of === "sun") {
    const p = position(anchor.body, jd), n = norm(cross(p, position(anchor.body, jd + 1)));
    return rotate(p, n, anchor.point === "L4" ? 60 : -60); // L4 leads, L5 trails
  }
  return null;
}

/**
 * Offset of a planet-level Lagrange point from its body: direction (unit, ecliptic) and distance (km).
 * Sun–body L1/L2 at the Hill radius toward / away from the Sun; body–moon L4/L5 on the moon's orbit, ±60°.
 */
export function lagrangeOffset(anchor, jd) {
  const p = position(anchor.body, jd);
  if (anchor.of === "sun") {
    const rKm = len(p) * AU_KM * Math.cbrt(GM[anchor.body] / (3 * GM.sun));
    const out = norm(p);
    return { dir: anchor.point === "L1" ? { x: -out.x, y: -out.y, z: -out.z } : out, km: rKm };
  }
  const m = moonOffset(anchor.of, jd), n = norm(cross(m, moonOffset(anchor.of, jd + 0.01)));
  return { dir: norm(rotate(m, n, anchor.point === "L4" ? 60 : -60)), km: MOONS[anchor.of].a };
}

/** Period (hours) of an orbiting site; a synchronous one turns with its body. */
export function sitePeriodHours(anchor) {
  return orbitPeriodHours(anchor.body, PHYSICAL[anchor.body].radius + anchor.altKm);
}

/**
 * The copy players receive. Hidden sites are dropped; a signal keeps only where it is, never what it is.
 * GM fields (proposed, gmNote) never leave. Same rule as the Contact Index: what is not revealed is not sent.
 */
export function forPlayers(places) {
  const out = [];
  for (const p of places) {
    if (p.visibility === "hidden") continue;
    if (p.visibility === "signal") { out.push({ id: p.id, visibility: "signal", faction: "other", anchor: { ...p.anchor } }); continue; }
    const { proposed, gmNote, ...pub } = p;
    void proposed; void gmNote;
    out.push(structuredClone(pub));
  }
  return out;
}

const fold = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Search bodies and named sites: names that start with the query first, then names that contain it. */
export function search(query, { bodies = [], places = [] } = {}, limit = 8) {
  const q = fold(query).trim();
  if (!q) return [];
  const items = [
    ...bodies.map((b) => ({ kind: "body", id: b.id, name: b.name, hint: b.kind })),
    ...places.filter((p) => p.name && p.visibility !== "signal").map((p) => ({ kind: "site", id: p.id, name: p.name, hint: p.anchor.body ?? "sun" }))
  ];
  const scored = [];
  for (const it of items) {
    const n = fold(it.name), i = n.indexOf(q);
    if (i < 0) continue;
    const word = i === 0 || /[\s(:'-]/.test(n[i - 1]);
    scored.push({ ...it, score: (i === 0 ? 0 : word ? 1 : 2) + n.length / 1000 });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit);
}
