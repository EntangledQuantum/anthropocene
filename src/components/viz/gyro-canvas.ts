/**
 * Drawing helpers shared by chapter 10's two gyroscope scenes (HangingWheel,
 * SteerTheAxle). Pure drawing: a fixed oblique camera that turns world points
 * (metres, z up) into canvas pixels, and the wheel, arrows and circles drawn
 * through it. No physics lives here; the state comes from
 * src/lib/physics/gyroscope.ts.
 */
import { add3, cross3, normalize3, scale3, type Vec3 } from '../../lib/physics/vectors.ts';

export interface Palette { ink: string; soft: string; faint: string; ghost: string; rule: string; grid: string; surf: string; L: string; tau: string; iris: string }

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ccc';

export function palette(): Palette {
  return {
    ink: css('--color-ink'), soft: css('--color-ink-soft'), faint: css('--color-ink-faint'), ghost: css('--color-ink-ghost'),
    rule: css('--color-rule-bright'), grid: css('--color-rule'), surf: css('--color-surface'),
    L: css('--color-cyan'), tau: css('--color-amber'), iris: css('--color-iris'),
  };
}

export interface View {
  g: CanvasRenderingContext2D;
  W: number; H: number;
  /** World point → [x px, y px, depth] (depth grows away from the viewer). */
  p: (q: Vec3) => [number, number, number];
}

/**
 * Size the canvas to its box and set up an oblique camera: turned `azDeg`
 * about the vertical, looking down `elDeg`. `centre` is the world point drawn
 * at the canvas centre; `scale` is pixels per metre at the 640-px design width.
 */
export function view(el: HTMLCanvasElement, azDeg: number, elDeg: number, centre: Vec3, scale: number): View {
  const dpr = window.devicePixelRatio || 1;
  const W = el.clientWidth, H = el.clientHeight;
  if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); }
  const g = el.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const A = (azDeg * Math.PI) / 180, E = (elDeg * Math.PI) / 180;
  const k = scale * Math.min(1, W / 640);
  const raw = (q: Vec3): [number, number, number] => {
    const h = q[0] * Math.cos(A) + q[1] * Math.sin(A);
    const d = -q[0] * Math.sin(A) + q[1] * Math.cos(A);
    return [h, q[2] * Math.cos(E) + d * Math.sin(E), d * Math.cos(E) - q[2] * Math.sin(E)];
  };
  const c = raw(centre);
  return { g, W, H, p: (q) => { const r = raw(q); return [W / 2 + (r[0] - c[0]) * k, H / 2 - (r[1] - c[1]) * k, r[2]]; } };
}

export function line(v: View, a: Vec3, b: Vec3, color: string, width = 2, dash?: number[]) {
  const [x1, y1] = v.p(a), [x2, y2] = v.p(b);
  v.g.strokeStyle = color; v.g.lineWidth = width; v.g.setLineDash(dash ?? []); v.g.lineCap = 'round';
  v.g.beginPath(); v.g.moveTo(x1, y1); v.g.lineTo(x2, y2); v.g.stroke(); v.g.setLineDash([]);
}

/** An arrow from a to b in the world, with an optional label past its tip. */
export function arrow(v: View, a: Vec3, b: Vec3, color: string, label?: string, width = 3) {
  const [x1, y1] = v.p(a), [x2, y2] = v.p(b);
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L < 2) return;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, h = Math.min(12, L * 0.55);
  const g = v.g;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.setLineDash([]);
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - ux * h, y2 - uy * h); g.stroke();
  g.beginPath(); g.moveTo(x2, y2);
  g.lineTo(x2 - ux * h - uy * h * 0.55, y2 - uy * h + ux * h * 0.55);
  g.lineTo(x2 - ux * h + uy * h * 0.55, y2 - uy * h - ux * h * 0.55); g.closePath(); g.fill();
  if (label) text(v, x2 + ux * 14, y2 + uy * 14 + 5, label, color, ux > 0.35 ? 'left' : ux < -0.35 ? 'right' : 'center');
}

export function text(v: View, x: number, y: number, s: string, color: string, align: CanvasTextAlign = 'left', size = 14) {
  const g = v.g;
  g.font = `600 ${size}px Inter, sans-serif`; g.textAlign = align;
  g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.strokeText(s, x, y);
  g.fillStyle = color; g.fillText(s, x, y);
}

/** Points of a circle of radius R about `c`, in the plane at right angles to `n`. */
export function circle3(c: Vec3, n: Vec3, R: number, steps = 64): Vec3[] {
  const a: Vec3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = normalize3(cross3(n, a)), w = cross3(n, u);
  const out: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI;
    out.push(add3(c, add3(scale3(u, R * Math.cos(t)), scale3(w, R * Math.sin(t)))));
  }
  return out;
}

export function poly(v: View, pts: Vec3[], stroke: string, width = 2, fill?: string, dash?: number[]) {
  const g = v.g;
  g.beginPath();
  pts.forEach((q, i) => { const [x, y] = v.p(q); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.strokeStyle = stroke; g.lineWidth = width; g.setLineDash(dash ?? []); g.stroke(); g.setLineDash([]);
}

/**
 * A bicycle wheel: rim of radius R about `hub`, square to the axle `n`. Below
 * about one turn a second its six spokes are drawn turning with the spoke
 * marker `e`; faster than that, spokes would only strobe, so the wheel is
 * shown as a blur with an arrow on the rim giving the sense of spin.
 */
export function wheel(v: View, c: Palette, hub: Vec3, n: Vec3, e: Vec3, R: number, spin: number) {
  const rim = circle3(hub, n, R);
  const fast = Math.abs(spin) > 2 * Math.PI * 1.1;
  poly(v, rim, c.soft, 3, fast ? 'rgba(160,170,200,0.10)' : 'rgba(20,22,30,0.35)');
  poly(v, circle3(hub, n, R * 0.93), c.grid, 1);
  if (!fast) {
    const b = cross3(n, e);
    for (let k = 0; k < 6; k++) {
      const t = (k / 6) * 2 * Math.PI;
      line(v, hub, add3(hub, add3(scale3(e, R * Math.cos(t)), scale3(b, R * Math.sin(t)))), c.faint, 1.4);
    }
  }
  if (Math.abs(spin) > 0.5) {
    // the sense of spin: velocity of the rim's top point is ω n × r
    const upRaw: Vec3 = [-n[0] * n[2], -n[1] * n[2], 1 - n[2] * n[2]];
    const up = Math.hypot(...upRaw) < 1e-6 ? e : normalize3(upRaw);
    const side = scale3(cross3(n, up), Math.sign(spin));
    const pts: Vec3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = -0.5 + i / 12;
      pts.push(add3(hub, add3(scale3(up, R * 1.1 * Math.cos(t)), scale3(side, R * 1.1 * Math.sin(t)))));
    }
    poly(v, pts.slice(0, -1), c.ink, 2);
    arrow(v, pts[pts.length - 2], pts[pts.length - 1], c.ink, undefined, 2);
  }
  const [hx, hy] = v.p(hub);
  v.g.fillStyle = c.surf; v.g.strokeStyle = c.ink; v.g.lineWidth = 2;
  v.g.beginPath(); v.g.arc(hx, hy, 5, 0, 2 * Math.PI); v.g.fill(); v.g.stroke();
}
