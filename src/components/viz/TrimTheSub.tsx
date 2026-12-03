import { useEffect, useRef, useState } from 'react';
import { G, RHO_WATER } from '../../lib/physics/fluids.ts';
import { MODEL_SUB, SUB_TANK_DEPTH, diveStep, neutralBallast, subBuoyancy, subVolume, type Dive } from '../../lib/physics/flotation.ts';
import { Arrow, C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';
import { WATER_FILL, WATER_LINE } from './fluid-kit.tsx';

/**
 * A model submarine in a deep glass tank, and two buttons: Flood lets water
 * into its ballast tank, Blow pushes it out. A tap moves 10 g; holding runs
 * the pump. Light, it bobs at the surface with part of its hull out; heavy,
 * it sinks to the floor. Only at one ballast does it stay where it is, and
 * then it stays at *any* depth: once the hull is under, the water's push no
 * longer changes, so nothing pulls it back to a preferred one.
 *
 * Graded with `id`: hover clear of the surface and the floor, within 15 g of
 * neutral. Physics: `diveStep` / `neutralBallast` in flotation.ts.
 */
export interface TrimTheSubProps {
  id?: string;
  prompt?: string;
  explanation?: string;
}

const S = MODEL_SUB, FLOOR = SUB_TANK_DEPTH;
const NEUTRAL = neutralBallast(S);
const TOL = 0.015;
const TAP = 0.01, RATE = 0.25, TANK_MAX = 3.0; // kg, kg/s, kg
const START = 0.5;
const DT = 1 / 240;
const PER_N = 0.004;   // arrow metres per newton
const DISPLACED = RHO_WATER * subVolume(S);

const restTop = (ballast: number) => -(S.height - (S.hullMass + ballast) / (RHO_WATER * S.length * S.beam));

export default function TrimTheSub({ id, prompt, explanation }: TrimTheSubProps) {
  const task = useTask(id, 'trim-the-sub');
  const ballast = useRef(START);
  const dive = useRef<Dive>({ top: restTop(START), v: 0 });
  const pump = useRef(0); // +1 flooding, −1 blowing, 0 off
  const holdTimer = useRef<number | undefined>(undefined);
  const stage = useRef<StageApi | null>(null);
  const hull = useRef<SVGGElement>(null), tankWater = useRef<SVGRectElement>(null);
  const [shown, setShown] = useState({ ballast: START, top: restTop(START), v: 0 });

  const paint = () => {
    const s = stage.current;
    if (!s) return;
    hull.current?.setAttribute('transform', `translate(0,${(s.sy(-dive.current.top) - s.sy(0)).toFixed(2)})`);
    const f = ballast.current / TANK_MAX, h = s.len(0.08);
    tankWater.current?.setAttribute('y', (s.sy(-0.1) - h * f).toFixed(2));
    tankWater.current?.setAttribute('height', (h * f).toFixed(2));
  };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (pump.current) ballast.current = Math.min(TANK_MAX, Math.max(0, ballast.current + pump.current * RATE * dt));
      for (let k = 0; k < Math.round(dt / DT); k++) dive.current = diveStep(S, ballast.current, dive.current, DT, FLOOR);
      paint();
      if (now - lastShown > 120) {
        lastShown = now;
        setShown({ ballast: ballast.current, top: dive.current.top, v: dive.current.v });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const press = (dir: 1 | -1) => {
    ballast.current = Math.min(TANK_MAX, Math.max(0, ballast.current + dir * TAP));
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => { pump.current = dir; }, 350);
    task.touch();
  };
  const release = () => { window.clearTimeout(holdTimer.current); pump.current = 0; };

  const b = shown.ballast, top = shown.top, total = S.hullMass + b;
  const onFloor = top >= FLOOR - S.height - 0.002;
  const under = top > 0.005;
  const off = (total - DISPLACED) * 1000;
  const cms = `${Math.abs(shown.v * 100).toFixed(1)} cm/s`;
  const ok = Math.abs(b - NEUTRAL) <= TOL && under && !onFloor;
  const miss = !under
    ? `It floats with ${((-top) * 100).toFixed(1)} cm of hull above the water: sub and ballast weigh ${total.toFixed(2)} kg, less than the ${DISPLACED.toFixed(2)} kg of water the hull pushes aside once it is under.`
    : onFloor
      ? off > TOL * 1000
        ? `It rests on the floor: sub and ballast weigh ${total.toFixed(2)} kg, more than the ${DISPLACED.toFixed(2)} kg of water it pushes aside.`
        : 'It rests on the floor, balanced but not hovering. Blow a little to lift it off, then trim it.'
      : `It is ${Math.abs(off).toFixed(0)} g ${off > 0 ? 'heavier' : 'lighter'} than the water it pushes aside, and ${shown.v > 0 ? 'sinking' : 'rising'} at ${cms}.`;

  const btn = (dir: 1 | -1, text: string) => (
    <button type="button" className="anth-btn" style={{ touchAction: 'none' }}
      onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); press(dir); }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(dir); release(); } }}>
      {text}
    </button>
  );

  const W = S.length, H = S.height;
  const weightN = total * G, pushN = subBuoyancy(S, top);
  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {btn(1, 'Flood')}
          {btn(-1, 'Blow')}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22, flexWrap: 'wrap' }}>
            <Meter label="Ballast water" value={(b * 1000).toFixed(0)} unit="g" />
            <Meter label="Depth of its top" value={Math.max(0, top).toFixed(2)} unit="m" color={C.position} />
            <Meter label={Math.abs(shown.v) < 0.0005 ? 'Drift' : shown.v > 0 ? 'Sinking' : 'Rising'} value={(Math.abs(shown.v) * 100).toFixed(1)} unit="cm/s" color={C.velocity} />
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(ok, { ballast: b, top })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-0.8, 0.8]} y={[-FLOOR - 0.03, 0.1]} height={300} equal
        label={`A model submarine, its top ${top > 0 ? `${top.toFixed(2)} m under` : 'at'} the surface, carrying ${(b * 1000).toFixed(0)} g of ballast water.`}>
        {(s) => { stage.current = s; return <>
          <rect x={s.sx(-0.78)} y={s.sy(0)} width={s.len(1.56)} height={s.sy(-FLOOR) - s.sy(0)} fill={WATER_FILL} />
          <line x1={s.sx(-0.78)} x2={s.sx(0.78)} y1={s.sy(0)} y2={s.sy(0)} stroke={WATER_LINE} strokeWidth={2} />
          <path d={`M${s.sx(-0.78)},${s.sy(0.08)}V${s.sy(-FLOOR)}H${s.sx(0.78)}V${s.sy(0.08)}`} fill="none" stroke={C.soft} strokeWidth={3} />
          {[0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((d) => <g key={d}>
            <line x1={s.sx(-0.78)} x2={s.sx(-0.74)} y1={s.sy(-d)} y2={s.sy(-d)} stroke={C.faint} />
            <text x={s.sx(-0.73)} y={s.sy(-d) + 4} fontSize={11} fill={C.faint} fontFamily="var(--font-mono)">{d.toFixed(1)} m</text>
          </g>)}
          <g ref={hull}>
            <rect x={s.sx(-W / 2)} y={s.sy(0)} width={s.len(W)} height={s.len(H)} rx={s.len(H / 2)} fill={C.surface} stroke={C.ink} strokeWidth={2} />
            <rect x={s.sx(0.03)} y={s.sy(-0.02)} width={s.len(0.18)} height={s.len(0.08)} fill="none" stroke={C.faint} strokeWidth={1.2} />
            <rect ref={tankWater} x={s.sx(0.03)} y={s.sy(-0.1)} width={s.len(0.18)} height={0} fill={WATER_LINE} opacity={0.55} />
            <text x={s.sx(0.015)} y={s.sy(-0.06) + 4} textAnchor="end" fontSize={11} fill={C.faint}>ballast</text>
            <Arrow s={s} from={[-0.15, -H / 2]} to={[-0.15, -H / 2 - weightN * PER_N]} color={C.force} width={3} label="weight" labelSide={-1} />
            <Arrow s={s} from={[-0.21, -H / 2]} to={[-0.21, -H / 2 + pushN * PER_N]} color={C.force} width={3} label="water's push" labelSide={1} />
          </g>
        </>; }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Fresh water · sealed hull 50 × 12 × 10 cm, 6.0 litres · hull and machinery 4.00 kg · a tap moves 10 g of water, a hold runs the pump
      </p>
    </SceneCard>
  );
}
