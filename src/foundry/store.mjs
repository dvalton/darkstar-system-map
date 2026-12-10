/**
 * Astrogation: where the data lives in a Foundry world. Same scheme as the Contact Index.
 *
 * - Master (GM only): a JournalEntry in a world compendium whose ownership is GM-only, holding every site with GM
 *   notes and visibility. If the compendium can't be created, a GM-only world journal is used (weaker: world documents
 *   reach every client).
 * - Published copy: a world JournalEntry everyone can observe; page "index" holds forPlayers(sites): no hidden sites,
 *   signals as bare positions, no GM notes.
 * - Party position: the Campaign Setting's "partyPlace" setting, shared by the three Darkstar modules.
 * - Session markers: a world setting, visible to everyone.
 */
import { PLACES } from "../data/places.mjs";
import { forPlayers } from "../data/sites.mjs";
import { julianDate } from "../ephemeris/ephemeris.mjs";
import { BODY } from "../data/bodies.mjs";
import { readThreat } from "../data/threat.mjs";

export const MOD = "darkstar-system-map";
export const CS = "darkstar-campaign-setting";
const PACK_NAME = "astrogation-gm";
const FLAG = "astrogation";
const OBS = 2, NONE = 0, INHERIT = -1;
export const SCHEMA = 1;

export const isLeadGM = () => game.user.isGM && (game.users.activeGM?.isSelf ?? true);
const marker = (doc) => doc?.getFlag?.(MOD, FLAG);
const clone = (v) => (globalThis.structuredClone ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

/* ------------------------------------------------------------------ settings */

export function registerSettings() {
  const s = (key, o) => game.settings.register(MOD, key, o);
  s("autoLevel", { scope: "client", config: false, type: String, default: "" }); // where "auto" settled on this computer
  s("quality", { name: "DSM.Setting.quality", hint: "DSM.Setting.qualityHint", scope: "client", config: true, type: String, default: "auto",
    choices: { auto: "DSM.Quality.auto", low: "DSM.Quality.low", medium: "DSM.Quality.medium", high: "DSM.Quality.high" } });
  s("autoOpen", { name: "DSM.Setting.autoOpen", hint: "DSM.Setting.autoOpenHint", scope: "client", config: true, type: Boolean, default: true });
  s("defaultScale", { name: "DSM.Setting.scale", hint: "DSM.Setting.scaleHint", scope: "world", config: true, type: String, default: "narrative",
    choices: { narrative: "DSM.Scale.narrative", real: "DSM.Scale.real" } });
  s("markers", { scope: "world", config: false, type: Array, default: [], onChange: () => Hooks.callAll(`${MOD}.markers`) });
  s("seeded", { scope: "world", config: false, type: Boolean, default: false });
}

/* ------------------------------------------------------------------ sites: master (GM) */

/** Keep stored sites well formed, whatever an older version or a hand edit left. */
export function normalizePlace(p = {}) {
  const vis = ["revealed", "signal", "hidden"].includes(p.visibility) ? p.visibility : "revealed";
  const out = {
    id: String(p.id || foundryRandomId()), name: String(p.name ?? "Unnamed site"), faction: String(p.faction ?? "other"),
    anchor: { ...(p.anchor ?? { type: "none", body: "earth" }) }, visibility: vis, summary: String(p.summary ?? "")
  };
  for (const k of ["population", "gmNote", "kind", "image"]) if (p[k]) out[k] = String(p[k]);
  if (p.proposed) out.proposed = true;
  if (Array.isArray(p.contacts) && p.contacts.length) out.contacts = p.contacts.map(String);
  return out;
}

function foundryRandomId() { return globalThis.foundry?.utils?.randomID?.(12) ?? Math.random().toString(36).slice(2, 14); }

async function masterPack() {
  let pack = game.packs.get(`world.${PACK_NAME}`);
  if (pack || !game.user.isGM) return pack ?? null;
  const CC = foundry.documents?.collections?.CompendiumCollection ?? globalThis.CompendiumCollection;
  try {
    pack = await CC.createCompendium({ name: PACK_NAME, label: "Astrogation (GM)", type: "JournalEntry", package: "world" });
    await pack.configure({ ownership: { PLAYER: "NONE", TRUSTED: "NONE", ASSISTANT: "OWNER" }, locked: false });
    return pack;
  } catch (err) {
    console.warn(`${MOD} | Astrogation: compendium not available`, err);
    return null;
  }
}

let masterDoc = null, masterLoading = null;

/**
 * The master list's document. Only one lookup runs at a time: two at once (the first-run setup and a hook reacting to
 * it) used to create two "Master" documents, and a reload could then pick the empty one.
 */
export function master() {
  if (!game.user.isGM) return Promise.resolve(null);
  if (masterDoc && !masterDoc._destroyed) return Promise.resolve(masterDoc);
  masterLoading ??= findMaster().finally(() => { masterLoading = null; });
  return masterLoading;
}

/** Where saves went last: the Master with sites, most recently modified (older versions could leave a stray empty one). */
export function pickMaster(docs) {
  const n = (d) => (d.getFlag(MOD, "places") ?? []).length;
  const t = (d) => d._stats?.modifiedTime ?? d._stats?.createdTime ?? 0;
  return [...docs].sort((a, b) => (n(b) > 0) - (n(a) > 0) || t(b) - t(a) || n(b) - n(a))[0] ?? null;
}

async function findMaster() {
  const pack = await masterPack();
  if (pack) {
    await pack.getIndex();
    const entries = pack.index.filter((e) => e.name === "Master");
    const docs = (await Promise.all(entries.map((e) => pack.getDocument(e._id)))).filter(Boolean);
    if (docs.length > 1) console.warn(`${MOD} | ${docs.length} "Master" documents in the Astrogation (GM) compendium; using the one with the latest sites`);
    masterDoc = pickMaster(docs)
      ?? await JournalEntry.create({ name: "Master", flags: { [MOD]: { [FLAG]: "master", places: [], schema: SCHEMA } } }, { pack: pack.collection });
    return masterDoc;
  }
  ui.notifications?.warn(game.i18n.localize("DSM.Storage.weak"));
  masterDoc = pickMaster(game.journal.filter((j) => marker(j) === "master-fallback"))
    ?? await JournalEntry.create({ name: "Astrogation (GM)", ownership: { default: NONE },
      flags: { [MOD]: { [FLAG]: "master-fallback", places: [], schema: SCHEMA } } });
  return masterDoc;
}

export async function loadPlaces() {
  const doc = await master();
  return (doc?.getFlag(MOD, "places") ?? []).map(normalizePlace);
}

/* ------------------------------------------------------------------ sites: published copy */

export const publicJournal = () => game.journal.find((j) => marker(j) === "public") ?? null;
export const indexPage = () => publicJournal()?.pages.find((p) => p.getFlag(MOD, "page") === "index") ?? null;

/** Lead GM: make sure the public journal and its index page exist. */
export async function ensurePublic() {
  if (!isLeadGM()) return publicJournal();
  let j = publicJournal();
  if (!j) j = await JournalEntry.create({ name: "Astrogation", ownership: { default: OBS }, flags: { [MOD]: { [FLAG]: "public" } } });
  if (!j.pages.find((p) => p.getFlag(MOD, "page") === "index")) {
    await j.createEmbeddedDocuments("JournalEntryPage", [{ name: "Index", type: "text", text: { content: "" }, ownership: { default: INHERIT },
      flags: { [MOD]: { page: "index", data: { places: [] } } } }]);
  }
  return j;
}

export async function publish(list) {
  await ensurePublic();
  const idx = indexPage();
  if (!idx) return;
  await idx.update({ [`flags.${MOD}.data`]: { places: forPlayers(list.map(normalizePlace)), schema: SCHEMA } });
}

/**
 * The players' copy. Until a GM has opened the world with the module once (nothing published yet), players see the
 * setting's public sites, as a GM would publish them.
 */
export const publishedPlaces = () => {
  const data = indexPage()?.getFlag(MOD, "data");
  return data ? (data.places ?? []).map((p) => clone(p)) : forPlayers(PLACES.map(normalizePlace));
};

/** GM: save the master list and republish the players' copy. */
export async function savePlaces(list) {
  const clean = list.map(normalizePlace);
  const doc = await master();
  await doc.update({ [`flags.${MOD}.places`]: clean, [`flags.${MOD}.schema`]: SCHEMA });
  await publish(clean);
  return clean;
}

/** First run (lead GM): the 36 approved sites become the master list. */
export async function seed() {
  if (!isLeadGM()) return false;
  const existing = await loadPlaces();
  // an empty master list after seeding means it was lost (a deleted compendium, or the stray empty "Master" of 0.x-1.0):
  // the setting's sites come back; a GM who wants none can hide them
  if (game.settings.get(MOD, "seeded") && existing.length) return false;
  if (!existing.length) await savePlaces(PLACES.map((p) => { const { party, ...rest } = p; void party; return rest; }));
  else await publish(existing);
  await game.settings.set(MOD, "seeded", true);
  return true;
}

/** Renamed sites (old id → new id and the old default name). Applied once to the GM's list by the lead GM. */
const RENAMED = { "helious-habitat": { id: "helios-habitat", from: "Helious O'Neill Habitat", name: "Helios O'Neill Habitat" } };

/** Lead GM: carry renamed sites over in the master list, the party's place and session markers. */
export async function migrate() {
  if (!isLeadGM()) return false;
  const list = await loadPlaces();
  let next = list, changed = false;
  if (list.some((p) => RENAMED[p.id])) {
    // Helios was once also a DSC station at Venus: the GM settled it as the habitat between Earth and Mars.
    next = next.filter((p) => !(p.id === "helios-habitat" && p.anchor?.body === "venus")).map((p) => {
      const r = RENAMED[p.id];
      return r ? { ...p, id: r.id, name: p.name === r.from ? r.name : p.name } : p;
    });
    changed = true;
    const party = readParty();
    const r = party?.site && RENAMED[party.site];
    if (r) await writeParty({ ...party, site: r.id, label: party.label === r.from ? r.name : party.label });
  }
  // 1.0: setting sites learn their kind (the dossier's drawing); the GM's own edits stay
  const kinds = Object.fromEntries(PLACES.map((p) => [p.id, p.kind]));
  next = next.map((p) => (!p.kind && kinds[p.id] ? ((changed = true), { ...p, kind: kinds[p.id] }) : p));
  if (changed) await savePlaces(next);
  return changed;
}

/** What this user may see: the GM's master list, or the published copy. */
export const viewerPlaces = async () => (game.user.isGM ? loadPlaces() : publishedPlaces());

/* ------------------------------------------------------------------ session markers */

export const getMarkers = () => (game.settings.get(MOD, "markers") ?? []).map((m) => ({ ...m, marker: true, visibility: "revealed", faction: "other" }));
export async function setMarkers(list) { if (game.user.isGM) await game.settings.set(MOD, "markers", list.map(({ marker: _m, visibility: _v, faction: _f, ...m }) => m)); }

/* ------------------------------------------------------------------ party */

/** The party's place: { label, body, site }. The Campaign Setting owns it (a scene flag can override it there). */
export function readParty() {
  const api = game.modules.get(CS)?.api;
  const p = api?.party?.get?.() ?? game.settings.get(CS, "partyPlace") ?? {};
  return { label: p.label ?? "Earth", body: p.body ?? "earth", site: p.site ?? null };
}

/** GM: move the party. body is the world the Campaign Setting measures lag from (a planet, or null). */
export async function writeParty({ label, body, site = null }) {
  if (!game.user.isGM) return;
  const api = game.modules.get(CS)?.api;
  if (api?.party?.set) return api.party.set({ label, body, site });
  await game.settings.set(CS, "partyPlace", { label, body, site, fromScene: false });
}

/** The planet a body belongs to (a moon's parent), as the Campaign Setting knows bodies. */
export function lagBody(bodyId) {
  if (!bodyId) return null;
  const b = BODY[bodyId];
  return b?.parent ?? bodyId;
}

/* ------------------------------------------------------------------ contacts (Contact Index) */

/**
 * Contacts with what this user may know of them, shaped for the map: { id, name, role, img, faction, place }.
 * GM: the full list. Players: the published projections (a redacted place is no place).
 */
export async function loadContacts() {
  const api = game.modules.get(CS)?.api?.contacts;
  // Campaign Setting 1.9+: its own cards (status, attitude, trust…), exactly as the Contact Index shows them to this user
  if (api?.cards) {
    const cards = (await api.cards()) ?? [];
    return cards.map((c) => ({ id: c.id, name: c.name, role: c.role ?? "", img: c.img ?? "", status: c.status ?? "active", place: { ...(c.place ?? {}) }, html: c.html ?? "" }));
  }
  if (!api?.list) return [];
  const list = (await api.list()) ?? [];
  return list.filter((c) => !c.hidden).map((c) => {
    if (!c.fields) return { id: c.id, name: c.name, role: c.role ?? "", img: c.img ?? "", faction: c.faction, place: { ...(c.place ?? {}) } };
    const v = (k) => c.fields[k]?.value ?? null;
    return { id: c.id, name: c.name, role: v("role") ?? "", img: c.img ?? "", faction: v("faction"), place: { ...(v("place") ?? {}) } };
  });
}

/* ------------------------------------------------------------------ the world's date */

/** The game date from Simple Calendar or the core calendar (same rule as the Campaign Setting). */
export function gameDate() {
  const sc = globalThis.SimpleCalendar?.api;
  try {
    if (sc?.timestamp && sc?.timestampToDate) {
      const d = sc.timestampToDate(sc.timestamp());
      if (d && Number.isFinite(d.year)) return { year: d.year, month: d.month + 1, day: d.day + 1, hour: d.hour ?? 12, minute: d.minute ?? 0 };
    }
  } catch { /* fall through to the core calendar */ }
  const cal = game.time?.calendar;
  const c = cal?.timeToComponents?.(game.time.worldTime);
  const zero = Number.isFinite(cal?.years?.yearZero) ? cal.years.yearZero : 0;
  if (c) return { year: c.year + zero, month: (c.month ?? 0) + 1, day: (c.dayOfMonth ?? 0) + 1, hour: c.hour ?? 12, minute: c.minute ?? 0 };
  return { year: 2526, month: 1, day: 1, hour: 12, minute: 0 };
}

export const worldJd = () => julianDate(gameDate());

/* ------------------------------------------------------------------ threat: the Solar Line's PUBLISHED forecast only */

export const SL = "darkstar-solar-line";
/** Settings of the Solar Line this map may read. Its private schedule (privateUser/privateBrowser) is never touched. */
export const SL_READS = Object.freeze(["public", "hudVisible"]);

/** The projection the party sees on the Solar Line strip, or null. Players get nothing while the GM hides the strip. */
export function solarProjection() {
  if (!game.modules.get(SL)?.active) return null;
  const get = (k) => { try { return game.settings.get(SL, k); } catch { return undefined; } };
  if (!game.user.isGM && get("hudVisible") === false) return null;
  return get("public") ?? null;
}

/** Solar Line instants are world-time seconds: place them on the map's calendar through the world clock. */
export const worldToJd = (t) => worldJd() + (t - (game.time?.worldTime ?? 0)) / 86400;
export const loadThreat = () => readThreat(solarProjection(), worldToJd);
