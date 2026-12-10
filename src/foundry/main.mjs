/**
 * Darkstar System Map — Foundry entry point. Settings, the scene-control button and keybinding, first-run seeding,
 * the public API, the socket, and the hooks that keep an open map live (sites, contacts, party, world clock).
 */
import { Astrogation, siteChoices } from "./app.mjs";
import { MOD, CS, SL, registerSettings, seed, migrate, ensurePublic, isLeadGM, writeParty, lagBody, viewerPlaces, publishedPlaces, worldJd } from "./store.mjs";
import { BODY } from "../data/bodies.mjs";
import { endpointPosition, planRoute } from "../ephemeris/navigation.mjs";
import { distance, lightSeconds, julianDate } from "../ephemeris/ephemeris.mjs";

const L = (k) => game.i18n.localize(`DSM.${k}`);
const open = () => Astrogation.open();
const live = () => (Astrogation.instance?.ctl ? Astrogation.instance : null);
let debounce = {};
let siteCache = [], placeCache = [];
/** Sites other modules can offer (the Contact Index's place list): kept fresh so they can read it synchronously. */
async function refreshSiteCache() {
  try {
    placeCache = (game.user.isGM ? await viewerPlaces() : publishedPlaces()).filter((p) => p.name && p.anchor && p.anchor.type !== "none");
    siteCache = await siteChoices();
  } catch { /* keep the last list */ }
}
/** A body id or a site id this user may see → an endpoint for the ephemeris. */
const endpointOf = (id) => {
  if (BODY[id]) return { kind: "body", id };
  const place = placeCache.find((p) => p.id === id);
  return place ? { kind: "site", place } : null;
};
/** A Julian date, a { year, month, day, hour } date, or nothing (the world's date). */
const jdOf = (when) => (typeof when === "number" ? when : when && typeof when === "object" ? julianDate(when) : worldJd());
const later = (key, fn, ms = 200) => { clearTimeout(debounce[key]); debounce[key] = setTimeout(fn, ms); };

Hooks.once("init", () => {
  registerSettings();
  game.keybindings?.register(MOD, "open", {
    name: "DSM.Key.open", editable: [{ key: "KeyM", modifiers: ["Shift"] }],
    onDown: () => { if (game.ready) open(); return true; }
  });
});

Hooks.on("getSceneControlButtons", (controls) => {
  const tokens = controls.tokens ?? controls.find?.((c) => c.name === "token");
  if (!tokens) return;
  const tool = { name: "dsm-astrogation", title: "DSM.Title", icon: "fa-solid fa-satellite", button: true, order: 97, visible: true,
    onChange: () => open(), onClick: () => open() };
  if (Array.isArray(tokens.tools)) tokens.tools.push(tool);
  else tokens.tools[tool.name] = tool;
});

Hooks.once("ready", async () => {
  const mod = game.modules.get(MOD);
  mod.api = Object.freeze({
    open,
    /** Fly an open map (opening it if needed) to a body id or a site id. */
    focus: async (id) => { const app = await open(); app.ctl?.action(app.map?.bodies.has(id) ? "focus" : "site", id); },
    /** GM: send the current view to every player. */
    showAll: () => { if (game.user.isGM) live()?.host().showall(); },
    /** GM: the full-screen session opening for everyone (opens the map first if needed). */
    opening: async () => { if (!game.user.isGM) return; const app = await open(); app.host().opening(); },
    /** GM: move the party to a site id or body id. */
    setPartyLocation: async (id) => {
      if (!game.user.isGM) return;
      const s = (await siteChoices()).find((x) => x.id === id);
      if (s) return writeParty({ label: s.name, body: s.body, site: s.id });
      if (BODY[id]) return writeParty({ label: BODY[id].name, body: lagBody(id), site: null });
    },
    /** Sites a contact or the party can be placed at: [{ id, name, body, visibility }] (body: the planet lag is measured from). */
    sites: () => siteCache.map((x) => ({ ...x })),
    /** Open the map with the light ruler ("ruler") or the planner ("planner") between two bodies or sites (ids). */
    measure: async (from, to, { tool = "ruler", g, when } = {}) => {
      const app = await open();
      app.ctl?.measure(tool === "planner" ? "planner" : "ruler", from, to, { gees: g, jd: when ? jdOf(when) : undefined });
      return app;
    },
    /** Light lag between two bodies or sites (ids) at a date: { seconds, au }, or null if either is unknown here. */
    lag: (from, to, when) => {
      const a = endpointOf(from), b = endpointOf(to);
      if (!a || !b) return null;
      const jd = jdOf(when), au = distance(endpointPosition(a, jd), endpointPosition(b, jd));
      return { seconds: lightSeconds(au), au };
    },
    /** A flip-and-burn trip at g gees to a moving target: { seconds, flip, peakKmS, dvKmS, au, arrivalJd }, or null. */
    travel: (from, to, g = 0.1, when) => {
      const a = endpointOf(from), b = endpointOf(to);
      if (!a || !b || !(g > 0)) return null;
      const p = planRoute(a, b, jdOf(when), g);
      return { seconds: p.seconds, flip: p.flip, peakKmS: p.peakKmS, dvKmS: p.dvKmS, au: p.au, arrivalJd: p.arrivalJd };
    }
  });
  if (!game.modules.get(CS)?.active) {
    ui.notifications.error(L("NeedsCampaignSetting"), { permanent: true });
    return;
  }
  if (isLeadGM()) {
    try { await ensurePublic(); await seed(); await migrate(); } catch (err) { console.error(`${MOD} | first-run setup failed`, err); }
  }
  await refreshSiteCache();
  game.socket?.on(`module.${MOD}`, async (msg) => {
    if (!["show", "opening"].includes(msg?.type) || game.user.isGM) return;
    if (!live() && !game.settings.get(MOD, "autoOpen")) { ui.notifications.info(L("ShowAll.received")); return; }
    const app = await open();
    if (msg.type === "opening") app.runOpening(msg.spec);
    else app.applyView(msg.view);
  });
});

/* ------------------------------------------------------------------ keep an open map live */

const isOurs = (doc) => !!(doc?.getFlag?.(MOD, "astrogation") || doc?.parent?.getFlag?.(MOD, "astrogation"));
const isContacts = (doc) => !!(doc?.getFlag?.(CS, "contactIndex") || doc?.parent?.getFlag?.(CS, "contactIndex"));
const onDoc = (doc) => {
  if (isOurs(doc)) later("cache", refreshSiteCache, 300);
  if (!live()) return;
  if (isOurs(doc)) later("sites", () => live()?.refreshSites());
  if (isContacts(doc)) later("contacts", () => live()?.refreshContacts(), 250);
};
for (const h of ["updateJournalEntry", "updateJournalEntryPage", "createJournalEntryPage", "deleteJournalEntryPage"]) Hooks.on(h, onDoc);

Hooks.on(`${MOD}.markers`, () => later("sites", () => live()?.refreshSites()));
Hooks.on("updateSetting", (setting) => {
  if (setting.key === `${CS}.partyPlace`) later("party", () => live()?.refreshParty());
  // the Solar Line published a new forecast to the party, or showed/hid its strip
  if (setting.key === `${SL}.public` || setting.key === `${SL}.hudVisible`) later("threat", () => live()?.refreshThreat(), 100);
});
Hooks.on("updateWorldTime", () => later("clock", () => live()?.refreshClock(), 100));
Hooks.on("canvasReady", () => later("party", () => live()?.refreshParty())); // a scene can carry the party's place
