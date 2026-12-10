import { test } from "node:test";
import assert from "node:assert/strict";
import { MapController } from "../src/ui/controller.mjs";
import { readEditor, newSite } from "../src/ui/editor.mjs";
import { PLACES } from "../src/data/places.mjs";
import { forPlayers } from "../src/data/sites.mjs";
import { translate } from "../src/ui/i18n.mjs";

/** Just enough of the scene and the HUD for the controller's own rules. */
function fakes() {
  const calls = [];
  const map = {
    track: "sun", scale: "narrative", jd: 2600000, bodies: new Map([["mars", {}], ["earth", {}], ["sun", {}]]),
    instruments: { setRoutes() {}, hideRuler() {}, hidePlan() {}, setRuler() {}, setPlan() {} },
    setPlaces: (l) => calls.push(["map.setPlaces", l.length]), setDate(jd) { this.jd = jd; }, setScale(s) { this.scale = s; },
    focus(id) { this.track = id; calls.push(["focus", id]); }, on() {}, still: true
  };
  const hud = {
    party: "mars", selectedPlace: null, selectedBody: null, dossierEl: { hidden: true }, toolEl: { querySelector: () => null },
    setPlaces(l) { this.places = l; }, refresh() {}, renderTool() {}, setFocus() {}, closeDossier() { this.selectedPlace = null; },
    openDossier(p) { this.selectedPlace = p; calls.push(["dossier", p.id]); }, openBodyDossier(id) { this.selectedBody = id; }, setBanner() {}
  };
  return { map, hud, calls };
}

test("Show to all never carries a hidden site or a signal: the focus falls back to the Sun", () => {
  const { map, hud } = fakes();
  const ctl = new MapController(map, hud, { places: PLACES, gm: true, routes: [] });
  map.track = "site:prophets-cathedral";
  hud.selectedPlace = PLACES.find((p) => p.id === "prophets-cathedral");
  let v = ctl.viewState();
  assert.equal(v.focus, "sun"); assert.equal(v.site, null);
  map.track = "site:helios-habitat";
  hud.selectedPlace = PLACES.find((p) => p.id === "genesis-project");
  v = ctl.viewState();
  assert.equal(v.focus, "site:helios-habitat"); assert.equal(v.site, null);
  hud.selectedPlace = PLACES.find((p) => p.id === "mars-central-station");
  assert.equal(ctl.viewState().site, "mars-central-station");
});

test("a player applies the GM's view with what that player may see", () => {
  const { map, hud, calls } = fakes();
  const ctl = new MapController(map, hud, { places: forPlayers(PLACES), gm: false, routes: [] });
  ctl.applyView({ focus: "mars", site: "mars-central-station", scale: "real", jd: 2600010 });
  assert.equal(map.jd, 2600010); assert.equal(map.scale, "real");
  assert.deepEqual(calls.filter((c) => c[0] === "focus").at(-1), ["focus", "mars"]);
  assert.equal(hud.selectedPlace.id, "mars-central-station");
  ctl.applyView({ focus: "site:prophets-cathedral", site: "prophets-cathedral" }); // what a player's copy lacks is ignored
  assert.equal(hud.selectedPlace, null);
});

test("the map's clock follows the world until someone moves it, and the campaign-date button re-attaches it", () => {
  const { map, hud } = fakes();
  const ctl = new MapController(map, hud, { places: [], gm: false, routes: [], campaignJd: 2600000 });
  ctl.setCampaignJd(2600005); assert.equal(map.jd, 2600005);
  ctl.action("step", 30); assert.equal(map.jd, 2600035);
  ctl.setCampaignJd(2600006); assert.equal(map.jd, 2600035, "detached");
  ctl.action("now"); assert.equal(map.jd, 2600006);
  ctl.setCampaignJd(2600007); assert.equal(map.jd, 2600007, "following again");
});

test("site editor: new sites get a unique id from their name; fields are clamped and anchors rebuilt", () => {
  const draft = newSite("mars");
  assert.equal(draft.anchor.type, "orbit"); assert.equal(draft.visibility, "hidden");
  const s = readEditor({ name: "Halo Fortress", "anchor.type": "orbit", "anchor.body": "mars", "anchor.altKm": "-5", "anchor.sync": true, visibility: "revealed", gmNote: "  " },
    draft, { taken: ["halo-fortress"] });
  assert.equal(s.id, "halo-fortress-2");
  assert.equal(s.anchor.altKm, 1); assert.equal(s.anchor.sync, true);
  assert.ok(!("gmNote" in s));
  const h = readEditor({ "anchor.type": "helio", "anchor.a": "0.01", "anchor.e": "5" }, s);
  assert.deepEqual([h.anchor.a, h.anchor.e, h.id], [0.05, 0.9, "halo-fortress-2"]);
  const l = readEditor({ "anchor.type": "lagrange", "anchor.body": "earth", "anchor.point": "L5", "anchor.of": "nonsense" }, s);
  assert.equal(l.anchor.of, "sun");
});

test("interface translation: phrases and composed lines in Portuguese, names untouched, English unchanged", () => {
  assert.equal(translate("Plot course", "pt-BR"), "Traçar rota");
  assert.equal(translate("18.0 days", "pt-BR"), "18.0 dias");
  assert.equal(translate(" · View ", "pt-BR"), " · Vista ");
  assert.equal(translate("Contacts on Mars", "pt-BR"), "Contatos em Mars");
  assert.equal(translate("one way from DSC Mars Orbit Base · 41 min 42 s round trip", "pt-BR"), "ida a partir de DSC Mars Orbit Base · 41 min 42 s ida e volta");
  assert.equal(translate(" Arrival · 29 DEC 2527 ", "pt-BR"), " Chegada · 29 DEZ 2527 ");
  assert.equal(translate("Mars Central Station", "pt-BR"), "Mars Central Station");
  assert.equal(translate("Plot course", "en"), "Plot course");
});

test("measure: another module opens the ruler or the planner between two endpoints, at its date and acceleration", () => {
  const { map, hud } = fakes();
  map.bodies.set("jupiter", {});
  const ctl = new MapController(map, hud, { places: PLACES, gm: false, routes: [] });
  ctl.measure("ruler", "earth", "mars-central-station", { jd: 2600010 });
  assert.equal(map.jd, 2600010); assert.equal(ctl.followWorld, false);
  assert.equal(ctl.tool.tool, "ruler"); assert.equal(ctl.tool.from.id, "earth"); assert.equal(ctl.tool.to.place.id, "mars-central-station");
  assert.ok(ctl.tool.ruler.oneWay > 0);
  ctl.measure("planner", "helios-habitat", "jupiter", { gees: 1 });
  assert.equal(ctl.tool.profile, "military"); assert.equal(ctl.tool.from.place.id, "helios-habitat");
  assert.ok(ctl.tool.plan.seconds > 0);
  ctl.measure("planner", "earth", "mars", { gees: 0.3 });
  assert.equal(ctl.tool.profile, "custom"); assert.equal(ctl.tool.gees, 0.3);
});

test("threat: the controller hands the published forecast to the scene and the HUD, and clears it", () => {
  const { map, hud } = fakes();
  let scene = "unset", shown = "unset";
  map.instruments.setThreat = (t) => { scene = t; };
  hud.setThreat = (t) => { shown = t; };
  const ctl = new MapController(map, hud, { places: PLACES, gm: false, routes: [] });
  ctl.setThreat({ state: "none" });
  assert.deepEqual([scene, shown], [{ state: "none" }, { state: "none" }]);
  ctl.setThreat(null);
  assert.deepEqual([scene, shown], [null, null]);
});
