/**
 * The terminal layer over the 3D scene: top bar, search, layer rail, time bar, labels, reticles and dossiers.
 * Plain DOM, no Foundry. Every value from data goes in as text (esc), never as markup.
 * User actions leave through `onAction(type, data)`; the controller decides what they do.
 */
import { position, distance, lightSeconds, fmtDuration, transfer, brachistochrone, calendarDate } from "../ephemeris/ephemeris.mjs";
import { heliocentric, search, siteLevel } from "../data/sites.mjs";
import { julianDate } from "../ephemeris/ephemeris.mjs";
import { PROFILES } from "../ephemeris/navigation.mjs";
import { editorHtml } from "./editor.mjs";
import { BODY_INFO } from "../data/places.mjs";
import { threatAt, threatName } from "../data/threat.mjs";
import { schematic, siteKind } from "./schematics.mjs";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const ICONS = {
  orbit: '<ellipse cx="12" cy="12" rx="9" ry="4.5"/><circle cx="12" cy="12" r="1.8"/>',
  label: '<path d="M4 7h11l5 5-5 5H4z"/>',
  grid: '<path d="M3 12h18M12 3v18"/><circle cx="12" cy="12" r="5.5"/>',
  belt: '<circle cx="6" cy="13" r="1"/><circle cx="10" cy="9" r="1"/><circle cx="14" cy="14" r="1"/><circle cx="18" cy="10" r="1"/><circle cx="12" cy="18" r="1"/>',
  site: '<path d="M12 4l6 8-6 8-6-8z"/>',
  lag: '<circle cx="5" cy="12" r="2"/><path d="M9 8a6 6 0 0 1 0 8M13 5a10 10 0 0 1 0 14M17 3a13 13 0 0 1 0 18"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="1.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  route: '<path d="M4 18c4-10 12-2 16-12"/><circle cx="4" cy="18" r="1.6"/><circle cx="20" cy="6" r="1.6"/>',
  target: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  back2: '<path d="M11 6 5 12l6 6M19 6l-6 6 6 6"/>', back: '<path d="M15 6l-6 6 6 6"/>',
  fwd: '<path d="M9 6l6 6-6 6"/>', fwd2: '<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>', pause: '<path d="M8 5.5v13M16 5.5v13"/>',
  now: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>', gauge: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  planet: '<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="10.5" ry="3.2" transform="rotate(-18 12 12)"/>',
  lanes: '<path d="M3 17c5-9 13-9 18 0"/><circle cx="9" cy="11.5" r="1.2"/><circle cx="15" cy="11.5" r="1.2"/>',
  flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1.2-3.8 4-5.5 7-5.5s5.8 1.7 7 5.5"/>',
  warn: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  ruler: '<path d="M3 16 16 3l5 5L8 21z"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/>',
  pin: '<path d="M12 21s-6-6.2-6-11a6 6 0 0 1 12 0c0 4.8-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3"/>',
  cast: '<path d="M3 17a4 4 0 0 1 4 4M3 13a8 8 0 0 1 8 8M3 9a12 12 0 0 1 12 12"/><path d="M7 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>', flagpin: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>'
};
export const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] ?? ""}</svg>`;

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** A distance from the Sun: AU near the system, light-years far out. */
export const fmtAU = (au) => (au >= 20_000 ? `${(au / 63_241.077).toFixed(2)} ly` : au >= 10 ? `${Math.round(au).toLocaleString("en-US")} AU` : `${au.toFixed(3)} AU`);
export const fmtDate = (jd) => { const c = calendarDate(jd + 1 / 2880); /* to the nearest minute */ return { date: `${String(c.day).padStart(2, "0")} ${MONTHS[c.month - 1]} ${c.year}`, time: `${String(c.hour).padStart(2, "0")}:${String(c.minute).padStart(2, "0")} UTC` }; };
const FACTION = { mars: "Mars", federation: "Solar Federation", military: "Military", dsc: "DSC", science: "Science", faith: "Faith", industry: "Industry", media: "Media", culture: "Culture", activism: "Activism", other: "Unaligned" };
export const FACTION_COLOR = { dsc: "#9fd6ff", mars: "#d9825b", federation: "#8fb0d9", military: "#d9605f", science: "#6fc7c9", faith: "#a993d9",
  industry: "#d4b26a", media: "#d58aa6", culture: "#74c69a", activism: "#e0a35e", other: "#8a95ab" };
const KIND = { star: "Star", planet: "Planet", moon: "Moon", dwarf: "Dwarf planet" };
const LAYERS = [["orbits", "Orbits", "orbit"], ["labels", "Labels", "label"], ["grid", "Grid", "grid"], ["belt", "Belts", "belt"], ["sites", "Sites", "site"], ["lag", "Light lag", "lag"],
  ["routes", "Routes", "lanes"], ["factions", "Factions", "flag"], ["contacts", "Contacts", "user"], ["threats", "Threats", "warn"]];
export const SPEEDS = [[1 / 24, "1 h/s"], [1, "1 day/s"], [7, "1 week/s"], [30, "30 days/s"]];
const PROFILE_KEYS = [["liner", "Liner"], ["courier", "Courier"], ["military", "Military"], ["custom", "Custom"]];
const QUALITY_LABEL = { low: "Low", medium: "Medium", high: "High" };
const ANCHOR_LABEL = { surface: "Surface", orbit: "Orbit", lagrange: "Lagrange point", helio: "Solar orbit", terminator: "Terminator rail", free: "Deep space", none: "Network" };

/** Where a site is, in words. */
function whereText(a, bodyName) {
  if (a.type === "surface") return `${bodyName}, ${Math.abs(a.lat).toFixed(1)}°${a.lat >= 0 ? "N" : "S"} ${Math.abs(a.lon).toFixed(1)}°${a.lon >= 0 ? "E" : "W"}`;
  if (a.type === "orbit") return `${bodyName} ${a.sync ? "synchronous orbit" : "orbit"}, ${Math.round(a.altKm).toLocaleString("en-US")} km${a.inc ? `, ${a.inc}° inclination` : ""}`;
  if (a.type === "lagrange") return `${a.of === "sun" ? "Sun" : bodyName}–${a.of === "sun" ? bodyName : a.of === "moon" ? "Moon" : a.of} ${a.point}`;
  if (a.type === "helio") return `Own solar orbit, ${a.a} AU`;
  if (a.type === "terminator") return `${bodyName}, on the ${a.side} terminator`;
  if (a.type === "none") return `${bodyName}, distributed`;
  return "Deep space";
}

export class Hud {
  constructor(root, map, { party = "mars", partyLabel = "Mars", partySite = null, contacts = [], portraitBase = "assets/portraits/", gmToggle = false, gmTools = false, pickImage = false } = {}) {
    this.root = root;
    this.pickImage = pickImage; // the host has a file browser for site images
    this.map = map;
    this.party = party;
    this.partyLabel = partyLabel;
    this.partySite = partySite;
    this.contacts = contacts;
    this.portraitBase = portraitBase;
    this.gmToggle = gmToggle;
    this.gmTools = gmTools; // Foundry, GM: move the party, show to all, edit sites, session markers
    this.gm = false;
    this.layers = { orbits: true, labels: true, grid: true, belt: true, sites: true, lag: true, routes: true, factions: false, contacts: true, threats: true };
    this.selected = null;
    this.crumbs = [["sun", "Sol"]];
    this.els = new Map();
    this.places = [];
    this.onAction = () => {};
  }

  mount() {
    this.root.classList.add("dsm");
    this.root.innerHTML = `
      <div class="dsm-vignette"></div>
      <svg class="dsm-leader" aria-hidden="true"></svg>
      <div class="dsm-labels"></div>
      <i class="dsm-corner tl"></i><i class="dsm-corner tr"></i><i class="dsm-corner bl"></i><i class="dsm-corner br"></i>
      <header class="dsm-top">
        <div class="dsm-brand"><span class="dsm-mark"><i></i><i></i><i></i></span>
          <div><h1>Astrogation</h1><p class="dsm-k" style="margin:2px 0 0">DSC field kit · Solar System</p></div></div>
        <nav class="dsm-crumbs" aria-label="Focus"></nav>
        <div class="dsm-search" role="combobox" aria-expanded="false" aria-haspopup="listbox">
          ${icon("search")}<input type="search" placeholder="Find a world or site" aria-label="Find a world or site" autocomplete="off" spellcheck="false">
          <ul class="dsm-results" role="listbox" hidden></ul>
        </div>
        <div class="dsm-meta">
          <span class="is-party">Party <b>${esc(this.partyLabel)}</b></span>
          ${this.gmTools ? `<button type="button" class="dsm-chipbtn is-amber" data-host="opening" title="Session opening: full screen for everyone, the system, then the party (about 20 s)">${icon("play")}Opening</button>` : ""}
          ${this.gmTools ? `<button type="button" class="dsm-chipbtn is-amber" data-host="showall" title="Send this view to every player">${icon("cast")}Show to all</button>` : ""}
          ${this.gmToggle ? `<button type="button" class="dsm-chipbtn" data-gm aria-pressed="false" title="${this.gmTools ? "Switch between your view and what players see" : "Preview what the GM sees"}">${icon("eye")}GM view</button>` : ""}
          <div class="dsm-seg" role="group" aria-label="Scale">
            <button type="button" data-scale="narrative">Narrative</button>
            <button type="button" data-scale="real">True scale</button>
          </div>
        </div>
      </header>
      <aside class="dsm-rail" aria-label="Tools and layers">
        <button type="button" class="is-tool" data-tool="ruler" aria-pressed="false">${icon("ruler")}Light ruler</button>
        <button type="button" class="is-tool" data-tool="planner" aria-pressed="false">${icon("route")}Plot course</button>
        ${this.gmTools ? `<button type="button" class="is-tool is-gmtool" data-host="newsite">${icon("plus")}New site</button>
        <button type="button" class="is-tool is-gmtool" data-host="addmarker">${icon("pin")}Add marker</button>` : ""}
        <hr>
        ${LAYERS.map(([k, l, i]) => k === "threats"
          ? `<button type="button" data-layer="threats" aria-pressed="${this.layers.threats}" disabled title="Nothing published on the Solar Line">${icon(i)}${esc(l)}</button>`
          : `<button type="button" data-layer="${k}" aria-pressed="${this.layers[k]}">${icon(i)}${esc(l)}</button>`).join("")}
      </aside>
      <div class="dsm-legend" hidden></div>
      <div class="dsm-banner" hidden role="status"></div>
      <div class="dsm-time" role="group" aria-label="Date">
        <button type="button" class="dsm-ib" data-step="-30" title="Back 30 days" aria-label="Back 30 days">${icon("back2")}</button>
        <button type="button" class="dsm-ib" data-step="-1" title="Back 1 day" aria-label="Back 1 day">${icon("back")}</button>
        <button type="button" class="dsm-clock" data-clock title="Type a date"><b data-date></b><span data-time></span></button>
        <input type="datetime-local" class="dsm-clockin" aria-label="Map date (UTC)" hidden step="60">
        <button type="button" class="dsm-ib" data-step="1" title="Forward 1 day" aria-label="Forward 1 day">${icon("fwd")}</button>
        <button type="button" class="dsm-ib" data-step="30" title="Forward 30 days" aria-label="Forward 30 days">${icon("fwd2")}</button>
        <i class="dsm-sep"></i>
        <button type="button" class="dsm-ib" data-play title="Run time" aria-label="Run time">${icon("play")}</button>
        <button type="button" class="dsm-chipbtn" data-speed title="Speed">${esc(SPEEDS[1][1])}</button>
        <button type="button" class="dsm-chipbtn" data-now title="Back to the campaign date">${icon("now")}Campaign date</button>
      </div>
      <footer class="dsm-foot">
        <div class="dsm-scalebar"><span class="dsm-k" data-scalenote></span><div class="bar"><i></i><i></i><i></i><i></i></div>
          <a class="dsm-credit" href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Planet textures: Solar System Scope, CC BY 4.0 · Mars: campaign art · moons: procedural</a></div>
        <div class="dsm-readout">
          <span>Focus <b data-focus>Sol</b> · View <b data-range>—</b></span>
          <span><button type="button" class="dsm-chipbtn is-quiet" data-quality title="Rendering quality">${icon("gauge")}<span data-qlabel></span></button> <b data-fps>—</b> fps</span>
        </div>
      </footer>
      <section class="dsm-dossier" hidden aria-live="polite"></section>
      <section class="dsm-dossier dsm-tool" hidden aria-live="polite"></section>`;
    this.labelsEl = this.root.querySelector(".dsm-labels");
    this.leaderEl = this.root.querySelector(".dsm-leader");
    this.dossierEl = this.root.querySelector(".dsm-dossier:not(.dsm-tool)");
    this.toolEl = this.root.querySelector(".dsm-tool");
    this.bindClock();
    const act = (type, data) => this.onAction(type, data);
    this.root.addEventListener("click", (ev) => {
      const t = ev.target.closest("[data-layer],[data-scale],[data-step],[data-play],[data-speed],[data-now],[data-quality],[data-crumb],[data-body],[data-site],[data-close],[data-centre],[data-gm],[data-result],[data-tool],[data-pick],[data-swap],[data-profile],[data-tact],[data-open],[data-host],[data-threat],[data-threatwatch],[data-action='open-contact']");
      if (!t) return;
      ev.stopPropagation();
      const d = t.dataset;
      if (t.disabled) return;
      if (d.host) { act(`host:${d.host}`, d.id ?? null); return; }
      if (d.layer) {
        this.layers[d.layer] = !this.layers[d.layer];
        t.setAttribute("aria-pressed", String(this.layers[d.layer]));
        if (d.layer in this.map.layers) this.map.layers[d.layer] = this.layers[d.layer];
        this.root.classList.toggle("show-factions", this.layers.factions);
        this.renderLegend();
      } else if (d.tool) act("tool", { tool: d.tool });
      else if (d.open) act("tool", { tool: d.open, to: d.to });
      else if (d.pick) act("pick", d.pick);
      else if ("swap" in d) act("swap");
      else if (d.profile) act("profile", d.profile);
      else if (d.tact) act(d.tact);
      else if (d.scale) act("scale", d.scale);
      else if (d.step) act("step", Number(d.step));
      else if ("play" in d) act("play");
      else if ("speed" in d) act("speed");
      else if ("now" in d) act("now");
      else if ("quality" in d) act("quality");
      else if ("gm" in d) act("gm");
      else if (d.result) { this.closeSearch(); act(d.kind === "site" ? "site" : "focus", d.result); }
      else if (d.crumb) act("focus", d.crumb);
      else if (d.body) act("focus", d.body);
      else if (d.site) act("site", d.site);
      else if ("threat" in d) act("threat");
      else if (d.action === "open-contact") act("contact", d.id);
      else if ("threatwatch" in d) act("threatwatch");
      else if ("close" in d) act("close");
      else if (d.centre) act("focus", d.centre);
    });
    this.root.addEventListener("change", (ev) => {
      if (ev.target.matches("[data-gees]")) this.onAction("gees", Number(ev.target.value));
      if (ev.target.closest(".dsm-editor")) this.onAction("editdraft", ev.target.closest(".dsm-editor"));
    });
    this.root.addEventListener("submit", (ev) => { if (ev.target.closest(".dsm-editor")) { ev.preventDefault(); this.onAction("editsave"); } });
    this.bindSearch();
    this.renderCrumbs();
    this.refresh();
    return this;
  }

  /* ------------------------------------------------------------------ search */
  bindSearch() {
    const box = this.root.querySelector(".dsm-search"), input = box.querySelector("input"), list = box.querySelector(".dsm-results");
    this.searchInput = input;
    let hits = [], at = 0;
    const render = () => {
      list.hidden = !hits.length;
      box.setAttribute("aria-expanded", String(hits.length > 0));
      list.innerHTML = hits.map((h, i) => `<li role="option" aria-selected="${i === at}" data-result="${esc(h.id)}" data-kind="${h.kind}">
        ${icon(h.kind === "site" ? "site" : "planet")}<b>${esc(h.name)}</b><span>${esc(h.kind === "site" ? this.map.bodies.get(h.hint)?.def.name ?? "Deep space" : KIND[h.hint] ?? "")}</span></li>`).join("");
    };
    input.addEventListener("input", () => {
      const bodies = [...this.map.bodies.values()].map((b) => ({ id: b.def.id, name: b.def.id === "sun" ? "Sol" : b.def.name, kind: b.def.kind }));
      hits = search(input.value, { bodies, places: this.places });
      at = 0;
      render();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { at = (at + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % Math.max(hits.length, 1); render(); e.preventDefault(); }
      else if (e.key === "Enter" && hits[at]) { const h = hits[at]; this.closeSearch(); this.onAction(h.kind === "site" ? "site" : "focus", h.id); }
      else if (e.key === "Escape") { this.closeSearch(); e.stopPropagation(); }
    });
    this.closeSearch = () => { hits = []; input.value = ""; render(); input.blur(); };
  }

  renderCrumbs() {
    const c = this.crumbs;
    this.root.querySelector(".dsm-crumbs").innerHTML = c.map(([id, name], i) => (i === c.length - 1
      ? `<b>${esc(name)}</b>`
      : `<button type="button" data-crumb="${esc(id)}">${esc(name)}</button><i></i>`)).join("");
    this.root.querySelector("[data-focus]").textContent = c[c.length - 1][1];
  }

  /** Breadcrumbs for a body or site: Sol › parent › body (› site). */
  setFocus(id, site) {
    const c = [["sun", "Sol"]];
    if (id?.startsWith?.("site:")) { c.push([id, site?.name ?? "Site"]); this.crumbs = c; this.renderCrumbs(); return; }
    const b = this.map.bodies.get(id);
    if (b?.def.parent) c.push([b.def.parent, this.map.bodies.get(b.def.parent).def.name]);
    if (id && id !== "sun") c.push([id, b.def.name]);
    if (site) c.push([id, site.name]);
    this.crumbs = c;
    this.renderCrumbs();
  }

  /** Sites this viewer may see (the GM's list or the players' copy). Labels are rebuilt. */
  setPlaces(places, { gm = false } = {}) {
    this.places = places;
    this.gm = gm;
    for (const [id, e] of this.els) if (e.classList.contains("dsm-site")) { e.remove(); this.els.delete(id); }
    const gmBtn = this.root.querySelector("[data-gm]");
    gmBtn?.setAttribute("aria-pressed", String(gm));
    this.root.classList.toggle("is-gm", gm);
    this.renderLegend?.();
    if (this.selectedPlace) {
      const again = places.find((p) => p.id === this.selectedPlace.id && p.name);
      if (again) this.openDossier(again); else this.closeDossier();
    }
  }

  /** Date, scale, play state and lag: everything that changes with the clock or a setting. */
  refresh({ playing = false, speed = 1, quality = this.map.quality, auto = false } = {}) {
    this.lag = {};
    const site = this.partySite && this.places.find((p) => p.id === this.partySite);
    const from = site && siteLevel(site.anchor) === "system" ? heliocentric(site.anchor, this.map.jd) : position(this.party ?? "earth", this.map.jd);
    this.partyPos = from;
    for (const id of this.map.bodies.keys()) this.lag[id] = id === this.party ? 0 : lightSeconds(distance(from, position(id, this.map.jd)));
    const { date, time } = fmtDate(this.map.jd);
    this.root.querySelector("[data-date]").textContent = date;
    this.root.querySelector("[data-time]").textContent = time;
    this.root.querySelector("[data-scalenote]").textContent = this.map.scale === "narrative" ? "Log scale · rings at 1–50 AU · bodies enlarged" : "True scale · 100 units per AU · bodies to size";
    for (const b of this.root.querySelectorAll("[data-scale]")) b.setAttribute("aria-pressed", String(b.dataset.scale === this.map.scale));
    const play = this.root.querySelector("[data-play]");
    play.innerHTML = icon(playing ? "pause" : "play");
    play.setAttribute("aria-pressed", String(playing));
    play.setAttribute("aria-label", playing ? "Pause time" : "Run time");
    this.root.querySelector("[data-speed]").textContent = SPEEDS[speed][1];
    this.root.querySelector("[data-qlabel]").textContent = auto ? `Auto · ${QUALITY_LABEL[quality]}` : QUALITY_LABEL[quality];
    if (!this.dossierEl.hidden) this.selectedThreat ? this.renderThreatDossier() : this.selectedPlace ? this.renderDossier(this.selectedPlace) : this.selectedBody && this.renderBodyDossier(this.selectedBody);
  }

  setFps(fps) { this.root.querySelector("[data-fps]").textContent = fps ? String(Math.round(fps)) : "—"; }

  /** Label element for an anchor id, created once. */
  el(id, make) {
    let e = this.els.get(id);
    if (!e) { e = make(); this.labelsEl.append(e); this.els.set(id, e); }
    return e;
  }

  siteLabel(pl) {
    const signal = pl.visibility === "signal", d = document.createElement("div");
    const asSignal = signal && !this.gm;
    d.dataset.fac = pl.faction ?? "other";
    d.style.setProperty("--fac", FACTION_COLOR[pl.faction] ?? FACTION_COLOR.other);
    d.className = `dsm-lbl dsm-site is-${pl.anchor.type}${asSignal ? " dsm-signal" : ""}${pl.party ? " is-party" : ""}${this.gm && pl.visibility === "hidden" ? " is-hidden" : ""}${this.gm && pl.proposed ? " is-proposed" : ""}`;
    const attr = asSignal ? "" : ` data-site="${esc(pl.id)}"`;
    const sub = this.gm && pl.visibility !== "revealed" ? `<em class="dsm-vis">${esc(pl.visibility === "hidden" ? "Hidden" : "Signal")}</em> ` : "";
    d.innerHTML = asSignal
      ? `<span class="dsm-dia"></span><div class="dsm-tag"><span class="dsm-redact">${icon("lock")}Unidentified signal</span></div>`
      : `<span class="dsm-dia"${attr}></span><div class="dsm-tag"${attr}><div><b>${esc(pl.name)}${pl.party ? '<span class="dsm-party">PARTY</span>' : ""}</b><span class="sub">${sub}<em>${esc(pl.marker ? "Session marker" : ANCHOR_LABEL[pl.anchor.type])}</em>${this.gm && pl.proposed ? ' <em class="dsm-prop">· proposed</em>' : ""}</span><span class="dsm-faces"></span></div></div>`;
    if (pl.marker) d.classList.add("is-marker");
    return d;
  }

  /** Called every frame after the scene renders. */
  update() {
    const map = this.map, cam = map.camera;
    const h = map.height, f = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const anchors = map.anchors();
    const seen = new Set();
    const screen = {};
    for (const a of anchors) if (a.type === "body") screen[a.id] = { ...map.project(a.world), r: (a.radius * f) / cam.position.distanceTo(a.world) };
    const focused = map.track;
    const close = !!map.close;
    const home = focused && !String(focused).startsWith("site:") && focused !== "sun" ? map.familyOf(focused) : null;
    const siteBoxes = [], bodyBoxes = [];

    for (const a of anchors) {
      if (a.type === "grid") {
        const p = map.project(a.world);
        if (this.layers.grid && !close && !p.behind) {
          const e = this.el(a.id, () => Object.assign(document.createElement("div"), { className: "dsm-grid-lbl", textContent: a.label }));
          e.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
          const w = e.offsetWidth || 40, hh = e.offsetHeight || 14;
          bodyBoxes.push({ tag: e, rank: 9, x: p.x - w / 2, y: p.y - hh / 2, w, h: hh });
          seen.add(a.id);
        }
        continue;
      }
      if (a.type === "body") {
        const s = screen[a.id];
        let show = this.layers.labels && a.visible !== false;
        if (a.parent) {
          const ps = screen[a.parent];
          if (Math.hypot(s.x - ps.x, s.y - ps.y) < 46 + ps.r) show = false;
        }
        if (!show || s.behind || s.x < -50 || s.y < -50 || s.x > map.width + 50 || s.y > h + 50) continue;
        const minor = a.kind === "moon" || a.kind === "dwarf";
        const e = this.el(a.id, () => {
          const d = document.createElement("div");
          d.className = `dsm-lbl${minor ? " is-minor" : ""}${a.id === this.party ? " is-party" : ""}`;
          d.innerHTML = `<span class="dsm-ret" data-body="${esc(a.id)}"><i></i></span><div class="dsm-tag" data-body="${esc(a.id)}"><div><b></b><span class="sub"></span><span class="dsm-faces"></span></div></div>`;
          return d;
        });
        const big = s.r > 34;
        const ret = e.querySelector(".dsm-ret"), tag = e.querySelector(".dsm-tag");
        const rr = Math.max(7, s.r + 5);
        ret.style.display = big ? "none" : "";
        ret.style.width = ret.style.height = `${rr * 2}px`;
        const tx = big ? s.r * 0.72 + 10 : rr + 2, ty = big ? -s.r * 0.72 : -12;
        tag.style.transform = `translate(${tx}px, ${ty}px)`;
        e.style.transform = `translate(${s.x}px, ${s.y}px)`;
        e.classList.toggle("is-focus", a.id === focused && a.id !== "sun");
        e.classList.toggle("is-party", a.id === this.party);
        const name = a.id === "sun" ? "Sol" : a.name;
        const html = `${esc(name)}${a.id === this.party && !close ? '<span class="dsm-party">PARTY</span>' : ""}`;
        const b = tag.querySelector("b");
        if (b.dataset.v !== html) { b.dataset.v = html; b.innerHTML = html; }
        const quiet = !this.layers.lag || (close && a.parent && map.familyOf(a.id) === home) || (close && a.id === this.party);
        const sub = quiet ? "" : a.id === this.party ? "<em>LT</em> 0 s" : `<em>LT</em> ${esc(fmtDuration(this.lag[a.id]))}`;
        const se = tag.querySelector(".sub");
        if (se.dataset.v !== sub) { se.dataset.v = sub; se.innerHTML = sub; }
        const faces = this.layers.contacts ? this.facesHtml(a.id) : "", fe = tag.querySelector(".dsm-faces");
        if (fe.dataset.v !== faces) { fe.dataset.v = faces; fe.innerHTML = faces; }
        const rank = a.id === this.party ? 0 : a.id === focused ? 1 : a.id === "sun" ? 2 : a.kind === "planet" ? 3 : a.kind === "dwarf" ? 5 : 6;
        bodyBoxes.push({ tag, rank, x: s.x + tx, y: s.y + ty, w: tag.offsetWidth || 90, h: tag.offsetHeight || 26 });
        seen.add(a.id);
        continue;
      }
      if (a.type === "threat") {
        if (!this.layers.threats || close || !this.threat) continue;
        const fits = (q) => !q.behind && q.x > 180 && q.y > 80 && q.x < map.width - 40 && q.y < h - 110;
        let p = map.project(a.world);
        if (a.path) p = a.path.map((w) => map.project(w)).find(fits) ?? p;
        if (!fits(p)) continue;
        const e = this.el("threat", () => { const d = document.createElement("div"); d.className = "dsm-lbl dsm-threat"; d.innerHTML = `<span class="dsm-tdot" data-threat></span><div class="dsm-tag" data-threat><div><b></b><span class="sub"></span></div></div>`; return d; });
        const sub = e.querySelector(".sub"), txt = this.threatLine(map.jd), name = e.querySelector("b"), nm = threatName(this.threat.state);
        if (name.textContent !== nm) name.textContent = nm;
        if (sub.dataset.v !== txt) { sub.dataset.v = txt; sub.textContent = txt; }
        e.classList.toggle("is-selected", this.selectedThreat);
        e.classList.toggle("is-onmap", !!a.onMap);
        e.classList.toggle("is-left", p.x > map.width - 320); // near the right edge the tag sits on the left
        e.style.transform = `translate(${p.x}px, ${p.y}px)`;
        seen.add("threat");
        continue;
      }
      if (a.type === "tool") {
        const p = map.project(a.world);
        if (p.behind || !this.plan) continue;
        const e = this.el(a.id, () => { const d = document.createElement("div"); d.className = `dsm-lbl dsm-toolmark is-${a.kind}`; d.innerHTML = `<span class="dsm-tm"></span><b></b>`; return d; });
        const pl = this.plan, txt = a.kind === "flip" ? `Flip · day ${(pl.flip / 86400).toFixed(1)}`
          : a.kind === "arrive" ? `Arrival · ${fmtDate(pl.arrivalJd).date}` : `Ship · day ${((map.jd - pl.departJd)).toFixed(1)}`;
        const b = e.querySelector("b");
        if (b.dataset.v !== txt) { b.dataset.v = txt; b.textContent = txt; }
        e.style.transform = `translate(${p.x}px, ${p.y}px)`;
        seen.add(a.id);
        continue;
      }
      if (a.type === "site") {
        const pl = a.place;
        if (!this.layers.sites || (pl.visibility === "hidden" && !this.gm)) continue;
        if (a.level === "planet") { if (!close || map.familyOf(a.body) !== home || !a.facing) continue; }
        else if (close) continue;
        const p = map.project(a.world);
        // keep clear of the top bar and the footer readouts: a site that far out is off the useful view
        if (p.behind || p.x < -40 || p.y < 60 || p.x > map.width + 40 || p.y > h - 70) continue;
        const e = this.el(a.id, () => this.siteLabel(pl));
        e.classList.toggle("is-selected", this.selected === a.id);
        e.style.transform = `translate(${p.x}px, ${p.y}px)`;
        a.screen = p;
        const tag = e.querySelector(".dsm-tag");
        const fe = e.querySelector(".dsm-faces");
        if (fe) { const faces = this.layers.contacts ? this.facesHtml(null, pl.id) : ""; if (fe.dataset.v !== faces) { fe.dataset.v = faces; fe.innerHTML = faces; } }
        if (a.level === "planet") siteBoxes.push({ e, p, tag });
        else { // among the planets: fixed offset, yields to bodies when crowded
          tag.style.transform = "translate(12px, -11px)";
          bodyBoxes.push({ tag, rank: pl.party ? 0 : 7, x: p.x + 12, y: p.y - 11, w: tag.offsetWidth || 150, h: tag.offsetHeight || 22 });
        }
        seen.add(a.id);
      }
    }
    for (const [id, e] of this.els) e.classList.toggle("is-off", !seen.has(id));
    const kept = [];
    for (const b of bodyBoxes.sort((p, q) => p.rank - q.rank)) {
      const clash = kept.some((k) => b.x < k.x + k.w && b.x + b.w > k.x && b.y < k.y + k.h && b.y + b.h > k.y);
      b.tag.style.visibility = clash ? "hidden" : "";
      if (!clash) kept.push(b);
    }
    this.placeSiteLabels(siteBoxes, kept);

    const sel = this.selected && anchors.find((a) => a.id === this.selected);
    if (sel?.screen && seen.has(sel.id) && !this.dossierEl.hidden) {
      const box = this.dossierEl.getBoundingClientRect(), rootBox = this.root.getBoundingClientRect();
      const top = box.top - rootBox.top, px = box.left - rootBox.left;
      const py = Math.min(Math.max(sel.screen.y - 30, top + 40), top + box.height - 40);
      this.leaderEl.innerHTML = `${this.siteLeaders}<circle class="ring" cx="${sel.screen.x}" cy="${sel.screen.y}" r="11"/><polyline class="is-sel" points="${sel.screen.x + 11},${sel.screen.y} ${sel.screen.x + 40},${py} ${px},${py}"/><circle cx="${px}" cy="${py}" r="2.5"/>`;
    } else this.leaderEl.innerHTML = this.siteLeaders ?? "";

    const rng = this.root.querySelector("[data-range]"), view = close ? "Planetary" : map.closeness > 0.05 ? "Approach" : "System";
    if (rng.dataset.v !== view) { rng.dataset.v = view; rng.textContent = view; }
  }

  /**
   * Site labels on a planet cluster together: stack them so none overlaps, each tied to its marker by a leader.
   * Markers left of the planet's centre put their label on the left.
   */
  placeSiteLabels(items, obstacles = []) {
    const placed = [...obstacles.map(({ x, y, w, h }) => ({ x, y, w, h })), ...items.map((it) => ({ x: it.p.x - 8, y: it.p.y - 8, w: 16, h: 16 }))];
    const W = this.map.width;
    const t = this.map.track;
    const centre = t && t !== "sun" && !String(t).startsWith("site:") ? this.map.project(this.map.bodies.get(t).pivot.position) : null;
    let svg = "";
    items.sort((a, b) => a.p.y - b.p.y);
    for (const it of items) {
      const sel = it.e.classList.contains("is-selected") && !this.dossierEl.hidden;
      it.tag.style.visibility = sel ? "hidden" : "";
      if (sel) continue;
      const w = it.tag.offsetWidth || 160, h = it.tag.offsetHeight || 26;
      let left = centre && it.p.x < centre.x - 20;
      if (left && it.p.x - 40 - w < 150) left = false; // keep clear of the layer rail
      if (!left && it.p.x + 40 + w > W - 20) left = true;
      let x = left ? it.p.x - 40 - w : it.p.x + 40, y = it.p.y - h / 2;
      for (let guard = 0; guard < 24; guard++) {
        const hit = placed.find((b) => x < b.x + b.w + 6 && x + w + 6 > b.x && y < b.y + b.h + 3 && y + h + 3 > b.y);
        if (!hit) break;
        y = hit.y + hit.h + 3;
      }
      placed.push({ x, y, w, h });
      it.tag.style.transform = `translate(${x - it.p.x}px, ${y - it.p.y}px)`;
      const ex = left ? x + w + 4 : x - 4, ey = y + h / 2;
      const kx = left ? it.p.x - 12 : it.p.x + 12;
      const cls = it.e.classList.contains("dsm-signal") ? "is-signal" : it.e.classList.contains("is-party") ? "is-party" : "";
      svg += `<polyline class="${cls}" points="${it.p.x + (left ? -6 : 6)},${it.p.y} ${kx},${it.p.y} ${ex + (left ? 10 : -10)},${ey} ${ex},${ey}"/>`;
    }
    this.siteLeaders = svg;
  }

  /* ------------------------------------------------------------------ dossiers */
  openDossier(place) {
    this.selectedThreat = false;
    this.selected = place.id;
    this.selectedPlace = place;
    this.selectedBody = null;
    this.dossierEl.hidden = false;
    this.renderDossier(place);
  }

  /* ------------------------------------------------------------------ session opening */
  showOpening({ title, subtitle }) {
    this.hideOpening();
    const el = (this.openingEl = document.createElement("div"));
    el.className = "dsm-opening";
    el.innerHTML = `<div class="dsm-bar is-top"></div><div class="dsm-bar is-bottom"></div>
      <div class="dsm-card"><p class="dsm-card-k">DSC Field Kit</p><h1>${esc(title)}</h1><p class="dsm-card-s">${esc(subtitle)}</p></div>
      <div class="dsm-third"></div><button type="button" class="dsm-skip" data-skip>Skip ›</button>`;
    el.addEventListener("click", () => this.onAction?.("openingskip"));
    this.root.append(el);
    this.root.classList.add("is-opening", "is-opening-card");
    requestAnimationFrame(() => el.classList.add("is-on"));
  }

  /** The line in the lower third (empty clears it). */
  openingLine(text, alert = false) {
    const el = this.openingEl;
    if (!el) return;
    el.classList.add("is-past-card");
    this.root.classList.remove("is-opening-card");
    const third = el.querySelector(".dsm-third");
    third.classList.remove("is-in");
    setTimeout(() => { third.textContent = text ?? ""; third.classList.toggle("is-alert", alert && /^(Stranglet|Unknown incoming object) ·/.test(text ?? "")); if (text) third.classList.add("is-in"); }, 250);
  }

  hideOpening() {
    const el = this.openingEl;
    this.openingEl = null;
    this.root.classList.remove("is-opening", "is-opening-card");
    if (!el) return;
    el.classList.remove("is-on");
    setTimeout(() => el.remove(), 700);
  }

  /* ------------------------------------------------------------------ threat (Solar Line, published forecast) */
  setThreat(threat) {
    this.threat = threat;
    const b = this.root.querySelector("[data-layer=threats]");
    if (b) { b.disabled = !threat; b.title = threat ? "The approach to the Sun, as published on the Solar Line" : "Nothing published on the Solar Line"; }
    if (this.selectedThreat) threat ? this.renderThreatDossier() : this.closeDossier();
  }

  /** One line under the threat's label. */
  threatLine(jd) {
    const now = threatAt(this.threat, jd);
    if (!now) return "";
    if (now.state === "none") return "Approach · no arrival forecast";
    if (now.state === "forecast") {
      const w = `${fmtDate(this.threat.start).date} – ${fmtDate(this.threat.end).date}`;
      return now.phase === "inside" ? `Inside the forecast window · ${w}` : now.phase === "closed" ? "Window closed · unconfirmed" : `Arrival window · ${w}`;
    }
    if (now.phase === "reached") return "Deadline reached · awaiting confirmation";
    return `Impact in ${fmtDuration(now.left)}${now.distanceAU != null && now.distanceAU < 1000 ? ` · ${fmtAU(now.distanceAU)}` : ""}`;
  }

  openThreatDossier() {
    if (!this.threat) return;
    this.selected = null; this.selectedPlace = null; this.selectedBody = null;
    this.selectedThreat = true;
    delete this.dossierEl.dataset.v;
    this.dossierEl.hidden = false;
    this.renderThreatDossier();
  }

  renderThreatDossier() {
    const th = this.threat, now = threatAt(th, this.map.jd);
    if (!now) return;
    const row = (k, v, small = "") => `<div class="dsm-row"><dt>${esc(k)}</dt><dd><strong>${esc(v)}</strong>${small ? `<small>${esc(small)}</small>` : ""}</dd></div>`;
    const rows = [];
    let state = "No forecast", brief = "Only the direction of approach has been published: no distance, date or arrival window.";
    if (th.state === "forecast") {
      state = th.revised ? "Forecast revised" : "Forecast";
      brief = "An arrival window has been published. The object's position is not known.";
      rows.push(row("Window", `${fmtDate(th.start).date} – ${fmtDate(th.end).date}`));
      rows.push(row("Status", now.phase === "before" ? "Window not open yet" : now.phase === "inside" ? "Inside the forecast window" : "Window closed · unconfirmed",
        now.phase === "before" ? `opens in ${fmtDuration(now.left)}` : now.phase === "inside" ? `closes in ${fmtDuration(now.left)}` : ""));
    } else if (th.state === "exact") {
      state = "Exact date";
      brief = now.distanceAU != null ? "Impact date published, with the stranglet's distance. It moves at 99.8% of light speed: it crosses Neptune's orbit about 4 hours before impact and Earth's about 8 minutes before."
        : "Impact date published. The stranglet's position is not known.";
      rows.push(row("Impact", fmtDate(th.impact).date, fmtDate(th.impact).time));
      rows.push(row("Countdown", now.phase === "reached" ? "Deadline reached" : fmtDuration(now.left), now.phase === "reached" ? "awaiting confirmation" : "from the map's clock"));
      if (now.distanceAU != null) rows.push(row("Distance", fmtAU(now.distanceAU), "from the Sun"));
      if (now.next) rows.push(row("Next", now.next.name, `in ${fmtDuration((now.next.jd - this.map.jd) * 86400)}`));
    }
    rows.push(row("Approach", "From Sagittarius", "in the plane of the planets"));
    const html = `
      <header class="dsm-dh">
        <p class="dsm-k">Threat · Solar Line</p>
        <h2>${esc(threatName(th.state))}</h2>
        <div class="dsm-chips"><span class="dsm-chip is-threat">${esc(state)}</span></div>
        <button type="button" class="dsm-close" data-close aria-label="Close dossier">${icon("x")}</button>
      </header>
      <div class="dsm-db"><dl class="dsm-data">${rows.join("")}</dl>
        <div class="dsm-sec"><h3>Brief</h3><p>${esc(brief)}</p><p class="dsm-note">From the forecast published to the party on the Solar Line.${this.gmTools ? " Your private schedule is never read here." : ""}</p></div></div>
      ${th.state === "exact" && now.distanceAU != null && now.phase !== "reached" ? `<footer class="dsm-df"><button type="button" class="dsm-btn is-primary" data-threatwatch>${icon("play")}Final hours</button></footer>` : ""}`;
    if (this.dossierEl.dataset.v !== html) { this.dossierEl.dataset.v = html; this.dossierEl.innerHTML = html; }
  }

  openBodyDossier(id) {
    this.selectedThreat = false;
    this.selected = null;
    this.selectedPlace = null;
    this.selectedBody = id;
    this.dossierEl.hidden = false;
    this.renderBodyDossier(id);
  }

  /** Light lag and a 0.1 g burn from the party to a body or a site. */
  reach(place, bodyId, gees = 0.1) {
    const jd = this.map.jd, onParty = bodyId && bodyId === this.party;
    if (place && (place.anchor.type === "helio" || place.anchor.type === "free" || (place.anchor.type === "lagrange" && place.anchor.of === "sun" && /L[45]/.test(place.anchor.point)))) {
      const au = distance(this.partyPos, heliocentric(place.anchor, jd)), b = brachistochrone(au, gees);
      return { ls: lightSeconds(au), burn: { ...b, arrivalJd: jd + b.seconds / 86400 } };
    }
    return { ls: this.lag[bodyId] ?? 0, burn: onParty || !bodyId || bodyId === "sun" ? null : transfer(this.party, bodyId, jd, gees) };
  }

  lagRows(ls, burn, gees = 0.1, local = false) {
    if (local) return `<div class="dsm-row"><dt>Light lag</dt><dd><strong>Local</strong><small>same world as ${esc(this.partyLabel)}, a fraction of a second</small></dd></div>`;
    return `<div class="dsm-row"><dt>Light lag</dt><dd><strong>${esc(fmtDuration(ls))}</strong><small>one way from ${esc(this.partyLabel)} · ${esc(fmtDuration(2 * ls))} round trip</small></dd></div>
      ${burn ? `<div class="dsm-row"><dt>Burn ${gees} g</dt><dd><strong>${esc(fmtDuration(burn.seconds))}</strong><small>flip at ${esc(fmtDuration(burn.flip))} · arrive ${esc(fmtDate(burn.arrivalJd).date)}</small></dd></div>` : ""}`;
  }

  renderDossier(place) {
    const map = this.map, a = place.anchor, body = a.body;
    const bname = map.bodies.get(body)?.def.name ?? "Deep space";
    const { ls, burn } = this.reach(place, body);
    // here: at this site (or listed by it); around: on the same world, at no site this viewer knows
    const known = (sid) => sid && this.places.some((p) => p.id === sid && p.name);
    const here = this.contacts.filter((c) => (place.contacts ?? []).includes(c.id) || c.place?.site === place.id);
    const around = body && a.type !== "helio" ? this.contacts.filter((c) => !here.includes(c) && c.place?.body === body && !known(c.place?.site)) : [];
    const gmChips = this.gm ? `${place.visibility !== "revealed" ? `<span class="dsm-chip is-vis">${esc(place.visibility)}</span>` : ""}${place.proposed ? '<span class="dsm-chip is-prop">Proposed anchor</span>' : ""}` : "";
    this.dossierEl.innerHTML = `
      <header class="dsm-dh">
        <p class="dsm-k">Site dossier · ${esc(bname)}</p>
        <h2>${esc(place.name)}</h2>
        <div class="dsm-chips"><span class="dsm-chip is-fac">${esc(FACTION[place.faction] ?? place.faction)}</span><span class="dsm-chip">${esc(ANCHOR_LABEL[a.type])}</span>${place.party ? '<span class="dsm-chip is-party">Party here</span>' : ""}${gmChips}</div>
        <button type="button" class="dsm-close" data-close aria-label="Close dossier">${icon("x")}</button>
      </header>
      <div class="dsm-db">
        <figure class="dsm-fig">${place.image ? `<img src="${esc(place.image)}" alt="" loading="lazy">` : schematic(siteKind(place), place.id)}</figure>
        <dl class="dsm-data">
          ${place.population ? `<div class="dsm-row"><dt>Population</dt><dd>${esc(place.population)}</dd></div>` : ""}
          <div class="dsm-row"><dt>Position</dt><dd>${esc(whereText(a, bname))}</dd></div>
          ${place.party ? "" : this.lagRows(ls, burn, 0.1, a.body && this.map.familyOf(a.body) === this.map.familyOf(this.party))}
        </dl>
        <div class="dsm-sec"><h3>Brief</h3><p>${esc(place.summary)}</p></div>
        ${here.length ? `<div class="dsm-sec"><h3>Contacts here</h3>${this.peopleHtml(here)}</div>` : ""}
        ${around.length ? `<div class="dsm-sec"><h3>Elsewhere on ${esc(bname)}</h3>${this.peopleHtml(around)}</div>` : ""}
        ${this.gm && place.gmNote ? `<div class="dsm-sec"><h3>GM note</h3><p>${esc(place.gmNote)}</p></div>` : ""}
      </div>
      <footer class="dsm-df">
        <button type="button" class="dsm-btn is-primary" data-open="planner" data-to="site:${esc(place.id)}" ${place.party ? "disabled" : ""}>${icon("route")}Plot course</button>
        <button type="button" class="dsm-btn" data-open="ruler" data-to="site:${esc(place.id)}" ${place.party ? "disabled" : ""}>${icon("lag")}Measure light</button>
        ${body && body !== "sun" ? `<button type="button" class="dsm-btn" data-centre="${esc(body)}">${icon("target")}Centre</button>` : ""}
        ${this.gmTools && !place.marker ? `<span class="dsm-gmrow"><button type="button" class="dsm-btn is-amber" data-host="moveparty" data-id="site:${esc(place.id)}" ${place.party ? "disabled" : ""}>${icon("move")}Move party here</button>
          <button type="button" class="dsm-btn" data-host="editsite" data-id="${esc(place.id)}">${icon("edit")}Edit site</button></span>` : ""}
        ${this.gmTools && place.marker ? `<button type="button" class="dsm-btn is-amber" data-host="removemarker" data-id="${esc(place.id)}">${icon("trash")}Remove marker</button>` : ""}
      </footer>`;
  }

  renderBodyDossier(id) {
    const map = this.map, b = map.bodies.get(id), info = BODY_INFO[id] ?? {};
    const { ls, burn } = this.reach(null, id);
    const here = this.places.filter((p) => p.anchor.body === id || (p.anchor.body && map.bodies.get(p.anchor.body)?.def.parent === id));
    const listed = here.filter((p) => p.name && p.anchor.type !== "none");
    const signals = here.filter((p) => !p.name).length;
    const networks = here.filter((p) => p.anchor.type === "none");
    const moons = [...map.bodies.values()].filter((m) => m.def.parent === id);
    const people = this.contacts.filter((c) => c.place?.body === id || (c.place?.site && here.some((p) => p.id === c.place.site)));
    this.dossierEl.innerHTML = `
      <header class="dsm-dh">
        <p class="dsm-k">World dossier · ${esc(KIND[b.def.kind] ?? "")}</p>
        <h2>${esc(b.def.name)}</h2>
        <div class="dsm-chips">${id === this.party ? '<span class="dsm-chip is-party">Party here</span>' : ""}${moons.length ? `<span class="dsm-chip">${moons.length} moon${moons.length > 1 ? "s" : ""}</span>` : ""}</div>
        <button type="button" class="dsm-close" data-close aria-label="Close dossier">${icon("x")}</button>
      </header>
      <div class="dsm-db">
        <dl class="dsm-data">
          ${info.population ? `<div class="dsm-row"><dt>Population</dt><dd>${esc(info.population)}</dd></div>` : ""}
          ${id === this.party ? "" : this.lagRows(ls, burn, 0.1, map.familyOf(id) === map.familyOf(this.party))}
        </dl>
        ${info.summary ? `<div class="dsm-sec"><h3>Brief</h3><p>${esc(info.summary)}</p></div>` : ""}
        ${listed.length || signals ? `<div class="dsm-sec"><h3>Sites</h3><ul class="dsm-sites">
          ${listed.map((p) => `<li><button type="button" data-site="${esc(p.id)}">${icon("site")}<b>${esc(p.name)}</b><span>${esc(ANCHOR_LABEL[p.anchor.type])}${p.anchor.body !== id ? ` · ${esc(map.bodies.get(p.anchor.body)?.def.name)}` : ""}</span></button></li>`).join("")}
          ${signals ? `<li class="dsm-sites-signal"><span class="dsm-redact">${icon("lock")}${signals} unidentified signal${signals > 1 ? "s" : ""}</span></li>` : ""}
        </ul></div>` : ""}
        ${networks.length || info.notes?.length ? `<div class="dsm-sec"><h3>Networks</h3><ul class="dsm-notes">
          ${networks.map((p) => `<li><b>${esc(p.name)}</b>${esc(p.summary)}</li>`).join("")}${(info.notes ?? []).map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>` : ""}
        ${people.length ? `<div class="dsm-sec"><h3>Contacts on ${esc(b.def.name)}</h3>${this.peopleHtml(people)}</div>` : ""}
      </div>
      <footer class="dsm-df">
        <button type="button" class="dsm-btn is-primary" data-open="planner" data-to="body:${esc(id)}">${icon("route")}Plot course</button>
        <button type="button" class="dsm-btn" data-open="ruler" data-to="body:${esc(id)}">${icon("lag")}Measure light</button>
        ${this.gmTools ? `<button type="button" class="dsm-btn is-amber" data-host="moveparty" data-id="body:${esc(id)}" ${id === this.party && !this.partySite ? "disabled" : ""}>${icon("move")}Move party here</button>` : ""}
      </footer>`;
  }

  /**
   * Contacts in a dossier: the Contact Index's own cards when it offers them (status, attitude, trust, as there), else
   * a plain portrait row. The living first, the dead last, as the GM asked.
   */
  peopleHtml(list) {
    const rank = (c) => (c.status === "deceased" ? 1 : 0);
    const sorted = [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    if (sorted.every((c) => c.html)) return `<div class="dci-embed is-compact">${sorted.map((c) => c.html).join("")}</div>`;
    return `<div class="dsm-people">${sorted.map((c) => `<div class="dsm-person" data-status="${esc(c.status ?? "active")}"><img src="${esc(this.face(c))}" alt=""><div><b>${esc(c.name)}</b><span>${esc(c.role)}</span></div></div>`).join("")}</div>`;
  }

  /** Up to three portraits of contacts on a world (more as +N); their names on hover. */
  facesHtml(bodyId, siteId = null) {
    const shown = (sid) => sid && this.places.some((p) => p.id === sid && p.name);
    const here = siteId ? this.contacts.filter((c) => c.place?.site === siteId)
      : this.contacts.filter((c) => c.place?.body === bodyId && !shown(c.place?.site));
    if (!here.length) return "";
    const names = here.map((c) => (c.status && c.status !== "active" ? `${c.name} (${c.status})` : c.name)).join(", ");
    const rank = (c) => (c.status === "deceased" ? 1 : 0);
    const shownFaces = [...here].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
    return `<span class="dsm-facerow" title="${esc(names)}">${shownFaces.map((c) => `<img src="${esc(this.face(c))}" alt="" data-status="${esc(c.status ?? "active")}">`).join("")}${here.length > 3 ? `<em>+${here.length - 3}</em>` : ""}</span>`;
  }

  /** Portrait URL: in Foundry the contact's own image path; in the stand-alone page a local copy. */
  face(c) { return this.portraitBase ? this.portraitBase + String(c.img).split("/").pop() : String(c.img ?? ""); }

  /** Where the party is: { body, label, site }. Lag is measured from the body. */
  setParty({ body, label, site }) {
    this.party = body ?? this.party;
    this.partyLabel = label ?? this.partyLabel;
    this.partySite = site ?? null;
    const b = this.root.querySelector(".dsm-meta .is-party b");
    if (b) b.textContent = this.partyLabel;
  }

  /** Contacts and their whereabouts, as this viewer may know them. Faces and open dossiers follow. */
  setContacts(list) {
    this.contacts = list ?? [];
    for (const e of this.els.values()) { const fe = e.querySelector?.(".dsm-faces"); if (fe) fe.dataset.v = "~"; }
    if (!this.dossierEl.hidden) this.selectedPlace ? this.renderDossier(this.selectedPlace) : this.selectedBody && this.renderBodyDossier(this.selectedBody);
  }

  renderLegend() {
    const el = this.root.querySelector(".dsm-legend");
    el.hidden = !this.layers.factions;
    if (el.hidden) return;
    const used = [...new Set(this.places.filter((p) => p.name).map((p) => p.faction ?? "other"))];
    el.innerHTML = `<p class="dsm-k">Factions</p>${used.map((f) => `<span><i style="background:${FACTION_COLOR[f] ?? FACTION_COLOR.other}"></i>${esc(FACTION[f] ?? f)}</span>`).join("")}`;
  }

  bindClock() {
    const btn = this.root.querySelector("[data-clock]"), input = this.root.querySelector(".dsm-clockin");
    const pad = (n) => String(n).padStart(2, "0");
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const c = calendarDate(this.map.jd);
      input.value = `${String(c.year).padStart(4, "0")}-${pad(c.month)}-${pad(c.day)}T${pad(c.hour)}:${pad(c.minute)}`;
      btn.hidden = true; input.hidden = false; input.focus();
    });
    const done = (apply) => {
      if (input.hidden) return;
      const m = /^(\d{4,})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(input.value);
      input.hidden = true; btn.hidden = false;
      if (apply && m) this.onAction("date", julianDate({ year: +m[1], month: +m[2], day: +m[3], hour: +m[4], minute: +m[5] }));
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") done(true); else if (e.key === "Escape") { done(false); e.stopPropagation(); } });
    input.addEventListener("blur", () => done(true));
  }

  /** Short name of a navigation endpoint. */
  epName(ep) {
    if (!ep) return null;
    if (ep.kind === "body") return ep.id === "sun" ? "Sol" : this.map.bodies.get(ep.id)?.def.name ?? ep.id;
    return ep.place.name ?? "Unidentified signal";
  }

  setBanner(text) {
    const b = this.root.querySelector(".dsm-banner");
    b.hidden = !text;
    b.textContent = text ?? "";
  }

  /** The light ruler or route planner panel. state: { tool, from, to, picking, profile, gees, ruler, plan } */
  renderTool(st) {
    for (const b of this.root.querySelectorAll("[data-tool]")) b.setAttribute("aria-pressed", String(st?.tool === b.dataset.tool));
    this.plan = st?.tool === "planner" ? st.plan : null;
    if (!st) { this.toolEl.hidden = true; this.toolEl.innerHTML = ""; this.setBanner(null); return; }
    this.dossierEl.hidden = true;
    this.toolEl.hidden = false;
    if (st.tool === "editor") { this.renderEditor(st); return; }
    const slot = (k, label) => `<button type="button" class="dsm-slot${st.picking === k ? " is-picking" : ""}" data-pick="${k}">
      <span class="dsm-k">${label}</span><b>${esc(this.epName(st[k]) ?? (st.picking === k ? "Pick on the map…" : "Choose…"))}</b></button>`;
    const slots = `<div class="dsm-slots">${slot("from", "From")}<button type="button" class="dsm-swap" data-swap aria-label="Swap origin and destination">${icon("swap")}</button>${slot("to", "To")}</div>`;
    let body = "";
    if (st.tool === "ruler" && st.ruler) {
      const r = st.ruler;
      body = `<dl class="dsm-data">
        <div class="dsm-row is-big"><dt>One way</dt><dd><strong>${esc(fmtDuration(r.oneWay))}</strong></dd></div>
        <div class="dsm-row"><dt>Round trip</dt><dd><strong>${esc(fmtDuration(r.roundTrip))}</strong><small>a question and its answer</small></dd></div>
        <div class="dsm-row"><dt>Distance</dt><dd>${esc(r.au.toFixed(3))} AU<small>${esc((r.km / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 }))} million km</small></dd></div>
        <div class="dsm-row"><dt>At</dt><dd>${esc(fmtDate(this.map.jd).date)}<small>${esc(fmtDate(this.map.jd).time)} · changes as the worlds move</small></dd></div>
      </dl>
      <p class="dsm-hint">The pulse on the map is sped up; the panel shows the true time.</p>`;
    }
    if (st.tool === "planner") {
      const prof = PROFILE_KEYS.map(([k, l]) => `<button type="button" data-profile="${k}" aria-pressed="${st.profile === k}">${esc(l)}</button>`).join("");
      body = `<div class="dsm-profiles" role="group" aria-label="Acceleration">${prof}</div>
        <label class="dsm-gees"><span class="dsm-k">Acceleration</span><input type="number" data-gees min="0.01" max="3" step="0.01" value="${esc(st.gees)}" ${st.profile === "custom" ? "" : "disabled"}> g
          <small>${esc(st.profile === "custom" ? "Your own burn" : PROFILES[st.profile].note)}</small></label>`;
      const p = st.plan;
      if (p) {
        const warn = p.sunClearanceAU < 0.3 ? `<div class="dsm-warn">${icon("warn")}The straight burn passes ${esc(p.sunClearanceAU.toFixed(2))} AU from the Sun. Plan a dogleg.</div>` : "";
        body += `<dl class="dsm-data">
          <div class="dsm-row is-big"><dt>Travel</dt><dd><strong>${esc(fmtDuration(p.seconds))}</strong></dd></div>
          <div class="dsm-row"><dt>Depart</dt><dd>${esc(fmtDate(p.departJd).date)}<small>${esc(fmtDate(p.departJd).time)}</small></dd></div>
          <div class="dsm-row"><dt>Flip</dt><dd>${esc(fmtDuration(p.flip))}<small>turn over at mid-distance and brake</small></dd></div>
          <div class="dsm-row"><dt>Arrive</dt><dd><strong>${esc(fmtDate(p.arrivalJd).date)}</strong><small>${esc(fmtDate(p.arrivalJd).time)}</small></dd></div>
          <div class="dsm-row"><dt>Peak speed</dt><dd>${esc(Math.round(p.peakKmS).toLocaleString("en-US"))} km/s<small>${esc((p.peakKmS / 2997.92458).toFixed(2))}% of light</small></dd></div>
          <div class="dsm-row"><dt>Δv</dt><dd>${esc(Math.round(p.dvKmS).toLocaleString("en-US"))} km/s</dd></div>
          <div class="dsm-row"><dt>Distance</dt><dd>${esc(p.au.toFixed(3))} AU<small>marks every ${p.tickDays === 1 ? "day" : p.tickDays === 7 ? "week" : "30 days"}</small></dd></div>
          <div class="dsm-row"><dt>Lag on arrival</dt><dd>${esc(fmtDuration(p.lagOnArrival))}<small>from ${esc(this.epName(st.from))}</small></dd></div>
        </dl>${warn}`;
      }
    }
    const actions = st.tool === "planner"
      ? `<button type="button" class="dsm-btn is-primary" data-tact="preview" ${st.plan ? "" : "disabled"}>${icon("play")}${st.previewing ? "Stop preview" : "Preview trip"}</button>
         <button type="button" class="dsm-btn" data-tact="arrival" ${st.plan ? "" : "disabled"}>${icon("fwd2")}Go to arrival</button>
         <button type="button" class="dsm-btn" data-tact="recalc" ${st.plan ? "" : "disabled"} title="Depart at the map's current date">${icon("now")}Depart now</button>
         ${this.gmTools ? `<button type="button" class="dsm-btn is-amber" data-host="applytrip" ${st.plan ? "" : "disabled"} title="Move the party to the destination and advance the world clock">${icon("check")}Apply trip</button>` : ""}`
      : `<button type="button" class="dsm-btn is-primary" data-tact="replay" ${st.ruler ? "" : "disabled"}>${icon("lag")}Send pulse</button>`;
    this.toolEl.innerHTML = `
      <header class="dsm-dh">
        <p class="dsm-k">${st.tool === "ruler" ? "Light ruler" : "Route planner · flip-and-burn"}</p>
        <h2>${esc(st.tool === "ruler" ? "Light lag" : "Plot course")}</h2>
        <button type="button" class="dsm-close" data-tact="toolclose" aria-label="Close">${icon("x")}</button>
      </header>
      <div class="dsm-db">${slots}${body}</div>
      <footer class="dsm-df">${actions}</footer>`;
    this.setBanner(st.picking ? `Pick the ${st.picking === "from" ? "origin" : "destination"}: click a world or site, or search. Esc cancels.` : null);
  }

  /** GM site editor in the side panel. */
  renderEditor(st) {
    const bodies = [...this.map.bodies.values()].map((b) => ({ id: b.def.id, name: b.def.id === "sun" ? "Sol" : b.def.name, parent: b.def.parent }));
    this.toolEl.innerHTML = `
      <header class="dsm-dh">
        <p class="dsm-k">Site editor · GM</p>
        <h2>${esc(st.isNew ? "New site" : st.draft.name)}</h2>
        <button type="button" class="dsm-close" data-tact="toolclose" aria-label="Close">${icon("x")}</button>
      </header>
      <div class="dsm-db">${editorHtml(st.draft, { bodies, isNew: st.isNew, pickImage: !!this.pickImage })}
        <p class="dsm-hint">Changes show on the map as you make them; players see nothing until you save.</p></div>
      <footer class="dsm-df">
        <button type="button" class="dsm-btn is-primary" data-tact="editsave">${icon("check")}Save</button>
        <button type="button" class="dsm-btn" data-tact="toolclose">${icon("x")}Cancel</button>
        ${st.isNew ? "" : `<button type="button" class="dsm-btn is-danger" data-tact="editdelete">${icon("trash")}Delete</button>`}
      </footer>`;
    this.setBanner(null);
  }

  closeDossier() { this.selectedThreat = false; delete this.dossierEl.dataset.v; this.selected = null; this.selectedPlace = null; this.selectedBody = null; this.dossierEl.hidden = true; this.dossierEl.innerHTML = ""; }
}
