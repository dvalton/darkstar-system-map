/*
 * A browser stand-in for the parts of Foundry VTT the module touches (NOT Foundry): ApplicationV2 windows, settings,
 * hooks, journals, a socket, the Campaign Setting's API. Lets the real bundle (scripts/astrogation.mjs) boot in Chrome
 * for screenshots and flow tests, with Foundry's button CSS on top.
 */
(() => {
  const qs = new URLSearchParams(location.search);
  const isGM = qs.get("user") !== "player";
  const hooks = {};
  window.Hooks = {
    on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f),
    callAll: (n, ...a) => (hooks[n] ?? []).forEach((f) => f(...a)), call: (n, ...a) => (hooks[n] ?? []).forEach((f) => f(...a))
  };
  const get = (o, p) => p.split(".").reduce((x, k) => x?.[k], o);
  const setPath = (o, p, v) => { const ks = p.split("."); let x = o; for (const k of ks.slice(0, -1)) x = x[k] ??= {}; x[ks.at(-1)] = structuredClone(v); };
  let n = 1;
  class Doc {
    constructor(d, parent) { Object.assign(this, structuredClone(d)); this.id = this._id = d._id ?? `d${n++}`; this.parent = parent; this.flags ??= {}; }
    getFlag(s, k) { return get(this.flags, `${s}.${k}`); }
    async update(ch) { for (const [k, v] of Object.entries(ch)) setPath(this, k, v); Hooks.callAll(this.parent ? "updateJournalEntryPage" : "updateJournalEntry", this, ch); return this; }
  }
  class Journal extends Doc {
    constructor(d) { super(d); this.pages = Object.assign([], { get: (id) => this.pages.find((p) => p.id === id) }); }
    async createEmbeddedDocuments(_t, arr) { for (const d of arr) this.pages.push(new Doc(d, this)); }
  }
  const journals = [];
  // world compendiums, as Foundry keeps them (the GM's master list lives in one): ?packs=0 makes creation fail
  const packs = new Map();
  class Pack {
    constructor(meta) { this.metadata = meta; this.collection = `world.${meta.name}`; this.docs = []; this.index = []; }
    async configure() {}
    async getIndex() { this.index = this.docs.map((d) => ({ _id: d.id, name: d.name })); return this.index; }
    async getDocument(id) { return this.docs.find((d) => d.id === id) ?? null; }
  }
  window.JournalEntry = { create: async (d, o = {}) => {
    const j = new Journal(d);
    if (o.pack) { packs.get(o.pack).docs.push(j); return j; }
    journals.push(j); return j;
  } };
  const notes = [];
  window.ui = { notifications: { info: (m) => notes.push(["info", m]), warn: (m) => notes.push(["warn", m]), error: (m) => notes.push(["error", m]) } };
  window.__notes = notes;

  class ApplicationV2 {
    constructor(options = {}) { this.options = { ...this.constructor.DEFAULT_OPTIONS, ...options }; this.position = { ...this.options.position }; this.rendered = false; this.minimized = false; }
    _getHeaderControls() { return []; }
    async render() {
      if (!this.element) {
        const el = document.createElement("div");
        el.id = this.options.id;
        el.className = `application ${(this.options.classes ?? []).join(" ")}`;
        el.innerHTML = `<header class="window-header"><h1 class="window-title">${game.i18n.localize(this.options.window?.title ?? "")}</h1>
          ${this._getHeaderControls().map((c) => `<button type="button" class="header-control" data-action="${c.action}"><i class="${c.icon}"></i></button>`).join("")}
          <button type="button" class="header-control" data-action="close">✕</button></header><section class="window-content"></section>`;
        Object.assign(el.style, { position: "fixed", left: "20px", top: "20px", width: `${this.position.width}px`, height: `${this.position.height}px`, display: "flex", flexDirection: "column" });
        document.body.append(el);
        this.element = el;
        el.querySelector("[data-action=close]").addEventListener("click", () => this.close());
        for (const c of this._getHeaderControls()) el.querySelector(`[data-action="${c.action}"]`)?.addEventListener("click", c.onClick);
        const html = await this._renderHTML();
        this._replaceHTML(html, el.querySelector(".window-content"));
        this.rendered = true;
        await this._onFirstRender?.({}, {});
      } else {
        const html = await this._renderHTML();
        this._replaceHTML(html, this.element.querySelector(".window-content"));
      }
      return this;
    }
    setPosition(p) { Object.assign(this.position, p); for (const k of ["left", "top", "width", "height"]) if (p[k] != null) this.element.style[k] = `${p[k]}px`; }
    bringToFront() {}
    async maximize() { this.minimized = false; }
    async close() { await this._onClose?.({}); this.element?.remove(); this.element = null; this.rendered = false; }
  }
  const dialogs = [];
  window.__dialogs = dialogs;
  const DialogV2 = {
    confirm: async (o) => { dialogs.push(o); return window.__dialogAnswer ?? true; },
    prompt: async (o) => { dialogs.push(o); return window.__promptAnswer ?? "Unknown vessel"; }
  };
  window.foundry = {
    applications: { api: { ApplicationV2, DialogV2 } },
    utils: { escapeHTML: (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), randomID: (k = 8) => Math.random().toString(36).slice(2, 2 + k) },
    documents: { collections: { CompendiumCollection: { createCompendium: async (meta) => {
      if (qs.get("packs") === "0") throw new Error("no compendiums");
      const p = new Pack(meta); packs.set(p.collection, p); return p;
    } } } }
  };
  const settings = new Map(), registered = {};
  const CS = "darkstar-campaign-setting", MOD = "darkstar-system-map";
  settings.set("darkstar-solar-line.hudVisible", true);
  settings.set("darkstar-solar-line.public", { v: 1, state: "none", rev: 1, data: {} });
  settings.set("darkstar-solar-line.privateUser", { impact: 0, note: "GM's private schedule: the map must never read this" });
  window.__slReads = [];
  if (qs.get("autolevel")) settings.set("darkstar-system-map.autoLevel", qs.get("autolevel"));
  settings.set("core.globalInterfaceVolume", 0.5);
  settings.set(`${CS}.partyPlace`, { label: "DSC Mars Orbit Base", body: "mars", site: "dsc-mars-orbit-base", fromScene: false });
  const contacts = window.__contacts = (window.__seedContacts ?? []);
  const lang = qs.get("lang") ?? "en";
  window.game = {
    ready: false, user: { id: isGM ? "gm" : "u1", isGM }, users: Object.assign([], { activeGM: { isSelf: isGM } }),
    journal: journals, packs: { get: (id) => packs.get(id) ?? null },
    i18n: { lang, localize: (k) => get(window.__lang ?? {}, k) ?? k, format: (k, d) => (get(window.__lang ?? {}, k) ?? k).replace(/\{(\w+)\}/g, (m, x) => d?.[x] ?? m) },
    modules: new Map([[MOD, { active: true }], [CS, { active: true, api: {
      contacts: { opened: [], open: (id) => window.__opened = id, get cards() { return window.__cards ? async () => window.__cards() : undefined; }, list: async () => (isGM ? window.__contacts : window.__contacts.map((c) => ({ id: c.id, name: c.name, img: c.img, fields: { role: { value: c.role }, place: c.tier >= 2 ? { value: c.place } : { redacted: "m" } } }))) },
      party: { get: () => settings.get(`${CS}.partyPlace`), set: async (p) => game.settings.set(CS, "partyPlace", { ...p, fromScene: false }) }
    } }], ...(qs.has("sl") ? [["darkstar-solar-line", { active: true }]] : [])]),
    settings: {
      register: (m, k, o) => { registered[`${m}.${k}`] = o; if (!settings.has(`${m}.${k}`)) settings.set(`${m}.${k}`, structuredClone(o.default)); },
      get: (m, k) => { if (m === "darkstar-solar-line") window.__slReads.push(k); return settings.get(`${m}.${k}`); },
      set: async (m, k, v) => { settings.set(`${m}.${k}`, structuredClone(v)); registered[`${m}.${k}`]?.onChange?.(v); Hooks.callAll("updateSetting", { key: `${m}.${k}`, value: v }); }
    },
    keybindings: { register: () => {} },
    socket: { on: (name, f) => { window.__socket = f; }, emit: (name, msg) => { (window.__sent ??= []).push(msg); } },
    time: { worldTime: 0, calendar: { years: { yearZero: 2527 }, timeToComponents: (t) => {
      const d0 = Date.UTC(2527 - 2527 + 2000, 11, 10, 12) / 1000 + t; const d = new Date(d0 * 1000);
      return { year: d.getUTCFullYear() - 2000, month: d.getUTCMonth(), dayOfMonth: d.getUTCDate() - 1, hour: d.getUTCHours(), minute: d.getUTCMinutes() };
    } }, advance: async (s) => { game.time.worldTime += s; Hooks.callAll("updateWorldTime", game.time.worldTime, s); } }
  };
  window.__settings = settings;
  window.__boot = async () => {
    (hooks.init ?? []).forEach((f) => f());
    game.ready = true;
    for (const f of hooks.ready ?? []) await f();
  };
})();
