import { useEffect, useRef, useState } from 'react';
import { holdScore, springGlider, trend, type HoldSample } from '../../lib/physics/signs-ch02.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';
import { prep, readColors, text, type Colors } from './line-canvas.ts';
import { drawGlider, drawRail, drawVStrip, signed, trackFrame } from './airtrack-ch02.ts';

/**
 * The air-track glider again, now held between two springs: pulled aside and
 * let go, it swings back and forth for two full swings. The learner holds one
 * button whenever they judge it to be speeding up. The acceleration changes
 * every instant, so no constant-a formula helps; only the test "do the arrows
 * agree?" does. Under the v(t) strip, a bar records when they held, and when
 * the run is over a second bar shows when it really was speeding up.
 *
 * Graded with `id`: agreement of at least `pass`, judged outside a short
 * reaction-time window after each switch (`holdScore`).
 * Physics: `springGlider`, `trend`, `holdScore` from src/lib/physics/signs-ch02.ts.
 */
export interface HoldWhileSpeedingProps {
  id?: string;
  prompt?: string;
  /** Fraction of the judged time the button must agree with the motion. */
  pass?: number;
  explanation?: string;
}

type Phase = 'ready' | 'running' | 'done';
const A = 5, PERIOD = 6, OMEGA = (2 * Math.PI) / PERIOD, DURATION = 2 * PERIOD, LO = -8, HI = 8, PXV = 11, PXA = 14;
const speedingAt = (t: number) => { const s = springGlider(A, OMEGA, t); return trend(s.v, s.a) === 'speeding up'; };

export default function HoldWhileSpeeding({ id, prompt, pass = 0.8, explanation }: HoldWhileSpeedingProps) {
  const task = useTask(id, 'hold-while-speeding');
  const canvas = useRef<HTMLCanvasElement>(null);
  const sim = useRef({ phase: 'ready' as Phase, t: 0, t0: 0, held: false, samples: [] as HoldSample[] });
  const [shown, setShown] = useState({ phase: 'ready' as Phase, t: 0, held: false, score: null as ReturnType<typeof holdScore> | null });
  const sync = () => {
    const s = sim.current;
    setShown({ phase: s.phase, t: s.t, held: s.held, score: s.phase === 'done' ? holdScore(s.samples, speedingAt) : null });
  };

  useEffect(() => {
    let raf = 0, lastShown = 0;
    const c = readColors();
    const frame = (now: number) => {
      const s = sim.current;
      if (s.phase === 'running') {
        s.t = Math.min(DURATION, (now - s.t0) / 1000);
        s.samples.push({ t: s.t, held: s.held });
        if (s.t >= DURATION) { s.phase = 'done'; s.held = false; sync(); }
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
    const s = sim.current, st = springGlider(A, OMEGA, s.t);
    const f = trackFrame(W, LO, HI);
    drawRail(g, f, LO, HI, c, 2);
    const gx = f.px(st.x), y = f.railY - 11;
    // two springs, wall to glider
    for (const [x0, x1] of [[f.px(LO) + 3, gx - 26], [gx + 26, f.px(HI) - 3]]) {
      const n = 14;
      g.strokeStyle = c.soft; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, y);
      for (let i = 1; i < n; i++) g.lineTo(x0 + ((x1 - x0) * i) / n, y + (i % 2 ? -6 : 6));
      g.lineTo(x1, y); g.stroke();
    }
    drawGlider(g, f, gx, st.v, st.a, c, PXV, PXA);

    const top = 196, bot = H - 90;
    const { tx, vy, left, right } = drawVStrip(g, W, top, bot, DURATION, 6, c);
    if (s.t > 0) {
      g.strokeStyle = c.v; g.lineWidth = 2.5; g.beginPath();
      for (let t = 0; t <= s.t; t += 0.02) { const p = [tx(t), vy(springGlider(A, OMEGA, t).v)] as const; t ? g.lineTo(...p) : g.moveTo(...p); }
      g.stroke();
    }
    // the record of the button, and once the run is over, the truth beside it
    for (const [ry, label] of [[H - 47, 'you held the button'], [H - 17, s.phase === 'done' ? 'it was speeding up' : 'it was speeding up (shown after the run)']] as const) {
      text(g, label, left, ry - 9, c.faint, 'left', 12);
      g.strokeStyle = c.grid; g.lineWidth = 1; g.beginPath(); g.moveTo(left, ry); g.lineTo(right, ry); g.stroke();
    }
    // merged runs, so each held stretch is one solid bar
    const bars = (on: (i: number) => boolean, at: (i: number) => number, n: number, yTop: number, col: string) => {
      g.fillStyle = col;
      let from = -1;
      for (let i = 0; i <= n; i++) {
        const lit = i < n && on(i);
        if (lit && from < 0) from = i;
        if (!lit && from >= 0) { g.fillRect(tx(at(from)), yTop, tx(at(i)) - tx(at(from)), 10); from = -1; }
      }
    };
    const smp = s.samples;
    bars((i) => smp[i].held, (i) => smp[Math.min(i, smp.length - 1)].t, smp.length - 1, H - 52, c.ink);
    if (s.phase === 'done') bars((i) => speedingAt(i * 0.02 + 0.01), (i) => i * 0.02, Math.round(DURATION / 0.02), H - 22, c.ok);
  };

  const start = () => {
    const s = sim.current;
    s.phase = 'running'; s.t = 0; s.t0 = performance.now(); s.samples = [{ t: 0, held: s.held }];
    sync(); task.touch();
  };
  const hold = (on: boolean) => { sim.current.held = on && sim.current.phase === 'running'; sync(); };

  const st = springGlider(A, OMEGA, shown.t);
  const sc = shown.score;
  const hitNow = Boolean(sc && sc.agreement >= pass);
  const miss = shown.phase !== 'done' ? 'Let it go and judge the whole run, then check.'
    : `You held for ${sc!.heldSpeeding.toFixed(1)} s of the ${sc!.speeding.toFixed(1)} s it spent speeding up, and for ${sc!.heldSlowing.toFixed(1)} s while it was slowing down.`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" onClick={start} disabled={shown.phase === 'running'}>
            {shown.phase === 'ready' ? 'Let go' : 'Pull it back and let go'}
          </button>
          <button type="button" className="anth-btn" disabled={shown.phase !== 'running'}
            style={{ padding: '10px 20px', fontSize: 15, borderColor: shown.held ? C.ok : undefined, color: shown.held ? C.ok : undefined }}
            onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); hold(true); }}
            onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hold(true); } }}
            onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') hold(false); }}>
            {shown.held ? 'Speeding up…' : 'Hold while speeding up'}
          </button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22, flexWrap: 'wrap' }}>
            <Meter label="Velocity" value={signed(st.v)} unit="m/s" color={C.velocity} />
            <Meter label="Acceleration" value={signed(st.a)} unit="m/s²" color={C.accel} />
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(hitNow, sc ?? undefined)} miss={miss} hit={explanation} />}
      </div>}>
      <canvas ref={canvas} style={{ width: '100%', height: 400, display: 'block' }}
        aria-label={`Glider between two springs at ${st.x.toFixed(1)} metres, velocity ${st.v.toFixed(1)} metres per second${shown.held ? '; you are holding' : ''}.`} />
    </SceneCard>
  );
}
