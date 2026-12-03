import { useEffect, useRef, useState } from 'react';
import { G_EARTH } from '../../lib/physics/dynamics.ts';
import { beltToMatch, dragForce, terminalSpeed } from '../../lib/physics/drag-ch05.ts';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask } from './scene.tsx';
import { advance, cssColors, drawTunnel, freshState, type Flyer, type FlyerState } from './tunnel-ch05.ts';

/**
 * Two flyers share one wind tunnel. The fan is fixed at the speed that holds
 * the heavier one still; the only control is lead on the lighter one's belt.
 *
 * The lighter flyer is also smaller, so the air grips her less at every
 * speed, and the belt she needs is less than the gap in their masses. What
 * has to match is mass per unit of drag area. The plot shows it: the belt
 * raises her weight line until it meets her drag curve at the fan's speed.
 *
 * With `id`, the scene grades itself. Physics: `beltToMatch`, `tunnelAccel` (drag-ch05.ts).
 */
export interface BeltTheFlyerProps {
  id?: string;
  prompt?: string;
  light?: Flyer;
  heavy?: Flyer;
  /** Most lead the belt holds, kg. */
  maxBelt?: number;
  /** How far from the right belt still counts, kg. */
  tolerance?: number;
  explanation?: string;
}

export default function BeltTheFlyer({
  id, prompt, light = { label: 'Ana', mass: 55, cdA: 0.36 }, heavy = { label: 'Ben', mass: 85, cdA: 0.45 },
  maxBelt = 40, tolerance = 1, explanation,
}: BeltTheFlyerProps) {
  const task = useTask(id, 'belt-the-flyer');
  const canvas = useRef<HTMLCanvasElement>(null);
  const belt = useRef(0);
  const states = useRef<FlyerState[]>([freshState(), freshState()]);
  const [b, setB] = useState(0);
  const [, setTick] = useState(0);
  const air = terminalSpeed(heavy.mass, heavy.cdA);
  const need = beltToMatch(light, heavy);

  const restart = () => { states.current = [freshState(), freshState()]; task.touch(); };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0, scroll = 0;
    const col = cssColors();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      scroll += air * dt;
      const lit = { ...light, mass: light.mass + belt.current, note: belt.current > 0 ? `+${belt.current.toFixed(1)} kg` : undefined };
      advance(states.current[0], lit, air, dt);
      advance(states.current[1], heavy, air, dt);
      if (canvas.current) drawTunnel(canvas.current, col, air, [lit, heavy], states.current, scroll);
      if (now - lastShown > 120) { lastShown = now; setTick((t) => t + 1); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const W = (light.mass + b) * G_EARTH, D = dragForce(air, light.cdA);
  const hitNow = Math.abs(b - need) <= tolerance;
  const miss = `With ${b.toFixed(1)} kg on the belt ${light.label} weighs ${W.toFixed(0)} N, and air at ${air.toFixed(1)} m/s pushes her with ${D.toFixed(0)} N: she ${D > W ? 'rises' : 'sinks'}.`;
  const drift = states.current[0].v;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
          <Meter label="Fan, fixed" value={air.toFixed(1)} unit="m/s" color={C.velocity} />
          <Meter label={`${light.label}: drag, against weight`} value={`${D.toFixed(0)} / ${W.toFixed(0)}`} unit="N" color={C.force} />
          <Meter label={`${light.label} moves`} value={Math.abs(drift) < 0.05 ? 'still' : `${Math.abs(drift).toFixed(1)} ${drift > 0 ? 'up' : 'down'}`} unit={Math.abs(drift) < 0.05 ? '' : 'm/s'} color={C.position} />
          <button type="button" className="anth-btn" style={{ marginLeft: 'auto' }} onClick={restart}>Back to the middle</button>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(hitNow, { b })} miss={miss} hit={explanation} />}
      </div>}>
      <canvas ref={canvas} style={{ width: '100%', height: 340, display: 'block' }}
        aria-label={`A wind tunnel at ${air.toFixed(1)} metres per second with ${light.label} carrying ${b.toFixed(1)} kilograms of lead and ${heavy.label}.`} />
      <Stage x={[0, maxBelt]} y={[-1, 1]} height={78} axes={{ x: `lead on ${light.label}'s belt (kg)`, xTicks: [0, 10, 20, 30, 40].filter((v) => v <= maxBelt), yTicks: [] }} label="Belt control">
        {(s) => <Handle s={s} at={[b, 0]} step={0.5} color={C.force} label="Lead on the belt: drag left or right"
          clamp={(q) => [Math.min(maxBelt, Math.max(0, q[0])), 0]}
          onChange={(q) => { const nb = Math.round(q[0] * 2) / 2; belt.current = nb; setB(nb); task.touch(); }} />}
      </Stage>
    </SceneCard>
  );
}
