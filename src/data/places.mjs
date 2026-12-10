/**
 * Sites of 2526–2529. Pure data. Text from the Campaign Setting journals ("Places of Interest",
 * "The World of 2526"), or from the GM where marked.
 *
 * anchor (see sites.mjs):
 *   surface   { body, lat, lon }                         planetocentric, east longitude
 *   orbit     { body, altKm, inc?, node?, phase?, sync? }  sync: stays over longitude `phase` (geostationary…)
 *   lagrange  { body, point: "L1"|"L2"|"L4"|"L5", of }     of "sun": Sun–body point; of a moon id: body–moon point
 *   helio     { a, e?, inc?, node?, lambda0 }              own orbit around the Sun (au, deg; λ at J2000)
 *   terminator{ body, side: "dusk"|"dawn" }               rides the day–night line
 *   free      { au: [x, y, z] }                            fixed point, ecliptic J2000
 *   none      { body }                                     no marker: listed in the body's dossier
 * proposed: the guides do not give this anchor; the GM approved it as a proposal (stage 2 table).
 * visibility for players: "revealed" | "signal" (redacted marker, no name) | "hidden" (GM only).
 */
export const PLACES = [
  // ---------------------------------------------------------------- Earth and its neighbourhood
  { id: "arecibo-hq", name: "Arecibo HQ", kind: "dish", faction: "dsc", anchor: { type: "surface", body: "earth", lat: 18.34, lon: -66.75 }, visibility: "revealed",
    summary: "Headquarters of the Darkstar Collective. Strategic briefings, Internal Security and the chaplaincy work from here." },
  { id: "aster-house", name: "Aster House", kind: "dome", faction: "dsc", anchor: { type: "surface", body: "earth", lat: 46.2, lon: 6.15 }, visibility: "revealed",
    summary: "DSC: diplomatic-looking residence in the Geneva Arcology Belt for briefings, shelter and off-record exchanges." },
  { id: "earth-central-archives", name: "Earth Central Archives", kind: "bunker", faction: "federation", population: "50,000 staff", anchor: { type: "none", body: "earth" }, proposed: true, visibility: "revealed",
    summary: "Underground network spanning continents. All human knowledge and consciousness preservation archives." },
  { id: "recovered-rainforests", name: "Earth's Recovered Rainforests", kind: "dome", faction: "culture", anchor: { type: "surface", body: "earth", lat: -3, lon: -60 }, proposed: true, visibility: "revealed",
    summary: "Heritage sites of the great restoration; zero-tech retreats." },
  { id: "new-shanghai", name: "New Shanghai Orbital Station", kind: "station", faction: "media", population: "5 million", anchor: { type: "orbit", body: "earth", altKm: 35_786, sync: true, phase: 121.5 }, proposed: true, visibility: "revealed",
    summary: "Largest commercial hub in Earth orbit; the Media Quarter broadcasts from here." },
  { id: "andromeda-station", name: "Andromeda Station", kind: "station", faction: "science", anchor: { type: "orbit", body: "earth", altKm: 35_786, sync: true, phase: -20 }, proposed: true, visibility: "revealed",
    summary: "Rival of New Shanghai. Cutting-edge technology and IACA-overseen AI research." },
  { id: "temporal-observatory", name: "The Temporal Observatory", kind: "dish", faction: "science", anchor: { type: "lagrange", body: "earth", point: "L2", of: "sun" }, proposed: true, visibility: "revealed",
    summary: "Studies time, causality and the foundations of reality; witchwarper origins may be understood here." },
  { id: "solar-collection-grid", name: "The Solar Collection Grid", kind: "collector", faction: "industry", anchor: { type: "lagrange", body: "earth", point: "L1", of: "sun" }, proposed: true, visibility: "revealed",
    summary: "Between Earth and the Sun: the power source of civilisation, visible from Earth." },
  { id: "arcadian-habitat", name: "The Arcadian Habitat (O'Neill #7)", kind: "cylinder", faction: "culture", population: "800,000", anchor: { type: "lagrange", body: "earth", point: "L5", of: "sun" }, proposed: true, visibility: "revealed",
    summary: "Artistic hub: galleries, consciousness art museums, experimental music, philosophy forums and the Grand Theatre Complex." },
  { id: "odyssey-yards", name: "Odyssey Yards", kind: "yard", faction: "federation", anchor: { type: "lagrange", body: "earth", point: "L4", of: "sun" }, proposed: true, visibility: "revealed",
    summary: "Generation-ship shipyard of the Interstellar Expansion Initiative. The Odyssey, bound for Alpha Centauri with about 10,000 people, is nearly complete." },
  { id: "luna-one", name: "Luna One", kind: "dome", faction: "industry", anchor: { type: "surface", body: "moon", lat: -89.9, lon: 0 }, proposed: true, visibility: "revealed",
    summary: "The Moon's largest settlement and Earth–Mars transport hub, with a busy underbelly." },
  { id: "glass-array-annex", name: "The Glass Array Annex", kind: "dish", faction: "dsc", anchor: { type: "surface", body: "moon", lat: -5.9, lon: 179.4 }, proposed: true, visibility: "revealed",
    summary: "DSC: high-sensitivity verification and deep-signal review on the lunar far side." },
  { id: "tycho", name: "Tycho", kind: "ring", faction: "industry", anchor: { type: "orbit", body: "moon", altKm: 120, inc: 43, node: -11, phase: 30 }, proposed: true, visibility: "revealed",
    summary: "A large station that uses spin gravity." },
  { id: "terrace-resorts", name: "The Terrace Resorts (O'Neill #3)", kind: "cylinder", faction: "culture", anchor: { type: "lagrange", body: "earth", point: "L5", of: "moon" }, proposed: true, visibility: "revealed",
    summary: "Luxury habitat with zero-g pools and private consciousness recording suites." },
  { id: "helios-habitat", name: "Helios O'Neill Habitat", kind: "cylinder", faction: "media", anchor: { type: "helio", a: 1.25, inc: 0.6, node: 40, lambda0: 72 }, proposed: true, visibility: "revealed",
    contacts: ["james-okoye"], gmNote: "Added by the GM in stage 2.",
    summary: "O'Neill habitat on its own orbit between Earth and Mars: a megalopolis, and home of the studios of James Okoye's The Expansion Files." },

  // ---------------------------------------------------------------- Mars
  { id: "dsc-mars-orbit-base", name: "DSC Mars Orbit Base", kind: "station", faction: "dsc", anchor: { type: "orbit", body: "mars", altKm: 400, inc: 25, node: 30, phase: 0 }, proposed: true, visibility: "revealed",
    party: true, gmNote: "Added by the GM in stage 2: the cell's starting post.",
    summary: "DSC base in low Mars orbit, with quick, easy access to the surface. The cell's post at the start of the campaign." },
  { id: "mars-central-station", name: "Mars Central Station", kind: "dome", faction: "mars", population: "500 million", anchor: { type: "surface", body: "mars", lat: 21, lon: -50 }, proposed: true, visibility: "revealed",
    summary: "Administrative capital of Mars; hotbed of Earth–Mars tension." },
  { id: "the-spire", name: "The Spire", kind: "tower", faction: "faith", anchor: { type: "surface", body: "mars", lat: 0.8, lon: -113.4 }, proposed: true, visibility: "revealed",
    summary: "50 km tall, the tallest structure ever built. Sacred to Cosmists." },
  { id: "valles-marineris", name: "Valles Marineris Mining Settlement", kind: "mine", faction: "mars", population: "2 million", anchor: { type: "surface", body: "mars", lat: -10, lon: -72 }, visibility: "revealed",
    summary: "Working-class heart of the Martian economy: the richest deposits, the most accidents, the strongest unions and the most resistance to Earth." },
  { id: "khepri-vault", name: "Khepri Vault", kind: "bunker", faction: "dsc", anchor: { type: "surface", body: "mars", lat: -7, lon: -102 }, visibility: "revealed",
    summary: "DSC: continuity site for archives, secured research and preservation, in the Noctis Network." },
  { id: "genesis-project", name: "The Genesis Project", kind: "bunker", faction: "science", anchor: { type: "surface", body: "mars", lat: -38, lon: -58 }, proposed: true, visibility: "signal",
    summary: "Underground Mars. Officially doesn't exist; classified consciousness and genetic research." },
  { id: "halo-fortress", name: "The Halo Fortress", kind: "station", faction: "military", anchor: { type: "orbit", body: "mars", altKm: 17_032, sync: true, phase: 5 }, proposed: true, visibility: "revealed",
    summary: "Primary military space command in Mars orbit; access restricted." },
  { id: "prophets-cathedral", name: "The Prophet's Cathedral", kind: "ring", faction: "faith", anchor: { type: "orbit", body: "mars", altKm: 1_200, inc: 90, node: -110, phase: 90 }, proposed: true, visibility: "hidden",
    summary: "Secret orbital site of Cosmist pilgrimage." },

  // ---------------------------------------------------------------- inner system
  { id: "perihelion-lab-nine", name: "Perihelion Lab Nine", kind: "rail", faction: "dsc", anchor: { type: "terminator", body: "mercury", side: "dusk" }, visibility: "revealed",
    summary: "DSC: mobile research facility on the Mercury Twilight Rail, for prototypes and containment-sensitive projects. It rides the day–night line." },
  { id: "void-crucible", name: "The Void Crucible", kind: "asteroid", faction: "faith", anchor: { type: "helio", a: 0.3, e: 0.08, inc: 6, node: 110, lambda0: 200 }, proposed: true, visibility: "revealed",
    summary: "Remote high-radiation asteroids. Extreme tourism and solarian awakening; high mortality." },

  // ---------------------------------------------------------------- the Belt
  { id: "port-ceres", name: "Port Ceres", kind: "station", faction: "industry", population: "600 million", anchor: { type: "orbit", body: "ceres", altKm: 1_500, phase: 0 }, proposed: true, visibility: "revealed",
    summary: "Largest Belt station. Frontier, lawless, barter-friendly." },
  { id: "quiet-dock", name: "The Quiet Dock", kind: "station", faction: "dsc", anchor: { type: "orbit", body: "ceres", altKm: 800, inc: 10, phase: 180 }, visibility: "revealed",
    summary: "DSC: freight node on the Ceres Transfer Ring, hidden in routine shipping; secure cargo and witness hand-offs." },
  { id: "void-monastery", name: "The Void Monastery", kind: "asteroid", faction: "faith", population: "1,000 monks", anchor: { type: "lagrange", body: "jupiter", point: "L5", of: "sun" }, proposed: true, visibility: "revealed",
    summary: "Remote asteroid among Jupiter's trailing Trojans. Centre of Void Mysticism." },
  { id: "wreck-1", name: "Shipwreck: Belt sector 2.4", kind: "wreck", faction: "other", anchor: { type: "helio", a: 2.41, e: 0.11, inc: 4, node: 60, lambda0: 300 }, proposed: true, visibility: "revealed",
    summary: "Asteroid Belt derelict of an earlier, failed expansion attempt." },
  { id: "wreck-2", name: "Shipwreck: Belt sector 2.7", kind: "wreck", faction: "other", anchor: { type: "helio", a: 2.72, e: 0.06, inc: 9, node: 210, lambda0: 140 }, proposed: true, visibility: "revealed",
    summary: "Asteroid Belt derelict of an earlier, failed expansion attempt." },
  { id: "wreck-3", name: "Shipwreck: Belt sector 3.1", kind: "wreck", faction: "other", anchor: { type: "helio", a: 3.08, e: 0.14, inc: 12, node: 330, lambda0: 20 }, proposed: true, visibility: "revealed",
    summary: "Asteroid Belt derelict of an earlier, failed expansion attempt." },

  // ---------------------------------------------------------------- outer system
  { id: "jupiter-europa", name: "Jupiter Research Station: Europa", kind: "station", faction: "science", anchor: { type: "orbit", body: "europa", altKm: 900, inc: 60, phase: 0 }, proposed: true, visibility: "revealed",
    summary: "One of the Jupiter research stations: ocean studies under Europa's ice." },
  { id: "jupiter-ganymede", name: "Jupiter Research Station: Ganymede", kind: "station", faction: "science", anchor: { type: "orbit", body: "ganymede", altKm: 1_500, inc: 20, phase: 120 }, proposed: true, visibility: "revealed",
    summary: "One of the Jupiter research stations, sheltered by Ganymede's magnetic field." },
  { id: "rings-manufacturing", name: "The Rings Manufacturing Complex", kind: "yard", faction: "industry", population: "100,000 shift workers", anchor: { type: "orbit", body: "saturn", altKm: 41_768, phase: 40 }, visibility: "revealed",
    summary: "Zero-g manufacturing in Saturn's rings, impossible elsewhere; dangerous, cutting-edge and very well paid." },
  { id: "rings-tourist", name: "Saturn's Rings Tourist Complex", kind: "ring", faction: "culture", anchor: { type: "orbit", body: "saturn", altKm: 81_768, inc: 0.4, phase: 200 }, proposed: true, visibility: "revealed",
    summary: "Adventure tourism: observation domes, zero-g climbing, void-racing." },
  { id: "academy-outer-campus", name: "The Academy's Outer Campus", kind: "station", faction: "science", anchor: { type: "orbit", body: "triton", altKm: 2_000, inc: 30, phase: 0 }, proposed: true, visibility: "hidden",
    summary: "Classified remote station for consciousness and solarian research." }
];

/** What the setting says of each world, for its dossier. */
export const BODY_INFO = {
  earth: { population: "About 6 billion", summary: "Restored after centuries of damage; the cultural and historical centre, home of most Solar Federation administration.",
    notes: ["Memory Palace Museums in every major settlement.", "The Digital Archive: distributed backup of all consciousness backups."] },
  moon: { population: "About 1.2 billion", summary: "Underground cities: mining, research and low-gravity manufacturing." },
  mars: { population: "About 3 billion", summary: "Four centuries of terraformation produced breathable air, oceans and vast farmland. Young, ambitious and increasingly assertive about autonomy." },
  ceres: { population: "Belt: about 1.8 billion", summary: "The Asteroid Belt: thousands of settlements, humanity's economic engine." },
  jupiter: { population: "Jupiter and Saturn: about 2 billion", summary: "Research stations and exploration bases." },
  saturn: { population: "Jupiter and Saturn: about 2 billion", summary: "Research stations, exploration bases and zero-g manufacturing in the rings." }
};

export const PLACE = Object.fromEntries(PLACES.map((p) => [p.id, p]));
