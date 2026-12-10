/*
 * The GM's master list in its compendium (a fake of Foundry's world compendium): one lookup at a time, and the right
 * "Master" when an older version left two (the bug where the GM saw planets but none of the setting's sites).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const MOD = "darkstar-system-map";
const get = (o, path) => path.split(".").reduce((x, k) => x?.[k], o);
function setPath(o, path, v) { const ks = path.split("."); let x = o; for (const k of ks.slice(0, -1)) x = x[k] ??= {}; x[ks.at(-1)] = structuredClone(v); }
let n = 1, clock = 1000;
const tick = () => new Promise((r) => setTimeout(r, 5));
class Doc {
  constructor(d) { Object.assign(this, structuredClone(d)); this.id = this._id = `m${n++}`; this.flags ??= {}; this._stats = { createdTime: clock, modifiedTime: clock++ }; }
  getFlag(s, k) { return get(this.flags, `${s}.${k}`); }
  async update(ch) { for (const [k, v] of Object.entries(ch)) setPath(this, k, v); this._stats.modifiedTime = clock++; return this; }
  async createEmbeddedDocuments(_t, arr) { this.pages ??= []; for (const d of arr) this.pages.push(Object.assign(new Doc(d), { parent: this })); }
}
const docs = [], journals = [], settings = new Map();
let pack = null, creates = 0;
globalThis.foundry = { utils: { randomID: () => `r${n++}` }, documents: { collections: { CompendiumCollection: { createCompendium: async (meta) => {
  if (pack) throw new Error("a compendium with that name already exists"); // as Foundry does
  await tick(); // slow, as in Foundry: the window where a second lookup used to start
  pack = { collection: `world.${meta.name}`, index: [], configure: async () => tick(),
    getIndex: async () => { const snap = docs.map((d) => ({ _id: d.id, name: d.name })); await tick(); pack.index = snap; return pack.index; },
    getDocument: async (id) => docs.find((d) => d.id === id) };
  return pack;
} } } } };
globalThis.JournalEntry = { create: async (d, o = {}) => {
  creates++;
  await tick(); // the server round trip
  const j = new Doc(d); j.pages = Object.assign([], { find: Array.prototype.find });
  (o.pack ? docs : journals).push(j); return j;
} };
globalThis.ui = { notifications: { warn: () => {} } };
globalThis.game = {
  user: { isGM: true }, users: { activeGM: { isSelf: true } }, journal: journals, packs: { get: (id) => (pack?.collection === id ? pack : null) },
  i18n: { localize: (k) => k }, modules: new Map(),
  settings: { get: (m, k) => settings.get(`${m}.${k}`), set: async (m, k, v) => settings.set(`${m}.${k}`, v) }
};
const store = await import("../src/foundry/store.mjs");

test("two lookups at once (first run and a hook) make one Master, not two", async () => {
  const first = store.master();
  await new Promise((r) => setTimeout(r, 12)); // the compendium exists, its Master not yet: a hook asks now
  const [a, b] = await Promise.all([first, store.master()]);
  assert.equal(a, b);
  assert.equal(docs.filter((d) => d.name === "Master").length + journals.filter((j) => j.getFlag(MOD, "astrogation") === "master-fallback").length, 1);
  assert.equal(creates, 1);
});

test("with a stray empty Master listed first, the GM's list is the one holding the sites", () => {
  const empty = new Doc({ name: "Master", flags: { [MOD]: { places: [] } } });
  const full = new Doc({ name: "Master", flags: { [MOD]: { places: [{ id: "a" }, { id: "b" }] } } });
  const older = new Doc({ name: "Master", flags: { [MOD]: { places: [{ id: "a" }] } } });
  older._stats.modifiedTime = 1;
  assert.equal(store.pickMaster([empty, older, full]), full);
  assert.equal(store.pickMaster([empty]), empty);
  assert.equal(store.pickMaster([]), null);
});

test("a world where the GM's list came back empty after seeding gets the setting's sites again", async () => {
  settings.set(`${MOD}.seeded`, true);
  assert.equal((await store.loadPlaces()).length, 0);
  assert.equal(await store.seed(), true);
  assert.ok((await store.loadPlaces()).length >= 35);
  assert.equal(await store.seed(), false, "once there are sites, seeding leaves them alone");
});
