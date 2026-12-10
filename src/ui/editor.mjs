/**
 * GM site editor: the form, and reading it back into a site. Pure HTML in, plain object out; no Foundry.
 */
import { KINDS, siteKind } from "./schematics.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const TYPES = [["surface", "Surface"], ["orbit", "Orbit"], ["lagrange", "Lagrange point"], ["helio", "Solar orbit"], ["free", "Fixed point"], ["none", "No marker (network)"]];
const VIS = [["revealed", "Revealed"], ["signal", "Signal (redacted marker)"], ["hidden", "Hidden (GM only)"]];
const FACTIONS = ["dsc", "federation", "military", "mars", "science", "faith", "industry", "media", "culture", "activism", "other"];
const FACTION_NAME = { dsc: "DSC", federation: "Solar Federation", military: "Military", mars: "Mars", science: "Science", faith: "Faith", industry: "Industry", media: "Media", culture: "Culture", activism: "Activism", other: "Unaligned" };

const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(v) === String(cur ?? "") ? "selected" : ""}>${esc(label)}</option>`;
const num = (name, label, value, step = "any") => `<label class="dsm-f"><span>${esc(label)}</span><input type="number" name="${name}" step="${step}" value="${esc(value ?? "")}"></label>`;

/** Defaults for a new site anchored where the GM is looking. */
export function newSite(bodyId) {
  return {
    id: "", name: "New site", faction: "other", visibility: "hidden", summary: "", gmNote: "",
    anchor: bodyId && bodyId !== "sun" ? { type: "orbit", body: bodyId, altKm: 1000, inc: 0, node: 0, phase: 0 } : { type: "helio", a: 1.5, e: 0, inc: 0, node: 0, lambda0: 0 }
  };
}

/** The editor form. bodies: [{ id, name, parent }] */
export function editorHtml(site, { bodies, isNew = false, pickImage = false }) {
  const a = site.anchor ?? {};
  const bodySel = `<label class="dsm-f"><span>World</span><select name="anchor.body">${bodies.filter((b) => b.id !== "sun").map((b) => opt(b.id, b.parent ? `${b.name} (${bodies.find((x) => x.id === b.parent)?.name})` : b.name, a.body)).join("")}</select></label>`;
  const moons = bodies.filter((b) => b.parent && b.parent === a.body);
  const by = {
    surface: `${bodySel}${num("anchor.lat", "Latitude (°N)", a.lat ?? 0)}${num("anchor.lon", "Longitude (°E)", a.lon ?? 0)}`,
    orbit: `${bodySel}${num("anchor.altKm", "Altitude (km)", a.altKm ?? 1000)}${num("anchor.inc", "Inclination (°)", a.inc ?? 0)}
      ${num("anchor.node", "Node (°)", a.node ?? 0)}${num("anchor.phase", a.sync ? "Over longitude (°E)" : "Phase (°)", a.phase ?? 0)}
      <label class="dsm-f dsm-check"><input type="checkbox" name="anchor.sync" ${a.sync ? "checked" : ""}><span>Synchronous (stays over one longitude)</span></label>`,
    lagrange: `${bodySel}<label class="dsm-f"><span>Point</span><select name="anchor.point">${["L1", "L2", "L4", "L5"].map((p) => opt(p, p, a.point ?? "L4")).join("")}</select></label>
      <label class="dsm-f"><span>Of</span><select name="anchor.of">${opt("sun", "Sun and this world", a.of ?? "sun")}${moons.map((m) => opt(m.id, `This world and ${m.name}`, a.of)).join("")}</select></label>`,
    helio: `${num("anchor.a", "Distance from the Sun (AU)", a.a ?? 1.5)}${num("anchor.e", "Eccentricity", a.e ?? 0)}${num("anchor.inc", "Inclination (°)", a.inc ?? 0)}
      ${num("anchor.node", "Node (°)", a.node ?? 0)}${num("anchor.lambda0", "Longitude at J2000 (°)", a.lambda0 ?? 0)}`,
    free: `${num("anchor.x", "x (AU)", a.au?.[0] ?? 0)}${num("anchor.y", "y (AU)", a.au?.[1] ?? 0)}${num("anchor.z", "z (AU)", a.au?.[2] ?? 0)}`,
    none: bodySel
  };
  return `<form class="dsm-editor" autocomplete="off">
    <label class="dsm-f"><span>Name</span><input type="text" name="name" value="${esc(site.name)}" required></label>
    <div class="dsm-f2">
      <label class="dsm-f"><span>Faction</span><select name="faction">${FACTIONS.map((f) => opt(f, FACTION_NAME[f], site.faction)).join("")}</select></label>
      <label class="dsm-f"><span>Players see</span><select name="visibility">${VIS.map(([v, l]) => opt(v, l, site.visibility)).join("")}</select></label>
    </div>
    <div class="dsm-f2">
      <label class="dsm-f"><span>Kind (drawing)</span><select name="kind">${Object.entries(KINDS).map(([k, l]) => opt(k, l, siteKind(site))).join("")}</select></label>
      <label class="dsm-f"><span>Population</span><input type="text" name="population" value="${esc(site.population ?? "")}"></label>
    </div>
    <div class="dsm-f dsm-fimg"><span>Image (replaces the drawing)</span>
      <div class="dsm-frow"><input type="text" name="image" value="${esc(site.image ?? "")}" placeholder="worlds/…/site.webp">${pickImage ? `<button type="button" class="dsm-btn" data-host="pickimage">Browse</button>` : ""}</div></div>
    <label class="dsm-f"><span>Brief (players)</span><textarea name="summary" rows="3">${esc(site.summary ?? "")}</textarea></label>
    <label class="dsm-f"><span>GM note</span><textarea name="gmNote" rows="2">${esc(site.gmNote ?? "")}</textarea></label>
    <fieldset class="dsm-anchor"><legend>Position</legend>
      <label class="dsm-f"><span>Anchor</span><select name="anchor.type">${TYPES.map(([v, l]) => opt(v, l, a.type)).join("")}</select></label>
      <div class="dsm-f2">${by[a.type] ?? ""}</div>
    </fieldset>
    ${isNew ? "" : `<label class="dsm-f dsm-check"><input type="checkbox" name="proposed" ${site.proposed ? "checked" : ""}><span>Proposed anchor (not yet canon)</span></label>`}
  </form>`;
}

const f = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "site";

/** Read the form back. values: a { name: value } map (checkboxes as booleans). */
export function readEditor(values, site, { taken = [] } = {}) {
  const g = (k) => values[k];
  const type = g("anchor.type") ?? site.anchor?.type ?? "none";
  const changedType = type !== site.anchor?.type;
  const prev = changedType ? {} : site.anchor ?? {};
  const body = g("anchor.body") ?? prev.body ?? site.anchor?.body ?? "earth";
  let anchor;
  if (type === "surface") anchor = { type, body, lat: f(g("anchor.lat"), prev.lat ?? 0), lon: f(g("anchor.lon"), prev.lon ?? 0) };
  else if (type === "orbit") {
    anchor = { type, body, altKm: Math.max(1, f(g("anchor.altKm"), prev.altKm ?? 1000)), inc: f(g("anchor.inc"), prev.inc ?? 0), node: f(g("anchor.node"), prev.node ?? 0), phase: f(g("anchor.phase"), prev.phase ?? 0) };
    if (g("anchor.sync")) anchor.sync = true;
  } else if (type === "lagrange") anchor = { type, body, point: g("anchor.point") ?? prev.point ?? "L4", of: g("anchor.of") ?? prev.of ?? "sun" };
  else if (type === "helio") anchor = { type, a: Math.max(0.05, f(g("anchor.a"), prev.a ?? 1.5)), e: Math.min(0.9, Math.max(0, f(g("anchor.e"), prev.e ?? 0))), inc: f(g("anchor.inc"), prev.inc ?? 0), node: f(g("anchor.node"), prev.node ?? 0), lambda0: f(g("anchor.lambda0"), prev.lambda0 ?? 0) };
  else if (type === "free") anchor = { type, au: [f(g("anchor.x"), prev.au?.[0] ?? 0), f(g("anchor.y"), prev.au?.[1] ?? 0), f(g("anchor.z"), prev.au?.[2] ?? 0)] };
  else anchor = { type: "none", body };
  if (anchor.type === "lagrange" && anchor.of !== "sun" && !["moon", "phobos", "deimos", "io", "europa", "ganymede", "callisto", "titan", "enceladus", "triton", "charon"].includes(anchor.of)) anchor.of = "sun";
  const name = String(g("name") ?? site.name).trim() || site.name || "Unnamed site";
  let id = site.id;
  if (!id) { id = slug(name); let k = 2; while (taken.includes(id)) id = `${slug(name)}-${k++}`; }
  const out = { ...site, id, name, faction: g("faction") ?? site.faction, visibility: g("visibility") ?? site.visibility,
    summary: String(g("summary") ?? site.summary ?? ""), anchor };
  for (const k of ["population", "gmNote", "image"]) { const v = String(g(k) ?? site[k] ?? "").trim(); if (v) out[k] = v; else delete out[k]; }
  const kind = g("kind") ?? site.kind;
  if (KINDS[kind]) out.kind = kind; else delete out.kind;
  if ("proposed" in values) { if (g("proposed")) out.proposed = true; else delete out.proposed; }
  return out;
}

/** A form's values as a plain map (checkboxes as booleans). */
export function formValues(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    out[el.name] = el.type === "checkbox" ? el.checked : el.value;
  }
  return out;
}
