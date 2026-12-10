/**
 * Darkstar System Map — Foundry entry point. Settings, the scene-control button and keybinding, first-run seeding,
 * the public API, the socket, and the hooks that keep an open map live (sites, contacts, party, world clock).
 */
import { Astrogation, siteChoices } from "./app.mjs";
import { MOD, CS, registerSettings, seed, ensurePublic, isLeadGM, writeParty, lagBody } from "./store.mjs";
import { BODY } from "../data/bodies.mjs";

const L = (k) => game.i18n.localize(`DSM.${k}`);
const open = () => Astrogation.open();
const live = () => (Astrogation.instance?.ctl ? Astrogation.instance : null);
let debounce = {};
let siteCache = [];
/** Sites other modules can offer (the Contact Index's place list): kept fresh so they can read it synchronously. */
async function refreshSiteCache() { try { siteCache = await siteChoices(); } catch { /* keep the last list */ } }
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
    /** GM: move the party to a site id or body id. */
    setPartyLocation: async (id) => {
      if (!game.user.isGM) return;
      const s = (await siteChoices()).find((x) => x.id === id);
      if (s) return writeParty({ label: s.name, body: s.body, site: s.id });
      if (BODY[id]) return writeParty({ label: BODY[id].name, body: lagBody(id), site: null });
    },
    /** Sites a contact or the party can be placed at: [{ id, name, body, visibility }] (body: the planet lag is measured from). */
    sites: () => siteCache.map((x) => ({ ...x }))
  });
  if (!game.modules.get(CS)?.active) {
    ui.notifications.error(L("NeedsCampaignSetting"), { permanent: true });
    return;
  }
  if (isLeadGM()) {
    try { await ensurePublic(); await seed(); } catch (err) { console.error(`${MOD} | first-run setup failed`, err); }
  }
  await refreshSiteCache();
  game.socket?.on(`module.${MOD}`, async (msg) => {
    if (msg?.type !== "show" || game.user.isGM) return;
    if (!live() && !game.settings.get(MOD, "autoOpen")) { ui.notifications.info(L("ShowAll.received")); return; }
    const app = await open();
    app.applyView(msg.view);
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
Hooks.on("updateSetting", (setting) => { if (setting.key === `${CS}.partyPlace`) later("party", () => live()?.refreshParty()); });
Hooks.on("updateWorldTime", () => later("clock", () => live()?.refreshClock(), 100));
Hooks.on("canvasReady", () => later("party", () => live()?.refreshParty())); // a scene can carry the party's place
