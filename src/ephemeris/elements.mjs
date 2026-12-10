/**
 * Orbital elements of the bodies the map draws.
 *
 * Planets: JPL "Approximate Positions of the Planets" (E. M. Standish), Table 2a/2b,
 * valid 3000 BC – 3000 AD. Mean ecliptic and equinox of J2000.
 * https://ssd.jpl.nasa.gov/planets/approx_pos.html
 *
 * Each planet: [value, rate per Julian century] for
 *   a (au), e, I (deg), L mean longitude (deg), varpi longitude of perihelion (deg), Omega node (deg)
 * and, for Jupiter–Neptune, the extra mean-anomaly terms b, c, s, f.
 */
export const PLANETS = {
  mercury: {
    a: [0.38709843, 0.0], e: [0.20563661, 0.00002123], I: [7.00559432, -0.00590158],
    L: [252.25166724, 149472.67486623], varpi: [77.45771895, 0.15940013], node: [48.33961819, -0.12214182]
  },
  venus: {
    a: [0.72332102, -0.00000026], e: [0.00676399, -0.00005107], I: [3.39777545, 0.00043494],
    L: [181.9797085, 58517.8156026], varpi: [131.76755713, 0.05679648], node: [76.67261496, -0.27274174]
  },
  /** Earth–Moon barycentre: the Earth itself is offset from it by the Moon (see moons.mjs). */
  earth: {
    a: [1.00000018, -0.00000003], e: [0.01673163, -0.00003661], I: [-0.00054346, -0.01337178],
    L: [100.46691572, 35999.37306329], varpi: [102.93005885, 0.3179526], node: [-5.11260389, -0.24123856]
  },
  mars: {
    a: [1.52371243, 0.00000097], e: [0.09336511, 0.00009149], I: [1.85181869, -0.00724757],
    L: [-4.56813164, 19140.29934243], varpi: [-23.91744784, 0.45223625], node: [49.71320984, -0.26852431]
  },
  jupiter: {
    a: [5.20248019, -0.00002864], e: [0.0485359, 0.00018026], I: [1.29861416, -0.00322699],
    L: [34.33479152, 3034.90371757], varpi: [14.27495244, 0.18199196], node: [100.29282654, 0.13024619],
    b: -0.00012452, c: 0.0606406, s: -0.35635438, f: 38.35125
  },
  saturn: {
    a: [9.54149883, -0.00003065], e: [0.05550825, -0.00032044], I: [2.49424102, 0.00451969],
    L: [50.07571329, 1222.11494724], varpi: [92.86136063, 0.54179478], node: [113.63998702, -0.25015002],
    b: 0.00025899, c: -0.13434469, s: 0.87320147, f: 38.35125
  },
  uranus: {
    a: [19.18797948, -0.00020455], e: [0.0468574, -0.0000155], I: [0.77298127, -0.00180155],
    L: [314.20276625, 428.49512595], varpi: [172.43404441, 0.09266985], node: [73.96250215, 0.05739699],
    b: 0.00058331, c: -0.97731848, s: 0.17689245, f: 7.67025
  },
  neptune: {
    a: [30.06952752, 0.00006447], e: [0.00895439, 0.00000818], I: [1.7700552, 0.000224],
    L: [304.22289287, 218.46515314], varpi: [46.68158724, 0.01009938], node: [131.78635853, -0.00606302],
    b: -0.00041348, c: 0.68346318, s: -0.10162547, f: 7.67025
  },
  /**
   * Pluto: JPL Table 1 (fit 1800–2050). Outside that span it drifts by a few degrees per century,
   * which the tests measure; good enough for a map, flagged as approximate.
   */
  pluto: {
    a: [39.48211675, -0.00031596], e: [0.2488273, 0.0000517], I: [17.14001206, 0.00004818],
    L: [238.92903833, 145.20780515], varpi: [224.06891629, -0.04062942], node: [110.30393684, -0.01183482],
    approximate: true
  }
};

/**
 * Small bodies with osculating elements at an epoch (JPL Small-Body Database).
 * Propagated as a fixed Kepler orbit: centuries away from the epoch the along-track position is only
 * indicative (planetary perturbations are ignored), so these are flagged as approximate.
 *   tp: time of perihelion (JD TDB), P: period (days)
 */
export const SMALL_BODIES = {
  ceres: { a: 2.766, e: 0.0797, I: 10.59, node: 80.25, peri: 73.3, tp: 2461599.841, P: 1680.5, approximate: true }
};

/** Physical data: mean radius (km), rotation period (hours, negative = retrograde), axial tilt (deg). */
export const PHYSICAL = {
  sun: { radius: 695_700, rotation: 609.12, tilt: 7.25 },
  mercury: { radius: 2_439.7, rotation: 1407.6, tilt: 0.03 },
  venus: { radius: 6_051.8, rotation: -5832.5, tilt: 177.4 },
  earth: { radius: 6_371.0, rotation: 23.934, tilt: 23.44 },
  moon: { radius: 1_737.4, rotation: 655.72, tilt: 6.68 },
  mars: { radius: 3_389.5, rotation: 24.623, tilt: 25.19 },
  phobos: { radius: 11.27, rotation: 7.654, tilt: 0 },
  deimos: { radius: 6.2, rotation: 30.312, tilt: 0 },
  ceres: { radius: 469.7, rotation: 9.074, tilt: 4 },
  jupiter: { radius: 69_911, rotation: 9.925, tilt: 3.13 },
  saturn: { radius: 58_232, rotation: 10.656, tilt: 26.73 },
  uranus: { radius: 25_362, rotation: -17.24, tilt: 97.77 },
  neptune: { radius: 24_622, rotation: 16.11, tilt: 28.32 },
  pluto: { radius: 1_188.3, rotation: -153.29, tilt: 122.5 },
  io: { radius: 1_821.6 }, europa: { radius: 1_560.8 }, ganymede: { radius: 2_634.1 }, callisto: { radius: 2_410.3 },
  titan: { radius: 2_574.7 }, enceladus: { radius: 252.1 }, triton: { radius: 1_353.4 }, charon: { radius: 606 }
};

/** Gravitational parameter GM (km³/s²), for the periods of orbiting sites. */
export const GM = {
  sun: 132_712_440_018, mercury: 22_032, venus: 324_859, earth: 398_600.4, moon: 4_902.8, mars: 42_828.4,
  ceres: 62.6, jupiter: 126_686_534, saturn: 37_931_187, uranus: 5_793_939, neptune: 6_836_529, pluto: 869.6,
  europa: 3_202.7, ganymede: 9_887.8, triton: 1_427.6, titan: 8_978.1
};

/** Orbital period (hours) of a circular orbit of radius rKm around a body. */
export const orbitPeriodHours = (body, rKm) => (2 * Math.PI * Math.sqrt(rKm ** 3 / GM[body])) / 3600;

/**
 * Major moons on simplified circular orbits in the parent's ecliptic frame.
 * a: km, P: sidereal period (days), L0: mean longitude at J2000 (deg; arbitrary where not tabulated).
 * The Moon's L0 and rate are its mean longitude; the others only need a plausible phase.
 * equator: moons that orbit in the parent's equatorial plane (pole RA/Dec), like Phobos and Deimos.
 * Phases (L0) of the outer moons are plausible, not ephemeris-grade: a map needs where the moon could be, not where it is.
 */
export const MOONS = {
  moon: { parent: "earth", a: 384_400, P: 27.321661, L0: 218.3165, I: 5.145 },
  phobos: { parent: "mars", a: 9_376, P: 0.31891023, L0: 35, equator: [317.68, 52.89] },
  deimos: { parent: "mars", a: 23_463.2, P: 1.263, L0: 210, equator: [317.68, 52.89] },
  io: { parent: "jupiter", a: 421_700, P: 1.769138, L0: 106, equator: [268.06, 64.5] },
  europa: { parent: "jupiter", a: 671_034, P: 3.551181, L0: 176, equator: [268.06, 64.5] },
  ganymede: { parent: "jupiter", a: 1_070_412, P: 7.154553, L0: 121, equator: [268.06, 64.5] },
  callisto: { parent: "jupiter", a: 1_882_709, P: 16.689018, L0: 85, equator: [268.06, 64.5] },
  titan: { parent: "saturn", a: 1_221_870, P: 15.945421, L0: 15, equator: [40.59, 83.54] },
  enceladus: { parent: "saturn", a: 237_948, P: 1.370218, L0: 200, equator: [40.59, 83.54] },
  /** Retrograde, about 157° to Neptune's equator: drawn in the equatorial plane, running backwards. */
  triton: { parent: "neptune", a: 354_759, P: -5.876854, L0: 60, equator: [299.36, 43.46] },
  charon: { parent: "pluto", a: 19_591, P: 6.3872304, L0: 0, equator: [132.99, -6.16] }
};

/** Earth/Moon mass ratio, to put the Earth at its place relative to the barycentre. */
export const EARTH_MOON_MASS_RATIO = 81.30056;
