/* Site drawings and images: every kind draws, sites carry their kind and image, players get the image of revealed sites only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { KINDS, siteKind, schematic } from "../src/ui/schematics.mjs";
import { PLACES } from "../src/data/places.mjs";
import { forPlayers } from "../src/data/sites.mjs";
import { readEditor, editorHtml } from "../src/ui/editor.mjs";

test("every kind draws a well-formed, self-contained SVG with its caption", () => {
  for (const k of Object.keys(KINDS)) {
    const svg = schematic(k, "x");
    assert.match(svg, /^<svg class="dsm-schem" viewBox="0 0 360 150"[^>]*>[\s\S]*<\/svg>$/);
    assert.ok(svg.includes(KINDS[k].toUpperCase()), k);
    assert.ok(!/NaN|undefined|http/.test(svg), k);
    assert.equal((svg.match(/<g /g) ?? []).length, (svg.match(/<\/g>/g) ?? []).length);
  }
  assert.ok(schematic("nonsense").includes("ORBITAL STATION"));
  assert.equal(schematic("ring", "tycho"), schematic("ring", "tycho"), "stable");
});

test("each setting site has a kind; unknown ones get one from their anchor", () => {
  for (const p of PLACES) assert.ok(KINDS[p.kind], p.id);
  assert.equal(siteKind({ anchor: { type: "surface" } }), "dome");
  assert.equal(siteKind({ anchor: { type: "helio" } }), "asteroid");
  assert.equal(siteKind({ kind: "bogus", anchor: { type: "orbit" } }), "station");
  assert.equal(PLACES.find((p) => p.id === "helios-habitat").kind, "cylinder");
});

test("the GM's image and kind: edited in the form, published for revealed sites, never for signals", () => {
  const site = PLACES.find((p) => p.id === "tycho");
  const html = editorHtml(site, { bodies: [], pickImage: true });
  assert.ok(html.includes('name="kind"') && html.includes('name="image"') && html.includes('data-host="pickimage"'));
  assert.ok(!editorHtml(site, { bodies: [] }).includes("pickimage"), "no file browser outside Foundry");
  const e = readEditor({ name: "Tycho", kind: "station", image: " worlds/darkstar/tycho.webp " }, site);
  assert.deepEqual([e.kind, e.image], ["station", "worlds/darkstar/tycho.webp"]);
  assert.equal(readEditor({ image: "" , kind: "nope" }, { ...site, image: "x.webp" }).image, undefined);
  const pub = forPlayers([{ ...site, image: "a.webp" }, { ...site, id: "s", visibility: "signal", image: "b.webp" }]);
  assert.equal(pub[0].image, "a.webp"); assert.equal(pub[0].kind, "ring");
  assert.equal(pub[1].image, undefined); assert.equal(pub[1].kind, undefined);
});
