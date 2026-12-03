import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { FAN_TRACK, fanRun, fanState, turnTime } from '../../lib/physics/signs-ch02.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';
import { local, prep, readColors, text, type Colors } from './line-canvas.ts';
import { A_ROW, drawGlider, drawRail, drawVStrip, signed, trackFrame } from './airtrack-ch02.ts';

/**
 * A glider on an air track with a fan on its back, and one thing to set: the
 * fan's push, by dragging the tip of the magenta acceleration arrow. Run it
 * and the glider coasts off at its given velocity while the fan works on it.
 * The ruler under the rail is what makes v and a positive or negative; the
 * v(t) strip below records the run on that ruler.
 *
 * With `id` and `turnAt`, it grades itself: set the fan so the velocity passes
 * through zero at that time. The tempting wrong answer, "slowing means
 * negative a", sends the glider into the bumper faster than it started.
 *
 * Physics: `fanState` / `fanRun` from src/lib/physics/signs-ch02.ts, exact.
 */
export interface AimTheFanProps {
  id?: string;
  prompt?: string;
  /** Launch velocity on the ruler, m/s (negative is toward the left end). */
  v0?: number;
  /** Starting fan setting, m/s². */
  a?: number;
  /** Graded: the time at which the glider should turn round, s. */
  turnAt?: number;
  tolerance?: number;
  explanation?: string;
}

type Phase = 'ready' | 'running' | 'done';
const DURATION = 6.5, AMAX = 2.5, SNAP = 0.25, PXV = 14, PXA = 32, STRIP_T = 7, STRIP_V = 10;
type Run = ReturnType<typeof fanRun> & { a: number };

export default function AimTheFan({ id, prompt, v0 = -3, a: a0 = 0, turnAt, tolerance = 0.2, explanation }: AimTheFanProps) {
  const graded = Boolean(id && turnAt !== undefined);
  const task = useTask(graded ? id : undefined, 'aim-the-fan');
  const canvas = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ phase: 'ready' as Phase, t: 0, t0: 0, a: a0, dragging: false, run: null as Run | null });
  const [shown, setShown] = useState({ phase: 'ready' as Phase, t: 0, a: a0, run: null as Run | null });
  const sync = () => { const s = sim.current; setShown({ phase: s.phase, t: s.t, a: s.a, run: s.run }); };

  useEffect(() => {
    let raf = 0, lastShown = 0;
    const c = readColors();
    const frame = (now: number) => {
      const s = sim.current;
      if (s.phase === 'running') {
        s.t = (now - s.t0) / 1000;
        const end = fanRun(v0, s.a, DURATION).end;
        if (s.t >= end) { s.t = end; s.phase = 'done'; s.run = { ...fanRun(v0, s.a, DURATION), a: s.a }; sync(); }
      }
      if (canvas.current) draw(canvas.current, c);
      if (now - lastShown > 120) { lastShown = now; sync(); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const draw = (el: HTMLCanvasElement, c: Colors) => {
    const { g, W, H } = prep(el);
    const s = sim.current, st = fanState(v0, s.a, s.t);
    const f = trackFrame(W, FAN_TRACK.lo, FAN_TRACK.hi);
    drawRail(g, f, FAN_TRACK.lo, FAN_TRACK.hi, c);
    const gx = f.px(st.x);
    // the fan: a housing on the glider, its air blowing out the back
    g.strokeStyle = c.soft; g.lineWidth = 1.5;
    g.beginPath(); g.arc(gx, f.railY - 28, 7, 0, Math.PI * 2); g.stroke();
    if (s.a !== 0 && s.phase === 'running') {
      const back = -Math.sign(s.a), ph = (s.t * 9) % 1;
      g.strokeStyle = c.faint; g.lineWidth = 1.2;
      for (const dy of [-5, 0, 5]) { const x1 = gx + back * (12 + ph * 8); g.beginPath(); g.moveTo(x1, f.railY - 28 + dy); g.lineTo(x1 + back * 12, f.railY - 28 + dy); g.stroke(); }
    }
    drawGlider(g, f, gx, s.phase === 'ready' ? v0 : st.v, s.a, c, PXV, PXA);
    if (s.phase !== 'running') {
      const hx = gx + s.a * PXA, hy = f.railY - A_ROW;
      g.fillStyle = c.surf; g.strokeStyle = c.a; g.lineWidth = 2.5;
      g.beginPath(); g.arc(hx, hy, 8, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    // the record: v(t) on the same ruler
    const { tx, vy, left, right } = drawVStrip(g, W, 196, H - 26, STRIP_T, STRIP_V, c);
    if (turnAt !== undefined) {
      g.setLineDash([5, 5]); g.strokeStyle = c.ink; g.lineWidth = 1;
      g.beginPath(); g.moveTo(tx(turnAt), 196); g.lineTo(tx(turnAt), H - 26); g.stroke(); g.setLineDash([]);
      text(g, `turn round at ${turnAt} s`, tx(turnAt) + 6, 210, c.ink, 'left', 12);
    }
    if (s.phase !== 'ready' && s.t > 0) {
      g.save(); g.beginPath(); g.rect(left, 190, right - left, H - 210); g.clip();
      g.strokeStyle = c.v; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(tx(0), vy(v0)); g.lineTo(tx(s.t), vy(st.v)); g.stroke();
      g.restore();
      const run = s.run;
      if (run?.tTurn != null) { g.fillStyle = c.ink; g.beginPath(); g.arc(tx(run.tTurn), vy(0), 4.5, 0, Math.PI * 2); g.fill(); }
      if (run?.bump) text(g, `hit the ${run.bump.side} bumper`, tx(s.t) + 6, vy(Math.max(-STRIP_V + 1, Math.min(STRIP_V - 1, st.v))) + 4, c.warn, 'left', 12, 600);
    }
  };

  const setA = (a: number) => {
    const s = sim.current;
    if (s.phase === 'running') return;
    const next = Math.max(-AMAX, Math.min(AMAX, Math.round(a / SNAP) * SNAP));
    if (next === s.a && s.phase === 'ready') return;
    s.a = next; s.phase = 'ready'; s.t = 0; s.run = null;
    sync(); task.touch();
  };
  const fromPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const el = canvas.current!;
    const f = trackFrame(el.clientWidth, FAN_TRACK.lo, FAN_TRACK.hi);
    setA((local(el, e).px - f.px(FAN_TRACK.x0)) / PXA);
  };
  const run = () => {
    const s = sim.current;
    s.phase = 'running'; s.t = 0; s.t0 = performance.now(); s.run = null;
    sync(); task.touch();
  };

  const st = fanState(v0, shown.a, shown.phase === 'ready' ? 0 : shown.t);
  const r = shown.run;
  const a = signed(shown.a, 2);
  const late = r?.tTurn != null && turnAt !== undefined ? r.tTurn - turnAt : 0;
  const hitNow = Boolean(r && r.tTurn !== null && Math.abs(late) <= tolerance);
  const miss = !r ? 'Run it with this fan setting, then check.'
    : r.tTurn !== null ? `With a = ${a} m/s² it turned round at ${r.tTurn.toFixed(1)} s, ${Math.abs(late).toFixed(1)} s ${late > 0 ? 'late' : 'early'}.`
      : shown.a === 0 ? `With the fan off it coasted at ${Math.abs(v0).toFixed(1)} m/s${r.bump ? ` into the ${r.bump.side} bumper` : ''} and never turned.`
        : shown.a * v0 > 0 ? `With a = ${a} m/s² it sped up${r.bump ? ` and hit the ${r.bump.side} bumper at ${r.bump.t.toFixed(1)} s doing ${r.endSpeed.toFixed(1)} m/s` : ` to ${r.endSpeed.toFixed(1)} m/s`}. It never turned.`
          : r.bump ? `With a = ${a} m/s² it was still slowing, at ${r.endSpeed.toFixed(1)} m/s, when it hit the ${r.bump.side} bumper.`
            : `With a = ${a} m/s² it was still slowing, at ${r.endSpeed.toFixed(1)} m/s, when the run ended. It would turn round at ${turnTime(v0, shown.a)!.toFixed(1)} s${turnAt !== undefined ? `, ${(turnTime(v0, shown.a)! - turnAt).toFixed(1)} s late` : ''}.`;

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" onClick={run} disabled={shown.phase === 'running'} style={{ minWidth: 110 }}>
            {shown.phase === 'done' ? 'Run again' : 'Run'}
          </button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22, flexWrap: 'wrap' }}>
            <Meter label="Velocity" value={signed(shown.phase === 'ready' ? v0 : st.v)} unit="m/s" color={C.velocity} />
            <Meter label="Speed" value={Math.abs(shown.phase === 'ready' ? v0 : st.v).toFixed(1)} unit="m/s" />
            <Meter label="Acceleration" value={a} unit="m/s²" color={C.accel} />
          </span>
        </div>
        {graded && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(hitNow, { a: shown.a, tTurn: r?.tTurn ?? null })} miss={miss} hit={explanation} />}
      </div>}>
      <canvas ref={canvas} tabIndex={0} role="slider" aria-label="Fan acceleration: drag the magenta arrow, or use the arrow keys"
        aria-valuemin={-AMAX} aria-valuemax={AMAX} aria-valuenow={shown.a} aria-valuetext={`${a} metres per second squared`}
        style={{ width: '100%', height: 370, display: 'block', touchAction: 'none', cursor: shown.phase === 'running' ? 'default' : 'ew-resize' }}
        onPointerDown={(e) => { if (local(canvas.current!, e).py > 150) return; sim.current.dragging = true; (e.target as Element).setPointerCapture(e.pointerId); fromPointer(e); }}
        onPointerMove={(e) => { if (sim.current.dragging) fromPointer(e); }}
        onPointerUp={() => { sim.current.dragging = false; }}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowRight' ? SNAP : e.key === 'ArrowLeft' ? -SNAP : 0;
          if (!d) return;
          e.preventDefault(); setA(sim.current.a + d);
        }} />
    </SceneCard>
  );
}
