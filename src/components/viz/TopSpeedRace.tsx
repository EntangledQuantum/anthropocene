import { useEffect, useMemo, useRef, useState } from 'react';
import { CAR_P, RACE, carRun, carSteadySpeed, speedAt, type CarState } from '../../lib/physics/power-ch06.ts';
import { C, SceneCard } from './scene.tsx';

/**
 * Two identical cars join a level motorway at 20 m/s and floor it. The only
 * difference is the engine: 60 kW in the top lane, 120 kW in the bottom one.
 *
 * Each car carries its two forces: the engine's push forward, which is P / v
 * and visibly shrinks as the car speeds up, and the air's drag backward, which
 * grows as v². Each car stops gaining where the two arrows match. The trace
 * underneath is the same run as speed against time; when it ends, each car's
 * top speed is marked. Twice the engine buys about a quarter more speed.
 *
 * Ungraded: the payoff of the opening bet. Runs are `carRun` (RK4), played at
 * PLAY times real time.
 */
export interface TopSpeedRaceProps {
  prompt?: string;
}

const PLAY = 6;
const N_PER_PX = 1 / 32;   // px of arrow per newton
const VMAX = 70;

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ccc';
}

export default function TopSpeedRace({ prompt }: TopSpeedRaceProps) {
  const powers = RACE.powers;
  const runs = useMemo(() => powers.map((p) => carRun({ power: p }, CAR_P.joinSpeed, RACE.seconds)), [powers]);
  const tops = useMemo(() => powers.map((p) => carSteadySpeed({ power: p })), [powers]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const simT = useRef(0);
  const scroll = useRef([0, 0]);
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');

  useEffect(() => {
    const colors = {
      ink: cssVar('--color-ink'), soft: cssVar('--color-ink-soft'), faint: cssVar('--color-ink-faint'),
      rule: cssVar('--color-rule-bright'), grid: cssVar('--color-rule'), v: cssVar('--color-cyan'),
      f: cssVar('--color-amber'), surf: cssVar('--color-surface'),
    };
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (phase === 'running') {
        const tPrev = simT.current;
        simT.current = Math.min(RACE.seconds, simT.current + dt * PLAY);
        runs.forEach((r, i) => { scroll.current[i] += 0.5 * (speedAt(r, tPrev) + speedAt(r, simT.current)) * (simT.current - tPrev); });
        if (simT.current >= RACE.seconds) setPhase('done');
      }
      if (canvas.current) draw(canvas.current, colors);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, runs]);

  const draw = (el: HTMLCanvasElement, c: Record<string, string>) => {
    const dpr = window.devicePixelRatio || 1;
    const Wd = el.clientWidth, Ht = el.clientHeight;
    if (el.width !== Math.round(Wd * dpr)) { el.width = Math.round(Wd * dpr); el.height = Math.round(Ht * dpr); }
    const g = el.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, Wd, Ht);
    const t = simT.current;

    // ── two lanes, each a treadmill: the road slides past a car held in place
    runs.forEach((r, i) => {
      const roadY = 78 + i * 86, cx = Wd * 0.4;
      const st = stateAt(r, t);
      g.strokeStyle = c.rule; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, roadY); g.lineTo(Wd, roadY); g.stroke();
      g.strokeStyle = c.grid; g.lineWidth = 3;
      const off = (scroll.current[i] * 6) % 60;
      for (let x = -off; x < Wd; x += 60) { g.beginPath(); g.moveTo(x, roadY + 9); g.lineTo(x + 26, roadY + 9); g.stroke(); }
      car(g, cx, roadY, c);
      arrow(g, cx + 34, roadY - 14, cx + 34 + st.drive * N_PER_PX, c.f, `engine ${fmtN(st.drive)}`);
      arrow(g, cx - 34, roadY - 14, cx - 34 - st.air * N_PER_PX, c.f, `air ${fmtN(st.air)}`);
      g.textAlign = 'left'; g.font = '600 14px Inter, sans-serif'; g.fillStyle = c.ink;
      g.fillText(`${powers[i] / 1000} kW`, 8, roadY - 40);
      g.font = '15px ui-monospace, monospace'; g.fillStyle = c.v;
      g.fillText(`${st.v.toFixed(1)} m/s`, 8, roadY - 20);
    });

    // ── the trace: both runs as speed against time
    const top = 222, bot = Ht - 28, left = 46, right = Wd - 14;
    const tx = (s: number) => left + (s / RACE.seconds) * (right - left);
    const ty = (v: number) => bot - (v / VMAX) * (bot - top);
    g.font = '12px ui-monospace, monospace'; g.fillStyle = c.faint; g.textAlign = 'right'; g.lineWidth = 1;
    for (const v of [0, 20, 40, 60]) {
      g.strokeStyle = c.grid; g.beginPath(); g.moveTo(left, ty(v)); g.lineTo(right, ty(v)); g.stroke();
      g.fillText(String(v), left - 6, ty(v) + 4);
    }
    g.textAlign = 'center';
    for (let s = 0; s <= RACE.seconds; s += 10) g.fillText(String(s), tx(s), bot + 16);
    g.font = '13px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('speed (m/s)', left + 4, top - 6);
    g.textAlign = 'right'; g.fillText('time (s)', right, bot - 6);
    runs.forEach((r, i) => {
      g.strokeStyle = c.v; g.lineWidth = 2.5; g.setLineDash(i === 0 ? [] : [7, 5]);
      g.beginPath();
      for (const s of r) { if (s.t > t) break; const X = tx(s.t), Y = ty(s.v); if (s.t === 0) g.moveTo(X, Y); else g.lineTo(X, Y); }
      g.stroke(); g.setLineDash([]);
      if (t >= RACE.seconds) {
        g.strokeStyle = c.soft; g.lineWidth = 1; g.setLineDash([3, 4]);
        g.beginPath(); g.moveTo(left, ty(tops[i])); g.lineTo(right, ty(tops[i])); g.stroke(); g.setLineDash([]);
        g.fillStyle = c.ink; g.textAlign = 'right'; g.font = '13px Inter, sans-serif';
        g.fillText(`${powers[i] / 1000} kW: top speed ${tops[i].toFixed(1)} m/s`, right - 4, ty(tops[i]) - 6);
      }
    });
  };

  const go = () => { simT.current = 0; scroll.current = [0, 0]; setPhase('running'); };

  return (
    <SceneCard prompt={prompt}
      footer={<div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="anth-btn" style={{ padding: '10px 20px', fontSize: 15 }} onClick={go} disabled={phase === 'running'}>
          {phase === 'done' ? 'Race again' : 'Floor it'}
        </button>
        <span style={{ fontSize: 14, color: C.faint }}>Both cars: 1200 kg, same body, joining at 20 m/s. Time runs {PLAY}× fast.</span>
      </div>}>
      <canvas ref={canvas} style={{ width: '100%', height: 400, display: 'block' }}
        aria-label={`Two cars, ${powers[0] / 1000} and ${powers[1] / 1000} kilowatts, racing on a level road; top speeds ${tops[0].toFixed(1)} and ${tops[1].toFixed(1)} metres per second`} />
    </SceneCard>
  );
}

const fmtN = (f: number) => `${Math.round(f).toLocaleString('en-US')} N`;

function stateAt(r: CarState[], t: number): CarState {
  let i = 0;
  while (i < r.length - 1 && r[i + 1].t <= t) i++;
  return r[i];
}

function car(g: CanvasRenderingContext2D, cx: number, y: number, c: Record<string, string>) {
  g.fillStyle = c.surf; g.strokeStyle = c.ink; g.lineWidth = 2;
  g.beginPath(); g.roundRect(cx - 32, y - 24, 64, 15, 3); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(cx - 20, y - 24); g.lineTo(cx - 12, y - 35); g.lineTo(cx + 10, y - 35); g.lineTo(cx + 20, y - 24); g.stroke();
  g.strokeStyle = c.soft;
  for (const w of [-19, 19]) { g.beginPath(); g.arc(cx + w, y - 7, 7, 0, Math.PI * 2); g.fillStyle = c.surf; g.fill(); g.stroke(); }
}

function arrow(g: CanvasRenderingContext2D, x1: number, y: number, x2: number, color: string, label: string) {
  if (Math.abs(x2 - x1) < 3) return;
  const dir = Math.sign(x2 - x1);
  const head = Math.min(12, Math.abs(x2 - x1) * 0.6);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x1, y); g.lineTo(x2 - dir * head, y); g.stroke();
  g.beginPath(); g.moveTo(x2, y); g.lineTo(x2 - dir * head, y - 6); g.lineTo(x2 - dir * head, y + 6); g.closePath(); g.fill();
  g.font = '600 13px Inter, sans-serif'; g.textAlign = dir > 0 ? 'left' : 'right';
  g.fillText(label, x1 + dir * 2, y - 10);
}
