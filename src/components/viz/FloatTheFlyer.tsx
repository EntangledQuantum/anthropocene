import { useEffect, useRef, useState } from 'react';
import { G_EARTH } from '../../lib/physics/dynamics.ts';
import { dragForce, terminalSpeed } from '../../lib/physics/drag-ch05.ts';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask } from './scene.tsx';
import { AIR_MAX, advance, cssColors, drawTunnel, freshState, type Flyer, type FlyerState } from './tunnel-ch05.ts';

/**
 * A flyer in a vertical wind tunnel, and one control: the fan.
 *
 * The air rises past her; the drag it exerts grows with the square of its
 * speed, and her weight does not change. Too little air and she sinks onto
 * the mesh, too much and she is pinned to the net. The one speed where drag
 * equals weight is her terminal speed, and the companion plot shows it as the
 * point where her drag curve crosses her weight line.
 *
 * With `id`, the scene grades itself: set the fan so the (single) flyer hangs still.
 * Physics: `tunnelAccel`, `dragForce`, `terminalSpeed` from drag-ch05.ts.
 */
export interface FloatTheFlyerProps {
  id?: string;
  prompt?: string;
  flyer?: Flyer;
  /** Fan speed at the start, m/s. */
  start?: number;
  /** How far from her terminal speed still counts, m/s. */
  tolerance?: number;
  explanation?: string;
}

export default function FloatTheFlyer({
  id, prompt, flyer = { label: 'Mia', mass: 70, cdA: 0.42 }, start = 30, tolerance = 0.6, explanation,
}: FloatTheFlyerProps) {
  const flyers = [flyer];
  const task = useTask(id, 'float-the-flyer');
  const canvas = useRef<HTMLCanvasElement>(null);
  const air = useRef(start);
  const states = useRef<FlyerState[]>([freshState()]);
  const [u, setU] = useState(start);
  const [, setTick] = useState(0);

  const restart = () => { states.current = [freshState()]; task.touch(); };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0, scroll = 0;
    const col = cssColors();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      scroll += air.current * dt;
      advance(states.current[0], flyer, air.current, dt);
      if (canvas.current) drawTunnel(canvas.current, col, air.current, flyers, states.current, scroll);
      if (now - lastShown > 120) { lastShown = now; setTick((t) => t + 1); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const vt = terminalSpeed(flyer.mass, flyer.cdA);
  const W = flyer.mass * G_EARTH, D = dragForce(u, flyer.cdA);
  const drift = states.current[0].v;
  const hitNow = Math.abs(u - vt) <= tolerance;
  const miss = `At ${u.toFixed(1)} m/s the air pushes ${D.toFixed(0)} N up against ${W.toFixed(0)} N of weight: she ${D < W ? 'sinks' : 'rises'}.`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
          <Meter label="Air speed" value={u.toFixed(1)} unit="m/s" color={C.velocity} />
          <Meter label="Drag, against weight" value={`${D.toFixed(0)} / ${W.toFixed(0)}`} unit="N" color={C.force} />
          <Meter label={`${flyer.label} moves`} value={`${Math.abs(drift) < 0.05 ? 'still' : `${Math.abs(drift).toFixed(1)} ${drift > 0 ? 'up' : 'down'}`}`} unit={Math.abs(drift) < 0.05 ? '' : 'm/s'} color={C.position} />
          <button type="button" className="anth-btn" style={{ marginLeft: 'auto' }} onClick={restart}>Back to the middle</button>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(hitNow, { u })} miss={miss} hit={explanation} />}
      </div>}>
      <canvas ref={canvas} style={{ width: '100%', height: 340, display: 'block' }}
        aria-label={`A wind tunnel blowing air up at ${u.toFixed(1)} metres per second past ${flyer.label}, ${flyer.mass} kilograms.`} />
      <Stage x={[0, AIR_MAX]} y={[-1, 1]} height={78} axes={{ x: 'fan: air speed (m/s)', xTicks: [0, 20, 40, 60, 80], yTicks: [] }} label="Fan control">
        {(s) => <Handle s={s} at={[u, 0]} step={0.1} color={C.velocity} label="Fan speed: drag left or right"
          clamp={(q) => [Math.min(AIR_MAX, Math.max(0, q[0])), 0]}
          onChange={(q) => { const nu = Math.round(q[0] * 10) / 10; air.current = nu; setU(nu); task.touch(); }} />}
      </Stage>
    </SceneCard>
  );
}
