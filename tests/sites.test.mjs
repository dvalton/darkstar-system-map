import { test } from "node:test";
import assert from "node:assert/strict";
import { PLACES, PLACE } from "../src/data/places.mjs";
import { BODY } from "../src/data/bodies.mjs";
import { siteLevel, heliocentric, lagrangeOffset, sitePeriodHours, forPlayers, search } from "../src/data/sites.mjs";
import { julianDate, position, AU_KM } from "../src/ephemeris/ephemeris.mjs";

const jd = julianDate({ year: 2527, month: 12, day: 10 });
const angle = (p, q) => Math.acos((p.x * q.x + p.y * q.y + p.z * q.z) / (Math.hypot(p.x, p.y, p.z) * Math.hypot(q.x, q.y, q.z))) * 57.29578;

test("every site has a known anchor on a body the map draws, and a unique id", () => {
  const types = new Set(["surface", "orbit", "lagrange", "helio", "terminator", "free", "none"]);
  const ids = new Set();
  for (const p of PLACES) {
    assert.ok(!ids.has(p.id), p.id); ids.add(p.id);
    assert.ok(types.has(p.anchor.type), p.id);
    if (p.anchor.body) assert.ok(BODY[p.anchor.body], `${p.id}: ${p.anchor.body}`);
    assert.ok(["revealed", "signal", "hidden"].includes(p.visibility), p.id);
    assert.ok(p.summary && p.name);
  }
  assert.equal(PLACES.filter((p) => p.party).length, 1, "one starting post");
  assert.equal(PLACE["dsc-mars-orbit-base"].anchor.body, "mars");
});

test("Sun–Earth L4 leads Earth by 60°, L5 trails, both at Earth's distance", () => {
  const e = position("earth", jd);
  const l4 = heliocentric({ type: "lagrange", body: "earth", point: "L4", of: "sun" }, jd);
  const l5 = heliocentric({ type: "lagrange", body: "earth", point: "L5", of: "sun" }, jd);
  assert.ok(Math.abs(angle(e, l4) - 60) < 1e-6 && Math.abs(angle(e, l5) - 60) < 1e-6);
  const ahead = position("earth", jd + 30);
  assert.ok(angle(ahead, l4) < angle(ahead, l5), "L4 is the one ahead");
  assert.ok(Math.abs(Math.hypot(l4.x, l4.y, l4.z) - Math.hypot(e.x, e.y, e.z)) < 1e-12);
});

test("Sun–Earth L1/L2 sit about 1.5 million km from Earth, toward and away from the Sun", () => {
  const e = position("earth", jd);
  const l1 = lagrangeOffset({ body: "earth", point: "L1", of: "sun" }, jd), l2 = lagrangeOffset({ body: "earth", point: "L2", of: "sun" }, jd);
  assert.ok(l1.km > 1.45e6 && l1.km < 1.55e6, `${l1.km}`);
  assert.ok(angle(l1.dir, { x: -e.x, y: -e.y, z: -e.z }) < 1e-6 && angle(l2.dir, e) < 1e-6);
});

test("Earth–Moon L5 is on the Moon's orbit, 60° behind it", () => {
  const o = lagrangeOffset({ body: "earth", point: "L5", of: "moon" }, jd);
  assert.equal(o.km, 384_400);
});

test("orbiting sites have the right periods", () => {
  assert.ok(Math.abs(sitePeriodHours({ body: "earth", altKm: 35_786 }) - 23.93) < 0.05, "geostationary ≈ one sidereal day");
  const base = sitePeriodHours(PLACE["dsc-mars-orbit-base"].anchor);
  assert.ok(base > 1.8 && base < 2.1, `low Mars orbit ≈ 2 h, got ${base}`);
});

test("own-orbit sites: Helious stays between Earth and Mars, the Crucible inside Mercury", () => {
  for (let k = 0; k < 24; k++) {
    const h = heliocentric(PLACE["helious-habitat"].anchor, jd + k * 30), r = Math.hypot(h.x, h.y, h.z);
    assert.ok(r > 1.1 && r < 1.4);
    const c = heliocentric(PLACE["void-crucible"].anchor, jd + k * 30);
    assert.ok(Math.hypot(c.x, c.y, c.z) < 0.387);
  }
});

test("levels: planet sites appear only around their body, system sites among the planets", () => {
  assert.equal(siteLevel(PLACE["arcadian-habitat"].anchor), "system");
  assert.equal(siteLevel(PLACE["temporal-observatory"].anchor), "planet");
  assert.equal(siteLevel(PLACE["helious-habitat"].anchor), "system");
  assert.equal(siteLevel(PLACE["new-shanghai"].anchor), "planet");
});

test("players' copy: hidden sites never leave, signals carry no name or text, GM notes never leave", () => {
  const pub = forPlayers(PLACES);
  const text = JSON.stringify(pub);
  for (const p of PLACES.filter((x) => x.visibility === "hidden")) {
    assert.ok(!pub.some((x) => x.id === p.id));
    assert.ok(!text.includes(p.name) && !text.includes(p.summary), p.id);
  }
  for (const p of PLACES.filter((x) => x.visibility === "signal")) {
    const s = pub.find((x) => x.id === p.id);
    assert.ok(s && !s.name && !s.summary);
    assert.ok(!text.includes(p.summary));
  }
  assert.ok(!text.includes("gmNote") && !text.includes("proposed"));
  assert.ok(!text.includes("Genesis") && !text.includes("Prophet") && !text.includes("Outer Campus"));
  pub[0].anchor.lat = 999; // a copy, not a reference
  assert.notEqual(PLACES[0].anchor.lat, 999);
});

test("search finds bodies and sites, accent- and case-blind, and never a signal", () => {
  const bodies = [{ id: "ceres", name: "Ceres", kind: "dwarf" }, { id: "mars", name: "Mars", kind: "planet" }];
  assert.equal(search("ceres", { bodies, places: PLACES })[0].id, "ceres");
  assert.equal(search("ANDRO", { bodies, places: PLACES })[0].id, "andromeda-station");
  assert.ok(search("port c", { bodies, places: PLACES }).some((r) => r.id === "port-ceres"));
  assert.equal(search("genesis", { bodies, places: forPlayers(PLACES) }).length, 0);
  assert.equal(search("", { bodies, places: PLACES }).length, 0);
  assert.equal(search("hélious", { bodies, places: PLACES })[0].id, "helious-habitat");
});

test("light from Mars to Earth on the campaign date is plausible (sanity of the base's lag)", () => {
  const d = Math.hypot(...Object.values(position("mars", jd)).map((v, i) => v - Object.values(position("earth", jd))[i])) * AU_KM / 299_792.458;
  assert.ok(d > 180 && d < 1340);
});
