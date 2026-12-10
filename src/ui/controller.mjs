/**
 * Glue between the scene and the HUD: clicks, keys, the clock, the instruments and the frame loop. No Foundry.
 * The Foundry window (stage 4) wraps this same controller.
 */
import { QUALITIES } from "../scene/system.mjs";
import { SPEEDS } from "./hud.mjs";
import { siteLevel, forPlayers } from "../data/sites.mjs";
import { lightRuler, planRoute, PROFILES } from "../ephemeris/navigation.mjs";
import { ROUTES } from "../data/routes.mjs";
import { newSite, readEditor, formValues } from "./editor.mjs";
import { AutoQuality } from "./autoquality.mjs";
import { tone } from "./sound.mjs";
import { threatName } from "../data/threat.mjs";

/** The quality button cycles through these; "auto" watches the frame rate. */
export const QUALITY_MODES = ["auto", "low", "medium", "high"];

export class MapController {
  constructor(map, hud, { campaignJd, places = [], gm = false, routes = ROUTES, host = null, onFrame, quality = null } = {}) {
    this.map = map;
    this.hud = hud;
    this.campaignJd = campaignJd ?? map.jd;
    this.allPlaces = places;
    this.routes = routes;
    this.host = host; // Foundry layer: persistence, party, sockets. Null in the stand-alone page.
    this.followWorld = true; // the map's clock follows the world's until someone moves it
    this.playing = false;
    this.speed = 1;
    this.tool = null; // { tool, from, to, picking, profile, gees, ruler, plan, previewing }
    this.preview = null;
    this.onFrame = onFrame;
    this.fps = { frames: 0, t: 0, value: 0 };
    // quality: { mode: "auto" | level, onMode(mode), onAutoLevel(level) } from the host; none in the stand-alone page
    this.qualityHost = quality;
    this.auto = quality?.mode === "auto" ? this.autoQuality(map.quality) : null;
    hud.onAction = (type, data) => this.action(type, data);
    map.on((type, id) => {
      if (type !== "focus") return;
      if (String(id).startsWith("site:")) hud.setFocus(id, this.places[id.slice(5)]);
      else hud.setFocus(id, hud.selectedPlace?.anchor.body === id ? hud.selectedPlace : null);
    });
    this.setGm(gm);
  }

  /** GM view: every site with its notes. Players' view: only the copy players would receive. */
  setGm(gm) {
    this.gm = gm;
    const list = gm ? this.allPlaces : forPlayers(this.allPlaces);
    this.places = Object.fromEntries(list.map((p) => [p.id, p]));
    this.map.setPlaces(list);
    this.hud.setPlaces(list, { gm });
    this.map.instruments.setRoutes(this.routes, (id) => this.endpoint(id));
    if (this.tool) { // an endpoint the new view cannot see is dropped
      for (const k of ["from", "to"]) if (this.tool[k]?.kind === "site" && !this.places[this.tool[k].place.id]?.name) this.tool[k] = null;
      this.compute();
    }
  }

  /** Replace every site (live update from the world, or after the GM saves). */
  setPlaces(list) {
    this.allPlaces = list;
    if (this.tool?.tool === "editor") return; // the editor's preview owns the map until it closes
    this.setGm(this.gm);
    if (this.hud.selectedPlace) {
      const again = this.places[this.hud.selectedPlace.id];
      if (again?.name) this.hud.openDossier(again); else this.hud.closeDossier();
    }
  }

  /** The world date moved (Foundry): follow it unless someone took the clock. */
  setCampaignJd(jd) {
    this.campaignJd = jd;
    if (this.followWorld && !this.preview && !this.playing) this.setDate(jd);
  }

  /** What a GM sends with "Show to all". Only revealed sites travel; anything else falls back to its world. */
  viewState() {
    const map = this.map, sel = this.hud.selectedPlace;
    const visible = (p) => p && p.visibility === "revealed" && !p.marker;
    let focus = map.track ?? "sun";
    if (focus.startsWith("site:") && !visible(this.allPlaces.find((p) => p.id === focus.slice(5)))) focus = "sun";
    return { focus, site: visible(sel) ? sel.id : null, world: this.hud.selectedBody ?? null, scale: map.scale, jd: map.jd };
  }

  /** A view sent by the GM. */
  applyView(v) {
    const map = this.map;
    if (this.tool) this.closeTool();
    this.playing = false;
    this.followWorld = false;
    if (Number.isFinite(v.jd)) this.setDate(v.jd);
    if (v.scale && v.scale !== map.scale) map.setScale(v.scale);
    const focus = String(v.focus ?? "sun");
    if (focus.startsWith("site:") ? this.places[focus.slice(5)]?.name : map.bodies.has(focus)) map.focus(focus);
    if (v.site && this.places[v.site]?.name) this.hud.openDossier(this.places[v.site]);
    else if (v.world && map.bodies.has(v.world)) this.hud.openBodyDossier(v.world);
    else this.hud.closeDossier();
    this.refresh();
  }

  /* ------------------------------------------------------------------ GM site editor (Foundry) */
  openEditor(id) {
    this.stopPreview();
    this.map.instruments.hideRuler(); this.map.instruments.hidePlan();
    this.hud.closeDossier();
    const site = id ? this.allPlaces.find((p) => p.id === id) : null;
    const body = this.map.track && this.map.bodies.has(this.map.track) ? this.map.track : null;
    const draft = site ? JSON.parse(JSON.stringify(site)) : newSite(body);
    this.tool = { tool: "editor", draft, isNew: !site, original: site };
    this.previewDraft();
    this.hud.renderTool(this.tool);
  }

  /** Show the draft on the map as it is being edited (GM view of everything, draft included). */
  previewDraft() {
    const t = this.tool, d = t.draft;
    const list = this.allPlaces.filter((p) => p.id !== (t.original?.id ?? "\0"));
    const shown = { ...d, id: d.id || "__draft__" };
    this.map.setPlaces([...list, shown]);
    this.hud.setPlaces([...list, shown], { gm: this.gm }); // labels follow the draft's name
  }

  editDraft(form) {
    const t = this.tool;
    if (t?.tool !== "editor") return;
    const before = t.draft.anchor.type;
    t.draft = readEditor(formValues(form), t.draft, { taken: this.allPlaces.map((p) => p.id) });
    if (t.isNew) t.draft.id = ""; // the id is fixed on save
    this.previewDraft();
    if (t.draft.anchor.type !== before) this.hud.renderTool(t); // other anchor fields
  }

  async saveDraft() {
    const t = this.tool;
    if (t?.tool !== "editor") return;
    const form = this.hud.toolEl.querySelector(".dsm-editor");
    const site = readEditor(form ? formValues(form) : {}, t.draft, { taken: this.allPlaces.filter((p) => p.id !== t.original?.id).map((p) => p.id) });
    const list = t.isNew ? [...this.allPlaces, site] : this.allPlaces.map((p) => (p.id === t.original.id ? site : p));
    this.tool = null;
    this.hud.renderTool(null);
    if (this.host?.saveSites) await this.host.saveSites(list);
    this.setPlaces(list);
    this.action("site", site.id);
  }

  async deleteDraft() {
    const t = this.tool;
    if (t?.tool !== "editor" || t.isNew) return;
    if (this.host?.confirmDelete && !(await this.host.confirmDelete(t.original))) return;
    const list = this.allPlaces.filter((p) => p.id !== t.original.id);
    this.tool = null;
    this.hud.renderTool(null);
    if (this.host?.saveSites) await this.host.saveSites(list);
    this.setPlaces(list);
  }

  /** An endpoint from an id: a body id, a site id, or "body:<id>" / "site:<id>". */
  endpoint(ref) {
    if (!ref) return null;
    const [k, id] = ref.includes(":") ? ref.split(":") : [this.map.bodies.has(ref) ? "body" : "site", ref];
    if (k === "body") return this.map.bodies.has(id) ? { kind: "body", id } : null;
    const place = this.places[id];
    return place?.name ? { kind: "site", place } : null;
  }

  partyEndpoint() {
    const p = Object.values(this.places).find((x) => x.party);
    return p ? { kind: "site", place: p } : { kind: "body", id: this.hud.party };
  }

  /* ------------------------------------------------------------------ instruments */
  openTool(name, to) {
    const keep = this.tool && this.tool.tool !== name ? this.tool : null; // switching tool keeps the pair
    this.stopPreview();
    this.hud.closeDossier();
    const focusEp = this.map.track && this.map.track !== "sun" && this.map.track !== this.hud.party ? this.endpoint(this.map.track.replace(/^site:/, "")) : null;
    this.tool = {
      tool: name, from: keep?.from ?? this.partyEndpoint(), to: to ? this.endpoint(to) : keep?.to ?? focusEp,
      picking: null, profile: keep?.profile ?? "courier", gees: keep?.gees ?? PROFILES.courier.g, departJd: this.map.jd
    };
    if (!this.tool.to) this.tool.picking = "to";
    this.compute();
  }

  /** Open the ruler or the planner between two endpoints (ids), e.g. from another module's calculator. */
  measure(name, from, to, { gees, jd } = {}) {
    if (Number.isFinite(jd) && Math.abs(jd - this.map.jd) > 1e-6) { this.followWorld = false; this.playing = false; this.map.setDate(jd); }
    this.openTool(name, to);
    const a = from ? this.endpoint(from) : null;
    if (a) this.tool.from = a;
    if (name === "planner" && gees > 0) {
      const named = Object.entries(PROFILES).find(([, p]) => Math.abs(p.g - gees) < 1e-9);
      this.tool.profile = named ? named[0] : "custom"; this.tool.gees = gees;
    }
    this.compute({ keepDepart: false });
    this.refresh();
  }

  closeTool() {
    this.stopPreview();
    const wasEditor = this.tool?.tool === "editor";
    this.tool = null;
    if (wasEditor) this.setGm(this.gm); // drop the unsaved preview
    this.map.instruments.hideRuler();
    this.map.instruments.hidePlan();
    this.hud.renderTool(null);
  }

  compute({ keepDepart = true } = {}) {
    const t = this.tool, ins = this.map.instruments;
    if (!t) return;
    t.ruler = t.plan = null;
    ins.hideRuler(); ins.hidePlan();
    const same = t.from && t.to && JSON.stringify(t.from.kind === "site" ? t.from.place.id : t.from.id) === JSON.stringify(t.to.kind === "site" ? t.to.place.id : t.to.id);
    if (t.from && t.to && !same) {
      if (t.tool === "ruler") { t.ruler = lightRuler(t.from, t.to, this.map.jd); ins.setRuler(t.from, t.to); }
      else {
        if (!keepDepart) t.departJd = this.map.jd;
        t.plan = planRoute(t.from, t.to, t.departJd, t.gees);
        ins.setPlan(t.plan);
      }
    }
    this.hud.renderTool(t);
  }

  /** Run the clock from departure to arrival in ~8 s, the ship flying its burn. */
  startPreview() {
    const p = this.tool?.plan;
    if (!p) return;
    this.playing = false;
    this.followWorld = false;
    this.preview = { from: p.departJd, to: p.arrivalJd, t: 0, dur: this.map.still ? 0.001 : 8 };
    this.tool.previewing = true;
    this.map.setDate(p.departJd);
    this.refresh();
  }

  stopPreview() { if (this.preview) { this.preview = null; if (this.tool) this.tool.previewing = false; this.hud.renderTool(this.tool); } }

  action(type, data) {
    const { map, hud } = this;
    const t = this.tool;
    if (type.startsWith("host:")) {
      const what = type.slice(5);
      if (what === "editsite") return this.openEditor(data);
      if (what === "newsite") return this.openEditor(null);
      return this.host?.[what]?.(data, this);
    }
    if (type === "editdraft") return this.editDraft(data);
    if (type === "editsave") return this.saveDraft();
    if (type === "editdelete") return this.deleteDraft();
    if (t?.tool === "editor" && (type === "focus" || type === "site")) { if (type === "focus") this.map.focus(data); return; }
    // While picking an endpoint, a click on a world or site fills the slot instead of flying there.
    if (t?.picking && (type === "focus" || type === "site")) {
      const ep = this.endpoint(type === "site" ? `site:${data}` : `body:${data}`);
      if (ep) { t[t.picking] = ep; t.picking = t.from ? (t.to ? null : "to") : "from"; this.compute(); }
      return;
    }
    switch (type) {
      case "focus":
        if (data === map.track && data !== "sun" && !map.tween) { if (t) this.closeTool(); hud.openBodyDossier(data); break; } // second click: the world's dossier
        if (hud.selectedPlace && hud.selectedPlace.anchor.body !== data) hud.closeDossier();
        if (hud.selectedBody && hud.selectedBody !== data) hud.closeDossier();
        if (data === "sun") hud.closeDossier();
        map.focus(data);
        break;
      case "site": {
        const place = this.places[data];
        if (!place?.name) return;
        if (t) this.closeTool();
        hud.openDossier(place);
        if (siteLevel(place.anchor) === "system") { map.focus(`site:${data}`); break; }
        hud.setFocus(place.anchor.body, place);
        if (map.track !== place.anchor.body) map.focus(place.anchor.body);
        break;
      }
      case "tool":
        if (t?.tool === data.tool && !data.to) this.closeTool();
        else this.openTool(data.tool, data.to);
        break;
      case "threat": if (t) this.closeTool(); hud.openThreatDossier(); break;
      case "threatwatch": // the last hours before impact: the stranglet crosses the system
        if (this.threat?.state !== "exact") break;
        this.followWorld = false; this.playing = false; this.speed = 0; this.stopPreview(); // 1 h/s: press play to watch it cross
        this.setDate(this.threat.impact - 4.6 / 24);
        map.focus("sun");
        hud.openThreatDossier();
        break;
      case "toolclose": this.closeTool(); break;
      case "openingskip": this.skipOpening(); break;
      case "contact": this.host?.opencontact?.(data); break; // the Contact Index, on that contact
      case "pick": if (t) { t.picking = t.picking === data ? null : data; hud.renderTool(t); } break;
      case "swap": if (t) { [t.from, t.to] = [t.to, t.from]; this.compute(); } break;
      case "profile":
        if (!t) break;
        t.profile = data;
        if (data !== "custom") t.gees = PROFILES[data].g;
        this.compute();
        break;
      case "gees": if (t && Number.isFinite(data)) { t.gees = Math.min(3, Math.max(0.01, data)); this.compute(); } break;
      case "replay": map.instruments.replayRuler(); break;
      case "preview": this.preview ? this.stopPreview() : this.startPreview(); hud.renderTool(this.tool); break;
      case "arrival": if (t?.plan) { this.followWorld = false; this.stopPreview(); this.setDate(t.plan.arrivalJd); } break;
      case "recalc": this.compute({ keepDepart: false }); break;
      case "gm": this.setGm(!this.gm); break;
      case "close": {
        hud.closeDossier();
        const f = map.track ?? "sun";
        hud.setFocus(f, String(f).startsWith("site:") ? this.places[f.slice(5)] : null);
        break;
      }
      case "back":
        if (t?.picking) { t.picking = null; hud.renderTool(t); }
        else if (t) this.closeTool();
        else if (!hud.dossierEl.hidden) this.action("close");
        else if (map.track && map.track !== "sun") this.action("focus", map.bodies.get(map.track)?.def.parent ?? "sun");
        break;
      case "scale": map.setScale(data); this.refresh(); break;
      case "step": this.followWorld = false; this.setDate(map.jd + data); break;
      case "date": if (Number.isFinite(data)) { this.followWorld = false; this.playing = false; this.setDate(data); } break;
      case "now": this.followWorld = true; this.playing = false; this.stopPreview(); this.setDate(this.campaignJd); break;
      case "play": this.followWorld = false; this.stopPreview(); this.playing = !this.playing; this.refresh(); break;
      case "speed": this.speed = (this.speed + 1) % SPEEDS.length; this.refresh(); break;
      case "quality": {
        const mode = QUALITY_MODES[(QUALITY_MODES.indexOf(this.auto ? "auto" : map.quality) + 1) % QUALITY_MODES.length];
        this.auto = mode === "auto" ? this.autoQuality(this.qualityHost?.autoLevel ?? "high") : null;
        map.setQuality(mode === "auto" ? this.auto.level : mode);
        this.qualityHost?.onMode?.(mode);
        this.refresh();
        break;
      }
    }
  }

  /** The stranglet's approach from the Solar Line's published forecast (null: nothing to draw). */
  setThreat(threat) {
    this.threat = threat ?? null;
    this.map.instruments.setThreat(this.threat);
    this.hud.setThreat(this.threat);
  }

  setDate(jd) {
    this.map.setDate(jd);
    if (this.tool?.tool === "ruler" && this.tool.ruler) { this.tool.ruler = lightRuler(this.tool.from, this.tool.to, jd); this.hud.renderTool(this.tool); }
    this.refresh();
  }

  refresh() { this.hud.refresh({ playing: this.playing, speed: this.speed, quality: this.map.quality, auto: !!this.auto }); }

  /** Start watching the frame rate from a level; a step down changes the scene and is remembered by the host. */
  autoQuality(level) {
    return new AutoQuality({ level, onChange: (l) => { this.map.setQuality(l); this.qualityHost?.onAutoLevel?.(l); this.refresh(); } });
  }

  /** Pointer and keyboard on the canvas: a click (not a drag) on a body flies to it (or picks it). */
  bind(canvas, keyTarget = globalThis) {
    let down = null;
    canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener("pointerup", (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const r = canvas.getBoundingClientRect();
      const id = this.map.pick(e.clientX - r.left, e.clientY - r.top);
      if (id && (id !== this.map.track || this.tool?.picking)) this.action("focus", id);
    });
    canvas.addEventListener("dblclick", () => this.action("back"));
    keyTarget.addEventListener("keydown", (e) => {
      if (e.target?.closest?.("input, textarea, select")) return;
      if (e.key === "/") { this.hud.searchInput?.focus(); e.preventDefault(); return; }
      if (e.key === "Escape" && this.openingRun) { this.skipOpening(); e.preventDefault(); return; }
      if (this.openingRun) return; // the opening has the controls until it ends
      if (e.key === "Escape") { this.action("back"); e.preventDefault(); }
      else if (e.key === "Home") this.action("focus", "sun");
      else if (e.key === " ") { this.action("play"); e.preventDefault(); }
    });
  }

  /* ------------------------------------------------------------------ session opening */
  /**
   * About 20 s for the table: title card over the whole system (pulling in from deep space, slowly turning), the
   * threat if one is published, then a flight to the party's world and its site, with a soft tone at the start and on
   * landing. Anyone can skip it (click or Esc). Uses only what this user may already see.
   * spec: { jd, title, subtitle, partyLabel, partyBody, partySite, volume }
   */
  opening(spec = {}) {
    this.skipOpening(false);
    const map = this.map, hud = this.hud;
    if (this.tool) this.closeTool();
    this.playing = false; this.followWorld = false;
    if (Number.isFinite(spec.jd)) this.setDate(spec.jd);
    if (map.scale !== "narrative") map.setScale("narrative");
    hud.closeDossier();
    const site = spec.partySite && this.places[spec.partySite]?.name ? this.places[spec.partySite] : null;
    const body = map.bodies.has(spec.partyBody) ? spec.partyBody : site?.anchor?.body && map.bodies.has(site.anchor.body) ? site.anchor.body : null;
    const end = site ? `site:${site.id}` : body ?? "sun";
    const d = map.viewDistance("sun"), lift = 0.42;
    map.setView({ target: "sun", offset: map.camera.position.clone().set(0, Math.sin(lift) * d * 4.5, Math.cos(lift) * d * 4.5) });
    map.focus("sun", { duration: 7, distance: d * 1.05 });
    map.controls.autoRotate = true; map.controls.autoRotateSpeed = 0.35;
    hud.showOpening({ title: spec.title ?? "DSC Astrogation", subtitle: spec.subtitle ?? "" });
    tone("open", spec.volume);
    const threat = this.threat ? hud.threatLine(map.jd) : "";
    const steps = [
      [3.6, () => hud.openingLine(threat ? `${threatName(this.threat.state)} · ${threat}` : "The Solar System", !!threat)],
      [8.5, () => { map.controls.autoRotate = false; if (body) { map.focus(body); hud.openingLine(map.bodies.get(body)?.def?.name ?? body); } }],
      [13.5, () => { if (site) map.focus(end); }],
      [17, () => {
        if (site) hud.openDossier(site); else if (body) hud.openBodyDossier(body);
        hud.openingLine(spec.partyLabel ? `Party · ${spec.partyLabel}` : "", true);
        tone("land", spec.volume);
      }],
      [20.5, () => this.skipOpening(false)]
    ];
    const run = (this.openingRun = { timers: [], end, site, body, resolve: null });
    // Esc skips wherever the focus is (and doesn't reach Foundry, which would close the window)
    run.key = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.skipOpening(); } };
    globalThis.addEventListener?.("keydown", run.key, true);
    const done = new Promise((resolve) => { run.resolve = resolve; });
    for (const [t, f] of steps) run.timers.push(setTimeout(() => { if (this.openingRun === run) f(); }, (this.openingScale ?? 1) * t * 1000));
    this.refresh();
    return done;
  }

  /** End the opening now (skip = jump straight to the party). */
  skipOpening(jump = true) {
    const run = this.openingRun;
    if (!run) return;
    this.openingRun = null;
    for (const t of run.timers) clearTimeout(t);
    globalThis.removeEventListener?.("keydown", run.key, true);
    this.map.controls.autoRotate = false;
    if (jump) {
      this.map.focus(run.end, { duration: 1.2 });
      if (run.site) this.hud.openDossier(run.site); else if (run.body) this.hud.openBodyDossier(run.body);
    }
    this.hud.hideOpening();
    run.resolve?.();
  }

  /** One frame: advance the clock (or the trip preview), draw, label, count frames. */
  frame(dt) {
    if (this.preview) {
      const pv = this.preview;
      pv.t += dt;
      const k = Math.min(1, pv.t / pv.dur), e = k * k * (3 - 2 * k);
      this.map.setDate(pv.from + (pv.to - pv.from) * e);
      this.since = (this.since ?? 0) + dt;
      if (this.since > 0.25 || k >= 1) { this.since = 0; this.refresh(); }
      if (k >= 1) this.stopPreview();
    } else if (this.playing) {
      this.setDateQuiet(this.map.jd + SPEEDS[this.speed][0] * dt, dt);
    }
    this.map.render(dt);
    this.auto?.frame(dt);
    this.hud.update();
    const f = this.fps;
    f.frames++; f.t += dt;
    if (f.t >= 0.5) { f.value = f.frames / f.t; f.frames = 0; f.t = 0; this.hud.setFps(f.value); }
    this.onFrame?.(dt);
  }

  setDateQuiet(jd, dt) {
    this.map.setDate(jd);
    this.since = (this.since ?? 0) + dt;
    if (this.since > 0.25) { // text 4× a second is plenty
      this.since = 0;
      if (this.tool?.tool === "ruler" && this.tool.ruler) { this.tool.ruler = lightRuler(this.tool.from, this.tool.to, jd); this.hud.renderTool(this.tool); }
      this.refresh();
    }
  }

  start() {
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { cancelAnimationFrame(this.raf); }
}
