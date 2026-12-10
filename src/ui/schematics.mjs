/**
 * Technical line drawings for site dossiers, one per kind of site, in the DSC terminal style (thin ice lines on the
 * dark panel, a faint grid, a figure caption). Drawn here as SVG: no image files, no licences to track. A GM image
 * set in the site editor replaces the drawing.
 */
export const KINDS = Object.freeze({
  station: "Orbital station", ring: "Spin-gravity ring", cylinder: "O'Neill cylinder", dome: "Surface settlement",
  tower: "Orbital tower", dish: "Array and dish", collector: "Solar collector field", yard: "Shipyard",
  asteroid: "Asteroid outpost", wreck: "Derelict", rail: "Mobile base on rails", bunker: "Underground complex", mine: "Mining settlement"
});

/** The kind of a site: its own, or a guess from how it is anchored. */
export function siteKind(place) {
  if (place?.kind && KINDS[place.kind]) return place.kind;
  const t = place?.anchor?.type;
  return t === "surface" ? "dome" : t === "terminator" ? "rail" : t === "helio" ? "asteroid" : "station";
}

const W = 360, H = 150, CX = 180, CY = 78;
const r2 = (n) => Math.round(n * 100) / 100;
const pts = (list) => list.map(([x, y]) => `${r2(x)},${r2(y)}`).join(" ");
const line = (x1, y1, x2, y2, c = "") => `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}"${c ? ` class="${c}"` : ""}/>`;
const circ = (x, y, r, c = "") => `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}"${c ? ` class="${c}"` : ""}/>`;
const ell = (x, y, rx, ry, c = "") => `<ellipse cx="${r2(x)}" cy="${r2(y)}" rx="${r2(rx)}" ry="${r2(ry)}"${c ? ` class="${c}"` : ""}/>`;
const rect = (x, y, w, h, c = "") => `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}"${c ? ` class="${c}"` : ""}/>`;
const path = (d, c = "") => `<path d="${d}"${c ? ` class="${c}"` : ""}/>`;
const ground = (y = 118) => line(20, y, 340, y, "g") + Array.from({ length: 16 }, (_, i) => line(28 + i * 20, y, 22 + i * 20, y + 6, "f")).join("");

const DRAW = {
  station: () => [
    rect(CX - 24, CY - 10, 48, 20), rect(CX - 60, CY - 6, 36, 12), rect(CX + 24, CY - 6, 36, 12),
    rect(CX - 128, CY - 24, 60, 48, "p"), rect(CX + 68, CY - 24, 60, 48, "p"),
    line(CX - 68, CY, CX - 60, CY), line(CX + 60, CY, CX + 68, CY),
    ...[1, 2, 3].map((i) => line(CX - 128 + i * 15, CY - 24, CX - 128 + i * 15, CY + 24, "f")),
    ...[1, 2, 3].map((i) => line(CX + 68 + i * 15, CY - 24, CX + 68 + i * 15, CY + 24, "f")),
    circ(CX, CY - 26, 9), line(CX, CY - 17, CX, CY - 10), line(CX - 10, CY + 10, CX - 16, CY + 26), line(CX + 10, CY + 10, CX + 16, CY + 26),
    rect(CX - 8, CY + 10, 16, 8, "f")
  ],
  ring: () => [
    ell(CX, CY, 118, 38), ell(CX, CY, 104, 32, "f"), ell(CX, CY, 16, 6),
    ...[0, 60, 120, 180, 240, 300].map((a) => { const t = (a * Math.PI) / 180; return line(CX + 16 * Math.cos(t), CY + 6 * Math.sin(t), CX + 104 * Math.cos(t), CY + 32 * Math.sin(t)); }),
    path(`M ${CX + 70} ${CY - 52} A 120 40 0 0 1 ${CX + 128} ${CY - 18}`, "d"), path(`M ${CX + 122} ${CY - 26} l 6 8 l -10 1`, "d")
  ],
  cylinder: () => [
    ell(CX - 120, CY, 14, 40), path(`M ${CX - 120} ${CY - 40} L ${CX + 120} ${CY - 40} M ${CX - 120} ${CY + 40} L ${CX + 120} ${CY + 40}`),
    path(`M ${CX + 120} ${CY - 40} A 14 40 0 0 1 ${CX + 120} ${CY + 40}`), path(`M ${CX + 120} ${CY - 40} A 14 40 0 0 0 ${CX + 120} ${CY + 40}`, "f"),
    ...[-13, 0, 13].map((d) => line(CX - 118, CY + d, CX + 120, CY + d, d ? "f" : "p")),
    ...[0, 1, 2].map((i) => path(`M ${CX - 106} ${CY - 40 + i * 6} L ${CX - 150} ${CY - 70 + i * 4}`, "f")),
    line(CX - 120, CY, CX - 160, CY), circ(CX - 160, CY, 4)
  ],
  dome: () => [
    ground(), path(`M ${CX - 90} 118 A 90 64 0 0 1 ${CX + 90} 118`), path(`M ${CX - 60} 118 A 60 42 0 0 1 ${CX + 60} 118`, "f"),
    path(`M ${CX - 150} 118 A 34 26 0 0 1 ${CX - 82} 118`), path(`M ${CX + 96} 118 A 28 22 0 0 1 ${CX + 152} 118`),
    ...[-60, -30, 0, 30, 60].map((d) => line(CX + d, 118, CX + d * 0.55, 118 - Math.sqrt(Math.max(0, 1 - (d / 90) ** 2)) * 64, "f")),
    rect(CX - 14, 96, 28, 22), rect(CX - 40, 104, 16, 14, "f"), rect(CX + 24, 100, 14, 18, "f")
  ],
  tower: () => [
    ground(130), path(`M ${CX - 30} 130 L ${CX - 4} 12 L ${CX + 4} 12 L ${CX + 30} 130`),
    ...[30, 54, 78, 102].map((y) => line(CX - 4 - (y - 12) * 0.22, y, CX + 4 + (y - 12) * 0.22, y, "f")),
    line(CX, 12, CX, 2), circ(CX, 2, 2), rect(CX - 14, 46, 28, 6, "p"),
    line(CX + 40, 12, CX + 90, 12, "d"), line(CX + 40, 130, CX + 90, 130, "d"), line(CX + 80, 14, CX + 80, 128, "d")
  ],
  dish: () => [
    ground(), path(`M ${CX - 70} 40 Q ${CX} 110 ${CX + 70} 40`), line(CX - 70, 40, CX + 70, 40, "f"),
    line(CX, 75, CX, 22), line(CX - 40, 52, CX, 22, "f"), line(CX + 40, 52, CX, 22, "f"), circ(CX, 20, 4),
    line(CX - 20, 74, CX - 30, 118), line(CX + 20, 74, CX + 30, 118), rect(CX - 34, 110, 68, 8, "f"),
    path(`M ${CX + 100} 50 a 10 10 0 0 1 14 0 M ${CX + 94} 44 a 18 18 0 0 1 26 0 M ${CX + 88} 38 a 26 26 0 0 1 38 0`, "d")
  ],
  collector: () => [
    ...[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4, 5].map((c) => `<polygon points="${pts([[40 + c * 48 + r * 10, 28 + r * 24], [80 + c * 48 + r * 10, 28 + r * 24], [74 + c * 48 + r * 10, 46 + r * 24], [34 + c * 48 + r * 10, 46 + r * 24]])}" class="${(r + c) % 3 ? "f" : ""}"/>`)),
    line(20, 70, 340, 70, "d"), circ(330, 128, 6, "p")
  ],
  yard: () => [
    rect(40, 30, 280, 96, "f"), ...[0, 1, 2, 3, 4, 5, 6].map((i) => line(40 + i * 46.6, 30, 40 + i * 46.6, 126, "f")),
    path(`M 70 78 L 110 60 L 250 60 L 290 78 L 250 96 L 110 96 Z`), line(110, 60, 110, 96, "f"), line(250, 60, 250, 96, "f"),
    rect(290, 70, 18, 16), line(60, 30, 60, 10), line(60, 10, 160, 10), line(140, 10, 140, 60, "d")
  ],
  asteroid: () => [
    `<polygon points="${pts([[CX - 110, CY + 10], [CX - 80, CY - 34], [CX - 20, CY - 46], [CX + 50, CY - 38], [CX + 104, CY - 6], [CX + 90, CY + 34], [CX + 20, CY + 50], [CX - 60, CY + 42]])}"/>`,
    circ(CX - 40, CY - 4, 12, "f"), circ(CX + 46, CY + 12, 8, "f"), circ(CX + 10, CY - 22, 5, "f"),
    path(`M ${CX - 30} ${CY - 46} A 28 18 0 0 1 ${CX + 26} ${CY - 46}`), line(CX - 2, CY - 64, CX - 2, CY - 82), circ(CX - 2, CY - 84, 3), rect(CX - 14, CY + 18, 26, 12, "p")
  ],
  wreck: () => [
    path(`M 60 92 L 120 70 L 168 70 L 176 82 L 150 96 L 70 104 Z`), path(`M 196 64 L 236 56 L 300 62 L 286 84 L 214 86 Z`),
    ...[90, 110, 130, 150].map((x) => line(x, 74 + (x - 90) * -0.05, x - 6, 100, "f")),
    path(`M 176 82 l 8 -6 l 2 8 l 10 -4`, "d"), path(`M 196 64 l -8 10 l 6 2 l -6 8`, "d"),
    circ(140, 40, 2, "f"), circ(220, 112, 2, "f"), circ(250, 34, 1.5, "f"), circ(110, 124, 1.5, "f")
  ],
  rail: () => [
    line(20, 112, 340, 112), line(20, 122, 340, 122), ...Array.from({ length: 17 }, (_, i) => line(24 + i * 19, 108, 24 + i * 19, 126, "f")),
    rect(90, 70, 180, 38), rect(110, 52, 60, 18), rect(200, 58, 50, 12, "p"), ...[110, 150, 210, 250].map((x) => circ(x, 110, 7)),
    path("M 300 30 L 330 30 L 330 60", "d"), circ(330, 30, 12, "f")
  ],
  bunker: () => [
    ground(56), rect(CX - 14, 40, 28, 16), line(CX, 56, CX, 76, "d"),
    rect(CX - 120, 76, 240, 30), rect(CX - 90, 106, 70, 22, "f"), rect(CX + 20, 106, 70, 22, "f"),
    ...[-80, -40, 0, 40, 80].map((d) => line(CX + d, 76, CX + d, 106, "f")), path(`M 40 66 l 20 6 M 300 64 l 22 8`, "f")
  ],
  mine: () => [
    ground(96), path(`M 60 96 L 110 130 L 250 130 L 300 96`, "f"), path(`M 90 96 L 130 120 L 230 120 L 270 96`),
    line(CX, 96, CX, 30), line(CX - 30, 30, CX + 30, 30), line(CX - 30, 30, CX, 60, "f"), line(CX + 30, 30, CX, 60, "f"),
    circ(CX, 30, 5), rect(60, 72, 40, 24), rect(260, 66, 50, 30, "f"), path(`M 100 80 L 160 66`, "d")
  ]
};

/** The SVG for a kind, with a figure caption; `seed` (the site id) only varies the figure number. */
export function schematic(kind, seed = "") {
  const k = DRAW[kind] ? kind : "station";
  const n = 1 + ([...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 89);
  const grid = Array.from({ length: 9 }, (_, i) => line(i * 45, 0, i * 45, H, "grid")).join("") + Array.from({ length: 4 }, (_, i) => line(0, i * 45 + 8, W, i * 45 + 8, "grid")).join("");
  return `<svg class="dsm-schem" viewBox="0 0 ${W} ${H}" role="img" aria-label="${KINDS[k]}">${grid}<g class="art">${DRAW[k]().join("")}</g>`
    + `<text x="10" y="${H - 6}" class="cap">FIG. ${String(n).padStart(2, "0")} · ${KINDS[k].toUpperCase()}</text></svg>`;
}
