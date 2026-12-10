/**
 * Instruments drawn in the scene: the light ruler, the planned burn and the traffic routes.
 * Owned by SystemMap; positions follow the scale blend because they are laid out from au, like everything else.
 */
import * as THREE from "three";
import { toScene } from "./scale.mjs";
import { shipPosition } from "../ephemeris/navigation.mjs";
import { lightSeconds, distance } from "../ephemeris/ephemeris.mjs";
import * as S from "./shaders.mjs";
import { threatAt } from "../data/threat.mjs";

const ICE = new THREE.Color(0x9fd6ff), AMBER = new THREE.Color(0xffc98a), LANE = new THREE.Color(0x7fb8e0), THREAT = new THREE.Color(0xff5a6e);
/** The threat's approach line is drawn from this far out (au) to the Sun; beyond it the stranglet is off the map. */
export const THREAT_EDGE_AU = 62;
const v = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function glowPoints(n, color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("size", new THREE.BufferAttribute(new Float32Array(n).fill(8), 1));
  g.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: S.GLOW_VERT, fragmentShader: S.GLOW_FRAG,
    uniforms: { color: { value: color.clone() }, pixelRatio: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false;
  return p;
}

function line(n, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const l = new THREE.Line(g, material);
  l.frustumCulled = false;
  return l;
}

export class Instruments {
  constructor(map) {
    this.map = map;
    this.group = new THREE.Group();
    map.scene.add(this.group);
    // ruler
    this.rulerLine = line(2, new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity: 0.75, depthWrite: false }));
    this.rulerPulse = glowPoints(1, ICE);
    this.rulerPulse.geometry.attributes.size.array[0] = 14;
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({ vertexShader: S.WORLD_VERT, fragmentShader: S.SHELL_FRAG,
      uniforms: { color: { value: ICE.clone() }, opacity: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.group.add(this.rulerLine, this.rulerPulse, this.shell);
    // planned burn
    this.path = line(129, new THREE.LineDashedMaterial({ color: AMBER, transparent: true, opacity: 0.85, dashSize: 1, gapSize: 0.6, depthWrite: false }));
    this.ticks = glowPoints(64, AMBER);
    this.flip = glowPoints(1, AMBER);
    this.flip.geometry.attributes.size.array[0] = 11;
    this.ship = glowPoints(1, new THREE.Color(1, 0.9, 0.75));
    this.ship.geometry.attributes.size.array[0] = 13;
    this.group.add(this.path, this.ticks, this.flip, this.ship);
    // traffic routes
    this.lanes = [];
    this.lanePulses = glowPoints(60, LANE);
    this.group.add(this.lanePulses);
    // the stranglet's approach (Solar Line, published forecast only)
    this.threatLine = line(65, new THREE.LineDashedMaterial({ color: THREAT, transparent: true, opacity: 0.55, dashSize: 1, gapSize: 0.8, depthWrite: false }));
    this.threatFlow = glowPoints(10, THREAT);
    this.threatDot = glowPoints(1, new THREE.Color(1, 0.86, 0.92));
    this.threatDot.geometry.attributes.size.array[0] = 16;
    this.group.add(this.threatLine, this.threatFlow, this.threatDot);
    this.threat = null;
    this.threatNow = null;
    this.threatLine.visible = this.threatFlow.visible = this.threatDot.visible = false;
    this.ruler = null;
    this.plan = null;
    this.hideRuler();
    this.hidePlan();
  }

  /* ------------------------------------------------------------------ light ruler */
  setRuler(a, b) { this.ruler = { a, b, t0: this.map.time }; this.layout(); }
  replayRuler() { if (this.ruler) this.ruler.t0 = this.map.time; }
  hideRuler() { this.ruler = null; this.rulerLine.visible = this.rulerPulse.visible = this.shell.visible = false; }

  /* ------------------------------------------------------------------ planned burn */
  setPlan(plan) { this.plan = plan; this.layout(); }
  hidePlan() { this.plan = null; this.path.visible = this.ticks.visible = this.flip.visible = this.ship.visible = false; }

  /* ------------------------------------------------------------------ threat */
  setThreat(threat) { this.threat = threat; this.layout(); }

  /** Where the threat's label sits: on the stranglet when it is on the map, otherwise at the edge of the approach. */
  threatAnchor() {
    const now = this.threatNow;
    if (!this.threat || !now) return null;
    const f = now.from, at = (r) => v(toScene({ x: f.x * r, y: f.y * r, z: f.z * r }, this.map.s));
    if (now.position && now.distanceAU < THREAT_EDGE_AU) return { id: "threat", type: "threat", world: at(now.distanceAU), onMap: true };
    // off the map: the label rides the approach line, outermost point first; the HUD keeps the first one on screen
    const path = [];
    for (let k = 0; k <= 24; k++) path.push(at(THREAT_EDGE_AU * Math.pow(0.4 / THREAT_EDGE_AU, k / 24)));
    return { id: "threat", type: "threat", world: path[0], path, onMap: false };
  }

  /** Scene anchors the HUD labels: flip point, arrival ghost, ship, threat. */
  anchors() {
    const out = [];
    const ta = this.threatAnchor();
    if (ta) out.push(ta);
    if (this.plan) {
      const p = this.plan, s = this.map.s, at = (q) => v(toScene(q, s));
      const mid = { x: (p.depart.x + p.arrive.x) / 2, y: (p.depart.y + p.arrive.y) / 2, z: (p.depart.z + p.arrive.z) / 2 };
      out.push({ id: "plan-flip", type: "tool", kind: "flip", world: at(mid) });
      out.push({ id: "plan-arrive", type: "tool", kind: "arrive", world: at(p.arrive) });
      if (this.ship.visible) out.push({ id: "plan-ship", type: "tool", kind: "ship", world: this.shipWorld.clone() });
    }
    return out;
  }

  /* ------------------------------------------------------------------ traffic routes */
  setRoutes(routes, resolve) {
    for (const l of this.lanes) l.line.removeFromParent();
    this.lanes = routes.map((r) => {
      const l = line(49, new THREE.LineBasicMaterial({ color: LANE, transparent: true, opacity: [0, 0.14, 0.22, 0.32][r.traffic], depthWrite: false }));
      this.group.add(l);
      return { route: r, line: l, base: l.material.opacity, pts: [], resolve };
    });
    this.layout();
  }

  /** Lay everything out for the current date and scale. */
  layout() {
    const map = this.map, s = map.s;
    if (this.ruler) {
      const a = map.endpointWorld(this.ruler.a), b = map.endpointWorld(this.ruler.b), pos = this.rulerLine.geometry.attributes.position;
      pos.setXYZ(0, a.x, a.y, a.z); pos.setXYZ(1, b.x, b.y, b.z); pos.needsUpdate = true;
      this.rulerA = a; this.rulerB = b;
      this.rulerLine.visible = this.rulerPulse.visible = true;
    }
    if (this.plan) {
      const p = this.plan, pos = this.path.geometry.attributes.position;
      for (let k = 0; k <= 128; k++) { // sampled in au, so the narrative scale bends it the way it bends space
        const f = k / 128, q = toScene({ x: p.depart.x + (p.arrive.x - p.depart.x) * f, y: p.depart.y + (p.arrive.y - p.depart.y) * f, z: p.depart.z + (p.arrive.z - p.depart.z) * f }, s);
        pos.setXYZ(k, q[0], q[1], q[2]);
      }
      pos.needsUpdate = true;
      this.path.computeLineDistances();
      const len = this.path.geometry.attributes.lineDistance.array[128] || 1;
      this.path.material.dashSize = len / 90; this.path.material.gapSize = len / 160;
      const tp = this.ticks.geometry.attributes.position, n = Math.min(p.ticks.length, 64);
      for (let i = 0; i < 64; i++) {
        const t = p.ticks[i];
        if (t) { const q = toScene(t.at, s); tp.setXYZ(i, q[0], q[1], q[2]); }
        this.ticks.geometry.attributes.size.array[i] = i < n ? 5 : 0;
      }
      tp.needsUpdate = true; this.ticks.geometry.attributes.size.needsUpdate = true;
      const mid = toScene({ x: (p.depart.x + p.arrive.x) / 2, y: (p.depart.y + p.arrive.y) / 2, z: (p.depart.z + p.arrive.z) / 2 }, s);
      this.flip.geometry.attributes.position.setXYZ(0, ...mid); this.flip.geometry.attributes.position.needsUpdate = true;
      this.path.visible = this.ticks.visible = this.flip.visible = true;
      this.updateShip();
    }
    if (this.threat) {
      const f = threatAt(this.threat, map.jd).from, pos = this.threatLine.geometry.attributes.position;
      for (let k = 0; k <= 64; k++) { // log-spaced so the narrative scale keeps detail near the Sun
        const r = 0.06 * Math.pow(THREAT_EDGE_AU / 0.06, k / 64), q = toScene({ x: f.x * r, y: f.y * r, z: f.z * r }, s);
        pos.setXYZ(64 - k, q[0], q[1], q[2]);
      }
      pos.needsUpdate = true;
      this.threatLine.computeLineDistances();
      const len = this.threatLine.geometry.attributes.lineDistance.array[64] || 1;
      this.threatLine.material.dashSize = len / 70; this.threatLine.material.gapSize = len / 110;
    }
    for (const lane of this.lanes) {
      const a = lane.resolve(lane.route.from), b = lane.resolve(lane.route.to);
      lane.ok = !!(a && b);
      if (!lane.ok) { lane.line.visible = false; continue; }
      const A = map.endpointWorld(a, { body: true }), B = map.endpointWorld(b, { body: true });
      const lift = A.distanceTo(B) * 0.08, pos = lane.line.geometry.attributes.position;
      lane.pts = [];
      for (let k = 0; k <= 48; k++) {
        const f = k / 48, q = A.clone().lerp(B, f);
        q.y += Math.sin(Math.PI * f) * lift;
        pos.setXYZ(k, q.x, q.y, q.z); lane.pts.push(q);
      }
      pos.needsUpdate = true;
    }
  }

  updateShip() {
    const p = this.plan, jd = this.map.jd;
    const inFlight = p && jd > p.departJd && jd < p.arrivalJd;
    this.ship.visible = !!inFlight;
    if (!inFlight) return;
    const q = toScene(shipPosition(p, jd), this.map.s);
    this.shipWorld = v(q);
    this.ship.geometry.attributes.position.setXYZ(0, ...q);
    this.ship.geometry.attributes.position.needsUpdate = true;
  }

  /** Per frame: pulses travel; everything fades out when the view closes in on a planet. */
  frame(closeness, layers) {
    const map = this.map, t = map.time;
    for (const pts of [this.rulerPulse, this.ticks, this.flip, this.ship, this.lanePulses, this.threatFlow, this.threatDot]) pts.material.uniforms.pixelRatio.value = map.renderer.getPixelRatio();
    this.frameThreat(t, closeness, layers);
    if (this.ruler && this.rulerA) {
      // the pulse crosses in 2.5–6 s whatever the distance; true time is in the panel
      const secs = lightSeconds(distance(map.endpointAU(this.ruler.a), map.endpointAU(this.ruler.b)));
      const crossing = Math.min(6, 2.5 + Math.log10(1 + secs / 60) * 1.6), cycle = crossing + 1.2;
      const k = Math.min(1, ((t - this.ruler.t0) % cycle) / crossing);
      const p = this.rulerA.clone().lerp(this.rulerB, k);
      this.rulerPulse.geometry.attributes.position.setXYZ(0, p.x, p.y, p.z);
      this.rulerPulse.geometry.attributes.position.needsUpdate = true;
      this.rulerPulse.geometry.attributes.alpha.array[0] = k >= 1 ? 0 : 1;
      this.rulerPulse.geometry.attributes.alpha.needsUpdate = true;
      // a true light front only makes sense where distances are true
      this.shell.visible = map.s > 0.98 && k < 1;
      if (this.shell.visible) {
        this.shell.position.copy(this.rulerA);
        this.shell.scale.setScalar(Math.max(1e-4, this.rulerA.distanceTo(this.rulerB) * k));
        this.shell.material.uniforms.opacity.value = 1 - k * 0.6;
      }
    }
    // traffic: pulses run along the lanes, more of them on busier lanes
    const lp = this.lanePulses.geometry, pos = lp.attributes.position, alpha = lp.attributes.alpha;
    const fade = 1 - closeness;
    let i = 0;
    for (const lane of this.lanes) {
      lane.line.visible = layers.routes && lane.ok && fade > 0.01;
      lane.line.material.opacity = lane.base * fade;
      if (!lane.line.visible) continue;
      for (let j = 0; j < lane.route.traffic && i < 60; j++, i++) {
        const f = ((t / (9 + j) + j / lane.route.traffic + lane.route.traffic * 0.37) % 1);
        const k = f * 48, k0 = Math.floor(k), q = lane.pts[k0].clone().lerp(lane.pts[Math.min(48, k0 + 1)], k - k0);
        pos.setXYZ(i, q.x, q.y, q.z);
        alpha.array[i] = 0.8 * fade * Math.sin(Math.PI * f);
        lp.attributes.size.array[i] = 7 + 1.5 * lane.route.traffic;
      }
    }
    for (; i < 60; i++) alpha.array[i] = 0;
    pos.needsUpdate = alpha.needsUpdate = lp.attributes.size.needsUpdate = true;
    this.lanePulses.visible = layers.routes;
  }

  /** The approach: a dashed line in from the edge, red pulses flowing to the Sun, and the stranglet once it is close. */
  frameThreat(t, closeness, layers) {
    const map = this.map, now = (this.threatNow = this.threat ? threatAt(this.threat, map.jd) : null);
    const fade = 1 - closeness, on = !!now && layers.threats !== false && fade > 0.01;
    this.threatLine.visible = this.threatFlow.visible = on;
    this.threatDot.visible = on && !!now?.position && now.distanceAU < THREAT_EDGE_AU;
    if (!on) return;
    const s = map.s, f = now.from, at = (r) => toScene({ x: f.x * r, y: f.y * r, z: f.z * r }, s);
    // with the stranglet on the map, only the stretch ahead of it is still to come
    const outer = this.threatDot.visible ? now.distanceAU : THREAT_EDGE_AU;
    this.threatLine.material.opacity = 0.5 * fade;
    const g = this.threatFlow.geometry, pos = g.attributes.position, alpha = g.attributes.alpha;
    for (let i = 0; i < 10; i++) {
      const k = ((t / 14 + i / 10) % 1), r = 0.06 * Math.pow(outer / 0.06, 1 - k), q = at(r);
      pos.setXYZ(i, q[0], q[1], q[2]);
      alpha.array[i] = 0.9 * fade * Math.sin(Math.PI * k);
      g.attributes.size.array[i] = 7;
    }
    pos.needsUpdate = alpha.needsUpdate = g.attributes.size.needsUpdate = true;
    if (this.threatDot.visible) {
      const q = at(now.distanceAU), d = this.threatDot.geometry;
      d.attributes.position.setXYZ(0, q[0], q[1], q[2]); d.attributes.position.needsUpdate = true;
      d.attributes.alpha.array[0] = fade * (0.85 + 0.15 * Math.sin(t * 6)); d.attributes.alpha.needsUpdate = true;
    }
  }
}
