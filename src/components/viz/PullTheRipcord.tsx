import { useEffect, useRef, useState } from 'react';
import { G_EARTH } from '../../lib/physics/dynamics.ts';
import { DEPLOY_DELAY_S, canopyCdA, cdAForTerminal, dragForce, fallAccel, fallStep, openingTime, terminalSpeed, type Canopy, type FallState } from '../../lib/physics/drag-ch05.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';

/**
 * A skydiver (or two, side by side) falling through still air, and one button.
 *
 * On each diver: weight (amber, down) and drag (amber, up) on one force
 * scale, velocity (cyan) and acceleration (magenta) beside. Drag grows with
 * speed until it matches the weight, and the speed trace on the right writes
 * itself as the plateau forms. With a canopy, the button pulls it: the canopy
 * deploys for about 2 s at full speed and then fills for about 3 s (real
 * sport-canopy values, in drag-ch05.ts), drag overshoots the weight, and the
 * acceleration flips up while the diver still falls.
 *
 * With `id` and `limit`, the scene grades itself: pull high enough that the
 * opening has room to work, and land at or under `limit`. Any pull at or above
 * the minimum passes. Physics: `fallStep`, `canopyCdA` (drag-ch05.ts).
 */
export interface Jumper { label: string; mass: number; cdA: number }
export interface PullTheRipcordProps {
  id?: string;
  prompt?: string;
  divers?: Jumper[];
  /** Starting altitude, m. */
  h0?: number;
  /** Start already at terminal speed (true) or from rest. */
  startAtTerminal?: boolean;
  /** Canopy's own terminal speed, m/s. Omit for no canopy. */
  canopySpeed?: number;
  /** Stop the run after this many seconds (no canopy runs). */
  tEnd?: number;
  /** Landing speed to stay under, m/s (graded). */
  limit?: number;
  explanation?: string;
}

const DT = 0.002, FF = 8, NPX = 0.05, VPX = 1.2, APX = 4;
type Phase = 'ready' | 'falling' | 'done';
interface Run { st: FallState; trace: { t: number; v: number }[]; landed: number | null; scroll: number }

export default function PullTheRipcord({
  id, prompt, divers = [{ label: '80 kg', mass: 80, cdA: 0.43 }], h0 = 700, startAtTerminal = false,
  canopySpeed, tEnd, limit, explanation,
}: PullTheRipcordProps) {
  const graded = Boolean(id && limit !== undefined);
  const task = useTask(graded ? id : undefined, 'pull-the-ripcord');
  const canvas = useRef<HTMLCanvasElement>(null);
  const canopy: Canopy | null = canopySpeed ? { cdA: cdAForTerminal(divers[0].mass, canopySpeed) } : null;
  const tOpen = canopy ? openingTime(canopy) : 0;
  const v0s = divers.map((d) => (startAtTerminal ? terminalSpeed(d.mass, d.cdA) : 0));
  const fresh = (): Run[] => divers.map((_, i) => ({ st: { t: 0, h: h0, v: v0s[i], pulledAt: null }, trace: [{ t: 0, v: v0s[i] }], landed: null, scroll: 0 }));
  const runs = useRef<Run[]>(fresh());
  const phase = useRef<Phase>('ready');
  const pullAlt = useRef<number | null>(null);
  const [, setTick] = useState(0);

  const reset = () => { runs.current = fresh(); phase.current = 'ready'; pullAlt.current = null; task.touch(); setTick((t) => t + 1); };
  const press = () => {
    if (phase.current === 'done') reset();
    if (phase.current === 'ready') phase.current = 'falling';
    else if (canopy && runs.current[0].st.pulledAt === null) { runs.current[0].st.pulledAt = runs.current[0].st.t; pullAlt.current = runs.current[0].st.h; }
    task.touch(); setTick((t) => t + 1);
  };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const v = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#ccc';
    const col = { ink: v('--color-ink'), soft: v('--color-ink-soft'), faint: v('--color-ink-faint'), rule: v('--color-rule-bright'), grid: v('--color-rule'), f: v('--color-amber'), vel: v('--color-cyan'), acc: v('--color-magenta'), pos: v('--color-iris'), surf: v('--color-surface') };
    const frame = (now: number) => {
      const real = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (phase.current === 'falling') {
        const dt = real * (settled() ? FF : 1);
        runs.current.forEach((r, i) => {
          if (r.landed !== null) return;
          for (let k = 0; k < Math.round(dt / DT); k++) {
            const before = { h: r.st.h, v: r.st.v };
            fallStep(r.st, divers[i], i === 0 ? canopy : null, DT);
            if (r.st.h <= 0) { const f = before.h / (before.h - r.st.h); r.landed = before.v + f * (r.st.v - before.v); r.st.h = 0; r.st.v = r.landed; break; }
          }
          r.scroll += r.st.v * dt;
          const lastT = r.trace[r.trace.length - 1].t;
          if (r.st.t - lastT > 0.1 || r.landed !== null) r.trace.push({ t: r.st.t, v: r.st.v });
        });
        if (runs.current.every((r) => r.landed !== null) || (tEnd !== undefined && runs.current[0].st.t >= tEnd)) phase.current = 'done';
      }
      if (canvas.current) draw(canvas.current, col, settled());
      if (now - lastShown > 120) { lastShown = now; setTick((t) => t + 1); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const areaOf = (i: number) => { const st = runs.current[i].st; return canopyCdA(divers[i].cdA, i === 0 ? canopy : null, st.pulledAt === null ? -1 : st.t - st.pulledAt); };
  const settled = () => { const r0 = runs.current[0].st; return Boolean(canopy && phase.current === 'falling' && r0.pulledAt !== null && r0.t - r0.pulledAt > tOpen + 2 && Math.abs(r0.v - canopySpeed!) < 0.1); };

  const draw = (el: HTMLCanvasElement, c: Record<string, string>, ff: boolean) => {
    const dpr = window.devicePixelRatio || 1;
    const Wd = el.clientWidth, Ht = el.clientHeight;
    if (el.width !== Math.round(Wd * dpr)) { el.width = Math.round(Wd * dpr); el.height = Math.round(Ht * dpr); }
    const g = el.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, Wd, Ht);
    const top = 24, bot = Ht - 26, n = divers.length;
    g.font = '12px ui-monospace, monospace';

    // ── altitude tape
    const AY = (h: number) => bot - (h / h0) * (bot - top), ax = 54;
    g.strokeStyle = c.rule; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, top); g.lineTo(ax, bot); g.stroke();
    const step = h0 > 1500 ? 500 : 100;
    g.fillStyle = c.faint; g.textAlign = 'right';
    for (let h = 0; h <= h0; h += step) { g.fillRect(ax - 4, AY(h), 8, 1); g.fillText(String(h), ax - 8, AY(h) + 4); }
    g.font = '13px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('altitude (m)', 8, top - 8);
    if (pullAlt.current !== null) { g.fillStyle = c.f; g.fillRect(ax - 10, AY(pullAlt.current) - 1, 20, 2); }
    runs.current.forEach((r, i) => { g.fillStyle = c.pos; g.beginPath(); g.arc(ax + 9 + i * 10, AY(r.st.h), 5, 0, Math.PI * 2); g.fill(); });

    // ── close-up of each diver
    const lw = n === 1 ? 170 : 140, l0 = 84;
    runs.current.forEach((r, i) => {
      const cx = l0 + lw * (i + 0.5), cy = top + (bot - top) * 0.58;
      const d = divers[i], area = areaOf(i);
      g.save(); g.beginPath(); g.rect(l0 + lw * i + 4, top - 10, lw - 8, bot - top + 20); g.clip();
      g.strokeStyle = c.vel; g.globalAlpha = 0.3; g.lineWidth = 1.5;
      const off = (r.scroll * 4) % 40;
      for (let k = 0; k < 4; k++) for (let y = bot + 40 - off; y > top - 40; y -= 40) {
        const x = l0 + lw * i + 14 + k * (lw - 28) / 3;
        g.beginPath(); g.moveTo(x, y + (k % 2) * 20); g.lineTo(x, y + (k % 2) * 20 - Math.min(30, 4 + r.st.v * 0.5)); g.stroke();
      }
      g.globalAlpha = 1;
      if (r.st.h * 4 < bot - cy + 20) { g.fillStyle = c.grid; g.fillRect(l0 + lw * i, cy + 16 + r.st.h * 4, lw, Ht); }
      const s = canopy && i === 0 && r.st.pulledAt !== null ? Math.sqrt((area - d.cdA) / (canopy.cdA - d.cdA)) : 0;
      if (canopy && i === 0 && r.st.pulledAt !== null && r.st.t - r.st.pulledAt < DEPLOY_DELAY_S && r.landed === null) {
        const k = (r.st.t - r.st.pulledAt) / DEPLOY_DELAY_S, py = cy - 24 - 70 * k;
        g.strokeStyle = c.soft; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, cy - 6); g.lineTo(cx, py); g.stroke();
        g.fillStyle = c.soft; g.fillRect(cx - 5, cy - 14 - 40 * k, 10, 8);
        g.strokeStyle = c.ink; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, py, 8, Math.PI, 0); g.closePath(); g.stroke();
      }
      if (s > 0.01) {
        const cw = 18 + 52 * s, chy = cy - 46 - 30 * s;
        g.strokeStyle = c.soft; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - cw, chy); g.lineTo(cx, cy - 6); g.lineTo(cx + cw, chy); g.stroke();
        g.fillStyle = c.surf; g.strokeStyle = c.ink; g.lineWidth = 2;
        g.beginPath(); g.ellipse(cx, chy, cw, 8 + 18 * s, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
      }
      const W = d.mass * G_EARTH, D = dragForce(r.st.v, area), a = -fallAccel(r.st.v, d.mass, area);
      vArrow(g, c, cx - 8, cy + 6, Math.min(bot, cy + 6 + W * NPX), c.f, `${W.toFixed(0)} N`, -1);
      vArrow(g, c, cx + 8, cy - 6, Math.max(top, cy - 6 - D * NPX), c.f, `${D.toFixed(0)} N`, 1);
      g.strokeStyle = c.ink; g.fillStyle = c.surf; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - 12, cy - 4); g.lineTo(cx - 26, cy - 14); g.moveTo(cx - 12, cy + 3); g.lineTo(cx - 26, cy + 12);
      g.moveTo(cx + 12, cy - 3); g.lineTo(cx + 26, cy - 13); g.moveTo(cx + 12, cy + 3); g.lineTo(cx + 26, cy + 12); g.stroke();
      g.beginPath(); g.ellipse(cx, cy, 16, 7, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      const vx = cx + lw * 0.3;
      if (Math.abs(r.st.v) > 0.3) vArrow(g, c, vx - 7, cy, Math.min(bot, cy + r.st.v * VPX), c.vel, 'v', -1);
      if (Math.abs(a) > 0.2 && r.landed === null) vArrow(g, c, vx + 7, cy, Math.min(bot, Math.max(top, cy - a * APX)), c.acc, 'a', 1);
      g.restore();
      g.fillStyle = c.soft; g.font = '13px Inter, sans-serif'; g.textAlign = 'center';
      g.fillText(d.label, cx - 20, top - 8);
    });
    const r0s = runs.current[0].st;
    if (canopy && r0s.pulledAt !== null && r0s.t - r0s.pulledAt < tOpen && runs.current[0].landed === null) {
      g.fillStyle = c.f; g.textAlign = 'left'; g.font = '12px Inter, sans-serif';
      g.fillText(r0s.t - r0s.pulledAt < DEPLOY_DELAY_S ? 'deploying: bag and lines coming out' : 'line stretch: canopy filling', l0 + 4, bot + 18);
    }
    if (ff) { g.fillStyle = c.faint; g.textAlign = 'left'; g.font = '12px Inter, sans-serif'; g.fillText('steady under canopy: shown at 8× speed', l0 + 4, bot + 18); }

    // ── speed trace: the record of the same run
    const pl = l0 + lw * n + 46, pr = Wd - 12;
    if (pr - pl < 120) return;
    const tNow = runs.current[0].st.t;
    const T = tEnd ?? Math.max(20, Math.ceil((tNow + 2) / 10) * 10);
    const VM = 70;
    const X = (t: number) => pl + (t / T) * (pr - pl), Y = (vv: number) => bot - (vv / VM) * (bot - top);
    g.font = '12px ui-monospace, monospace'; g.lineWidth = 1;
    for (let vv = 0; vv <= VM; vv += 10) { g.strokeStyle = c.grid; g.beginPath(); g.moveTo(pl, Y(vv)); g.lineTo(pr, Y(vv)); g.stroke(); g.fillStyle = c.faint; g.textAlign = 'right'; g.fillText(String(vv), pl - 6, Y(vv) + 4); }
    const tStep = T <= 30 ? 5 : T <= 80 ? 10 : 20;
    g.textAlign = 'center'; for (let t = 0; t <= T; t += tStep) g.fillText(String(t), X(t), bot + 16);
    g.font = '13px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('speed (m/s)', pl + 4, top - 8);
    g.textAlign = 'right'; g.fillText('time (s)', pr, bot - 6);
    if (limit !== undefined) {
      g.setLineDash([5, 5]); g.strokeStyle = c.ink; g.beginPath(); g.moveTo(pl, Y(limit)); g.lineTo(pr, Y(limit)); g.stroke(); g.setLineDash([]);
      g.fillStyle = c.ink; g.textAlign = 'right'; g.fillText(`land under ${limit} m/s`, pr, Y(limit) - 6);
    }
    const p0 = runs.current[0].st.pulledAt;
    if (p0 !== null) { g.strokeStyle = c.f; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(p0), top); g.lineTo(X(p0), bot); g.stroke(); g.setLineDash([]); g.fillStyle = c.f; g.textAlign = 'left'; g.fillText('pull', X(p0) + 4, top + 12); }
    runs.current.forEach((r, i) => {
      g.strokeStyle = c.vel; g.lineWidth = 2.5; g.setLineDash(i ? [7, 4] : []);
      g.beginPath(); r.trace.forEach((p, k) => (k ? g.lineTo(X(p.t), Y(p.v)) : g.moveTo(X(p.t), Y(p.v)))); g.stroke(); g.setLineDash([]);
      if (n > 1) { const p = r.trace[r.trace.length - 1]; g.fillStyle = c.vel; g.textAlign = 'right'; g.fillText(divers[i].label, X(p.t) - 4, Y(p.v) - 8); }
    });
  };

  const r0 = runs.current[0], st = r0.st;
  const W0 = divers[0].mass * G_EARTH, D0 = dragForce(st.v, areaOf(0));
  const pa = pullAlt.current, lv = r0.landed;
  const check = () => task.check(lv !== null && pa !== null && lv <= limit!, { pa, lv });
  const since = st.pulledAt !== null ? st.t - st.pulledAt : 0;
  const stage = since < DEPLOY_DELAY_S ? 'the canopy had not even reached line stretch'
    : since < tOpen ? `the canopy was still filling, ${(tOpen - since).toFixed(1)} s short of fully open`
      : 'the canopy was open but had not finished slowing you';
  const miss = phase.current === 'ready' ? 'Jump first.'
    : lv === null ? 'Still in the air. Check once you land.'
      : pa === null ? `You never pulled, and hit the ground at ${lv.toFixed(1)} m/s.`
        : `You pulled at ${pa.toFixed(0)} m and hit the ground at ${lv.toFixed(1)} m/s. The opening ate all ${pa.toFixed(0)} m, and ${stage}.`;
  const label = phase.current === 'ready' ? 'Jump' : phase.current === 'done' ? 'Jump again' : canopy && st.pulledAt === null ? 'Pull' : canopy ? 'Canopy pulled' : 'Falling…';

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" style={{ padding: '10px 22px', fontSize: 15 }} onClick={press}
            disabled={phase.current === 'falling' && !(canopy && st.pulledAt === null)}>{label}</button>
          {divers.length === 1
            ? <>
              <Meter label="Altitude" value={st.h.toFixed(0)} unit="m" color={C.position} />
              <Meter label="Speed" value={st.v.toFixed(1)} unit="m/s" color={C.velocity} />
              <Meter label="Drag, against weight" value={`${D0.toFixed(0)} / ${W0.toFixed(0)}`} unit="N" color={C.force} />
            </>
            : runs.current.map((r, i) => <Meter key={i} label={`${divers[i].label}: speed`} value={r.st.v.toFixed(1)} unit="m/s" color={C.velocity} />)}
          {canopy && <button type="button" className="anth-btn" style={{ marginLeft: 'auto' }} onClick={reset}>Start over</button>}
        </div>
        {graded && <CheckBar verdict={task.verdict} done={task.done} onCheck={check} miss={miss} hit={explanation} />}
      </div>}>
      <canvas ref={canvas} style={{ width: '100%', height: 380, display: 'block' }}
        aria-label={`${divers.map((d, i) => `${d.label} diver at ${runs.current[i].st.h.toFixed(0)} metres, falling at ${runs.current[i].st.v.toFixed(1)} metres per second`).join('; ')}.`} />
    </SceneCard>
  );
}

function vArrow(g: CanvasRenderingContext2D, c: Record<string, string>, x: number, y1: number, y2: number, color: string, label: string, side: 1 | -1) {
  if (Math.abs(y2 - y1) < 4) return;
  const d = Math.sign(y2 - y1), h = 10;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y2 - d * h); g.stroke();
  g.beginPath(); g.moveTo(x, y2); g.lineTo(x - 6, y2 - d * h); g.lineTo(x + 6, y2 - d * h); g.closePath(); g.fill();
  g.font = '600 12px Inter, sans-serif'; g.textAlign = side > 0 ? 'left' : 'right';
  g.lineWidth = 4; g.strokeStyle = c.surf;
  const tx = x + side * 8, ty = y2 - d * 2;
  g.strokeText(label, tx, ty); g.fillText(label, tx, ty);
}
