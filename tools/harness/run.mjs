/**
 * Boots the real bundle in Chrome inside the Foundry stand-in (tools/harness), as GM or player, and runs a script.
 * node tools/harness/run.mjs <out-dir> [scenario...]   scenarios: gm, player, pt, flow
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const ROOT = resolve("."), CS = resolve("../darkstar-campaign-setting");
const out = process.argv[2] ?? "captures/harness";
const scenarios = process.argv.slice(3).length ? process.argv.slice(3) : ["gm", "player", "pt", "flow"];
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
    const { page, errors } = await open("user=gm&lang=pt-BR");
    await page.waitForTimeout(4000);
    assert.ok(await page.isVisible(".dsm-rail button:text('Traçar rota')"));
    assert.ok(await page.isVisible(".window-title:text('Astrogation')"));
    await app(page, () => __app.ctl.openTool("planner", "jupiter"));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/pt-planner.png` });
    assert.ok(await page.isVisible(".dsm-tool :text('Viagem')"));
    ok("Portuguese interface (rail, planner)");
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
await browser.close();
server.close();
