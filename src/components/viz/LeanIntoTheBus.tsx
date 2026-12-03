import { useEffect, useRef, useState } from 'react';
import { G_EARTH } from '../../lib/physics/dynamics.ts';
import { PASSENGER, pushLineFoot, stands, strapStep, toppleStep, type Strap, type Topple } from '../../lib/physics/frames-ch04.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';

/**
 * A passenger standing in a bus, no handrail, and one control: her lean.
 * Set it, then let the bus pull away. She stays up only if the floor's push
 * (grip forward, support up) aims through her middle, which it does when she
 * leans by atan(a/g). Otherwise she tips: backward if too upright, forward if
 * she overdoes it. A hanging strap swings back to the same angle.
 *
 * Physics: `pushLineFoot`, `toppleStep`, `strapStep` from
 * src/lib/physics/frames-ch04.ts. The loop lives in refs; React hears about it
 * at ~8 Hz. Graded with `id`: she must stay on her feet.
 */
export interface LeanIntoTheBusProps {
  id?: string;
  prompt?: string;
  /** The bus's acceleration while pulling away, m/s². */
  a?: number;
  /** Her starting lean, degrees forward. */
  lean0?: number;
  explanation?: string;
}

const RUN = 2.4; // s of pulling away
const DT = 1 / 1000;
const RANGE: [number, number] = [-20, 35];
const STRAP_L = 0.4;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ccc';
}

const leanText = (d: number) => (Math.abs(d) < 0.25 ? 'upright' : `${Math.abs(d).toFixed(1)}° ${d > 0 ? 'forward' : 'back'}`);

export default function LeanIntoTheBus({ id, prompt, a = 2.5, lean0 = 0, explanation }: LeanIntoTheBusProps) {
  const task = useTask(id, 'lean-into-bus');
  const canvas = useRef<HTMLCanvasElement>(null);
  const pose = useRef(lean0);
  const sim = useRef({ t: 0, running: false, over: false, body: { lean: rad(lean0), rate: 0, fallen: false } as Topple, strap: { angle: 0, rate: 0 } as Strap });
  const checkRef = useRef(task.check); checkRef.current = task.check;
  const doneRef = useRef(task.done); doneRef.current = task.done;
  const [shown, setShown] = useState({ lean: lean0, running: false, over: false, fallen: false });

  const reset = () => {
    sim.current = { t: 0, running: false, over: false, body: { lean: rad(pose.current), rate: 0, fallen: false }, strap: { angle: 0, rate: 0 } };
    setShown({ lean: pose.current, running: false, over: false, fallen: false });
  };
  const go = () => { reset(); sim.current.running = true; setShown((s) => ({ ...s, running: true })); };
  const setLean = (d: number) => {
    if (sim.current.running) return;
    pose.current = Math.min(RANGE[1], Math.max(RANGE[0], Math.round(d * 2) / 2));
    reset(); task.touch();
  };

  const layout = (Wd: number, Ht: number) => {
    const pm = Math.min(Wd / 5.6, (Ht - 70) / 2.25);
    return { pm, floor: Ht - 44, ax: Wd * 0.5 };
  };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const k = {
      ink: cssVar('--color-ink'), soft: cssVar('--color-ink-soft'), faint: cssVar('--color-ink-faint'),
      rule: cssVar('--color-rule-bright'), grid: cssVar('--color-rule'), surf: cssVar('--color-surface'),
      f: cssVar('--color-amber'), acc: cssVar('--color-magenta'), warn: cssVar('--color-warn'), ok: cssVar('--color-ok'),
    };
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const s = sim.current;
      if (s.running) {
        const n = Math.round(dt / DT);
        for (let i = 0; i < n; i++) {
          s.body = toppleStep(s.body, a, DT);
          s.strap = strapStep(s.strap, a, DT, STRAP_L);
        }
        s.t += n * DT;
        if (s.t >= RUN || (s.body.fallen && s.t > 0.6)) {
          s.running = false; s.over = true;
          if (id && !doneRef.current) checkRef.current(!s.body.fallen && stands(s.body.lean, a), { lean: pose.current });
        }
      }
      if (canvas.current) draw(canvas.current, k);
      if (now - lastShown > 120 || !s.running) {
        lastShown = now;
        setShown((o) => (o.running === s.running && o.over === s.over && o.fallen === s.body.fallen ? o : { ...o, running: s.running, over: s.over, fallen: s.body.fallen }));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [a, id]);

  const draw = (el: HTMLCanvasElement, k: Record<string, string>) => {
    const dpr = window.devicePixelRatio || 1;
    const Wd = el.clientWidth, Ht = el.clientHeight;
    if (el.width !== Math.round(Wd * dpr)) { el.width = Math.round(Wd * dpr); el.height = Math.round(Ht * dpr); }
    const g = el.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, Wd, Ht);
    const { pm, floor, ax } = layout(Wd, Ht);
    const X = (x: number) => ax + x * pm, Y = (y: number) => floor - y * pm;
    const s = sim.current;
    const moving = s.running || s.over;
    const aNow = moving ? a : 0;

    // ── outside the windows: lamp posts on the pavement slide back as the bus gains ground
    const gone = 0.5 * a * s.t * s.t;
    const wTop = 1.85, wBot = 1.0;
    g.save(); g.beginPath();
    for (const wx of [-2.3, -0.75, 0.8]) g.rect(X(wx), Y(wTop), 1.4 * pm, (wTop - wBot) * pm);
    g.clip();
    g.strokeStyle = k.grid; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(1.15)); g.lineTo(Wd, Y(1.15)); g.stroke();
    g.strokeStyle = k.faint; g.lineWidth = 2;
    for (let p = -12; p < 40; p += 2.2) {
      const x = X(p - gone - 2);
      g.beginPath(); g.moveTo(x, Y(1.15)); g.lineTo(x, Y(1.75)); g.lineTo(x + 8, Y(1.75)); g.stroke();
    }
    g.restore();
    g.strokeStyle = k.soft; g.lineWidth = 1.5;
    for (const wx of [-2.3, -0.75, 0.8]) g.strokeRect(X(wx), Y(wTop), 1.4 * pm, (wTop - wBot) * pm);
    // floor, ceiling rail
    g.strokeStyle = k.rule; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, floor); g.lineTo(Wd, floor); g.stroke();
    g.strokeStyle = k.soft; g.beginPath(); g.moveTo(X(-2.4), Y(2.1)); g.lineTo(X(2.4), Y(2.1)); g.stroke();
    g.fillStyle = k.faint; g.font = '12px Inter, sans-serif'; g.textAlign = 'right';
    g.fillText('front of the bus →', Wd - 8, floor + 30);
    // bus acceleration
    if (moving && s.running) arrow(g, X(-2.2), Y(2.1) - 14, X(-2.2) + a * 22, Y(2.1) - 14, k.acc, `bus speeds up, ${a} m/s²`, 'above');

    // ── the strap: the bus's own plumb line
    const sx = X(1.6), sy = Y(2.1), sa = s.strap.angle;
    const ex = sx + Math.sin(sa) * STRAP_L * pm, ey = sy + Math.cos(sa) * STRAP_L * pm;
    g.strokeStyle = k.soft; g.lineWidth = 3; g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
    g.beginPath(); g.arc(ex + Math.sin(sa) * 9, ey + Math.cos(sa) * 9, 9, 0, Math.PI * 2); g.stroke();
    if (moving) { g.fillStyle = k.faint; g.font = '12px ui-monospace, monospace'; g.textAlign = 'left'; g.fillText(`strap ${Math.abs(deg(sa)).toFixed(0)}° back`, sx + 22, sy + 22); }

    // ── her: a body pivoting at the feet
    const th = s.body.lean;
    const P = (hgt: number): [number, number] => [X(hgt * Math.sin(th)), Y(hgt * Math.cos(th))];
    const H = PASSENGER.com, b = PASSENGER.halfFoot;
    g.strokeStyle = k.soft; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(X(-b), floor); g.lineTo(X(b + 0.05), floor - 2); g.stroke(); // foot
    const hip = P(0.92), sh = P(1.42), hd = P(1.62);
    const perp = (pt: [number, number], d: number): [number, number] => [pt[0] + Math.cos(th) * d * pm, pt[1] + Math.sin(th) * d * pm];
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(X(-0.04), floor - 3); g.lineTo(...hip); g.lineTo(X(0.04), floor - 3); g.stroke(); // legs
    g.beginPath(); g.moveTo(...hip); g.lineTo(...sh); g.stroke(); // body
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(...sh); g.lineTo(...perp(P(0.95), 0.08)); g.stroke(); // arm at her side
    g.beginPath(); g.arc(hd[0], hd[1], 0.11 * pm, 0, Math.PI * 2); g.stroke();
    const com = P(H);
    g.fillStyle = k.ink; g.beginPath(); g.arc(com[0], com[1], 4, 0, Math.PI * 2); g.fill();
    // her weight, from the middle
    const NPX = (0.45 * pm) / (PASSENGER.mass * G_EARTH);
    const Wt = PASSENGER.mass * G_EARTH;
    arrow(g, com[0], com[1], com[0], com[1] + Wt * NPX, k.f, `Earth ${Wt.toFixed(0)} N`, 'left');
    // the floor's push, while the bus pulls away
    if (moving && !s.body.fallen && stands(th, aNow)) {
      const fx = pushLineFoot(th, aNow);
      const f0: [number, number] = [X(fx), floor];
      const m = PASSENGER.mass;
      const tip: [number, number] = [f0[0] + m * aNow * NPX, f0[1] - m * G_EARTH * NPX];
      arrow(g, f0[0], f0[1], tip[0], tip[1], k.f, `floor ${Math.hypot(m * aNow, m * G_EARTH).toFixed(0)} N`, 'right');
      g.setLineDash([3, 4]); g.strokeStyle = k.f; g.lineWidth = 1; g.beginPath(); g.moveTo(...tip); g.lineTo(...com); g.stroke(); g.setLineDash([]);
    } else if (moving) {
      // the line the floor would have to push along misses her feet
      const fx = pushLineFoot(rad(pose.current), a);
      g.setLineDash([4, 4]); g.strokeStyle = k.warn; g.lineWidth = 1.5;
      const c0 = [X(H * Math.sin(rad(pose.current))), Y(H * Math.cos(rad(pose.current)))];
      g.beginPath(); g.moveTo(c0[0], c0[1]); g.lineTo(X(fx), floor); g.stroke(); g.setLineDash([]);
      g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(fx) - 6, floor - 6); g.lineTo(X(fx) + 6, floor + 6); g.moveTo(X(fx) + 6, floor - 6); g.lineTo(X(fx) - 6, floor + 6); g.stroke();
    }
    if (!moving) {
      g.fillStyle = k.faint; g.font = '12px Inter, sans-serif'; g.textAlign = 'left';
      g.fillText('drag her head to lean', 8, floor + 30);
    }
  };

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>, start: boolean) => {
    const el = canvas.current; if (!el) return;
    if (!start && !(e.buttons & 1)) return;
    if (start) el.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    const { floor, ax } = layout(el.clientWidth, el.clientHeight);
    setLean(deg(Math.atan2(e.clientX - r.left - ax, floor - (e.clientY - r.top))));
  };

  const foot = pushLineFoot(rad(shown.lean), a), b = PASSENGER.halfFoot;
  const stance = Math.abs(shown.lean) < 0.25 ? 'Standing upright' : `Leaning ${leanText(shown.lean)}`;
  const miss = foot < -b
    ? `${stance}, the floor would have to push her ${(-foot - b).toFixed(2)} m behind her heels, where there is no foot. She tips backward.`
    : `${stance}, the floor would have to push her ${(foot - b).toFixed(2)} m in front of her toes, where there is no foot. She tips forward.`;
  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', alignItems: 'end' }}>
          <Meter label="Her lean" value={leanText(shown.lean)} color={C.ink} />
          <Meter label="Bus pulls away at" value={a.toFixed(1)} unit="m/s²" color={C.accel} />
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
            {(!id || task.done) && <button type="button" className={id ? 'anth-btn' : 'anth-btn anth-btn-primary'} onClick={go} disabled={shown.running}>Pull away</button>}
            <button type="button" className="anth-btn" onClick={reset} disabled={shown.running}>Start over</button>
          </span>
        </div>
        {id && <CheckBar label="Pull away" verdict={task.verdict} done={task.done} disabled={shown.running}
          onCheck={go} miss={miss} hit={explanation} />}
      </div>}>
      <canvas ref={canvas} tabIndex={0} role="slider" aria-label="Her lean, degrees forward"
        aria-valuenow={shown.lean} aria-valuetext={leanText(shown.lean)}
        style={{ width: '100%', height: 360, display: 'block', cursor: 'grab', touchAction: 'none' }}
        onPointerDown={(e) => onPointer(e, true)} onPointerMove={(e) => onPointer(e, false)}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowRight' ? 0.5 : e.key === 'ArrowLeft' ? -0.5 : 0;
          if (d) { e.preventDefault(); setLean(pose.current + d); }
        }} />
    </SceneCard>
  );
}

function arrow(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, label: string, side: 'left' | 'right' | 'above') {
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L < 3) return;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - ux * 10, y2 - uy * 10); g.stroke();
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - ux * 12 + uy * 6, y2 - uy * 12 - ux * 6); g.lineTo(x2 - ux * 12 - uy * 6, y2 - uy * 12 + ux * 6); g.closePath(); g.fill();
  g.font = '600 13px Inter, sans-serif';
  if (side === 'above') { g.textAlign = 'left'; g.fillText(label, x1, y1 - 9); return; }
  g.textAlign = side === 'left' ? 'right' : 'left';
  g.fillText(label, (x1 + x2) / 2 + (side === 'left' ? -14 : 16), (y1 + y2) / 2 + 4);
}
