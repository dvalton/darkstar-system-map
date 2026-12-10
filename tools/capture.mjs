/** Screenshots of the stand-alone page in headless Chrome (software WebGL), with Foundry's button CSS on top. */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { extname, join } from "node:path";

const root = "prototype", out = process.argv[2] ?? "captures";
const PRESETS = {
  system: "", mars: "focus=mars", dossier: "focus=mars&site=mars-central-station", real: "scale=real",
  earth: "focus=earth", jupiter: "focus=jupiter", saturn: "focus=saturn", world: "focus=earth&world=1",
  gm: "gm=1", ruler: "tool=ruler&to=earth", "ruler-real": "scale=real&tool=ruler&to=earth",
  planner: "tool=planner&to=port-ceres&profile=courier&at=0.4", "planner-real": "scale=real&tool=planner&to=port-ceres&profile=courier&at=0.4",
  "planner-sun": "tool=planner&to=mercury&profile=liner", factions: "factions", "earth-contacts": "focus=earth", "gm-mars": "gm=1&focus=mars", helious: "site=helious-habitat", base: "focus=mars&site=dsc-mars-orbit-base", neptune: "gm=1&focus=neptune"
};
const frames = (process.argv[3] ?? Object.keys(PRESETS).join(",")).split(",");
const [W, H] = (process.argv[4] ?? "1920x1080").split("x").map(Number);
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const p = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" }).end(readFileSync(p));
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const foundryCss = readFileSync("tools/foundry-buttons.css", "utf8");
for (const f of frames) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${port}/index.html?${PRESETS[f] ?? f}&still=1`);
  await page.addStyleTag({ content: foundryCss });
  await page.waitForFunction(() => document.documentElement.dataset.ready || document.documentElement.dataset.error, null, { timeout: 120000 });
  const err = await page.evaluate(() => document.documentElement.dataset.error);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.evaluate(() => globalThis.__dsm.step(2));
  await page.screenshot({ path: `${out}/${f}.png` });
  console.log(f, err ? `ERROR ${err}` : "ok", errors.slice(0, 5).join(" | "));
  await page.close();
}
await browser.close();
server.close();
