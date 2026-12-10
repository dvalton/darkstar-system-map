/**
 * Build: the Foundry bundle (scripts/astrogation.mjs, three.js inside) and its stylesheet, plus the stand-alone
 * prototype page (prototype/) with its own copy of the assets, for testing outside Foundry.
 */
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";

const banner = "/* Darkstar System Map. Bundled with three.js (MIT, © three.js authors). See LICENSE. */";
await build({ entryPoints: ["src/foundry/main.mjs"], bundle: true, format: "esm", minify: true, target: "es2022",
  outfile: "scripts/astrogation.mjs", legalComments: "none", banner: { js: banner }, logLevel: "warning" });
const css = readFileSync("src/ui/map.css", "utf8") + "\n" + readFileSync("src/foundry/window.css", "utf8");
mkdirSync("styles", { recursive: true });
writeFileSync("styles/astrogation.css", css);

mkdirSync("prototype/dist", { recursive: true });
await build({ entryPoints: ["src/prototype/main.mjs"], bundle: true, format: "iife", minify: true, target: "es2022",
  outfile: "prototype/dist/app.js", legalComments: "eof", logLevel: "info" });
cpSync("src/ui/map.css", "prototype/dist/map.css");
for (const d of ["textures", "fonts"]) cpSync(`assets/${d}`, `prototype/assets/${d}`, { recursive: true });
mkdirSync("prototype/assets/portraits", { recursive: true });
const portraits = "../darkstar-campaign-setting/assets/portraits";
try { for (const f of readdirSync(portraits)) cpSync(`${portraits}/${f}`, `prototype/assets/portraits/${f}`); } catch { /* the prototype then shows no faces */ }
