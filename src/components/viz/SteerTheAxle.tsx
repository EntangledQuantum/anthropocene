import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  ARM, BALANCED, TWO_PI, WHEEL, angleBetween, axle, azimuth, azimuthStep, elevation, gyroStep, heldAt,
  pushDirection, pushTorque, revToRad, spinOf, type ExtraTorque, type Gyro,
} from '../../lib/physics/gyroscope.ts';
import { add3, mag3, scale3, type Vec3 } from '../../lib/physics/vectors.ts';
import { arrow, circle3, line, palette, poly, text, view, wheel, type Palette, type View } from './gyro-canvas.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';

/**
 * The spinning wheel on a balanced arm: the axle rests at its middle on a
 * post, with a counterweight on the far side, so gravity twists nothing and
 * L stands still. Two controls: drag round the axle's free end to aim a 4 N
 * push, and hold a button to push.
 *
 * The push's torque r × F is square to the axle and to the push, and the tip
 * of L moves along it (`gyroStep`, dL/dt = τ). Push up and the axle swings
 * sideways; push sideways and it rises. Let go and it stops where it is.
 *
 * With `id` it grades itself: bring the axle to the iris ring, 20° above level.
 */
export interface SteerTheAxleProps {
  id?: string;
  prompt?: string;
  /** Target elevation of the axle, degrees. */
  rise?: number;
  /** Allowed miss, degrees. */
  tolerance?: number;
  explanation?: string;
}

const PHI0 = (-12 * Math.PI) / 180;   // the free end points right and toward you
const N0 = axle(PHI0);
const RING = 0.1;                     // radius of the aiming ring round the axle end, m
const DT = 1 / 1500;
const KL = 0.03;                      // metres of arrow per kg·m²/s (τ drawn as what it adds in 1 s)
const AZ = 28, EL = 30, CENTRE: Vec3 = [0.1, 0, -0.08], SCALE = 360;
const deg = (r: number) => (r * 180) / Math.PI;

export default function SteerTheAxle({ id, prompt, rise = 20, tolerance = 4, explanation }: SteerTheAxleProps) {
  const task = useTask(id, 'steer-the-axle');
  const canvas = useRef<HTMLCanvasElement>(null);
  const s = useRef<Gyro>(heldAt(BALANCED, N0, revToRad(ARM.spinRev)));
  const chi = useRef(0);
  const pushing = useRef(false);
  const trail = useRef<Vec3[]>([]);
  const lastView = useRef<View | null>(null);
  const aiming = useRef(false);
  const target = axle(PHI0, (rise * Math.PI) / 180);
  const [shown, setShown] = useState({ el: 0, az: 0, off: deg(angleBetween(N0, target)), pushing: false });

  const push: ExtraTorque = (n) => pushTorque(ARM.push, n, scale3(pushDirection(n, chi.current), ARM.force));
  const setPush = (on: boolean) => { pushing.current = on; task.touch(); setShown((v) => ({ ...v, pushing: on })); };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const c = palette();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const k = Math.ceil(dt / DT);
      for (let i = 0; i < k; i++) s.current = gyroStep(BALANCED, s.current, dt / k, pushing.current ? push : undefined);
      const end = scale3(s.current.n, ARM.push), tr = trail.current;
      if (!tr.length || mag3([end[0] - tr[tr.length - 1][0], end[1] - tr[tr.length - 1][1], end[2] - tr[tr.length - 1][2]]) > 0.004) {
        tr.push(end); if (tr.length > 800) tr.shift();
      }
      if (canvas.current) { const v = view(canvas.current, AZ, EL, CENTRE, SCALE); lastView.current = v; draw(v, c); }
      if (now - lastShown > 120) {
        lastShown = now;
        const n = s.current.n;
        setShown({ el: deg(elevation(n)), az: deg(azimuthStep(PHI0, azimuth(n))), off: deg(angleBetween(n, target)), pushing: pushing.current });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const draw = (v: View, c: Palette) => {
    const st = s.current, n = st.n, hub = scale3(n, ARM.hub), end = scale3(n, ARM.push), pivot: Vec3 = [0, 0, 0];
    // where the free end would be if the axle stayed level
    poly(v, circle3(pivot, [0, 0, 1], ARM.push), c.rule, 1.4, undefined, [4, 6]);
    const [lx, ly] = v.p(scale3(axle(PHI0 - 0.6), ARM.push));
    text(v, lx + 8, ly + 16, 'level', c.faint, 'left', 12);
    // the mark
    const mark = scale3(target, ARM.push), [mx, my] = v.p(mark);
    line(v, pivot, mark, c.iris, 1.5, [5, 7]);
    v.g.strokeStyle = c.iris; v.g.lineWidth = 3; v.g.beginPath(); v.g.arc(mx, my, 12, 0, TWO_PI); v.g.stroke();
    text(v, mx, my - 20, `${rise}° up`, c.iris, 'center', 13);
    // post and base
    line(v, [0, 0, -0.55], [0, 0, -0.02], c.soft, 6);
    poly(v, circle3([0, 0, -0.55], [0, 0, 1], 0.12), c.rule, 2);
    // the path the free end has taken
    if (trail.current.length > 1) poly(v, trail.current, c.faint, 1.5);
    // axle, counterweight, wheel
    line(v, scale3(n, -0.3), end, c.ink, 4);
    const [cx, cy] = v.p(scale3(n, -ARM.hub));
    v.g.fillStyle = c.surf; v.g.strokeStyle = c.soft; v.g.lineWidth = 2;
    v.g.beginPath(); v.g.rect(cx - 13, cy - 13, 26, 26); v.g.fill(); v.g.stroke();
    const [px, py] = v.p(pivot);
    v.g.fillStyle = c.ink; v.g.beginPath(); v.g.arc(px, py, 5, 0, TWO_PI); v.g.fill();
    wheel(v, c, hub, n, st.e, WHEEL.R, spinOf(BALANCED, st));
    // L at the hub; your push at the free end; its torque at L's tip while you push
    const tipL = add3(hub, scale3(st.L, KL));
    arrow(v, hub, tipL, c.L, 'L');
    poly(v, circle3(end, n, RING), c.tau, 1, undefined, [3, 5]);
    const dir = pushDirection(n, chi.current);
    arrow(v, end, add3(end, scale3(dir, RING)), c.tau, pushing.current ? `${ARM.force} N` : undefined, pushing.current ? 4 : 2.5);
    const [hx, hy] = v.p(add3(end, scale3(dir, RING)));
    v.g.strokeStyle = c.tau; v.g.lineWidth = 2; v.g.fillStyle = c.surf;
    v.g.beginPath(); v.g.arc(hx, hy, 7, 0, TWO_PI); v.g.fill(); v.g.stroke();
    if (pushing.current) arrow(v, tipL, add3(tipL, scale3(pushTorque(ARM.push, n, scale3(dir, ARM.force)), KL)), c.tau, 'τ', 2.5);
  };

  // Aim: the nearest point of the ring round the axle end to the pointer.
  const aimAt = (e: RPointerEvent<HTMLCanvasElement>) => {
    const v = lastView.current, el = canvas.current;
    if (!v || !el) return;
    const b = el.getBoundingClientRect();
    const x = e.clientX - b.left, y = e.clientY - b.top, end = scale3(s.current.n, ARM.push);
    let best = chi.current, bd = Infinity;
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * TWO_PI, [qx, qy] = v.p(add3(end, scale3(pushDirection(s.current.n, t), RING)));
      const d = Math.hypot(qx - x, qy - y);
      if (d < bd) { bd = d; best = t; }
    }
    chi.current = best; task.touch();
  };

  const hit = !shown.pushing && shown.off <= tolerance;
  const dEl = shown.el - rise;
  const miss = shown.pushing ? 'Still pushing. Let go, then check.'
    : `The axle is ${Math.abs(shown.az).toFixed(0)}° ${shown.az >= 0 ? 'right' : 'left'} of where it started and ${shown.el.toFixed(0)}° above level: ${shown.off.toFixed(0)}° from the ring${Math.abs(dEl) > 2 ? `, ${Math.abs(dEl).toFixed(0)}° too ${dEl > 0 ? 'high' : 'low'}` : ''}.`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn"
            style={{ padding: '10px 18px', fontSize: 15, borderColor: shown.pushing ? C.force : undefined, color: shown.pushing ? C.force : undefined }}
            onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); setPush(true); }}
            onPointerUp={() => setPush(false)} onPointerCancel={() => setPush(false)}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); setPush(true); } }}
            onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') setPush(false); }}>
            {shown.pushing ? 'Pushing…' : 'Hold to push'}
          </button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22, flexWrap: 'wrap' }}>
            <Meter label="Axle above level" value={shown.el.toFixed(1)} unit="°" color={C.position} />
            <Meter label="Swung round" value={shown.az.toFixed(1)} unit="°" color={C.position} />
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(hit, { el: shown.el, az: shown.az })} miss={miss} hit={explanation} />}
      </div>}>
      <canvas ref={canvas} tabIndex={0} role="slider" aria-label="Aim your push: drag round the axle’s free end, or use the arrow keys"
        aria-valuetext={`push aimed ${Math.round(deg(chi.current))}° round the axle from straight up`}
        style={{ width: '100%', height: 380, display: 'block', cursor: 'crosshair', touchAction: 'none' }}
        onPointerDown={(e) => { aiming.current = true; (e.target as Element).setPointerCapture(e.pointerId); aimAt(e); }}
        onPointerMove={(e) => { if (aiming.current) aimAt(e); }}
        onPointerUp={() => { aiming.current = false; }}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
          if (d) { e.preventDefault(); chi.current = (chi.current + d * (Math.PI / 12) + TWO_PI) % TWO_PI; task.touch(); }
        }} />
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        {WHEEL.m} kg rim at {ARM.spinRev} rev/s, balanced by a {ARM.counter} kg block · cyan: L · amber: your {ARM.force} N push at the axle’s end, and its twist τ at L’s tip while you push · grey line: the path of the axle’s end
      </p>
    </SceneCard>
  );
}
