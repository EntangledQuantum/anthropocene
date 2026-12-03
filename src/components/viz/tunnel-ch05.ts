/**
 * Shared drawing and motion for the two wind-tunnel scenes of chapter 5,
 * lesson 3 (`FloatTheFlyer`, `BeltTheFlyer`). Not a widget.
 *
 * Left: a vertical tunnel, the air rising through it, each flyer lying
 * belly-down at her height with her weight (amber, down) and the air's drag
 * (amber, up) on one force scale. Right: the live record of the same state,
 * drag against air speed for each flyer, her weight as a level line, and a dot
 * where the fan is now. Where a curve meets its line is that flyer's
 * terminal speed.
 */
import { G_EARTH } from '../../lib/physics/dynamics.ts';
import { dragForce, tunnelAccel } from '../../lib/physics/drag-ch05.ts';

export interface Flyer { label: string; mass: number; cdA: number; /** kg of lead on the belt, drawn at the waist (already counted in mass) */ belt?: number }
export interface FlyerState { y: number; v: number }

export const TUNNEL_H = 6; // metres of glass
const FLOOR = 0.25, CEIL = TUNNEL_H - 0.25;
export const AIR_MAX = 80;
const F_MAX = 1400; // newtons on the plot
const NPX = 0.075; // px of arrow per newton

export const freshState = (): FlyerState => ({ y: TUNNEL_H / 2, v: 0 });

/** Advance one flyer by dt in rising air. The mesh floor and the ceiling net stop her. */
export function advance(s: FlyerState, f: Flyer, air: number, dt: number): void {
  const n = Math.max(1, Math.round(dt / 0.002));
  for (let k = 0; k < n; k++) {
    const h = dt / n;
    s.v += tunnelAccel(f.mass, f.cdA, air, s.v) * h;
    s.y += s.v * h;
    if (s.y < FLOOR) { s.y = FLOOR; s.v = Math.max(0, s.v); }
    if (s.y > CEIL) { s.y = CEIL; s.v = Math.min(0, s.v); }
  }
}

export function cssColors(): Record<string, string> {
  const v = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#ccc';
  return {
    ink: v('--color-ink'), soft: v('--color-ink-soft'), faint: v('--color-ink-faint'), rule: v('--color-rule-bright'),
    grid: v('--color-rule'), f: v('--color-amber'), vel: v('--color-cyan'), surf: v('--color-surface'),
  };
}

export function drawTunnel(el: HTMLCanvasElement, c: Record<string, string>, air: number, flyers: Flyer[], states: FlyerState[], scroll: number) {
  const dpr = window.devicePixelRatio || 1;
  const Wd = el.clientWidth, Ht = el.clientHeight;
  if (el.width !== Math.round(Wd * dpr)) { el.width = Math.round(Wd * dpr); el.height = Math.round(Ht * dpr); }
  const g = el.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, Wd, Ht);

  // ── the tunnel
  const tw = Math.min(260, Wd * 0.42), tl = 20, tr = tl + tw, top = 26, bot = Ht - 26;
  const Y = (y: number) => bot - (y / TUNNEL_H) * (bot - top);
  const ppm = (bot - top) / TUNNEL_H;
  g.strokeStyle = c.rule; g.lineWidth = 2;
  g.beginPath(); g.moveTo(tl, top - 14); g.lineTo(tl, bot + 10); g.moveTo(tr, top - 14); g.lineTo(tr, bot + 10); g.stroke();
  g.strokeStyle = c.faint; g.lineWidth = 1; g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(tl, Y(0)); g.lineTo(tr, Y(0)); g.moveTo(tl, Y(TUNNEL_H)); g.lineTo(tr, Y(TUNNEL_H)); g.stroke(); g.setLineDash([]);
  // rising air: streaks move up at a speed proportional to the fan's
  g.strokeStyle = c.vel; g.globalAlpha = 0.35; g.lineWidth = 1.5;
  const gap = 46, len = 6 + air * 0.35;
  for (let i = 0; i < 6; i++) {
    const x = tl + ((i + 0.5) / 6) * tw;
    const off = ((scroll * 3.2 + i * 17) % gap + gap) % gap;
    for (let yy = bot + gap - off; yy > top - gap; yy -= gap) {
      if (air < 0.5) break;
      g.beginPath(); g.moveTo(x, Math.min(bot, yy)); g.lineTo(x, Math.max(top - 14, yy - len)); g.stroke();
    }
  }
  g.globalAlpha = 1;
  g.font = '12px Inter, sans-serif'; g.fillStyle = c.faint; g.textAlign = 'right';
  g.fillText('ceiling net', tr - 4, Y(TUNNEL_H) - 4); g.fillText('mesh floor', tr - 4, Y(0) + 15);

  // ── the flyers, each in her own lane
  flyers.forEach((f, i) => {
    const s = states[i];
    const cx = tl + ((i + 0.5) / flyers.length) * tw, cy = Y(s.y);
    const bw = Math.min(0.9 * ppm, (tw / flyers.length) * 0.36);
    const W = f.mass * G_EARTH, D = dragForce(Math.max(0, air - s.v), f.cdA);
    arrowV(g, c, cx - 7, cy + 6, Math.min(Ht - 4, cy + 6 + W * NPX), `${W.toFixed(0)} N`, 'left');
    arrowV(g, c, cx + 7, cy - 6, Math.max(14, cy - 6 - D * NPX), `${D.toFixed(0)} N`, 'right');
    // belly-down body: torso, head, spread limbs
    g.strokeStyle = c.ink; g.fillStyle = c.surf; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx - bw * 0.55, cy - 7); g.lineTo(cx - bw, cy - 16); g.moveTo(cx - bw * 0.55, cy + 2); g.lineTo(cx - bw, cy + 10);
    g.moveTo(cx + bw * 0.5, cy - 4); g.lineTo(cx + bw, cy - 14); g.moveTo(cx + bw * 0.5, cy + 2); g.lineTo(cx + bw, cy + 12); g.stroke();
    g.beginPath(); g.ellipse(cx, cy - 2, bw * 0.6, 7, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(cx + bw * 0.6 + 6, cy - 4, 5.5, 0, Math.PI * 2); g.fill(); g.stroke();
    if (f.belt && f.belt > 0) { const bwid = 6 + f.belt * 0.7; g.fillStyle = c.soft; g.fillRect(cx - bwid / 2 - 14, cy + 3, bwid, 7); }
    g.fillStyle = c.soft; g.font = '13px Inter, sans-serif'; g.textAlign = 'right';
    g.fillText(f.label, cx - 12, cy - 24);
  });

  // ── the record: drag against air speed, weight as a level line
  const pl = tr + 70, pr = Wd - 14, pt = top, pb = bot;
  if (pr - pl < 120) return;
  const X = (u: number) => pl + (u / AIR_MAX) * (pr - pl), FY = (F: number) => pb - (F / F_MAX) * (pb - pt);
  g.font = '12px ui-monospace, monospace'; g.fillStyle = c.faint; g.lineWidth = 1;
  for (let F = 0; F <= F_MAX; F += 200) {
    g.strokeStyle = c.grid; g.beginPath(); g.moveTo(pl, FY(F)); g.lineTo(pr, FY(F)); g.stroke();
    g.textAlign = 'right'; g.fillText(String(F), pl - 6, FY(F) + 4);
  }
  for (let u = 0; u <= AIR_MAX; u += 20) { g.textAlign = 'center'; g.fillText(String(u), X(u), pb + 16); }
  g.font = '13px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('force (N)', pl + 4, pt - 8);
  g.textAlign = 'right'; g.fillText('air speed (m/s)', pr, pb - 6);
  flyers.forEach((f, i) => {
    const dash = i === 0 ? [] : [6, 4];
    g.setLineDash(dash); g.strokeStyle = c.f; g.lineWidth = 2;
    g.save(); g.beginPath(); g.rect(pl, pt - 2, pr - pl, pb - pt + 4); g.clip();
    g.beginPath();
    for (let u = 0; u <= AIR_MAX; u += 1) { const p = [X(u), FY(dragForce(u, f.cdA))]; u ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
    g.stroke(); g.restore();
    g.globalAlpha = 0.6; g.lineWidth = 1.5;
    const W = f.mass * G_EARTH;
    g.beginPath(); g.moveTo(pl, FY(W)); g.lineTo(pr, FY(W)); g.stroke(); g.globalAlpha = 1; g.setLineDash([]);
    g.fillStyle = c.f; g.textAlign = i === 0 ? 'left' : 'right'; g.font = '12px Inter, sans-serif';
    g.fillText(`${f.label}'s weight`, i === 0 ? pl + 6 : pr - 6, FY(W) - 5);
    const Dn = dragForce(air, f.cdA);
    if (Dn <= F_MAX) { g.fillStyle = c.f; g.beginPath(); g.arc(X(air), FY(Dn), 5, 0, Math.PI * 2); g.fill(); }
  });
  g.strokeStyle = c.vel; g.lineWidth = 1.5; g.setLineDash([3, 3]);
  g.beginPath(); g.moveTo(X(air), pt); g.lineTo(X(air), pb); g.stroke(); g.setLineDash([]);
}

function arrowV(g: CanvasRenderingContext2D, c: Record<string, string>, x: number, y1: number, y2: number, label: string, side: 'left' | 'right') {
  if (Math.abs(y2 - y1) < 4) return;
  const d = Math.sign(y2 - y1), h = 10;
  g.strokeStyle = c.f; g.fillStyle = c.f; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y2 - d * h); g.stroke();
  g.beginPath(); g.moveTo(x, y2); g.lineTo(x - 6, y2 - d * h); g.lineTo(x + 6, y2 - d * h); g.closePath(); g.fill();
  g.font = '600 12px Inter, sans-serif'; g.textAlign = side === 'left' ? 'right' : 'left';
  g.lineWidth = 4; g.strokeStyle = c.surf;
  const tx = x + (side === 'left' ? -8 : 8), ty = y2 - d * 2;
  g.strokeText(label, tx, ty); g.fillText(label, tx, ty);
}
