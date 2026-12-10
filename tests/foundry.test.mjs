/* The Foundry layer against a small fake of Foundry's API (not Foundry itself: only the signatures the module uses). */
import { test } from "node:test";
import assert from "node:assert/strict";

const MOD = "darkstar-system-map", CS = "darkstar-campaign-setting";
const get = (o, path) => path.split(".").reduce((x, k) => x?.[k], o);
function setPath(o, path, v) { const ks = path.split("."); let x = o; for (const k of ks.slice(0, -1)) x = x[k] ??= {}; x[ks.at(-1)] = structuredClone(v); }
let nextId = 1;
class Doc {
  constructor(data, parent) { Object.assign(this, structuredClone(data)); this.id = this._id = data._id ?? `d${nextId++}`; this.parent = parent; this.flags ??= {}; }
  getFlag(scope, key) { return get(this.flags, `${scope}.${key}`); }
  async update(changes) { for (const [k, v] of Object.entries(changes)) setPath(this, k, v); return this; }
}
class Journal extends Doc {
  constructor(data) { super(data); this.pages = Object.assign([], { get: (id) => this.pages.find((p) => p.id === id) }); }
  async createEmbeddedDocuments(_t, arr) { for (const d of arr) this.pages.push(new Doc(d, this)); }
}
const hooks = {}, journals = [], notes = [], sent = [], settings = new Map(), registered = {}, keys = {};
let socketHandler = null;
globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => (hooks[n] ?? []).forEach((f) => f(...a)) };
class AppV2 { constructor() { this.position = {}; } render() { return this; } close() {} setPosition() {} }
globalThis.foundry = { applications: { api: { ApplicationV2: AppV2, DialogV2: { confirm: async () => true, prompt: async () => "Unknown vessel" } } },
  utils: { escapeHTML: (s) => s, randomID: () => `r${nextId++}` },
  documents: { collections: { CompendiumCollection: { createCompendium: async () => { throw new Error("no packs in tests"); } } } } };
globalThis.JournalEntry = { create: async (data) => { const j = new Journal(data); journals.push(j); return j; } };
globalThis.ui = { notifications: { warn: (m) => notes.push(m), info: (m) => notes.push(m), error: (m) => notes.push(m) } };
const users = [{ id: "gm", name: "GM", isGM: true }, { id: "u1", name: "Ana", isGM: false }];
const contactsFull = [
  { id: "delgado", name: "Senator Marco Delgado", role: "Senator", img: "x/delgado.webp", place: { label: "Mars Central Station", body: "mars", site: "mars-central-station" } },
  { id: "ghost", name: "Hidden One", hidden: true, place: { body: "earth" } }
];
const contactsPublished = [
  { id: "delgado", name: "Senator Marco Delgado", img: "x/delgado.webp", fields: { role: { value: "Senator" }, place: { value: { label: "Mars Central Station", body: "mars", site: "mars-central-station" } } } },
  { id: "vasquez", name: "Dr. Elena Vasquez", img: "x/v.webp", fields: { role: { value: "Journalist" }, place: { redacted: "m" } } }
];
const csApi = {
  contacts: { list: async () => (game.user.isGM ? contactsFull : contactsPublished) },
  party: { get: () => settings.get(`${CS}.partyPlace`), set: async (p) => settings.set(`${CS}.partyPlace`, { ...p, fromScene: false }) }
};
globalThis.game = {
  ready: true, user: users[0], users: Object.assign(users, { activeGM: { isSelf: true } }), journal: journals, packs: { get: () => null },
  i18n: { lang: "en", localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  modules: new Map([[MOD, {}], [CS, { active: true, api: csApi }]]),
  settings: {
    register: (m, k, o) => { registered[`${m}.${k}`] = o; if (!settings.has(`${m}.${k}`)) settings.set(`${m}.${k}`, structuredClone(o.default)); },
    get: (m, k) => settings.get(`${m}.${k}`), set: async (m, k, v) => { settings.set(`${m}.${k}`, structuredClone(v)); registered[`${m}.${k}`]?.onChange?.(v); }
  },
  keybindings: { register: (m, k, o) => { keys[`${m}.${k}`] = o; } },
  socket: { on: (_n, f) => { socketHandler = f; }, emit: (n, m) => sent.push([n, m]) },
  time: { worldTime: 0, advance: async (s) => { game.time.worldTime += s; } }
};
settings.set(`${CS}.partyPlace`, { label: "Earth", body: "earth", fromScene: false });

await import("../src/foundry/main.mjs");
const store = await import("../src/foundry/store.mjs");
const { PLACES } = await import("../src/data/places.mjs");

test("init registers settings and Shift+M; the scene controls get a button (both control shapes)", () => {
  hooks.init.forEach((f) => f());
  for (const k of ["quality", "autoOpen", "defaultScale", "markers", "seeded"]) assert.ok(registered[`${MOD}.${k}`], k);
  assert.equal(registered[`${MOD}.quality`].scope, "client");
  assert.deepEqual(keys[`${MOD}.open`].editable[0], { key: "KeyM", modifiers: ["Shift"] });
  const v13 = { tokens: { tools: {} } };
  hooks.getSceneControlButtons.forEach((f) => f(v13));
  assert.ok(v13.tokens.tools["dsm-astrogation"]);
  const old = [{ name: "token", tools: [] }];
  hooks.getSceneControlButtons.forEach((f) => f(old));
  assert.equal(old[0].tools[0].name, "dsm-astrogation");
});

test("before any GM has opened the world, players see the setting's public sites only", () => {
  const pub = store.publishedPlaces();
  assert.ok(pub.some((p) => p.id === "mars-central-station"));
  assert.ok(!pub.some((p) => p.id === "prophets-cathedral"), "hidden sites never");
  assert.ok(!JSON.stringify(pub).includes("gmNote"));
});

test("ready (lead GM): exposes the API, seeds the 35 sites in the GM master and publishes the players' copy", async () => {
  await Promise.all(hooks.ready.map((f) => f()));
  const api = game.modules.get(MOD).api;
  for (const k of ["open", "focus", "showAll", "setPartyLocation", "sites"]) assert.equal(typeof api[k], "function", k);
  const master = journals.find((j) => j.getFlag(MOD, "astrogation") === "master-fallback");
  assert.equal(master.ownership.default, 0, "GM-only");
  assert.equal(master.getFlag(MOD, "places").length, PLACES.length);
  assert.equal(settings.get(`${MOD}.seeded`), true);
  assert.equal(typeof socketHandler, "function");
});

test("the players' copy holds no hidden site, no signal text and no GM field", () => {
  const pub = store.publishedPlaces();
  const text = JSON.stringify(store.indexPage().flags);
  assert.ok(pub.length > 30);
  for (const p of PLACES.filter((x) => x.visibility === "hidden")) assert.ok(!text.includes(p.name) && !text.includes(p.summary));
  for (const p of PLACES.filter((x) => x.visibility === "signal")) assert.ok(!text.includes(p.summary));
  assert.ok(!text.includes("gmNote") && !text.includes("proposed") && !text.includes("Prophet"));
  assert.equal(store.publicJournal().ownership.default, 2, "observers");
});

test("a player sees the published copy only; the GM sees the master", async () => {
  game.user = users[1];
  const mine = await store.viewerPlaces();
  assert.ok(!mine.some((p) => p.id === "prophets-cathedral"));
  game.user = users[0];
  assert.ok((await store.viewerPlaces()).some((p) => p.id === "prophets-cathedral"));
});

test("GM edits republish: a site turned hidden disappears from the players' copy", async () => {
  const list = await store.loadPlaces();
  await store.savePlaces(list.map((p) => (p.id === "port-ceres" ? { ...p, visibility: "hidden" } : p)));
  assert.ok(!store.publishedPlaces().some((p) => p.id === "port-ceres"));
  await store.savePlaces(list);
  assert.ok(store.publishedPlaces().some((p) => p.id === "port-ceres"));
});

test("moving the party writes the Campaign Setting's place: site, label and the planet lag is measured from", async () => {
  const api = game.modules.get(MOD).api;
  await api.setPartyLocation("luna-one");
  assert.deepEqual(settings.get(`${CS}.partyPlace`), { label: "Luna One", body: "earth", site: "luna-one", fromScene: false });
  await api.setPartyLocation("helios-habitat");
  assert.equal(settings.get(`${CS}.partyPlace`).body, null, "among the planets: no single world");
  await api.setPartyLocation("europa");
  assert.deepEqual(settings.get(`${CS}.partyPlace`), { label: "Europa", body: "jupiter", site: null, fromScene: false });
  await api.setPartyLocation("dsc-mars-orbit-base");
  assert.deepEqual(store.readParty(), { label: "DSC Mars Orbit Base", body: "mars", site: "dsc-mars-orbit-base" });
  game.user = users[1];
  await api.setPartyLocation("earth");
  assert.equal(store.readParty().site, "dsc-mars-orbit-base", "players can't move the party");
  game.user = users[0];
});

test("contacts: the GM gets the full list (hidden ones left out), players the published whereabouts only", async () => {
  const gm = await store.loadContacts();
  assert.deepEqual(gm.map((c) => c.id), ["delgado"]);
  assert.equal(gm[0].place.site, "mars-central-station");
  game.user = users[1];
  const pl = await store.loadContacts();
  assert.equal(pl.find((c) => c.id === "delgado").place.site, "mars-central-station");
  assert.deepEqual(pl.find((c) => c.id === "vasquez").place, {}, "a redacted place is no place");
  game.user = users[0];
});

test("session markers are a world setting: everyone gets them, a change fires a refresh", async () => {
  let fired = 0;
  Hooks.on(`${MOD}.markers`, () => fired++);
  await store.setMarkers([{ id: "m1", name: "Distress call", anchor: { type: "free", au: [1, 1, 0] } }]);
  assert.equal(store.getMarkers()[0].marker, true);
  assert.ok(fired > 0);
  await store.setMarkers([]);
});

test("Show to all reaches players; with auto-open off they get a notice instead, and the GM ignores it", async () => {
  game.user = users[1];
  settings.set(`${MOD}.autoOpen`, false);
  const before = notes.length;
  await socketHandler({ type: "show", view: { focus: "mars" } });
  assert.equal(notes.at(-1), "DSM.ShowAll.received");
  assert.ok(notes.length > before);
  game.user = users[0];
  const n = notes.length;
  await socketHandler({ type: "show", view: { focus: "mars" } });
  assert.equal(notes.length, n);
});

test("sites offered to the contact editor carry the planet lag is measured from", async () => {
  const sites = game.modules.get(MOD).api.sites();
  const luna = sites.find((s) => s.id === "luna-one"), helios = sites.find((s) => s.id === "helios-habitat");
  assert.equal(luna.body, "earth"); assert.equal(helios.body, null);
  assert.ok(!sites.some((s) => s.id === "earth-central-archives"), "networks have no point");
});

test("the world date comes from the core calendar when Simple Calendar is absent", () => {
  game.time.calendar = { years: { yearZero: 2500 }, timeToComponents: () => ({ year: 27, month: 11, dayOfMonth: 9, hour: 12, minute: 0 }) };
  assert.deepEqual(store.gameDate(), { year: 2527, month: 12, day: 10, hour: 12, minute: 0 });
});

test("lag and travel for other modules: between bodies and sites this user may see, at a date", async () => {
  const api = game.modules.get(MOD).api;
  const { julianDate, distanceAU, lightSeconds } = await import("../src/ephemeris/ephemeris.mjs");
  const when = { year: 2527, month: 12, day: 10, hour: 12 };
  const l = api.lag("earth", "mars", when);
  assert.ok(Math.abs(l.au - distanceAU("earth", "mars", julianDate(when))) < 1e-9);
  assert.ok(Math.abs(l.seconds - lightSeconds(l.au)) < 1e-9);
  assert.ok(api.lag("earth", "helios-habitat", when).au > 0.05, "a site among the planets");
  assert.equal(api.lag("earth", "nowhere", when), null);
  const t = api.travel("luna-one", "mars-central-station", 0.1, when);
  assert.ok(t.seconds > 5 * 86400 && t.seconds < 30 * 86400, String(t.seconds / 86400));
  assert.ok(t.arrivalJd > julianDate(when));
  assert.equal(api.travel("earth", "mars", 0, when), null);
  assert.ok(api.lag("earth", "mars").seconds > 0, "defaults to the world's date");
});

test("threat: only the Solar Line's published projection and strip visibility are read, never its private schedule", async () => {
  const SL = "darkstar-solar-line", reads = [];
  const realGet = game.settings.get;
  game.settings.get = (m, k) => { if (m === SL) reads.push(k); return realGet(m, k); };
  try {
    assert.equal(store.loadThreat(), null, "no Solar Line: nothing");
    game.modules.set(SL, { active: true });
    settings.set(`${SL}.privateUser`, { impact: 123 });
    settings.set(`${SL}.hudVisible`, true);
    settings.set(`${SL}.public`, { v: 1, state: "forecast", rev: 2, data: { start: 86400, end: 86400 * 11 } });
    const th = store.loadThreat();
    assert.equal(th.state, "forecast");
    assert.ok(Math.abs(th.end - th.start - 10) < 1e-9, "world seconds become days on the map's calendar");
    assert.ok(Math.abs(th.start - (store.worldJd() + 1)) < 1e-9);
    game.user = users[1];
    settings.set(`${SL}.hudVisible`, false);
    assert.equal(store.loadThreat(), null, "players: nothing while the GM hides the strip");
    settings.set(`${SL}.hudVisible`, true);
    assert.equal(store.loadThreat().state, "forecast");
    settings.set(`${SL}.public`, { v: 1, state: "impact", data: { impact: 10, ejection: 20 } });
    assert.equal(store.loadThreat(), null, "after impact it leaves the map");
    game.user = users[0];
    assert.ok(reads.length > 0 && reads.every((k) => store.SL_READS.includes(k)), reads.join(","));
  } finally {
    game.settings.get = realGet;
    game.modules.delete(SL);
  }
});

test("migration: the old Helious site becomes Helios between Earth and Mars, and the Venus duplicate goes", async () => {
  const master = await store.loadPlaces();
  const old = master.filter((p) => p.id !== "helios-habitat").concat(
    { ...master.find((p) => p.id === "helios-habitat"), id: "helious-habitat", name: "Helious O'Neill Habitat" },
    { id: "helios-habitat", name: "Helios Habitat", faction: "dsc", anchor: { type: "orbit", body: "venus", altKm: 25000 }, visibility: "revealed", summary: "x" });
  await store.savePlaces(old);
  settings.set(`${CS}.partyPlace`, { label: "Helious O'Neill Habitat", body: null, site: "helious-habitat", fromScene: false });
  assert.equal(await store.migrate(), true);
  const now = await store.loadPlaces();
  assert.equal(now.filter((p) => p.id === "helios-habitat").length, 1);
  const h = now.find((p) => p.id === "helios-habitat");
  assert.equal(h.name, "Helios O'Neill Habitat"); assert.equal(h.anchor.type, "helio");
  assert.ok(!now.some((p) => p.id === "helious-habitat"));
  assert.deepEqual([store.readParty().site, store.readParty().label], ["helios-habitat", "Helios O'Neill Habitat"]);
  assert.ok(store.publishedPlaces().some((p) => p.id === "helios-habitat"));
  assert.equal(await store.migrate(), false, "once");
});

test("migration 1.0: sites saved before 1.0 get their kind; a GM's own sites and choices are kept", async () => {
  const master = await store.loadPlaces();
  await store.savePlaces(master.map(({ kind, ...p }) => (p.id === "tycho" ? { ...p, kind: "station" } : p)).concat({ id: "mine", name: "Mine", anchor: { type: "orbit", body: "mars" }, visibility: "revealed", summary: "" }));
  assert.equal(await store.migrate(), true);
  const now = await store.loadPlaces();
  assert.equal(now.find((p) => p.id === "luna-one").kind, "dome");
  assert.equal(now.find((p) => p.id === "tycho").kind, "station", "the GM's choice stays");
  assert.equal(now.find((p) => p.id === "mine").kind, undefined);
  assert.equal(await store.migrate(), false);
  assert.ok(store.normalizePlace({ id: "x", kind: "ring", image: "a.webp" }).image === "a.webp");
});

test("contacts: with Campaign Setting 1.9+ the map takes the Contact Index's own cards; the dead come last", async () => {
  csApi.contacts.cards = async () => [
    { id: "a", name: "Alive", role: "r", img: "a.webp", status: "active", place: { body: "mars", site: "mars-central-station" }, html: '<button class="dci-card is-embed" data-id="a"></button>' },
    { id: "d", name: "Dead", role: "r", img: "d.webp", status: "deceased", place: { body: "mars", site: "mars-central-station" }, html: '<button class="dci-card is-embed" data-id="d" data-status="deceased"></button>' },
    { id: "m", name: "Missing", role: "r", img: "m.webp", status: "missing", place: null, html: "<button></button>" }
  ];
  try {
    const list = await store.loadContacts();
    assert.deepEqual(list.map((c) => [c.id, c.status, c.place.site ?? null]), [["a", "active", "mars-central-station"], ["d", "deceased", "mars-central-station"], ["m", "missing", null]]);
    const { Hud } = await import("../src/ui/hud.mjs");
    const html = Hud.prototype.peopleHtml.call({}, [list[1], list[0]]);
    assert.match(html, /^<div class="dci-embed is-compact">/);
    assert.ok(html.indexOf('data-id="a"') < html.indexOf('data-id="d"'), "the dead last");
    const plain = Hud.prototype.peopleHtml.call({ face: (c) => c.img }, [{ name: "Old", role: "x", img: "o.webp", status: "missing" }]);
    assert.match(plain, /dsm-person" data-status="missing"/, "without the cards: the map's own row, with the status");
  } finally { delete csApi.contacts.cards; }
});
