/**
 * The Astrogation window: the stand-alone map (scene, HUD, controller) inside an ApplicationV2, wired to the world:
 * sites from the GM's master or the players' copy, contacts and party from the Campaign Setting, the world clock,
 * "Show to all" over the module socket and session markers.
 */
import { SystemMap, QUALITIES } from "../scene/system.mjs";
import { Hud, fmtDate } from "../ui/hud.mjs";
import { MapController } from "../ui/controller.mjs";
import { fmtDuration } from "../ephemeris/ephemeris.mjs";
import {
  MOD, CS, viewerPlaces, savePlaces, getMarkers, setMarkers, readParty, writeParty, lagBody, loadContacts, worldJd, publishedPlaces, loadThreat
} from "./store.mjs";
import { BODY } from "../data/bodies.mjs";
import { siteLevel } from "../data/sites.mjs";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const L = (k, d) => game.i18n.format(`DSM.${k}`, d ?? {});
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** "auto" picks a quality from the GPU and the screen: software renderers and integrated chips start low. */
export function autoQuality(renderer) {
  const gl = renderer?.getContext?.();
  const dbg = gl?.getExtension?.("WEBGL_debug_renderer_info");
  const name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "").toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return "low";
  if (/intel|uhd|iris|mali|adreno|powervr|apple m1(?! (pro|max))/.test(name)) return "medium";
  return "high";
}

export class Astrogation extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "dsm-astrogation", classes: ["dsm-window"],
    window: { title: "DSM.Title", icon: "fa-solid fa-satellite", resizable: true, minimizable: true },
    position: { width: Math.min(1440, (globalThis.innerWidth ?? 1440) - 60), height: Math.min(880, (globalThis.innerHeight ?? 880) - 60) }
  };

  static instance = null;

  /** Open (or bring forward) the map. */
  static async open() {
    const app = (this.instance ??= new this());
    if (app.rendered) { app.bringToFront?.(); if (app.minimized) await app.maximize(); return app; }
    await app.render({ force: true });
    await app.ready;
    return app;
  }

  constructor(options) {
    super(options);
    this.ready = new Promise((r) => { this._resolveReady = r; });
  }

  _getHeaderControls() {
    return [...(super._getHeaderControls?.() ?? []), { icon: "fa-solid fa-expand", label: "DSM.Fullscreen", action: "dsmFullscreen", onClick: () => this.toggleFull() }];
  }

  async _renderHTML() {
    if (this.stage) return this.stage;
    const stage = document.createElement("div");
    stage.className = "dsm-stage";
    stage.innerHTML = `<canvas></canvas><div class="dsm-hudroot"></div><div class="dsm-boot">${esc(L("Booting"))}</div>`;
    this.stage = stage;
    return stage;
  }

  _replaceHTML(result, content) { if (!content.contains(result)) content.replaceChildren(result); }

  async _onFirstRender(context, options) {
    await super._onFirstRender?.(context, options);
    try { await this.boot(); } catch (err) {
      console.error(`${MOD} | Astrogation failed to start`, err);
      this.stage.querySelector(".dsm-boot").textContent = L("BootFailed");
      ui.notifications.error(L("BootFailed"));
    }
    this._resolveReady(this);
  }

  async boot() {
    const canvas = this.stage.querySelector("canvas");
    const want = game.settings.get(MOD, "quality");
    const map = (this.map = new SystemMap({
      canvas, assetBase: `modules/${MOD}/assets/textures/`, jd: worldJd(),
      scale: game.settings.get(MOD, "defaultScale") ?? "narrative", quality: QUALITIES.includes(want) ? want : "high"
    }));
    await map.init();
    // auto: the level this computer settled on before, else a first guess from the GPU; the controller then watches fps
    if (want === "auto") map.setQuality(QUALITIES.includes(game.settings.get(MOD, "autoLevel")) ? game.settings.get(MOD, "autoLevel") : autoQuality(map.renderer));
    const party = readParty();
    const gm = game.user.isGM;
    const hud = (this.hud = new Hud(this.stage.querySelector(".dsm-hudroot"), map, {
      party: party.body ?? "earth", partyLabel: party.label, partySite: party.site,
      contacts: await loadContacts(), portraitBase: "", gmToggle: gm, gmTools: gm, pickImage: gm
    }).mount());
    const host = this.host();
    const ctl = (this.ctl = new MapController(map, hud, { campaignJd: worldJd(), places: this.withParty(await this.sitesNow(), party), gm, host,
      quality: {
        mode: want, autoLevel: map.quality,
        onMode: (mode) => game.settings.set(MOD, "quality", mode),
        onAutoLevel: (level) => game.settings.set(MOD, "autoLevel", level)
      } }));
    ctl.bind(canvas, this.element);
    ctl.setThreat(loadThreat());
    ctl.refresh();
    // opening view: the whole system, then fly to where the party is
    const d = map.viewDistance("sun");
    map.setView({ target: "sun", offset: map.camera.position.clone().set(0, Math.sin(0.42) * d, Math.cos(0.42) * d) });
    const home = (party.site && this.siteBody(party.site)) || party.body;
    if (home && map.bodies.has(home)) setTimeout(() => this.map && ctl.action("focus", home), 600);
    this.stage.querySelector(".dsm-boot")?.remove();
    // size and loop: draw only while open, unminimised and on screen
    const resize = () => { const r = this.stage.getBoundingClientRect(); if (r.width > 10 && r.height > 10) map.resize(r.width, r.height); };
    this.resizer = new ResizeObserver(resize);
    this.resizer.observe(this.stage);
    resize();
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!this.minimized && !this.lost) ctl.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    // a GPU reset: stop drawing, then rebuild the whole scene when the context comes back
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => this.rebuild());
  }

  /** The body a site sits on (planet-level sites), or null among the planets. */
  siteBody(id) {
    const p = this.ctl?.allPlaces?.find((x) => x.id === id) ?? null;
    return p && siteLevel(p.anchor) === "planet" ? p.anchor.body : p?.anchor?.body ?? null;
  }

  async sitesNow() { return [...(await viewerPlaces()), ...getMarkers()]; }

  withParty(list, party = readParty()) { return list.map((p) => ({ ...p, party: !!party.site && p.id === party.site })); }

  /* ------------------------------------------------------------------ live updates from the world */
  async refreshSites() { if (this.ctl) this.ctl.setPlaces(this.withParty(await this.sitesNow())); }
  async refreshContacts() { if (this.hud) this.hud.setContacts(await loadContacts()); }
  refreshParty() {
    if (!this.hud) return;
    const party = readParty();
    this.hud.setParty({ body: party.body ?? "earth", label: party.label, site: party.site });
    this.ctl.setPlaces(this.withParty(this.ctl.allPlaces, party));
    this.ctl.refresh();
  }
  refreshClock() { this.ctl?.setCampaignJd(worldJd()); this.refreshThreat(); }
  refreshThreat() { this.ctl?.setThreat(loadThreat()); }
  applyView(view) { this.ctl?.applyView(view); }

  /* ------------------------------------------------------------------ what the GM can do */
  host() {
    const app = this;
    return {
      /** Persist the sites (markers live in their own setting). */
      async saveSites(list) {
        const sites = list.filter((p) => !p.marker).map(({ party: _p, ...p }) => p);
        await savePlaces(sites);
      },
      async confirmDelete(site) {
        return DialogV2.confirm({ window: { title: L("Editor.deleteTitle") }, content: `<p>${esc(L("Editor.deleteBody", { name: site.name }))}</p>` });
      },
      /** "site:<id>" or "body:<id>". */
      async moveparty(ref) {
        const ep = app.ctl.endpoint(ref);
        if (!ep) return;
        const target = app.partyTarget(ep);
        const ok = await DialogV2.confirm({ window: { title: L("Party.moveTitle") }, content: `<p>${esc(L("Party.moveBody", { place: target.label }))}</p>` });
        if (ok) await writeParty(target);
      },
      async applytrip() {
        const t = app.ctl.tool, plan = t?.plan;
        if (!plan || !t.to) return;
        const target = app.partyTarget(t.to);
        const ok = await DialogV2.confirm({ window: { title: L("Trip.title") },
          content: `<p>${esc(L("Trip.body", { place: target.label, time: fmtDuration(plan.seconds) }))}</p>` });
        if (!ok) return;
        await writeParty(target);
        await game.time.advance(Math.round(plan.seconds));
        app.ctl.closeTool();
        app.ctl.action("now");
      },
      /** Session opening: full screen for everyone, the system, then the party (about 20 s). */
      opening() {
        const spec = app.openingSpec();
        game.socket.emit(`module.${MOD}`, { type: "opening", spec, from: game.user.id });
        app.runOpening(spec);
      },
      showall() {
        const view = app.ctl.viewState();
        game.socket.emit(`module.${MOD}`, { type: "show", view, from: game.user.id });
        ui.notifications.info(L("ShowAll.sent"));
      },
      async addmarker() {
        const label = await DialogV2.prompt({ window: { title: L("Marker.title") },
          content: `<label>${esc(L("Marker.label"))} <input type="text" name="label" autofocus value="${esc(L("Marker.default"))}"></label>`,
          ok: { callback: (_e, button) => button.form.elements.label.value } }).catch(() => null);
        if (!label) return;
        const map = app.map, track = map.track;
        let anchor;
        if (track && map.bodies.has(track) && track !== "sun") anchor = { type: "orbit", body: track, altKm: (BODY[track] ? 2.5 : 1) * 3000, inc: 20, phase: Math.round(Math.random() * 360) };
        else { const au = map.sceneToAU(map.controls.target); anchor = { type: "free", au: [au.x, au.y, au.z] }; }
        const id = `marker-${foundry.utils.randomID(8)}`;
        await setMarkers([...getMarkers(), { id, name: String(label).slice(0, 60), summary: "", anchor }]);
      },
      /** A contact card in a dossier: open the Contact Index on that contact. */
      opencontact(id) { game.modules.get(CS)?.api?.contacts?.open?.(id); },
      /** Site editor: choose the image with Foundry's file browser. */
      pickimage() {
        const input = app.element?.querySelector(".dsm-editor [name=image]");
        if (!input) return;
        const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
        new FP({ type: "image", current: input.value, callback: (path) => { input.value = path; input.dispatchEvent(new Event("change", { bubbles: true })); } }).render(true);
      },
      async removemarker(id) { await setMarkers(getMarkers().filter((m) => m.id !== id)); }
    };
  }

  /** Where "move the party" puts it: the label and site, and the planet the Campaign Setting measures lag from. */
  partyTarget(ep) {
    if (ep.kind === "body") return { label: ep.id === "sun" ? "Sol" : BODY[ep.id]?.name ?? ep.id, body: lagBody(ep.id), site: null };
    const p = ep.place, body = siteLevel(p.anchor) === "planet" ? lagBody(p.anchor.body) : null;
    return { label: p.name, body, site: p.id };
  }

  /** What every client needs for the opening (each one only shows what its user may see). */
  openingSpec() {
    const party = readParty(), jd = worldJd(), d = fmtDate(jd);
    return { jd, title: "DSC Astrogation", subtitle: `Solar System · ${d.date} · ${d.time}`, partyLabel: party.label, partyBody: party.body ?? null, partySite: party.site ?? null };
  }

  async runOpening(spec) {
    if (!this.ctl) return;
    if (!this._restore) this.toggleFull();
    let volume = 0.5;
    try { volume = game.settings.get("core", "globalInterfaceVolume"); } catch { /* default */ }
    await this.ctl.opening({ ...spec, volume });
  }

  toggleFull() {
    if (this._restore) { this.setPosition(this._restore); this._restore = null; this.element.classList.remove("is-full"); return; }
    const { left, top, width, height } = this.position;
    this._restore = { left, top, width, height };
    this.element.classList.add("is-full");
    this.setPosition({ left: 0, top: 0, width: globalThis.innerWidth, height: globalThis.innerHeight });
  }

  async rebuild() {
    this.teardown();
    this.stage = null;
    this.lost = false;
    await this.render({ force: true });
    await this.boot();
  }

  teardown() {
    cancelAnimationFrame(this.raf);
    this.resizer?.disconnect();
    this.ctl?.stop?.();
    this.map?.dispose();
    this.map = this.hud = this.ctl = null;
  }

  async _onClose(options) {
    this.teardown();
    this.stage = null;
    Astrogation.instance = null;
    await super._onClose?.(options);
  }
}

/** For the Campaign Setting's contact editor: sites a contact can be placed at, with the planet lag is measured from. */
export async function siteChoices() {
  const list = game.user.isGM ? await viewerPlaces() : publishedPlaces();
  return list.filter((p) => p.name && p.anchor?.type !== "none").map((p) => ({
    id: p.id, name: p.name, body: siteLevel(p.anchor) === "planet" ? lagBody(p.anchor.body) : null, visibility: p.visibility
  }));
}
