/**
 * Stand-alone page: the map without Foundry, for the prototype and for automated captures.
 * URL: ?focus=<body id>  &site=<site id>  &world=1 (open the world dossier)  &scale=real  &gm=1
 *      &tool=ruler|planner &to=<id> &profile=liner|courier|military &at=0..1 (date along the trip) &factions
 *      &still=1 (instant moves, fixed clock)  &manual=1 (no loop)  &quality=low|medium|high
 */
import * as THREE from "three";
import { SystemMap } from "../scene/system.mjs";
import { Hud } from "../ui/hud.mjs";
import { readThreat } from "../data/threat.mjs";
import { MapController } from "../ui/controller.mjs";
import { julianDate, position } from "../ephemeris/ephemeris.mjs";
import { toSceneDir } from "../scene/scale.mjs";
import { PLACES } from "../data/places.mjs";
import { CONTACTS } from "./contacts-sample.mjs";

const q = new URLSearchParams(location.search);
const still = q.has("still");
const manual = still || q.has("manual"); // no frame loop: tests step frames themselves
const CAMPAIGN = { year: 2527, month: 12, day: 10, hour: 12 };
const PARTY = PLACES.find((p) => p.party);

async function main() {
  const stage = document.getElementById("stage");
  const canvas = stage.querySelector("canvas");
  const quality = q.get("quality") ?? (matchMedia("(max-width: 760px)").matches ? "medium" : "high");
  const map = new SystemMap({ canvas, jd: julianDate(CAMPAIGN), quality, still, keepBuffer: manual });
  await map.init();
  const resize = () => map.resize(stage.clientWidth, stage.clientHeight);
  resize();
  new ResizeObserver(resize).observe(stage);
  const hud = new Hud(document.getElementById("hud"), map, {
    party: PARTY.anchor.body, partyLabel: PARTY.name, partySite: PARTY.id, contacts: CONTACTS, gmToggle: true
  }).mount();
  const ctl = new MapController(map, hud, { campaignJd: julianDate(CAMPAIGN), places: PLACES, gm: q.has("gm") });
  ctl.bind(canvas);
  ctl.refresh();
  // Demo of the threat layer with the Solar Line's canon dates (the module reads the GM's published forecast instead).
  const demo = q.get("threat");
  if (demo) {
    const J = (y, m, d, h = 0, mi = 0) => julianDate({ year: y, month: m, day: d, hour: h, minute: mi });
    const id = (x) => x;
    ctl.setThreat(readThreat(demo === "none" ? { v: 1, state: "none", data: {} }
      : demo === "forecast" ? { v: 1, state: "forecast", data: { start: J(2529, 1, 1), end: J(2530, 12, 31, 23, 59) } }
      : { v: 1, state: "exact", data: { impact: J(2529, 12, 25, 19, 33) }, milestones: demo !== "exact-blind" }, id));
    if (q.get("before")) ctl.setDate(J(2529, 12, 25, 19, 33) - Number(q.get("before")) / 24);
    if (q.has("threatdossier")) ctl.action("threat");
  }

  // Opening view: the whole system, seen from the party's side of the Sun.
  const p = position(PARTY.anchor.body, map.jd);
  const dir = new THREE.Vector3(...toSceneDir(p)).setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.55);
  const sys = map.viewDistance("sun");
  map.setView({ target: "sun", offset: dir.multiplyScalar(sys * Math.cos(0.42)).setY(sys * Math.sin(0.42)) });

  const settle = () => { for (let i = 0; i < 3; i++) ctl.frame(1 / 60); };
  if (q.get("scale") === "real") { ctl.action("scale", "real"); settle(); }
  if (q.get("focus")) { ctl.action("focus", q.get("focus")); settle(); }
  if (q.get("site")) { ctl.action("site", q.get("site")); settle(); }
  if (q.has("world")) ctl.action("focus", q.get("focus"));
  if (q.get("tool")) {
    ctl.action("tool", { tool: q.get("tool"), to: q.get("to") });
    if (q.get("profile")) ctl.action("profile", q.get("profile"));
    if (q.get("at") && ctl.tool?.plan) { const p = ctl.tool.plan; ctl.setDate(p.departJd + (p.arrivalJd - p.departJd) * Number(q.get("at"))); }
    settle();
  }
  if (q.has("factions")) document.querySelector('[data-layer="factions"]').click();

  globalThis.__dsm = { map, hud, ctl, step: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) ctl.frame(dt); } };
  if (manual) settle();
  else ctl.start();
  document.documentElement.dataset.ready = "1";
}

main().catch((e) => { console.error(e); document.documentElement.dataset.error = String(e?.stack ?? e); });
