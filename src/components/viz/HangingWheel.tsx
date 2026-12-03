import { useEffect, useRef, useState } from 'react';
import {
  HANGING, TWO_PI, WHEEL, axle, azimuth, azimuthStep, elevation, gravityTorque, gyroStep, heldAt,
  radToRev, spinOf, spinUpHeld, type Gyro,
} from '../../lib/physics/gyroscope.ts';
import { add3, mag3, scale3, type Vec3 } from '../../lib/physics/vectors.ts';
import { arrow, circle3, line, palette, poly, view, wheel, type Palette, type View } from './gyro-canvas.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';

/**
 * A bicycle wheel whose axle rests at one end in a swivel hook on a rope. You
 * hold the other end level. Two controls: hold a button to spin the wheel up
 * (your hand's twist points along L, so L only grows), and let go.
 *
 * Let go of a still wheel and it swings down. Let go of a spinning one and
 * gravity's twist, level and square to the axle, is added to the tip of L
 * each second: L swings round and the axle goes with it. The integrator
 * (`gyroStep`) knows only dL/dt = τ; the going-round is measured from it.
 *
 * With `id` and `period` it grades itself: a dashed ghost axle goes round once
 * every `period` seconds from the moment you let go, and yours must keep pace.
 */
export interface HangingWheelProps {
  id?: string;
  prompt?: string;
  /** Spin at the start, rev/s. "Start over" always resets to a still wheel. */
  spin0?: number;
  /** Seconds per trip round the hook for the ghost. Grades the scene when set with `id`. */
  period?: number;
  /** Fractional miss allowed on the period. */
  tolerance?: number;
  explanation?: string;
}

const PHI0 = (3 * Math.PI) / 180;         // the axle starts pointing right and a little toward you
const N0 = axle(PHI0);
const TAU_HAND = 1.6;                      // N·m, your twist while spinning it up
const MAX_REV = 15;
const DT = 1 / 1500;
const KL = 0.03;                           // metres of arrow per kg·m²/s (τ drawn as what it adds in 1 s)

export default function HangingWheel({ id, prompt, spin0 = 0, period, tolerance = 0.06, explanation }: HangingWheelProps) {
  const graded = Boolean(id && period !== undefined);
  const task = useTask(graded ? id : undefined, 'hanging-wheel');
  const canvas = useRef<HTMLCanvasElement>(null);
  const s = useRef<Gyro>(heldAt(HANGING, N0, spin0 * TWO_PI));
  const held = useRef(true);
  const cranking = useRef(false);
  const run = useRef({ t: 0, phi: 0, prev: PHI0, lowest: 0 });
  const [shown, setShown] = useState({ rev: spin0, L: 0, t: 0, rate: 0, lowest: 0, held: true, cranking: false });

  // Push the refs into React now (the loop also does it at ~8 Hz), so buttons never lag an action.
  const sync = () => {
    const r = run.current;
    setShown({ rev: Math.abs(radToRev(spinOf(HANGING, s.current))), L: mag3(s.current.L), t: r.t, rate: r.t > 0 ? r.phi / r.t : 0, lowest: r.lowest, held: held.current, cranking: cranking.current });
  };

  const restart = () => {
    s.current = heldAt(HANGING, N0, 0);
    held.current = true; cranking.current = false;
    run.current = { t: 0, phi: 0, prev: PHI0, lowest: 0 };
    task.touch(); sync();
  };
  const letGo = () => { held.current = false; cranking.current = false; run.current = { t: 0, phi: 0, prev: azimuth(s.current.n), lowest: 0 }; task.touch(); sync(); };
  const crank = (on: boolean) => { cranking.current = on && held.current; task.touch(); sync(); };

  // The loop lives in refs; React hears about it at ~8 Hz.
  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const c = palette();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const r = run.current;
      if (held.current) {
        const spinning = cranking.current && radToRev(spinOf(HANGING, s.current)) < MAX_REV;
        s.current = spinUpHeld(HANGING, s.current, spinning ? TAU_HAND : 0, dt);
      } else {
        const k = Math.ceil(dt / DT);
        for (let i = 0; i < k; i++) s.current = gyroStep(HANGING, s.current, dt / k);
        r.t += dt;
        const a = azimuth(s.current.n);
        r.phi += azimuthStep(r.prev, a); r.prev = a;
        r.lowest = Math.min(r.lowest, elevation(s.current.n));
      }
      if (canvas.current) draw(view(canvas.current, 28, 22, [0.06, 0, -0.03], 370), c);
      if (now - lastShown > 120) {
        lastShown = now;
        sync();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const draw = (v: View, c: Palette) => {
    const st = s.current, hub = scale3(st.n, HANGING.r), pivot: Vec3 = [0, 0, 0];
    const top: Vec3 = [0, 0, 0.42];
    // the hub's level circle: where the axle would sweep if it went round
    poly(v, circle3(pivot, [0, 0, 1], HANGING.r), c.grid, 1.2, undefined, [4, 6]);
    if (period !== undefined) {
      const g = axle(PHI0 + (TWO_PI / period) * run.current.t);
      line(v, pivot, scale3(g, 0.55), c.iris, 3, [8, 6]);
      const [gx, gy] = v.p(scale3(g, HANGING.r));
      v.g.strokeStyle = c.iris; v.g.lineWidth = 2; v.g.beginPath(); v.g.arc(gx, gy, 6, 0, TWO_PI); v.g.stroke();
    }
    const rope = () => {
      line(v, [-0.12, 0, 0.42], [0.12, 0, 0.42], c.rule, 4);
      line(v, top, pivot, c.soft, 2);
      const [px, py] = v.p(pivot);
      v.g.strokeStyle = c.ink; v.g.lineWidth = 2; v.g.beginPath(); v.g.arc(px, py, 6, 0, TWO_PI); v.g.stroke();
    };
    const body = () => {
      line(v, pivot, add3(hub, scale3(st.n, 0.06)), c.ink, 4);
      wheel(v, c, hub, st.n, st.e, WHEEL.R, spinOf(HANGING, st));
    };
    if (v.p(hub)[2] > v.p(pivot)[2]) { body(); rope(); } else { rope(); body(); }
    // L at the hub, and the twist acting on it drawn at L's tip
    const tipL = add3(hub, scale3(st.L, KL));
    if (mag3(st.L) > 0.15) arrow(v, hub, tipL, c.L, 'L');
    if (!held.current) arrow(v, tipL, add3(tipL, scale3(gravityTorque(HANGING, st.n), KL)), c.tau, 'τ', 2.5);
    else if (cranking.current) arrow(v, tipL, add3(tipL, scale3(st.n, TAU_HAND * KL)), c.tau, 'τ', 2.5);
  };

  const fell = shown.lowest < -0.6;
  const watched = shown.t >= 3;
  const T = shown.rate !== 0 ? TWO_PI / Math.abs(shown.rate) : Infinity;
  const goal = period ?? 0;
  const hit = graded && !shown.held && watched && !fell && Math.abs(T / goal - 1) <= tolerance;
  const miss = shown.held
    ? 'You are still holding the axle. Let go, watch for a few seconds, then check.'
    : !watched ? `You let go ${shown.t.toFixed(1)} s ago. Watch for at least 3 s, then check.`
    : fell ? `At ${shown.rev.toFixed(1)} rev/s the wheel did not go round: its axle dropped ${Math.round((-shown.lowest * 180) / Math.PI)}° below level.`
    : `Your axle goes round in ${T.toFixed(1)} s; the ghost takes ${goal} s. Your wheel spins at ${shown.rev.toFixed(1)} rev/s.`;

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" disabled={!shown.held}
            style={{ padding: '10px 18px', fontSize: 15, borderColor: shown.cranking ? C.force : undefined, color: shown.cranking ? C.force : undefined }}
            onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); crank(true); }}
            onPointerUp={() => crank(false)} onPointerCancel={() => crank(false)}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); crank(true); } }}
            onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') crank(false); }}>
            {shown.cranking ? 'Spinning it up…' : 'Hold to spin it up'}
          </button>
          <button type="button" className="anth-btn" onClick={shown.held ? letGo : restart}>
            {shown.held ? 'Let go' : 'Start over'}
          </button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22, flexWrap: 'wrap' }}>
            <Meter label="Spin" value={shown.rev.toFixed(1)} unit="rev/s" />
            <Meter label="L" value={shown.L.toFixed(1)} unit="kg·m²/s" color={C.velocity} />
            <Meter label="Once round in" value={!shown.held && shown.t > 1.5 && !fell && Number.isFinite(T) && T < 600 ? T.toFixed(1) : '—'} unit="s" />
          </span>
        </div>
        {graded && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(hit, { rev: shown.rev, T })} miss={miss} hit={explanation} />}
      </div>}>
      <canvas ref={canvas} style={{ width: '100%', height: 380, display: 'block' }}
        aria-label={`Bicycle wheel hanging by one end of its axle, spinning at ${shown.rev.toFixed(1)} revolutions per second, ${shown.held ? 'axle held level' : 'let go'}.`} />
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        {WHEEL.m} kg rim, {WHEEL.R} m radius, hub {WHEEL.r} m from a frictionless swivel · cyan: L · amber: τ, the twist on the wheel, drawn at L’s tip as what it adds in 1 s{period !== undefined ? ' · dashed iris: the ghost' : ''}
      </p>
    </SceneCard>
  );
}
