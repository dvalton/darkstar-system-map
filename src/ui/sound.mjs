/**
 * Two short terminal tones for the session opening, synthesised with Web Audio (no sound files, nothing downloaded).
 * "open": a low, slow two-note swell; "land": a soft double blip when the view settles on the party.
 * `volume` 0..1 (the host passes Foundry's interface volume). Fails silently where audio isn't allowed.
 */
let ctx = null;

function audio() {
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AC) return null;
  try { ctx ??= new AC(); if (ctx.state === "suspended") ctx.resume().catch(() => {}); return ctx; } catch { return null; }
}

function note(ac, out, { freq, start, attack, hold, release, type = "sine", gain = 1 }) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + attack);
  g.gain.setValueAtTime(gain, start + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, start + attack + hold + release);
  o.connect(g).connect(out);
  o.start(start);
  o.stop(start + attack + hold + release + 0.05);
}

/** Play a tone; returns its length in seconds (0 when nothing played). */
export function tone(kind, volume = 0.5) {
  const v = Math.max(0, Math.min(1, Number(volume) || 0));
  if (v <= 0) return 0;
  const ac = audio();
  if (!ac) return 0;
  const out = ac.createGain();
  out.gain.value = 0.22 * v;
  out.connect(ac.destination);
  const t = ac.currentTime + 0.02;
  if (kind === "open") {
    note(ac, out, { freq: 110, start: t, attack: 0.9, hold: 0.6, release: 1.6, gain: 0.8 });
    note(ac, out, { freq: 164.81, start: t + 0.35, attack: 0.9, hold: 0.5, release: 1.6, gain: 0.55 });
    note(ac, out, { freq: 329.63, start: t + 0.7, attack: 0.6, hold: 0.2, release: 1.4, type: "triangle", gain: 0.18 });
    return 3.4;
  }
  note(ac, out, { freq: 880, start: t, attack: 0.01, hold: 0.06, release: 0.25, type: "triangle", gain: 0.5 });
  note(ac, out, { freq: 1318.5, start: t + 0.14, attack: 0.01, hold: 0.06, release: 0.4, type: "triangle", gain: 0.4 });
  return 0.7;
}
