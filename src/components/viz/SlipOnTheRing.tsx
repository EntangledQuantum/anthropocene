import { useRef, useState } from 'react';
import {
  BEARING_FIT as FIT, BEARING_RING as RING, boreAt, clearanceAt, fitOutcome, gripOf, outerAt, ringStep,
} from '../../lib/physics/expansion.ts';
import { C, CheckBar, Meter, SceneCard, Stage, useTask } from './scene.tsx';
import { HOT, Thermometer, useSim } from './heat-kit-ch17.tsx';

/**
 * A steel ring seen end-on, on an induction heater, with (optionally) the end
 * of the steel axle it has to go onto. Hold the heater and the whole ring
 * grows, the hole with it: the dashed circles are its cold size. Every size
 * is drawn true except its change from cold, which is drawn 200× larger, so
 * 30 µm reads as 3 mm.
 *
 * With `axle` the axle shows in the hole; where it is fatter than the bore the
 * overlap glows. With `id`, the Check button is "Slide it on": the ring must
 * clear the axle by 10 µm and never have passed 125 °C. Once on, it cools and
 * grips. Physics: expansion.ts (`boreAt`, `fitOutcome`, `ringStep`).
 */
export interface SlipOnTheRingProps {
  id?: string;
  prompt?: string;
  axle?: boolean;
  explanation?: string;
}

const EXAG = 200;
const T_CAP = 160;           // the heater's own cut-out, °C
const SPEED_ON_AXLE = 4;     // the cooling on the axle is played this much faster again

export default function SlipOnTheRing({ id, prompt, axle = true, explanation }: SlipOnTheRingProps) {
  const graded = Boolean(id && axle);
  const task = useTask(graded ? id : undefined, 'slip-on-the-ring');
  const T = useRef(FIT.T0);
  const hottest = useRef(FIT.T0);
  const heating = useRef(false);
  const [on, setOn] = useState(false);
  const [mounted, setMounted] = useState(false);

  useSim((dt) => {
    const before = T.current;
    const lit = heating.current && T.current < T_CAP && !mounted;
    T.current = ringStep(T.current, lit, dt * (mounted ? SPEED_ON_AXLE : 1), RING);
    hottest.current = Math.max(hottest.current, T.current);
    return Math.abs(T.current - before) > 1e-3;
  });

  const heat = (v: boolean) => { heating.current = v; setOn(v); if (v) task.touch(); };
  const reset = () => { T.current = FIT.T0; hottest.current = FIT.T0; heat(false); setMounted(false); task.touch(); };

  const Tn = T.current;
  const free = boreAt(FIT, Tn);
  const bore = mounted ? Math.max(free, FIT.shaft) : free;
  const gripping = mounted && free < FIT.shaft;
  const outcome = fitOutcome(FIT, Tn, hottest.current);
  const clr = clearanceAt(FIT, Tn) * 1000;
  const spoiled = graded && hottest.current > FIT.Tmax;

  const slide = () => {
    heat(false);
    const ok = outcome === 'slides';
    if (ok) setMounted(true);
    task.check(ok, { T: Tn, hottest: hottest.current });
  };

  // drawn radii, mm: true cold size plus 200× its change
  const draw = (d0: number, d: number) => (d0 + EXAG * (d - d0)) / 2;
  const rIn = draw(FIT.bore, bore), rOut = draw(FIT.outer, outerAt(FIT, Tn));
  const rAxle = draw(FIT.bore, FIT.shaft);
  const glow = Math.min(0.5, Math.max(0, (Tn - FIT.T0) / (T_CAP - FIT.T0)) * 0.5);
  const cx = -20, cy = 4;

  const miss = outcome === 'spoiled'
    ? `The ring reached ${hottest.current.toFixed(0)} °C, ${(hottest.current - FIT.Tmax).toFixed(0)} °C past the ${FIT.Tmax} °C limit, and its hardened steel has softened. Fetch a new ring.`
    : outcome === 'jams'
      ? `At ${Tn.toFixed(0)} °C the bore is ${bore.toFixed(3)} mm, ${(-clr).toFixed(0)} µm narrower than the ${FIT.shaft.toFixed(3)} mm axle. The ring will not start on.`
      : `At ${Tn.toFixed(0)} °C the bore clears the axle by only ${clr.toFixed(0)} µm. The ring cools against the axle as it goes and seizes partway on. It needs ${(FIT.play * 1000).toFixed(0)} µm.`;

  const annulus = (r1: number, r2: number, s: { sx: (v: number) => number; sy: (v: number) => number; len: (v: number) => number }) => {
    const x = s.sx(cx), y = s.sy(cy), a = s.len(r1), b = s.len(r2);
    return `M${x - a},${y}a${a},${a} 0 1,0 ${2 * a},0a${a},${a} 0 1,0 ${-2 * a},0Z M${x - b},${y}a${b},${b} 0 1,0 ${2 * b},0a${b},${b} 0 1,0 ${-2 * b},0Z`;
  };

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" disabled={mounted || spoiled}
            style={{ padding: '10px 20px', fontSize: 15, borderColor: on ? HOT : undefined, color: on ? HOT : undefined }}
            onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); heat(true); }}
            onPointerUp={() => heat(false)} onPointerCancel={() => heat(false)}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); heat(true); } }}
            onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') heat(false); }}>
            {on ? 'Heating…' : 'Hold to heat the ring'}
          </button>
          {(spoiled || mounted || !graded) && <button type="button" className="anth-btn" onClick={reset}>
            {mounted ? 'Take it off, start again' : spoiled ? 'Fetch a new ring' : 'Let it cool'}
          </button>}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22, flexWrap: 'wrap' }}>
            {!axle && <Meter label="Outside" value={outerAt(FIT, Tn).toFixed(3)} unit="mm" />}
            <Meter label="Hole" value={bore.toFixed(3)} unit="mm" color={C.position} />
            {axle && <Meter label="Axle" value={FIT.shaft.toFixed(3)} unit="mm" />}
          </span>
        </div>
        {graded && <CheckBar verdict={task.verdict} done={task.done} label="Slide it on" onCheck={slide} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-100, 100]} y={[-58, 52]} height={330} equal
        label={`A steel ring at ${Tn.toFixed(0)} degrees, hole ${bore.toFixed(3)} millimetres${axle ? `, axle ${FIT.shaft.toFixed(3)} millimetres` : ''}.`}>
        {(s) => <>
          {/* the ring, tinted as it heats */}
          <path d={annulus(rOut, rIn, s)} fillRule="evenodd" fill="var(--color-raised)" stroke={C.soft} strokeWidth={2} />
          <path d={annulus(rOut, rIn, s)} fillRule="evenodd" fill={HOT} opacity={glow} />
          {/* its cold size */}
          {[FIT.outer / 2, FIT.bore / 2].map((r) => (
            <circle key={r} cx={s.sx(cx)} cy={s.sy(cy)} r={s.len(r)} fill="none" stroke={C.faint} strokeWidth={1.2} strokeDasharray="5 5" />
          ))}
          {axle && <g>
            <circle cx={s.sx(cx)} cy={s.sy(cy)} r={s.len(rAxle)} fill="var(--color-abyss)" stroke={C.ink} strokeWidth={1.5} />
            {rAxle > rIn && <path d={annulus(rAxle, rIn, s)} fillRule="evenodd" fill={gripping ? C.ok : C.warn} opacity={0.55} />}
            <text x={s.sx(cx)} y={s.sy(cy) + 5} textAnchor="middle" fontSize={13} fill={C.soft}>
              {mounted ? (gripping ? 'on, and gripping' : 'on the axle') : 'axle end'}
            </text>
          </g>}
          {!axle && <text x={s.sx(cx)} y={s.sy(cy) + 5} textAnchor="middle" fontSize={13} fill={C.position}>hole</text>}
          <text x={s.sx(cx + rOut + 4)} y={s.sy(cy + rOut * 0.75)} fontSize={13} fill={C.soft}>steel ring</text>
          {/* the heater coil under it */}
          <rect x={s.sx(cx - 30)} y={s.sy(-50)} width={s.len(60)} height={8} rx={3} fill={C.surface} stroke={on && !mounted ? HOT : C.soft} strokeWidth={1.5} />
          <text x={s.sx(cx)} y={s.sy(-50) + 22} textAnchor="middle" fontSize={12} fill={on && !mounted ? HOT : C.faint}>heater {on && !mounted ? 'on' : 'off'}</text>
          <Thermometer x={s.sx(62)} y={s.sy(-42)} h={200} T={Tn} lo={0} hi={T_CAP} step={20} label="ring" />
          {graded && <g>
            <line x1={s.sx(62) - 22} x2={s.sx(62) + 6} y1={s.sy(-42) - 10 - (FIT.Tmax / T_CAP) * 200} y2={s.sy(-42) - 10 - (FIT.Tmax / T_CAP) * 200} stroke={C.warn} strokeWidth={2} />
            <text x={s.sx(62) - 26} y={s.sy(-42) - 6 - (FIT.Tmax / T_CAP) * 200} textAnchor="end" fontSize={12} fill={C.warn}>limit {FIT.Tmax} °C</text>
          </g>}
          {gripping && <text x={s.sx(cx)} y={s.sy(cy - rOut - 6)} textAnchor="middle" fontSize={13} fill={C.ok}>
            it would be {free.toFixed(3)} mm; the axle holds it at {FIT.shaft.toFixed(3)}: {(gripOf(FIT) * 1000).toFixed(0)} µm of grip at {FIT.T0} °C
          </text>}
        </>}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Steel ring, {FIT.outer} mm across, {FIT.bore.toFixed(3)} mm hole when cold · dashed: its size at {FIT.T0} °C · change in size drawn {EXAG}× larger{axle ? ' · glow: where the axle overlaps the ring' : ''}
      </p>
    </SceneCard>
  );
}
