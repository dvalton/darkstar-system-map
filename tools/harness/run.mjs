/**
 * Boots the real bundle in Chrome inside the Foundry stand-in (tools/harness), as GM or player, and runs a script.
 * node tools/harness/run.mjs <out-dir> [scenario...]   scenarios: gm, player, pt, flow, threat, measure
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const ROOT = resolve("."), CS = resolve("../darkstar-campaign-setting");
const out = process.argv[2] ?? "captures/harness";
const scenarios = process.argv.slice(3).length ? process.argv.slice(3) : ["gm", "player", "pt", "flow", "threat", "measure", "opening", "auto", "figures", "people"];
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json" };
const server = createServer((req, res) => {
  // Foundry serves the page at the root, so the module's relative "modules/…" paths resolve there; the harness page lives
  // under /harness/, so map those back.
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/harness\/modules\//, "/modules/");
  const file = p.startsWith("/modules/darkstar-system-map/") ? join(ROOT, p.slice(29)) : p.startsWith("/modules/darkstar-campaign-setting/") ? join(CS, p.slice(35))
    : p.startsWith("/harness/") ? join(ROOT, "tools", p.slice(1)) : null;
  if (!file || !existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ok = (m) => console.log("✓", m);

async function open(query, size = { width: 1600, height: 950 }) {
  const page = await browser.newPage({ viewport: size });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/404|favicon/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/harness/index.html?${query}`);
  await page.waitForFunction(() => document.documentElement.dataset.ready || document.documentElement.dataset.error, null, { timeout: 120000 });
  const err = await page.evaluate(() => document.documentElement.dataset.error);
  if (err) throw new Error(err);
  await page.waitForTimeout(1500);
  return { page, errors };
}
const app = (page, fn, arg) => page.evaluate(fn, arg);

for (const s of scenarios) {
  if (s === "gm") {
    const { page, errors } = await open("user=gm");
    await page.waitForTimeout(4000); // the opening flight to the party's world
    const st = await app(page, () => ({ track: __app.map.track, n: __app.ctl.allPlaces.length, gm: __app.hud.gmTools, party: __app.hud.party, partySite: __app.hud.partySite }));
    assert.equal(st.track, "mars"); assert.equal(st.gm, true); assert.equal(st.party, "mars"); assert.equal(st.partySite, "dsc-mars-orbit-base");
    assert.ok(st.n >= 36);
    await page.screenshot({ path: `${out}/gm-mars.png` });
    ok(`GM: window opens, ${st.n} sites from the GM master, flies to the party at Mars`);
    // contacts at a site, live
    assert.ok(await page.isVisible('.dsm-site [data-site="mars-central-station"] .dsm-facerow img'), "Delgado's face at Mars Central Station");
    await app(page, () => { __contacts.find((c) => c.id === "senator-marco-delgado").place = { label: "Valles", body: "mars", site: "valles-marineris" };
      Hooks.callAll("updateJournalEntryPage", { getFlag: () => null, parent: { getFlag: (s, k) => (s === "darkstar-campaign-setting" && k === "contactIndex" ? "public" : null) } }); });
    await page.waitForTimeout(1200);
    assert.ok(await page.isVisible('.dsm-site [data-site="valles-marineris"] .dsm-facerow img'), "followed him to Valles Marineris");
    ok("a contact moved in the Contact Index moves on the open map, without reloading");
    // GM editor: new site, live preview, save, published copy
    await page.click('[data-host="newsite"]');
    await page.fill('.dsm-editor [name="name"]', "Tharsis Relay");
    await page.selectOption('.dsm-editor [name="visibility"]', "revealed");
    await page.dispatchEvent('.dsm-editor [name="name"]', "change");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/gm-editor.png` });
    await page.click('[data-tact="editsave"]');
    await page.waitForTimeout(800);
    const pub = await app(page, () => game.journal.find((j) => j.getFlag("darkstar-system-map", "astrogation") === "public").pages[0].getFlag("darkstar-system-map", "data").places.map((p) => p.id));
    assert.ok(pub.includes("tharsis-relay")); assert.ok(!pub.includes("prophets-cathedral"));
    ok("GM site editor: new site saved to the master and published to players");
    // move the party
    await page.click('[data-host="moveparty"]');
    await page.waitForTimeout(600);
    const party = await app(page, () => __settings.get("darkstar-campaign-setting.partyPlace"));
    assert.equal(party.site, "tharsis-relay"); assert.equal(party.body, "mars");
    ok("Move party here writes the shared party place");
    // show to all
    await page.click('[data-host="showall"]');
    const sent = await app(page, () => window.__sent?.at(-1));
    assert.equal(sent.type, "show"); assert.equal(sent.view.site, "tharsis-relay");
    ok("Show to all sends the view over the socket");
    // marker
    await page.click('[data-host="addmarker"]');
    await page.waitForTimeout(800);
    assert.equal(await app(page, () => __settings.get("darkstar-system-map.markers").length), 1);
    await page.screenshot({ path: `${out}/gm-marker.png` });
    ok("session marker added (world setting)");
    // apply trip
    await app(page, () => __app.ctl.openTool("planner", "earth"));
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/gm-planner.png` });
    await page.click('[data-host="applytrip"]');
    await page.waitForTimeout(1500);
    const after = await app(page, () => ({ party: __settings.get("darkstar-campaign-setting.partyPlace"), t: game.time.worldTime, jd: __app.map.jd }));
    assert.equal(after.party.body, "earth"); assert.ok(after.t > 86400);
    ok(`Apply trip moves the party to Earth and advances the world clock ${(after.t / 86400).toFixed(1)} days; the map follows`);
    assert.deepEqual(errors, []);
    ok("GM: no page errors");
    await page.close();
  }
  if (s === "player") {
    const { page, errors } = await open("user=player");
    await page.waitForTimeout(4000);
    const st = await app(page, () => ({ ids: __app.ctl.allPlaces.map((p) => p.id), gm: __app.hud.gmTools, gmBtn: !!document.querySelector("[data-gm]") }));
    assert.equal(st.gm, false); assert.equal(st.gmBtn, false);
    assert.ok(!st.ids.includes("prophets-cathedral") && !st.ids.includes("academy-outer-campus"));
    assert.equal(await page.locator("[data-host]").count(), 0, "no GM controls");
    await page.screenshot({ path: `${out}/player-mars.png` });
    ok("player: published sites only, no GM controls");
    await app(page, () => window.__socket({ type: "show", view: { focus: "earth", scale: "narrative", jd: __app.map.jd + 3, site: "arecibo-hq" } }));
    await page.waitForTimeout(4500);
    assert.equal(await app(page, () => __app.map.track), "earth");
    assert.ok(await page.isVisible(".dsm-dossier h2:text('Arecibo HQ')"));
    await page.screenshot({ path: `${out}/player-shown.png` });
    ok("player follows the GM's Show to all (Earth, Arecibo HQ dossier)");
    assert.deepEqual(errors, []);
    await page.close();
  }
  if (s === "pt") {
    // a player whose Foundry is in Portuguese: the map stays in English, with no Portuguese anywhere
    const { page, errors } = await open("user=gm&lang=pt-BR");
    await page.waitForTimeout(4000);
    assert.ok(await page.isVisible(".dsm-rail button:text('Plot course')"));
    await app(page, () => __app.ctl.openTool("planner", "jupiter"));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/pt-client-english.png` });
    const text = await app(page, () => document.querySelector("#dsm-astrogation").innerText);
    const pt = ["Traçar", "Viagem", "Régua", " dias", "Chegada", "Contatos", "Buscar", "Marte", "Mostrar"].filter((w) => text.includes(w));
    assert.deepEqual(pt, []);
    ok("client in Portuguese: the map shows English only");
    assert.deepEqual(errors, []);
    await page.close();
  }
  if (s === "flow") {
    const { page, errors } = await open("user=gm", { width: 1280, height: 760 });
    await page.waitForTimeout(3000);
    await page.click(".header-control[data-action='dsmFullscreen']");
    await page.waitForTimeout(800);
    const w = await app(page, () => document.querySelector(".dsm-window").getBoundingClientRect().width);
    assert.ok(w >= 1279);
    const wide = await app(page, () => [...document.querySelectorAll(".dsm button")].filter((b) => b.offsetParent && b.offsetWidth > 420).map((b) => b.textContent.trim()));
    assert.deepEqual(wide, [], "Foundry's button CSS stretched none of the map's buttons");
    await app(page, () => __app.close());
    await page.waitForTimeout(300);
    assert.equal(await app(page, () => document.querySelector("#dsm-astrogation")), null);
    await app(page, () => game.modules.get("darkstar-system-map").api.open());
    await page.waitForTimeout(3000);
    assert.ok(await app(page, () => !!document.querySelector("#dsm-astrogation canvas")));
    ok("full screen, close (GPU freed) and reopen");
    assert.deepEqual(errors, []);
    await page.close();
  }
}
for (const s of scenarios) {
  if (s === "threat") {
    const { page, errors } = await open("user=gm&sl=1", { width: 1440, height: 860 });
    await page.waitForTimeout(3000);
    await app(page, () => __app.ctl.action("focus", "sun"));
    await page.waitForTimeout(4500);
    const lbl = () => app(page, () => { const e = document.querySelector(".dsm-threat"); return e && !e.classList.contains("is-off") ? e.querySelector(".sub").textContent : null; });
    assert.equal(await lbl(), "Approach · no arrival forecast");
    const nm = () => app(page, () => document.querySelector(".dsm-threat b").textContent);
    assert.equal(await nm(), "Unknown incoming object");
    assert.equal(await app(page, () => document.querySelector("[data-layer=threats]").disabled), false);
    ok("no forecast: the approach arrow only");
    // the GM publishes a forecast on the Solar Line: the open map follows
    await app(page, () => game.settings.set("darkstar-solar-line", "public", { v: 1, state: "forecast", rev: 2, data: { start: 86400 * 388, end: 86400 * 1117 } }));
    await page.waitForTimeout(800);
    assert.match(await lbl(), /^Arrival window · 01 JAN 2529 – 31 DEC 2530$/);
    assert.equal(await nm(), "Unknown incoming object");
    assert.ok(!(await app(page, () => document.querySelector("#dsm-astrogation").innerText)).match(/stranglet/i), "not named before an exact date");
    await app(page, () => __app.ctl.action("threat"));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/threat-forecast.png` });
    assert.equal(await app(page, () => document.querySelector(".dsm-dossier h2").textContent), "Unknown incoming object");
    assert.ok(!(await app(page, () => document.querySelector("#dsm-astrogation").innerText)).match(/stranglet/i), "dossier: not named either");
    ok("forecast published → the map shows the window, live");
    const impact = 86400 * 746 + 7 * 3600 + 33 * 60; // 25 Dec 2529 19:33 from 10 Dec 2527 12:00
    await app(page, (t) => game.settings.set("darkstar-solar-line", "public", { v: 1, state: "exact", rev: 3, milestones: true, data: { impact: t } }), impact);
    await page.waitForTimeout(800);
    assert.match(await lbl(), /^Impact in /);
    assert.equal(await nm(), "Stranglet");
    await page.click("[data-threatwatch]");
    await page.waitForTimeout(4500);
    const st = await app(page, () => ({ sub: document.querySelector(".dsm-threat .sub").textContent, dot: __app.map.instruments.threatDot.visible }));
    assert.match(st.sub, /^Impact in 4 h 3\d min · \d+ AU$/); assert.equal(st.dot, true);
    await page.screenshot({ path: `${out}/threat-final-hours.png` });
    ok(`exact date → "Final hours": the stranglet on the map (${st.sub})`);
    await app(page, (t) => game.settings.set("darkstar-solar-line", "public", { v: 1, state: "impact", rev: 4, data: { impact: t, ejection: t + 86400 * 17 } }), impact);
    await page.waitForTimeout(800);
    assert.equal(await lbl(), null);
    assert.equal(await app(page, () => document.querySelector("[data-layer=threats]").disabled), true);
    ok("after impact the threat leaves the map");
    const reads = await app(page, () => [...new Set(window.__slReads)]);
    assert.ok(reads.every((k) => ["public", "hudVisible"].includes(k)), reads.join(","));
    ok(`Solar Line settings read: ${reads.join(", ")} (never the private schedule)`);
    assert.deepEqual(errors, []);
    await page.close();
    const pl = await open("user=player&sl=1", { width: 1440, height: 860 });
    await pl.page.waitForTimeout(2500);
    await app(pl.page, () => game.settings.set("darkstar-solar-line", "hudVisible", false));
    await pl.page.waitForTimeout(600);
    assert.equal(await app(pl.page, () => __app.ctl.threat), null);
    ok("player: nothing while the GM hides the Solar Line strip");
    await pl.page.close();
  }
  if (s === "measure") {
    const { page, errors } = await open("user=player", { width: 1440, height: 860 });
    await page.waitForTimeout(2500);
    await app(page, () => game.modules.get("darkstar-system-map").api.measure("earth", "helios-habitat", { tool: "ruler" }));
    await page.waitForTimeout(800);
    const t = await app(page, () => ({ tool: __app.ctl.tool?.tool, from: __app.ctl.tool?.from?.id, to: __app.ctl.tool?.to?.place?.id }));
    assert.deepEqual(t, { tool: "ruler", from: "earth", to: "helios-habitat" });
    await page.screenshot({ path: `${out}/measure-helios.png` });
    const lag = await app(page, () => game.modules.get("darkstar-system-map").api.lag("helios-habitat", "dsc-mars-orbit-base"));
    assert.ok(lag.seconds > 60);
    await app(page, () => game.modules.get("darkstar-system-map").api.focus("luna-one"));
    await page.waitForTimeout(3500);
    const tr = await app(page, () => [__app.map.track, __app.map.tween?.id, __app.hud.selectedPlace?.id]); assert.equal(tr[2], "luna-one", JSON.stringify(tr)); assert.ok(["moon", "earth"].includes(tr[0] ?? tr[1]), JSON.stringify(tr));
    ok("API for the Contact Index and the Photon Clock: measure, lag, focus (View on map)");
    assert.deepEqual(errors, []);
    await page.close();
  }
}
for (const s of scenarios) {
  if (s === "opening") {
    const { page, errors } = await open("user=gm&sl=1", { width: 1440, height: 860 });
    await page.waitForTimeout(3000);
    await page.click('[data-host="opening"]');
    const sent = await app(page, () => window.__sent?.at(-1));
    assert.equal(sent.type, "opening"); assert.equal(sent.spec.partySite, "dsc-mars-orbit-base");
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${out}/opening-1-card.png` });
    assert.ok(await page.isVisible(".dsm-opening h1:text('DSC Astrogation')"));
    assert.ok(await app(page, () => document.querySelector(".dsm-window").classList.contains("is-full")));
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${out}/opening-2-system.png` });
    assert.match(await app(page, () => document.querySelector(".dsm-third").textContent), /^Unknown incoming object · Approach/);
    await page.waitForTimeout(12000);
    await page.screenshot({ path: `${out}/opening-3-party.png` });
    assert.match(await app(page, () => document.querySelector(".dsm-third").textContent), /^Party · DSC Mars Orbit Base/);
    await page.waitForTimeout(4500);
    const end = await app(page, () => ({ overlay: !!document.querySelector(".dsm-opening"), dossier: document.querySelector(".dsm-dossier:not(.dsm-tool) h2")?.textContent, track: __app.map.track }));
    assert.deepEqual(end, { overlay: false, dossier: "DSC Mars Orbit Base", track: "site:dsc-mars-orbit-base" });
    await page.screenshot({ path: `${out}/opening-4-end.png` });
    ok("session opening (GM): title card, the system with the threat line, the party's world and site, dossier; full screen; sent to players");
    assert.deepEqual(errors, []);
    await page.close();
    const pl = await open("user=player", { width: 1280, height: 760 });
    await pl.page.waitForTimeout(2000);
    await app(pl.page, (spec) => window.__socket({ type: "opening", spec }), sent.spec);
    await pl.page.waitForTimeout(2500);
    assert.ok(await pl.page.isVisible(".dsm-opening"));
    await pl.page.keyboard.press("Escape");
    await pl.page.waitForTimeout(2500);
    const pe = await app(pl.page, () => ({ overlay: !!document.querySelector(".dsm-opening"), dossier: document.querySelector(".dsm-dossier:not(.dsm-tool) h2")?.textContent }));
    assert.deepEqual(pe, { overlay: false, dossier: "DSC Mars Orbit Base" });
    ok("player: the opening plays when the GM starts it; Esc skips straight to the party");
    assert.deepEqual(pl.errors, []);
    await pl.page.close();
  }
  if (s === "auto") {
    const { page, errors } = await open("user=gm&autolevel=high", { width: 1600, height: 950 });
    const start = await app(page, () => __app.map.quality);
    assert.equal(start, "high");
    await page.waitForFunction(() => __app.map.quality !== "high", null, { timeout: 90000 });
    const st = await app(page, () => ({ q: __app.map.quality, saved: __settings.get("darkstar-system-map.autoLevel"), label: document.querySelector("[data-qlabel]").textContent, fps: document.querySelector("[data-fps]").textContent }));
    assert.notEqual(st.q, "high"); assert.equal(st.saved, st.q); assert.match(st.label, /^Auto · /);
    ok(`slow computer (software rendering): auto stepped down to ${st.q} and remembered it (label "${st.label}", ${st.fps} fps)`);
    assert.deepEqual(errors, []);
    await page.close();
  }
  if (s === "figures") {
    const { page, errors } = await open("user=gm", { width: 1440, height: 860 });
    await page.waitForTimeout(2500);
    for (const id of ["helios-habitat", "tycho", "the-spire"]) {
      await app(page, (x) => __app.ctl.action("site", x), id);
      await page.waitForTimeout(3500);
      assert.ok(await page.isVisible(".dsm-dossier .dsm-fig svg.dsm-schem"), id);
      await page.screenshot({ path: `${out}/figure-${id}.png` });
    }
    await page.click('[data-host="editsite"]');
    await page.waitForTimeout(400);
    assert.ok(await page.isVisible('.dsm-editor [data-host="pickimage"]'));
    await page.fill('.dsm-editor [name="image"]', "modules/darkstar-system-map/assets/textures/mars.webp");
    await page.dispatchEvent('.dsm-editor [name="image"]', "change");
    await page.click('[data-tact="editsave"]');
    await page.waitForTimeout(800);
    await app(page, () => __app.ctl.action("site", "the-spire"));
    await page.waitForTimeout(1500);
    assert.ok(await page.isVisible(".dsm-dossier .dsm-fig img"));
    await page.screenshot({ path: `${out}/figure-gm-image.png` });
    const pub = await app(page, () => game.journal.find((j) => j.getFlag("darkstar-system-map", "astrogation") === "public").pages[0].getFlag("darkstar-system-map", "data").places.find((p) => p.id === "the-spire").image);
    assert.match(pub, /mars\.webp$/);
    ok("site drawings by kind; the GM's image replaces the drawing and is published to players");
    assert.deepEqual(errors, []);
    await page.close();
  }
}
for (const s of scenarios) {
  if (s === "people") {
    const { page, errors } = await open("user=gm", { width: 1440, height: 860 });
    await page.waitForTimeout(3000);
    await app(page, () => __app.ctl.action("site", "mars-central-station"));
    await page.waitForTimeout(3500);
    const cards = await app(page, () => [...document.querySelector(".dsm-dossier .dci-embed").querySelectorAll(".dci-card")].map((c) => [c.dataset.id, c.dataset.status]));
    const around = await app(page, () => [...document.querySelectorAll(".dsm-dossier .dsm-sec h3")].map((h) => h.textContent));
    assert.ok(around.includes("Contacts here") && around.includes("Elsewhere on Mars"), around.join(" | "));
    assert.ok(cards.length >= 2, JSON.stringify(cards));
    assert.equal(cards.at(-1)[1], "deceased", "the dead last: " + JSON.stringify(cards));
    assert.ok(cards.some(([id]) => id === "senator-marco-delgado"));
    await page.screenshot({ path: `${out}/people-site.png` });
    await app(page, () => { const db = document.querySelector(".dsm-dossier .dsm-db"); db.scrollTop = db.scrollHeight; });
    await page.waitForTimeout(300);
    await page.locator(".dsm-dossier:not(.dsm-tool)").screenshot({ path: `${out}/people-site-cards.png` });
    const faces = await app(page, () => [...document.querySelectorAll(".dsm-facerow img")].map((i) => i.dataset.status));
    assert.ok(faces.includes("deceased") || faces.includes("missing"), faces.join(","));
    await page.click('.dsm-dossier .dci-card[data-id="senator-marco-delgado"]');
    await page.waitForTimeout(300);
    assert.equal(await app(page, () => window.__opened), "senator-marco-delgado");
    ok(`site dossier: the Contact Index's own cards (${cards.map((c) => c[1]).join(", ")}), dead last; faces carry the status; a click opens the Contact Index`);
    await app(page, () => __app.ctl.action("focus", "mars"));
    await page.waitForTimeout(3500);
    await app(page, () => __app.ctl.action("body", "mars"));
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/people-world.png` });
    assert.ok(await app(page, () => document.querySelectorAll(".dsm-dossier .dci-embed .dci-card").length) >= 3);
    ok("world dossier: everyone on Mars, as cards");
    const wide = await app(page, () => [...document.querySelectorAll(".dci-embed .dci-card")].map((b) => b.getBoundingClientRect().height));
    assert.ok(wide.every((h) => h > 50 && h < 140), "Foundry's button style doesn't squash the cards: " + wide.join(","));
    assert.deepEqual(errors, []);
    await page.close();
  }
}
await browser.close();
server.close();
