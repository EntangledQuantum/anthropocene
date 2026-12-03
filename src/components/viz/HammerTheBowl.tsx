import { useState } from 'react';
import {
  BOWL_STEEL, ballRadius, bowlCapacity, bowlDraft, bowlInnerRadius, solidDomeRadius,
} from '../../lib/physics/flotation.ts';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';
import { WATER_FILL, WATER_LINE } from './fluid-kit.tsx';

/**
 * Two kilograms of steel twice over: a ball on the floor of a tank, and the
 * same steel as a bowl you beat out by dragging its rim. Wider means a
 * thinner wall and more room inside. While the bowl, full to its rim, would
 * push aside less water than its 2 kg, the water pours in and it lies on the
 * floor beside the ball; past that it floats, rim up, and rides higher.
 *
 * Graded with `id`: find the narrowest bowl that floats (rim ≤ 1 cm clear).
 * Physics: `bowlDraft` / `bowlCapacity` in flotation.ts.
 */
export interface HammerTheBowlProps {
  id?: string;
  prompt?: string;
  explanation?: string;
}

const M = BOWL_STEEL;
const R_MIN = solidDomeRadius(M);
const R_MAX = 0.16;
const FLOOR = -0.25;
const BALL = ballRadius(M);
const BX = 0.06; // bowl centre, m

function bowlPath(s: StageApi, R: number, Rin: number): string {
  const r = s.len(R), ri = s.len(Rin), y = s.sy(0);
  const outer = `M${s.sx(BX - R)},${y}A${r},${r} 0 0 0 ${s.sx(BX + R)},${y}`;
  return Rin < 1e-4 ? `${outer}Z` : `${outer}L${s.sx(BX + Rin)},${y}A${ri},${ri} 0 0 1 ${s.sx(BX - Rin)},${y}Z`;
}

export default function HammerTheBowl({ id, prompt, explanation }: HammerTheBowlProps) {
  const task = useTask(id, 'hammer-the-bowl');
  const [R, setR] = useState(R_MIN);
  const Rin = bowlInnerRadius(M, R);
  const draft = bowlDraft(M, R);
  const floats = draft !== null;
  const rimY = floats ? R - draft : FLOOR + R; // world y of the rim
  const clear = floats ? R - draft : 0;
  const cap = bowlCapacity(R);
  const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;

  const miss = !floats
    ? `Full to its rim, this ${cm(2 * R)} bowl pushes aside ${cap.toFixed(2)} kg of water, less than its ${M.toFixed(2)} kg of steel, so the water pours in.`
    : `It floats with its rim ${cm(clear)} clear of the water. A narrower bowl would still float.`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label="Bowl across" value={cm(2 * R)} />
          <Meter label="Steel, ball or bowl" value={M.toFixed(2)} unit="kg" />
          <Meter label="Water it pushes aside, full to the rim" value={cap.toFixed(2)} unit="kg" color={C.position} />
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(floats && clear <= 0.01, { R })}
          miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-0.3, 0.3]} y={[FLOOR - 0.02, 0.1]} height={300} equal
        label={`A 2 kg steel ball on the floor, and the same steel as a bowl ${cm(2 * R)} across, ${floats ? `floating with its rim ${cm(clear)} clear` : 'sunk, full of water'}.`}>
        {(s) => {
          const shift = s.sy(rimY) - s.sy(0);
          return <>
            <rect x={s.sx(-0.27)} y={s.sy(0)} width={s.len(0.54)} height={s.sy(FLOOR) - s.sy(0)} fill={WATER_FILL} />
            <line x1={s.sx(-0.27)} x2={s.sx(0.27)} y1={s.sy(0)} y2={s.sy(0)} stroke={WATER_LINE} strokeWidth={2} />
            <path d={`M${s.sx(-0.27)},${s.sy(0.07)}V${s.sy(FLOOR)}H${s.sx(0.27)}V${s.sy(0.07)}`} fill="none" stroke={C.soft} strokeWidth={3} />
            {/* the ball */}
            <circle cx={s.sx(-0.19)} cy={s.sy(FLOOR + BALL)} r={s.len(BALL)} fill={C.soft} stroke={C.ink} strokeWidth={1.5} />
            <text x={s.sx(-0.19)} y={s.sy(FLOOR + 2 * BALL) - 8} textAnchor="middle" fontSize={12} fill={C.ink}>ball, 2.00 kg</text>
            {/* the bowl: the group slides between the surface and the floor */}
            <g style={{ transform: `translateY(${shift.toFixed(1)}px)`, transition: 'transform 0.7s ease-in-out' }}>
              <path d={`M${s.sx(BX - Rin)},${s.sy(0)}A${s.len(Rin)},${s.len(Rin)} 0 0 0 ${s.sx(BX + Rin)},${s.sy(0)}Z`}
                fill={floats ? 'var(--color-surface)' : WATER_FILL} />
              <path d={bowlPath(s, R, Rin)} fill={C.soft} stroke={C.ink} strokeWidth={1.5} />
              <Handle s={s} at={[BX + R, 0]} color={C.ink} step={0.002} label="Rim of the bowl: drag out to beat it wider"
                clamp={(p) => [Math.min(R_MAX, Math.max(R_MIN, p[0] - BX)), 0]}
                onChange={(p) => { setR(p[0]); task.touch(); }} />
            </g>
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Fresh water · both are 2.00 kg of steel, 255 cm³ · a wider bowl has a thinner wall
      </p>
    </SceneCard>
  );
}

