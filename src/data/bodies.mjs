/**
 * The bodies the map draws, with what the scene needs to dress them. Pure data.
 * pole: north pole right ascension / declination (deg, ICRF, IAU WGCCRE), converted to the ecliptic by the scene.
 * w: prime meridian W = W0 + rate·d (deg, d = days from J2000; IAU), so surface sites face the Sun as they really would.
 * look: procedural surface for bodies without a licensed texture (colours are linear RGB; pattern picks the terrain).
 * tex: texture file stems in assets/textures (2K, Solar System Scope, CC BY 4.0).
 */
export const BODIES = [
  { id: "sun", w: [84.176, 14.1844], name: "Sun", kind: "star", pole: [286.13, 63.87], tex: { map: "2k_sun" } },
  { id: "mercury", w: [329.5469, 6.1385025], name: "Mercury", kind: "planet", pole: [281.01, 61.42], tex: { map: "2k_mercury" } },
  { id: "venus", w: [160.2, -1.4813688], name: "Venus", kind: "planet", pole: [272.76, 67.16], tex: { map: "2k_venus_atmosphere" }, atmosphere: [1.0, 0.86, 0.6, 0.55] },
  {
    id: "earth", w: [190.147, 360.9856235], name: "Earth", kind: "planet", pole: [0, 90],
    tex: { map: "2k_earth_daymap", night: "2k_earth_nightmap", clouds: "2k_earth_clouds" }, atmosphere: [0.42, 0.66, 1.0, 1.0]
  },
  { id: "moon", w: [38.3213, 13.17635815], name: "Luna", kind: "moon", parent: "earth", pole: [270, 66.54], tex: { map: "2k_moon" } },
  { id: "mars", w: [176.63, 350.89198226], name: "Mars", kind: "planet", pole: [317.68, 52.89], tex: { map: "mars" }, atmosphere: [1.0, 0.62, 0.42, 0.45] },
  { id: "phobos", w: [35.06, 1128.844585], name: "Phobos", kind: "moon", parent: "mars", pole: [317.68, 52.89], rock: [0.075, 0.068, 0.062], shape: [1.2, 0.95, 0.82] },
  { id: "deimos", w: [79.41, 285.161897], name: "Deimos", kind: "moon", parent: "mars", pole: [316.65, 53.52], rock: [0.11, 0.1, 0.09], shape: [1.15, 0.9, 0.8] },
  { id: "ceres", w: [170.65, 952.1532], name: "Ceres", kind: "dwarf", pole: [291.42, 66.76], rock: [0.1, 0.1, 0.098] },
  { id: "jupiter", w: [284.95, 870.536], name: "Jupiter", kind: "planet", pole: [268.06, 64.5], tex: { map: "2k_jupiter" } },
  { id: "saturn", w: [38.9, 810.7939024], name: "Saturn", kind: "planet", pole: [40.59, 83.54], tex: { map: "2k_saturn", ring: "2k_saturn_ring_alpha" }, ring: [1.24, 2.27] },
  { id: "io", w: [200.39, 203.4889538], name: "Io", kind: "moon", parent: "jupiter", pole: [268.05, 64.5], look: { c1: [0.62, 0.52, 0.18], c2: [0.42, 0.22, 0.06], c3: [0.08, 0.06, 0.04], pattern: 1 } },
  { id: "europa", w: [36.022, 101.3747235], name: "Europa", kind: "moon", parent: "jupiter", pole: [268.08, 64.51], look: { c1: [0.68, 0.62, 0.52], c2: [0.4, 0.22, 0.1], c3: [0.55, 0.5, 0.45], pattern: 2 } },
  { id: "ganymede", w: [44.064, 50.3176081], name: "Ganymede", kind: "moon", parent: "jupiter", pole: [268.2, 64.57], look: { c1: [0.42, 0.38, 0.33], c2: [0.16, 0.14, 0.12], c3: [0.6, 0.58, 0.55], pattern: 3 } },
  { id: "callisto", w: [259.51, 21.5710715], name: "Callisto", kind: "moon", parent: "jupiter", pole: [268.72, 64.83], look: { c1: [0.17, 0.15, 0.13], c2: [0.08, 0.07, 0.06], c3: [0.55, 0.53, 0.5], pattern: 0 } },
  { id: "titan", w: [186.5855, 22.5769768], name: "Titan", kind: "moon", parent: "saturn", pole: [39.4827, 83.4279], look: { c1: [0.55, 0.36, 0.12], c2: [0.42, 0.25, 0.08], c3: [0.6, 0.42, 0.16], pattern: 4 }, atmosphere: [1.0, 0.62, 0.25, 0.9] },
  { id: "enceladus", w: [6.32, 262.7318996], name: "Enceladus", kind: "moon", parent: "saturn", pole: [40.66, 83.52], look: { c1: [0.62, 0.64, 0.67], c2: [0.3, 0.42, 0.52], c3: [0.58, 0.6, 0.63], pattern: 5 } },
  { id: "triton", w: [296.53, -61.2572637], name: "Triton", kind: "moon", parent: "neptune", pole: [299.36, 41.17], look: { c1: [0.36, 0.3, 0.27], c2: [0.24, 0.16, 0.14], c3: [0.48, 0.45, 0.43], pattern: 6 } },
  { id: "charon", w: [122.695, 56.3625225], name: "Charon", kind: "moon", parent: "pluto", pole: [132.993, -6.163], look: { c1: [0.32, 0.31, 0.3], c2: [0.22, 0.12, 0.08], c3: [0.4, 0.4, 0.4], pattern: 7 } },
  { id: "uranus", w: [203.81, -501.1600928], name: "Uranus", kind: "planet", pole: [257.31, -15.18], tex: { map: "2k_uranus" } },
  { id: "neptune", w: [253.18, 536.3128492], name: "Neptune", kind: "planet", pole: [299.36, 43.46], tex: { map: "2k_neptune" } },
  { id: "pluto", w: [302.695, 56.3625225], name: "Pluto", kind: "dwarf", pole: [132.99, -6.16], rock: [0.42, 0.33, 0.24] }
];

export const BODY = Object.fromEntries(BODIES.map((b) => [b.id, b]));

export { raDecToEcliptic as poleEcliptic } from "../ephemeris/ephemeris.mjs";
