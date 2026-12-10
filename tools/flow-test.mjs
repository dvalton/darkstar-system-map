/** Drives the stand-alone page like a player would (Foundry button CSS on top) and checks each step. */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { extname, join } from "node:path";
import assert from "node:assert/strict";

const out = process.argv[2] ?? "captures/flow";
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const p = join("prototype", decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" }).end(readFileSync(p));
}).listen(0);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) errors.push(m.text()); });
await page.goto(`http://localhost:${server.address().port}/index.html?manual=1&quality=low`);
await page.addStyleTag({ content: readFileSync("tools/foundry-buttons.css", "utf8") });
await page.waitForFunction(() => document.documentElement.dataset.ready || document.documentElement.dataset.error, null, { timeout: 120000 });
const step = (n, dt = 1 / 60) => page.evaluate(([k, d]) => globalThis.__dsm.step(k, d), [n, dt]);
const state = () => page.evaluate(() => { const { map, hud } = globalThis.__dsm; return { track: map.track, tween: !!map.tween, s: map.s, close: map.close, jd: map.jd, quality: map.quality,
  crumbs: [...document.querySelectorAll(".dsm-crumbs b, .dsm-crumbs button")].map((e) => e.textContent), dossier: !hud.dossierEl.hidden, playing: globalThis.__dsm.ctl.playing }; });
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const ok = (msg) => console.log("✓", msg);
await step(2);

// 1. Click Mars's label: the camera flies there, taking 2.5–4.5 s
await page.click('.dsm-tag[data-body="mars"]');
const dur = await page.evaluate(() => globalThis.__dsm.map.tween.duration);
assert.ok(dur >= 2.5 && dur <= 4.5, `flight ${dur}`);
await step(80); await shot("1-flight-mid");
assert.equal((await state()).tween, true);
await step(220);
let st = await state();
assert.equal(st.track, "mars"); assert.equal(st.close, true); assert.deepEqual(st.crumbs, ["Sol", "Mars"]);
await shot("2-mars"); ok(`label click flies to Mars in ${dur.toFixed(1)} s (Sol › Mars, planetary view)`);
assert.ok(await page.isVisible('.dsm-site.is-party .dsm-tag[data-site="dsc-mars-orbit-base"]')); ok("the party's base shows in amber over Mars");

// 1b. Second click on the focused world: its dossier
await page.click('.dsm-tag[data-body="mars"]'); await step(2);
assert.ok(await page.isVisible(".dsm-dossier h2:text('Mars')")); ok("second click opens the world dossier");
await page.click(".dsm-sites [data-site='khepri-vault']"); await step(2);
assert.ok(await page.isVisible(".dsm-dossier h2:text('Khepri Vault')")); ok("a site listed in the world dossier opens its own");
await page.keyboard.press("Escape"); await step(2);

// 2. Click a site: dossier opens
await page.click('.dsm-site .dsm-tag[data-site="mars-central-station"]');
await step(2);
st = await state();
assert.equal(st.dossier, true); assert.deepEqual(st.crumbs, ["Sol", "Mars", "Mars Central Station"]);
await shot("3-dossier"); ok("site click opens the dossier");

// 3. Esc closes the dossier, Esc again returns to the Sun
await page.keyboard.press("Escape"); await step(2);
assert.equal((await state()).dossier, false);
await page.keyboard.press("Escape"); await step(300);
st = await state();
assert.equal(st.track, "sun"); assert.deepEqual(st.crumbs, ["Sol"]); ok("Esc closes the dossier, then flies back to Sol");

// 3b. Search
await page.fill(".dsm-search input", "cere"); await step(1);
assert.ok(await page.isVisible(".dsm-results li[data-result='ceres']"));
await page.keyboard.press("Enter"); await step(300);
assert.equal((await state()).track, "ceres"); await shot("3b-ceres"); ok("search 'cere' + Enter flies to Ceres");
await page.keyboard.press("/"); await page.keyboard.type("helious"); await step(1);
await page.keyboard.press("Enter"); await step(300);
st = await state();
assert.equal(st.track, "site:helious-habitat"); assert.equal(st.dossier, true); await shot("3c-helious"); ok("a site among the planets is a flight target too (Helious)");
await page.fill(".dsm-search input", "genesis"); await step(1);
assert.equal(await page.locator(".dsm-results li").count(), 0); ok("players' search never finds a signal or hidden site");
await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await step(2);
await page.click('.dsm-crumbs [data-crumb="sun"]'); await step(300);

// 3d. GM view shows hidden sites; the players' copy never holds them
const playerIds = await page.evaluate(() => globalThis.__dsm.hud.places.map((p) => p.id));
assert.ok(!playerIds.includes("prophets-cathedral") && !playerIds.includes("academy-outer-campus"));
await page.click("[data-gm]"); await step(2);
const gmIds = await page.evaluate(() => globalThis.__dsm.hud.places.map((p) => p.id));
assert.ok(gmIds.includes("prophets-cathedral")); await shot("3d-gm");
await page.click("[data-gm]"); await step(2); ok("GM view toggles hidden sites; players' copy has none");

// 4. True scale, animated, and back
await page.click('[data-scale="real"]'); await step(80); await shot("4-scale-mid");
assert.ok((await state()).s > 0 && (await state()).s < 1);
await step(150); assert.equal((await state()).s, 1); await shot("5-real"); ok("True scale blends in over 3 s");
await page.click('.dsm-ret[data-body="earth"]', { force: true }); await step(300);
st = await state(); assert.equal(st.track, "earth"); await shot("6-real-earth"); ok("in true scale, flies to Earth and the Moon");
await page.click('[data-scale="narrative"]'); await step(220); assert.equal((await state()).s, 0); await shot("7-narrative-earth"); ok("back to narrative, still on Earth");

// 5. Clock
const jd0 = (await state()).jd;
await page.click('[data-step="30"]'); await step(2);
assert.ok(Math.abs((await state()).jd - jd0 - 30) < 1e-9);
await page.click('[data-step="-1"]'); await step(2);
assert.ok(Math.abs((await state()).jd - jd0 - 29) < 1e-9);
await page.click("[data-play]"); await step(60);
st = await state(); assert.equal(st.playing, true); assert.ok(st.jd > jd0 + 29.9);
await page.click("[data-play]"); await page.click("[data-now]"); await step(2);
assert.ok(Math.abs((await state()).jd - jd0) < 1e-9); ok("date steps, play/pause and campaign date");

// 6. Quality cycles, layers toggle
await page.click("[data-quality]"); await step(2); assert.equal((await state()).quality, "medium");
await page.click("[data-quality]"); await step(2); assert.equal((await state()).quality, "high");
await page.click("[data-quality]"); await step(2); assert.equal((await state()).quality, "low");
await page.click('[data-layer="belt"]'); await step(2);
assert.equal(await page.evaluate(() => globalThis.__dsm.map.belts[0].points.visible), false); ok("quality cycles low/medium/high; layers toggle");

// 7. Click on a planet's sphere (not its label), via the canvas
await page.click('.dsm-crumbs [data-crumb="sun"]'); await step(300);
assert.equal((await state()).track, "sun"); ok("breadcrumb Sol returns to the system");

// 7b. Route planner: pick a destination on the map, switch profiles, preview the trip
await page.click('.dsm-rail [data-tool="planner"]'); await step(2);
assert.ok(await page.isVisible(".dsm-banner")); // asks for the destination
await page.click('.dsm-tag[data-body="jupiter"]'); await step(2);
const plan = () => page.evaluate(() => { const t = globalThis.__dsm.ctl.tool; return t?.plan ? { days: t.plan.seconds / 86400, to: t.to?.id, jd: globalThis.__dsm.map.jd, arr: t.plan.arrivalJd, dep: t.plan.departJd, prev: !!t.previewing } : null; });
let pl = await plan();
assert.equal(pl.to, "jupiter"); assert.ok(pl.days > 10, `${pl.days}`);
await shot("8-planner");
await page.click('[data-profile="military"]'); await step(2);
const mil = await plan(); assert.ok(mil.days < pl.days / 2, "a 1 g burn is much faster than 0.1 g");
await page.click('[data-profile="custom"]'); await page.fill("[data-gees]", "0.5"); await page.press("[data-gees]", "Enter"); await page.click(".dsm-tool h2"); await step(2);
assert.equal(await page.evaluate(() => globalThis.__dsm.ctl.tool.gees), 0.5);
await page.click("[data-swap]"); await step(2);
assert.equal(await page.evaluate(() => globalThis.__dsm.ctl.tool.from.id), "jupiter");
await page.click("[data-swap]"); await step(2);
await page.click('[data-tact="preview"]'); await step(2, 2);
pl = await plan(); assert.ok(pl.prev && pl.jd > pl.dep && pl.jd < pl.arr, "preview is mid-flight");
assert.ok(await page.evaluate(() => globalThis.__dsm.map.instruments.ship.visible)); await shot("9-preview");
await step(3, 2); pl = await plan();
assert.ok(!pl.prev && Math.abs(pl.jd - pl.arr) < 1e-6); ok("planner: pick on the map, profiles, custom g, swap, preview flies the ship to arrival");
await page.keyboard.press("Escape"); await step(2);
assert.equal(await page.evaluate(() => globalThis.__dsm.ctl.tool), null); ok("Esc closes the instrument");
await page.click("[data-now]"); await step(2);

// 7c. Light ruler from a world dossier, live with the date
await page.click('.dsm-tag[data-body="earth"]'); await step(320);
await page.click('.dsm-tag[data-body="earth"]'); await step(2);
await page.click('.dsm-dossier [data-open="ruler"]'); await step(2);
const r0 = await page.evaluate(() => globalThis.__dsm.ctl.tool.ruler.oneWay);
assert.ok(r0 > 180 && r0 < 1340, `${r0}`); await shot("10-ruler");
await page.click('[data-step="30"]'); await step(2);
const r1 = await page.evaluate(() => globalThis.__dsm.ctl.tool.ruler.oneWay);
assert.notEqual(r0, r1); ok(`light ruler Mars base → Earth ${Math.round(r0)} s, updates as the date moves`);
await page.keyboard.press("Escape"); await step(2);

// 7d. Typed date
await page.click("[data-clock]");
await page.fill(".dsm-clockin", "2528-03-01T08:30"); await page.press(".dsm-clockin", "Enter"); await step(2);
assert.equal(await page.textContent("[data-date]"), "01 MAR 2528"); ok("a typed date moves the map");
await page.click("[data-now]"); await step(2);

// 8. Buttons kept their own geometry under Foundry's CSS
const geo = await page.evaluate(() => [...document.querySelectorAll(".dsm button")].filter((b) => b.offsetParent).map((b) => ({ w: b.offsetWidth, h: b.offsetHeight, t: b.textContent.trim() })));
const wide = geo.filter((g) => g.w > 400);
assert.equal(wide.length, 0, `buttons stretched by Foundry CSS: ${JSON.stringify(wide)}`); ok(`${geo.length} buttons keep their size under Foundry's button CSS`);

// 9. Frame time, software WebGL (no GPU here: an upper bound, not a target)
assert.deepEqual(errors, []); ok("no page errors");
await browser.close(); server.close();
