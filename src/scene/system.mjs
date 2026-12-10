/**
 * The 3D Solar System: Sun, planets, moons, belts, orbits, ecliptic grid and site anchors.
 * No Foundry here: it runs on any page with a canvas. The HUD (labels, panels) is drawn by ui/ over the canvas,
 * from the anchors this class exposes.
 *
 * Positions are computed once per date (in au) and laid out for the current scale blend `s`
 * (0 = narrative, 1 = real), so switching scale or flying the camera never re-solves an orbit.
 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { position, moonOffset, orbitPath, elements, planetElements, keplerPosition, raDecToEcliptic, J2000 } from "../ephemeris/ephemeris.mjs";
import { MOONS, PHYSICAL } from "../ephemeris/elements.mjs";
import { BODIES } from "../data/bodies.mjs";
import { siteLevel, heliocentric, lagrangeOffset, sitePeriodHours } from "../data/sites.mjs";
import { toScene, toSceneDir, radial, radialInverse, bodyRadius, moonDistance, orbitDistance } from "./scale.mjs";
import * as S from "./shaders.mjs";
import { Instruments } from "./tools.mjs";
import { endpointPosition } from "../ephemeris/navigation.mjs";

const ICE = new THREE.Color(0x9fd6ff);
const AMBER = new THREE.Color(0xffc98a);
const DEG = Math.PI / 180;
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const fromEcl = (p) => new THREE.Vector3(p.x, p.z, -p.y);
const GRID_AU = [1, 2, 5, 10, 20, 30, 40, 50];
/** Quintic smootherstep: zero speed and zero acceleration at both ends, so flights neither lurch nor brake hard. */
const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const QUALITIES = ["low", "medium", "high"];

/** Small deterministic generator, so the belts and the stars are the same on every machine. */
function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

/** Body frame: local +Y along the pole, +X toward the IAU reference node (where W is measured from). */
function bodyBasis(pole) {
  const P = raDecToEcliptic(pole);
  const Q = raDecToEcliptic([pole[0] + 90, 0]); // ẑ × P lies on the equator, 90° east of the pole's RA
  const Y = v3(toSceneDir(P)).normalize();
  const X = v3(toSceneDir(Q)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y).normalize();
  return new THREE.Matrix4().makeBasis(X, Y, Z);
}

/** Point on a body's surface (local, before spin) from planetocentric latitude / east longitude. */
export function surfacePoint(latDeg, lonDeg, r) {
  const phi = Math.PI + lonDeg * DEG, lat = latDeg * DEG;
  return new THREE.Vector3(-Math.cos(phi) * Math.cos(lat) * r, Math.sin(lat) * r, Math.sin(phi) * Math.cos(lat) * r);
}

const unitCircle = (n = 128) => Array.from({ length: n }, (_, k) => new THREE.Vector3(Math.cos((k / n) * Math.PI * 2), 0, Math.sin((k / n) * Math.PI * 2)));

export class SystemMap {
  constructor({ canvas, assetBase = "assets/textures/", jd, scale = "narrative", quality = "high", places = [], still = false, keepBuffer = still }) {
    this.canvas = canvas;
    this.assetBase = assetBase;
    this.jd = jd;
    this.scale = scale;
    this.s = scale === "real" ? 1 : 0;
    this.quality = quality;
    this.placeData = places;
    this.still = still;
    this.keepBuffer = keepBuffer;
    this.time = 0;
    this.bodies = new Map();
    this.sites = new Map();
    this.orbits = new Map();
    this.belts = [];
    this.gridAnchors = [];
    this.tween = null;
    this.scaleTween = null;
    this.track = "sun";
    this.closeness = 0;
    this.layers = { orbits: true, grid: true, belt: true, routes: true, threats: true };
    this.listeners = new Set();
  }

  async init() {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: this.keepBuffer }));
    // three.js clears render targets in the output colour space; the composer then encodes to sRGB again.
    // Pre-linearise once more so the empty sky lands exactly on the DSC background, #04060a.
    r.setClearColor(new THREE.Color(0x04060a).convertSRGBToLinear(), 1);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.02, 80000);
    this.controls = new OrbitControls(this.camera, this.canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.07, rotateSpeed: 0.5, zoomSpeed: 1.0, enablePan: false });
    await this.loadTextures();
    this.buildStars();
    this.buildGrid();
    this.buildSun();
    for (const b of BODIES) if (b.id !== "sun") this.buildBody(b);
    this.buildBelts();
    this.buildSites();
    this.buildComposer();
    this.instruments = new Instruments(this);
    this.setDate(this.jd);
    this.camera.position.set(0, 400, 900);
    this.controls.target.set(0, 0, 0);
    return this;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }

  /* ------------------------------------------------------------------ assets */
  async loadTextures() {
    const loader = new THREE.TextureLoader();
    const names = new Set();
    for (const b of BODIES) for (const t of Object.values(b.tex ?? {})) names.add(t);
    this.tex = {};
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    await Promise.all([...names].map(async (n) => {
      const ext = n === "2k_saturn_ring_alpha" ? "png" : "webp";
      let t;
      try { t = await loader.loadAsync(`${this.assetBase}${n}.${ext}`); } catch {
        // A missing map must not stop the map: a plain grey stand-in, and the world still renders.
        console.warn(`darkstar-system-map | texture ${n}.${ext} not found; using a plain stand-in`);
        t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
        t.needsUpdate = true;
      }
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, maxAniso);
      t.wrapS = THREE.RepeatWrapping; // maps wrap around the globe; the cloud layer drifts across the seam
      this.tex[n] = t;
    }));
  }

  /* ------------------------------------------------------------------ background */
  buildStars() {
    const r = rng(2527), N = 9000;
    const pos = new Float32Array(N * 3), size = new Float32Array(N), tint = new Float32Array(N * 3);
    const gnp = v3(toSceneDir(raDecToEcliptic([192.859508, 27.128336]))).normalize();
    const a1 = new THREE.Vector3().crossVectors(gnp, new THREE.Vector3(0, 1, 0)).normalize();
    const a2 = new THREE.Vector3().crossVectors(gnp, a1).normalize();
    const palette = [[0.75, 0.85, 1.0], [0.92, 0.95, 1.0], [1.0, 0.95, 0.86], [1.0, 0.84, 0.66], [1.0, 0.72, 0.55]];
    const d = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      if (r() < 0.45) { // concentrated toward the galactic plane
        const th = r() * Math.PI * 2, lat = gauss(r) * 9 * DEG;
        d.copy(a1).multiplyScalar(Math.cos(th) * Math.cos(lat)).addScaledVector(a2, Math.sin(th) * Math.cos(lat)).addScaledVector(gnp, Math.sin(lat));
      } else {
        const z = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
        d.set(s * Math.cos(th), z, s * Math.sin(th));
      }
      d.normalize().toArray(pos, i * 3);
      const m = Math.pow(r(), 7);
      size[i] = 1.1 + 3.4 * m;
      const c = palette[Math.min(4, Math.floor(Math.pow(r(), 1.4) * 5))];
      const b = 0.22 + 0.75 * m;
      tint[i * 3] = c[0] * b; tint[i * 3 + 1] = c[1] * b; tint[i * 3 + 2] = c[2] * b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("size", new THREE.BufferAttribute(size, 1));
    g.setAttribute("tint", new THREE.BufferAttribute(tint, 3));
    const mat = new THREE.ShaderMaterial({ vertexShader: S.STAR_VERT, fragmentShader: S.STAR_FRAG, uniforms: { pixelRatio: { value: 1 } },
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    this.stars = new THREE.Points(g, mat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -10;
    this.scene.add(this.stars);
  }

  buildGrid() {
    const grid = (this.grid = new THREE.Group());
    const line = (pts, opacity) => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity, depthWrite: false }));
      l.userData.opacity = opacity;
      l.frustumCulled = false;
      return l;
    };
    this.gridRings = GRID_AU.map((au) => {
      const l = line([...unitCircle(256), new THREE.Vector3(1, 0, 0)], au === 1 || au === 5 || au === 30 ? 0.085 : 0.05);
      l.userData.au = au;
      grid.add(l);
      return l;
    });
    this.gridSpokes = Array.from({ length: 12 }, (_, k) => {
      const l = line([new THREE.Vector3(), new THREE.Vector3()], k === 0 ? 0.09 : 0.04);
      l.userData.angle = (k / 12) * Math.PI * 2;
      grid.add(l);
      return l;
    });
    this.scene.add(grid);
  }

  /* ------------------------------------------------------------------ the Sun */
  buildSun() {
    const pivot = new THREE.Group();
    const frame = new THREE.Group();
    frame.matrixAutoUpdate = false;
    const basis = bodyBasis([286.13, 63.87]);
    const spin = new THREE.Group();
    this.sunUniforms = { map: { value: this.tex["2k_sun"] }, time: { value: 0 }, gain: { value: 3.2 } };
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({ vertexShader: S.WORLD_VERT, fragmentShader: S.SUN_FRAG, uniforms: this.sunUniforms }));
    mesh.userData.bodyId = "sun";
    spin.add(mesh);
    frame.add(spin);
    pivot.add(frame);
    this.coronaUniforms = { time: { value: 0 }, inner: { value: 0.2 }, gain: { value: 1.6 } };
    const corona = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: S.CORONA_VERT, fragmentShader: S.CORONA_FRAG, uniforms: this.coronaUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pivot.add(corona);
    this.scene.add(pivot);
    this.bodies.set("sun", { def: { id: "sun", name: "Sun", kind: "star", w: [84.176, 14.1844] }, pivot, frame, basis, spin, mesh, corona, radius: 7, world: new THREE.Vector3() });
  }

  /* ------------------------------------------------------------------ planets, moons, small bodies (unit geometry, scaled by frame) */
  buildBody(def) {
    const pivot = new THREE.Group();
    const frame = new THREE.Group();
    frame.matrixAutoUpdate = false;
    const basis = bodyBasis(def.pole);
    const spin = new THREE.Group();
    const sun = { value: new THREE.Vector3() };
    const look = def.look ?? {};
    const uniforms = {
      map: { value: def.tex?.map ? this.tex[def.tex.map] : null }, hasMap: { value: def.tex?.map ? 1 : 0 },
      nightMap: { value: def.tex?.night ? this.tex[def.tex.night] : null }, hasNight: { value: def.tex?.night ? 1 : 0 },
      rock: { value: new THREE.Color(...(def.rock ?? [0.5, 0.5, 0.5])) }, sunPos: sun, ambient: { value: 0.045 },
      c1: { value: new THREE.Color(...(look.c1 ?? [0.5, 0.5, 0.5])) }, c2: { value: new THREE.Color(...(look.c2 ?? [0.3, 0.3, 0.3])) },
      c3: { value: new THREE.Color(...(look.c3 ?? [0.7, 0.7, 0.7])) }, pattern: { value: def.look ? look.pattern : -1 }
    };
    const seg = def.tex || def.look ? 96 : 48;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.66)), new THREE.ShaderMaterial({ vertexShader: S.WORLD_VERT, fragmentShader: S.BODY_FRAG, uniforms }));
    if (def.shape) mesh.scale.set(...def.shape);
    mesh.userData.bodyId = def.id;
    spin.add(mesh);
    let clouds = null;
    if (def.tex?.clouds) {
      clouds = new THREE.Mesh(new THREE.SphereGeometry(1.008, 96, 64), new THREE.ShaderMaterial({
        vertexShader: S.WORLD_VERT, fragmentShader: S.CLOUDS_FRAG, transparent: true, depthWrite: false,
        uniforms: { map: { value: this.tex[def.tex.clouds] }, sunPos: sun, drift: { value: 0 } } }));
      spin.add(clouds);
    }
    frame.add(spin);
    let atmo = null;
    if (def.atmosphere) {
      const [cr, cg, cb, k] = def.atmosphere;
      atmo = new THREE.Mesh(new THREE.SphereGeometry(1.045, 96, 64), new THREE.ShaderMaterial({
        vertexShader: S.WORLD_VERT, fragmentShader: S.ATMO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { sunPos: sun, tint: { value: new THREE.Vector4(cr, cg, cb, k) } } }));
      frame.add(atmo);
    }
    if (def.ring) {
      const [ri, ro] = def.ring;
      const ringU = { map: { value: this.tex[def.tex.ring] }, sunPos: sun, planetPos: { value: new THREE.Vector3() }, planetR: { value: 1 },
        inner: { value: ri }, outer: { value: ro }, ringNormal: { value: new THREE.Vector3() } };
      const ring = new THREE.Mesh(new THREE.RingGeometry(ri, ro, 256, 1), new THREE.ShaderMaterial({ vertexShader: S.RING_VERT, fragmentShader: S.RING_FRAG, uniforms: ringU,
        transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      frame.add(ring);
      this.ringUniforms = ringU;
    }
    pivot.add(frame);
    this.scene.add(pivot);
    const body = { def, pivot, frame, basis, spin, mesh, clouds, atmo, radius: 1, sun, world: new THREE.Vector3() };
    this.bodies.set(def.id, body);

    if (MOONS[def.id]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(129 * 3), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity: 0.22, depthWrite: false }));
      l.frustumCulled = false;
      this.orbits.set(def.id, { line: l, moon: true, parent: def.parent });
      this.scene.add(l);
    } else {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(361 * 3), 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(361 * 4), 4));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
      l.frustumCulled = false;
      this.orbits.set(def.id, { line: l });
      this.scene.add(l);
      const sg = new THREE.BufferGeometry();
      sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
      body.stalk = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity: 0.22, depthWrite: false }));
      body.stalk.frustumCulled = false;
      this.scene.add(body.stalk);
    }
  }

  /* ------------------------------------------------------------------ belts: statistical clouds, no named asteroids */
  buildBelts() {
    const r = rng(1801);
    const make = (name, n, color, opacity, gen, solve) => {
      const el = Array.from({ length: n }, () => gen());
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const bright = new Float32Array(n);
      for (let i = 0; i < n; i++) bright[i] = 0.35 + 0.65 * Math.pow(r(), 3);
      g.setAttribute("bright", new THREE.BufferAttribute(bright, 1));
      const points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: S.DUST_VERT, fragmentShader: S.DUST_FRAG,
        uniforms: { pixelRatio: { value: 1 }, size: { value: 1 }, color: { value: new THREE.Color(...color) }, opacity: { value: opacity } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      points.frustumCulled = false;
      this.scene.add(points);
      this.belts.push({ name, n, el, au: new Float32Array(n * 3), points, opacity, solve });
    };
    // main belt, with the Kirkwood gaps
    const gaps = [[2.502, 0.022], [2.825, 0.016], [2.958, 0.012], [3.279, 0.02]];
    make("main", 12000, [0.72, 0.78, 0.86], 0.55, () => {
      for (;;) {
        const a = 2.15 + 1.15 * Math.pow(r(), 0.85);
        if (gaps.some(([g, w]) => Math.abs(a - g) < w * (0.6 + r()))) continue;
        return { a, e: Math.min(0.3, Math.abs(0.09 + 0.06 * gauss(r))), I: Math.abs(gauss(r)) * 7, node: r() * 360, peri: r() * 360, M0: r() * 360, P: 365.25 * a ** 1.5 };
      }
    }, (el, jd) => keplerPosition(el.a, el.e, el.I, el.node, el.peri, el.M0 + (360 * (jd - J2000)) / el.P));
    // Jupiter's Trojans: two clouds 60° ahead of and behind Jupiter, moving with it
    const lambdaJ = (jd) => { const e = planetElements("jupiter", jd); return e.M + e.peri + e.node; };
    make("trojans", 3000, [0.78, 0.74, 0.7], 0.5, () => ({ a: 5.2 + 0.08 * gauss(r), e: Math.abs(0.07 * gauss(r)), I: Math.abs(gauss(r)) * 12,
      node: r() * 360, peri: r() * 360, d: (r() < 0.55 ? 60 : -60) + 13 * gauss(r) }),
    (el, jd) => keplerPosition(el.a, el.e, el.I, el.node, el.peri, lambdaJ(jd) + el.d - el.node - el.peri));
    // Hildas: the 3:2 resonance draws a triangle with corners at Jupiter's L3, L4 and L5
    make("hildas", 1400, [0.75, 0.72, 0.7], 0.42, () => {
      const corner = [60, 180, 300][Math.floor(r() * 3)];
      return { d: corner + 40 * gauss(r) * 0.6, z: 0.25 * gauss(r), jitter: 0.08 * gauss(r) };
    }, (el, jd) => {
      const phi = (lambdaJ(jd) + el.d) * DEG, rel = (el.d - 60) * DEG;
      const rr = 3.95 + 0.3 * Math.cos(3 * rel) + el.jitter;
      return { x: rr * Math.cos(phi), y: rr * Math.sin(phi), z: el.z };
    });
    // Kuiper belt: plutinos at 39.4 au and the classical belt at 42–48 au
    make("kuiper", 6000, [0.62, 0.7, 0.85], 0.42, () => {
      const plutino = r() < 0.3, a = plutino ? 39.4 + 0.3 * gauss(r) : 42 + 6 * r();
      return { a, e: plutino ? 0.1 + 0.15 * r() : Math.abs(0.05 * gauss(r)), I: Math.abs(gauss(r)) * (plutino ? 10 : 5), node: r() * 360, peri: r() * 360, M0: r() * 360, P: 365.25 * a ** 1.5 };
    }, (el, jd) => keplerPosition(el.a, el.e, el.I, el.node, el.peri, el.M0 + (360 * (jd - J2000)) / el.P));
  }

  /* ------------------------------------------------------------------ sites */
  /** Replace the sites drawn (the GM's full list or the players' copy). */
  setPlaces(places) {
    for (const s of this.sites.values()) { s.holder.removeFromParent(); s.group?.removeFromParent(); s.ring?.removeFromParent(); s.path?.removeFromParent(); }
    this.sites.clear();
    this.placeData = places;
    this.buildSites();
    this.layoutSites();
    this.scene.updateMatrixWorld(true);
  }

  buildSites() {
    const dashed = (opacity) => new THREE.LineDashedMaterial({ color: ICE, transparent: true, opacity, dashSize: 0.03, gapSize: 0.025, depthWrite: false });
    for (const place of this.placeData) {
      const a = place.anchor;
      if (a.type === "none") continue;
      const holder = new THREE.Object3D();
      const site = { place, holder, level: siteLevel(a), world: new THREE.Vector3(), normal: new THREE.Vector3() };
      const body = a.body && this.bodies.get(a.body);
      if (a.type === "surface") body.spin.add(holder);
      else if (a.type === "orbit") {
        const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(unitCircle()), dashed(place.party ? 0.5 : 0.3));
        if (place.party) ring.material.color = AMBER;
        ring.computeLineDistances();
        ring.userData.opacity = ring.material.opacity;
        if (a.sync) { body.spin.add(holder); body.frame.add(ring); }
        else { // its own inclined plane, turning at its own period
          const group = new THREE.Group();
          group.rotation.set((a.inc ?? 0) * DEG, (a.node ?? 0) * DEG, 0, "YXZ");
          group.add(holder, ring);
          body.frame.add(group);
          site.group = group;
          site.periodH = sitePeriodHours(a);
        }
        site.ring = ring;
      } else this.scene.add(holder);
      if (a.type === "helio" && place.visibility !== "signal") { // own path around the Sun
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(181 * 3), 3));
        site.path = new THREE.Line(g, dashed(0.22));
        site.path.material.dashSize = 2; site.path.material.gapSize = 2;
        site.path.userData.opacity = 0.22;
        site.path.frustumCulled = false;
        this.scene.add(site.path);
      }
      this.sites.set(place.id, site);
    }
  }

  layoutSites() {
    const s = this.s, jd = this.jd;
    for (const site of this.sites.values()) {
      const a = site.place.anchor;
      if (a.type === "surface") site.holder.position.copy(surfacePoint(a.lat, a.lon, 1.002));
      else if (a.type === "orbit") {
        const k = orbitDistance(a.body, PHYSICAL[a.body].radius + a.altKm, s) / bodyRadius(a.body, s);
        const angle = a.sync ? a.phase ?? 0 : (a.phase ?? 0) + (360 * (jd - J2000) * 24) / site.periodH;
        site.holder.position.copy(surfacePoint(0, angle % 360, k));
        site.ring.scale.setScalar(k);
      } else if (a.type === "terminator") {
        const b = this.bodies.get(a.body), P = new THREE.Vector3(0, 1, 0).transformDirection(b.frame.matrixWorld);
        const sunward = b.pivot.position.clone().negate().normalize();
        const dir = new THREE.Vector3().crossVectors(P, sunward).normalize().multiplyScalar(a.side === "dawn" ? -1 : 1);
        site.holder.position.copy(b.pivot.position).addScaledVector(dir, b.radius * 1.004);
      } else if (a.type === "lagrange" && site.level === "planet") {
        const o = lagrangeOffset(a, jd);
        site.holder.position.copy(this.bodies.get(a.body).pivot.position).addScaledVector(fromEcl(o.dir), orbitDistance(a.body, o.km, s));
      } else {
        site.holder.position.set(...toScene(heliocentric(a, jd), s));
      }
      if (site.path) {
        const P = 365.25 * a.a ** 1.5, pos = site.path.geometry.attributes.position;
        for (let k = 0; k <= 180; k++) { const q = toScene(heliocentric(a, jd + (P * k) / 180), s); pos.setXYZ(k, q[0], q[1], q[2]); }
        pos.needsUpdate = true;
        site.path.computeLineDistances();
      }
    }
  }

  /* ------------------------------------------------------------------ composer and quality */
  buildComposer() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.75, 0.45, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.setQuality(this.quality);
  }


  /** Low: no bloom, no atmospheres, a fifth of each belt, 1× pixels. Medium: bloom, half the belts, 1× pixels. High: up to 2× pixels. */
  setQuality(q) {
    this.quality = QUALITIES.includes(q) ? q : "high";
    this.bloom.enabled = this.quality !== "low";
    const samples = this.quality === "low" ? 0 : 4;
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); } // a multisampled target must be rebuilt, not edited
    }
    const f = this.quality === "low" ? 0.2 : this.quality === "medium" ? 0.5 : 1;
    for (const b of this.belts) b.points.geometry.setDrawRange(0, Math.round(b.n * f));
    for (const b of this.bodies.values()) if (b.atmo) b.atmo.visible = this.quality !== "low";
    if (this.width) this.resize(this.width, this.height);
  }

  resize(w, h) {
    this.width = w; this.height = h;
    const pr = this.quality === "high" ? Math.min(globalThis.devicePixelRatio || 1, 2) : 1;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.stars.material.uniforms.pixelRatio.value = pr;
    for (const b of this.belts) b.points.material.uniforms.pixelRatio.value = pr;
  }

  /* ------------------------------------------------------------------ time: solve everything once per date, in au */
  setDate(jd) {
    this.jd = jd;
    const d = jd - J2000;
    const c = (this.cache = { helio: {}, orbit: {}, Mb: {}, moon: {} });
    for (const id of this.bodies.keys()) {
      if (id === "sun" || MOONS[id]) continue;
      c.helio[id] = position(id, jd);
      c.orbit[id] = orbitPath(id, jd, 360);
      c.Mb[id] = ((elements(id, jd).M % 360) + 360) % 360;
    }
    for (const [id, m] of Object.entries(MOONS)) {
      const dirs = [];
      for (let k = 0; k <= 128; k++) dirs.push(v3(toSceneDir(moonOffset(id, jd + (Math.abs(m.P) * k) / 128))).normalize());
      c.moon[id] = { now: v3(toSceneDir(moonOffset(id, jd))).normalize(), ring: dirs };
    }
    for (const b of this.belts) b.el.forEach((el, i) => { const q = b.solve(el, jd); b.au[i * 3] = q.x; b.au[i * 3 + 1] = q.y; b.au[i * 3 + 2] = q.z; });
    // spin: IAU prime meridian, so sites face the Sun as they would that day
    for (const body of this.bodies.values()) {
      const w = body.def.w;
      if (w) body.spin.rotation.y = ((w[0] + w[1] * d) % 360) * DEG;
      if (body.clouds) body.clouds.material.uniforms.drift.value = (d * 0.0007) % 1;
    }
    this.layout();
    this.emit("date", jd);
  }

  /* ------------------------------------------------------------------ scale: lay the cached positions out for blend s */
  layout() {
    const s = this.s, c = this.cache;
    const sc = new THREE.Vector3();
    for (const [id, body] of this.bodies) {
      const R = (body.radius = bodyRadius(id, s));
      body.frame.matrix.copy(body.basis).scale(sc.set(R, R, R));
      body.frame.matrixWorldNeedsUpdate = true;
      if (c.helio[id]) body.pivot.position.set(...toScene(c.helio[id], s));
    }
    for (const [id, m] of Object.entries(MOONS)) {
      const parent = this.bodies.get(m.parent), body = this.bodies.get(id);
      const D = moonDistance(m.parent, m.a, s);
      body.pivot.position.copy(parent.pivot.position).addScaledVector(c.moon[id].now, D);
      const line = this.orbits.get(id).line, p = line.geometry.attributes.position;
      c.moon[id].ring.forEach((dir, k) => p.setXYZ(k, dir.x * D, dir.y * D, dir.z * D));
      p.needsUpdate = true;
      line.position.copy(parent.pivot.position);
    }
    for (const [id, o] of this.orbits) {
      if (o.moon) continue;
      const pos = o.line.geometry.attributes.position, col = o.line.geometry.attributes.color;
      const Mb = c.Mb[id], base = id === "pluto" || id === "ceres" ? 0.1 : 0.17;
      c.orbit[id].forEach((q, k) => {
        const p = toScene(q, s);
        pos.setXYZ(k, p[0], p[1], p[2]);
        const behind = (((Mb - k) % 360) + 360) % 360;
        col.setXYZW(k, ICE.r, ICE.g, ICE.b, behind < 110 ? base + 0.5 * (1 - behind / 110) ** 1.6 : base);
      });
      pos.needsUpdate = true; col.needsUpdate = true;
      const body = this.bodies.get(id), sp = body.stalk.geometry.attributes.position, b = body.pivot.position;
      sp.setXYZ(0, b.x, b.y, b.z); sp.setXYZ(1, b.x, 0, b.z); sp.needsUpdate = true;
    }
    for (const belt of this.belts) {
      const bp = belt.points.geometry.attributes.position, A = belt.au;
      for (let i = 0; i < A.length; i += 3) {
        const r = Math.hypot(A[i], A[i + 1], A[i + 2]), k = radial(r, s) / r;
        bp.array[i] = A[i] * k; bp.array[i + 1] = A[i + 2] * k; bp.array[i + 2] = -A[i + 1] * k;
      }
      bp.needsUpdate = true;
    }
    this.gridAnchors = [];
    for (const l of this.gridRings) {
      const R = radial(l.userData.au, s), a = -128 * DEG;
      l.scale.setScalar(R);
      this.gridAnchors.push({ id: `grid-${l.userData.au}`, label: `${l.userData.au} AU`, world: new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R) });
    }
    const r0 = radial(0.12, s), r1 = radial(56, s);
    for (const l of this.gridSpokes) {
      const t = l.userData.angle, p = l.geometry.attributes.position;
      p.setXYZ(0, Math.cos(t) * r0, 0, -Math.sin(t) * r0);
      p.setXYZ(1, Math.cos(t) * r1, 0, -Math.sin(t) * r1);
      p.needsUpdate = true;
      const deg = Math.round(t / DEG);
      if (deg % 90 === 0) this.gridAnchors.push({ id: `lon-${deg}`, label: `${deg}°`, world: new THREE.Vector3(Math.cos(t) * r1 * 0.985, 0, -Math.sin(t) * r1 * 0.985) });
    }
    this.scene.updateMatrixWorld(true);
    this.layoutSites(); // after the frames: terminator sites read the body's pole from its world matrix
    this.scene.updateMatrixWorld(true);
    this.instruments?.layout();
  }

  /** Heliocentric au of an endpoint ({ kind: "body", id } or { kind: "site", place }) at the map's date. */
  endpointAU(ep) { return endpointPosition(ep, this.jd); }

  /**
   * Scene position of an endpoint. A site drawn on the map uses its marker; with { body: true } a site on or
   * around a world uses the world (traffic lanes converge on worlds, not on individual stations).
   */
  endpointWorld(ep, { body = false } = {}) {
    if (ep.kind === "body") return this.focusPoint(ep.id);
    const site = this.sites.get(ep.place.id);
    if (site && !(body && site.level === "planet")) return site.holder.getWorldPosition(new THREE.Vector3());
    if (ep.place.anchor.body && site?.level !== "system") return this.focusPoint(ep.place.anchor.body);
    return new THREE.Vector3(...toScene(endpointPosition(ep, this.jd), this.s));
  }

  /** Switch scale with an animated blend; the camera keeps its subject. */
  setScale(mode, { duration = 3 } = {}) {
    if (mode === this.scale && !this.scaleTween) return;
    this.scale = mode;
    this.scaleTween = { from: this.s, to: mode === "real" ? 1 : 0, t0: null, duration: this.still ? 0 : duration };
    this.emit("scale", mode);
  }

  /* ------------------------------------------------------------------ camera */
  /** Where a focus id sits: "sun", a body id, or "site:<id>" for a site among the planets. */
  focusPoint(id) {
    if (id === "sun" || !id) return new THREE.Vector3();
    if (id.startsWith("site:")) return this.sites.get(id.slice(5))?.holder.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3();
    return this.bodies.get(id).pivot.position.clone();
  }

  /** Comfortable viewing distance: the whole system, or a planet with its moons. */
  viewDistance(id) {
    if (!id || id === "sun") return radial(50, this.s) * 2.0;
    if (id.startsWith("site:")) return 55 + (20 - 55) * this.s;
    const b = this.bodies.get(id);
    const moons = Object.entries(MOONS).filter(([, m]) => m.parent === id);
    const reach = moons.length ? Math.max(...moons.map(([, m]) => moonDistance(id, m.a, this.s))) : b.radius * 3;
    return Math.max(b.radius * 6, Math.min(reach * 2.4, b.radius * 60));
  }

  /** Place the camera at once. */
  setView({ target = "sun", offset }) {
    this.track = target;
    this.tween = null;
    const t = this.focusPoint(target);
    this.controls.target.copy(t);
    this.camera.position.copy(t).add(offset);
    this.controls.update();
    this.emit("focus", target);
  }

  /**
   * Fly to a body, like a navigation console changing focus: the aim swings ahead of the move, the range changes
   * in log space (so system → planet feels even), the path lifts over the ecliptic, and the duration grows with
   * how far the view has to travel.
   */
  focus(id = "sun", { duration, distance, dir } = {}) {
    const fromT = this.controls.target.clone(), fromOff = this.camera.position.clone().sub(fromT);
    const toDist = distance ?? this.viewDistance(id);
    let toDir = dir?.clone().normalize();
    if (!toDir) {
      if (id === "sun") toDir = new THREE.Vector3(fromOff.x, 0, fromOff.z).normalize().multiplyScalar(Math.cos(0.42)).setY(Math.sin(0.42));
      else { // look at the planet's lit side, a little from above
        const p = this.focusPoint(id), sunward = p.clone().negate().normalize();
        const side = new THREE.Vector3().crossVectors(sunward, new THREE.Vector3(0, 1, 0)).normalize();
        toDir = sunward.multiplyScalar(0.75).addScaledVector(side, 0.55).add(new THREE.Vector3(0, 0.32, 0)).normalize();
      }
    }
    const fromDist = fromOff.length();
    const zoom = Math.abs(Math.log(toDist / fromDist));
    const turn = fromOff.clone().normalize().angleTo(toDir) / Math.PI;
    const travel = fromT.distanceTo(this.focusPoint(id)) / Math.max(fromDist, toDist);
    const auto = THREE.MathUtils.clamp(2.3 + 0.22 * zoom + 0.9 * turn + 0.5 * Math.min(travel, 2), 2.5, 4.5);
    this.tween = { id, fromT, fromDir: fromOff.clone().normalize(), fromDist, toDir, toDist, t0: null, duration: this.still ? 0.0001 : duration ?? auto };
    this.track = null;
    this.emit("focus", id);
  }

  /** Heliocentric au (ecliptic) of a scene point, for the current scale (pure scales only). */
  sceneToAU(v) {
    const r = v.length();
    if (!r) return { x: 0, y: 0, z: 0 };
    const k = radialInverse(r, this.s > 0.5 ? "real" : "narrative") / r;
    return { x: v.x * k, y: -v.z * k, z: v.y * k };
  }

  /** Free the GPU: the window closed. */
  dispose() {
    this.controls?.dispose();
    this.scene?.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : [m]).forEach((x) => x?.dispose?.()); });
    for (const t of Object.values(this.tex ?? {})) t.dispose();
    this.composer?.dispose?.();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss?.();
    this.listeners.clear();
  }

  /** Where a world point lands on screen, in CSS pixels. */
  project(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.width, y: (-p.y * 0.5 + 0.5) * this.height, behind: p.z > 1 || p.z < -1 };
  }

  /** Body under a screen point (CSS pixels), from the meshes. */
  pick(x, y) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1), this.camera);
    const meshes = [...this.bodies.values()].filter((b) => b.pivot.visible).map((b) => b.mesh);
    const hit = ray.intersectObjects(meshes, false)[0];
    return hit?.object.userData.bodyId ?? null;
  }

  /** Everything the HUD can label, in world space. */
  anchors() {
    const out = [];
    const cam = this.camera.position;
    for (const [id, b] of this.bodies) {
      b.pivot.getWorldPosition(b.world);
      out.push({ id, type: "body", kind: b.def.kind, name: b.def.name, world: b.world.clone(), radius: b.radius * b.pivot.scale.x, parent: b.def.parent, visible: b.pivot.visible });
    }
    for (const [id, s] of this.sites) {
      s.holder.getWorldPosition(s.world);
      let facing = true;
      const a = s.place.anchor;
      const body = a.body && this.bodies.get(a.body);
      if (body && s.level === "planet") {
        const c = body.pivot.position, R = body.radius;
        s.normal.copy(s.world).sub(c).normalize();
        if (a.type === "surface") facing = s.normal.dot(cam.clone().sub(s.world).normalize()) > 0.05;
        else { // behind the body?
          const oc = s.world.clone().sub(c), dir = cam.clone().sub(s.world), len = dir.length();
          dir.normalize();
          const b = oc.dot(dir), disc = b * b - (oc.dot(oc) - R * R), t = -b - Math.sqrt(Math.max(disc, 0));
          facing = !(disc > 0 && t > 0 && t < len);
        }
      }
      out.push({ id, type: "site", place: s.place, level: s.level, world: s.world.clone(), facing, body: a.body });
    }
    for (const g of this.gridAnchors) out.push({ ...g, type: "grid" });
    out.push(...this.instruments.anchors());
    return out;
  }

  /** The body a planet-level view belongs to: a moon's view still shows its planet's family. */
  familyOf(id) { const b = this.bodies.get(id); return b?.def.parent ?? id; }

  /* ------------------------------------------------------------------ what to draw for this view (with fades, not pops) */
  applyContext(range) {
    const focus = this.track ?? this.tween?.id;
    const fb = focus && focus !== "sun" ? this.bodies.get(focus) : null;
    const closeAt = fb ? Math.max(fb.radius * 45, this.viewDistance(focus) * 1.8) : 1;
    const c = (this.closeness = fb ? smooth(closeAt, closeAt * 0.55, range) : 0); // 0 system … 1 planetary
    this.close = c > 0.5;
    const home = fb ? this.familyOf(focus) : null;
    const family = (id, def) => id === home || def.parent === home;
    for (const [id, b] of this.bodies) {
      if (id === "sun") continue;
      const fam = !fb || family(id, b.def);
      const k = fam ? 1 : 1 - c * 0.85; // neighbours shrink away as you close in
      b.pivot.visible = k > 0.16;
      b.pivot.scale.setScalar(k);
      if (b.stalk) { b.stalk.material.opacity = 0.22 * (1 - c); b.stalk.visible = this.layers.orbits && c < 0.99; }
    }
    for (const [id, o] of this.orbits) {
      const def = this.bodies.get(id).def;
      if (o.moon) {
        const k = family(id, def) || !fb ? 1 : 1 - c;
        o.line.material.opacity = 0.22 * k;
        o.line.visible = this.layers.orbits && k > 0.01;
      } else {
        const k = id === home ? 1 - 0.5 * c : 1 - c;
        o.line.material.opacity = k;
        o.line.visible = this.layers.orbits && k > 0.01;
      }
    }
    for (const s of this.sites.values()) {
      const near = s.level === "planet" && s.place.anchor.body && fb && (this.familyOf(s.place.anchor.body) === home);
      if (s.ring) { const k = near ? c : 0; s.ring.material.opacity = s.ring.userData.opacity * k; s.ring.visible = this.layers.orbits && k > 0.01; }
      if (s.path) { const k = 1 - c; s.path.material.opacity = s.path.userData.opacity * k; s.path.visible = this.layers.orbits && k > 0.01; }
    }
    for (const l of [...this.gridRings, ...this.gridSpokes]) l.material.opacity = l.userData.opacity * (1 - c);
    this.grid.visible = this.layers.grid && c < 0.99;
    for (const b of this.belts) { b.points.material.uniforms.opacity.value = b.opacity * (1 - c); b.points.visible = this.layers.belt && c < 0.99; }
  }

  /* ------------------------------------------------------------------ frame */
  /** Zoom limits for what the camera is (or will be) looking at. */
  limitZoom() {
    const focus = this.tween?.id ?? this.track;
    const fb = focus && focus !== "sun" && !focus.startsWith("site:") ? this.bodies.get(focus) : null;
    this.controls.minDistance = fb ? fb.radius * 1.35 : focus?.startsWith("site:") ? 1 : radial(0.3, this.s);
    this.controls.maxDistance = radial(50, this.s) * 5;
  }

  render(dt = 1 / 60) {
    this.time += dt;
    this.limitZoom();
    if (this.scaleTween) {
      const st = this.scaleTween;
      st.t0 ??= this.time;
      const k = st.duration ? Math.min(1, (this.time - st.t0) / st.duration) : 1;
      const focus = this.track ?? "sun";
      const before = this.viewDistance(focus);
      this.s = st.from + (st.to - st.from) * ease(k);
      this.layout();
      const after = this.viewDistance(focus);
      if (!this.tween) { // keep the subject framed: scale the camera's offset with it
        const off = this.camera.position.clone().sub(this.controls.target).multiplyScalar(after / before);
        this.controls.target.copy(this.focusPoint(focus));
        this.camera.position.copy(this.controls.target).add(off);
      }
      if (k >= 1) this.scaleTween = null;
    }
    if (this.tween) {
      const tw = this.tween;
      tw.t0 ??= this.time;
      const k = Math.min(1, (this.time - tw.t0) / tw.duration), e = ease(k);
      const aim = ease(Math.min(1, k * 1.35)); // the aim swings a little ahead of the move
      const target = tw.fromT.clone().lerp(this.focusPoint(tw.id), aim);
      const dist = Math.exp(Math.log(tw.fromDist) + (Math.log(tw.toDist) - Math.log(tw.fromDist)) * e);
      const dir = tw.fromDir.clone().lerp(tw.toDir, e).add(new THREE.Vector3(0, Math.sin(Math.PI * e) * 0.25, 0)).normalize();
      this.controls.target.copy(target);
      this.camera.position.copy(target).addScaledVector(dir, dist);
      if (k >= 1) { this.tween = null; this.track = tw.id; this.controls.update(); this.emit("arrived", tw.id); }
    } else if (this.track) { // follow the body as time runs
      const p = this.focusPoint(this.track), delta = p.clone().sub(this.controls.target);
      if (delta.lengthSq() > 0) { this.controls.target.add(delta); this.camera.position.add(delta); }
    }
    this.controls.enabled = !this.tween;
    if (!this.tween) this.controls.update();
    const range = this.camera.position.distanceTo(this.controls.target);
    this.camera.near = Math.max(range * 0.002, 1e-6);
    this.camera.far = Math.max(range * 400, radial(60, this.s) * 6);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.controls.target);
    this.applyContext(range);

    this.sunUniforms.time.value = this.coronaUniforms.time.value = this.time;
    const sun = this.bodies.get("sun");
    // the corona never shrinks below a glint: in true scale the Sun is a star, not a disc
    const span = Math.max(sun.radius * 5, this.camera.position.length() * 0.035);
    sun.corona.scale.setScalar(span);
    sun.corona.quaternion.copy(this.camera.quaternion);
    this.coronaUniforms.inner.value = sun.radius / span;
    this.stars.position.copy(this.camera.position);
    this.stars.scale.setScalar(this.camera.far * 0.8);
    if (this.ringUniforms) {
      const sat = this.bodies.get("saturn");
      this.ringUniforms.planetPos.value.copy(sat.pivot.position);
      this.ringUniforms.planetR.value = sat.radius * sat.pivot.scale.x;
      this.ringUniforms.ringNormal.value.set(0, 1, 0).transformDirection(sat.frame.matrixWorld);
    }
    this.instruments.frame(this.closeness, this.layers);
    this.composer.render(dt);
    this.range = range;
  }
}
