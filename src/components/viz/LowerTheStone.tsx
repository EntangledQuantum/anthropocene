import { useState } from 'react';
import { G } from '../../lib/physics/fluids.ts';
import { GRANITE_BLOCK, SCALE_BEAKER, scaleReadings } from '../../lib/physics/flotation.ts';
import { Arrow, C, CheckBar, Handle, Meter, SceneCard, Stage, useTask } from './scene.tsx';
import { WATER_FILL, WATER_LINE } from './fluid-kit.tsx';

/**
 * A granite block hangs from a spring scale in your hand, over a beaker of
 * water standing on a kitchen scale. Lower it in. The spring scale reads
 * less, because the water holds up part of the block; the kitchen scale reads
 * more by exactly as much, because the block pushes down on the water just
 * as hard. The two amber arrows are that one interaction, seen from each end.
 *
 * Graded with `id` and `target`: the kitchen scale's display is covered;
 * lower the block until it would read `target` kg.
 * Physics: `scaleReadings` in flotation.ts.
 */
export interface LowerTheStoneProps {
  id?: string;
  prompt?: string;
  /** Kitchen-scale reading to reach, kg. */
  target?: number;
  explanation?: string;
}

const B = SCALE_BEAKER, ST = GRANITE_BLOCK;
const BW = 0.14;                       // beaker inside width on the page, m
const SW = 0.08;                        // the block is 8 cm × 5 cm across, 12.5 cm tall
const WALL = 0.2;
const STRING = 0.04, SCALE_H = 0.1;
const LOW = 0.012, HIGH = 0.25;
const PER_N = 0.02;
const kg = (m: number) => `${m.toFixed(2)} kg`;

export default function LowerTheStone({ id, prompt, target, explanation }: LowerTheStoneProps) {
  const graded = Boolean(id && target !== undefined);
  const task = useTask(graded ? id : undefined, 'lower-the-stone');
  const [bottom, setBottom] = useState(HIGH);
  const r = scaleReadings(B, ST, bottom);
  const lift = r.submerged * 1000; // kg of water the block replaces
  const hidden = graded && !task.done;
  const scaleBot = bottom + ST.height + STRING, scaleTop = scaleBot + SCALE_H;
  const N = lift * G;
  const level = r.level;

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label="Spring scale" value={kg(r.spring)} />
          <Meter label="Kitchen scale" value={hidden ? 'covered' : kg(r.kitchen)} />
        </div>
        {graded && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(Math.abs(r.kitchen - target!) <= 0.015, { bottom, kitchen: r.kitchen })}
          miss={`The kitchen scale reads ${kg(r.kitchen)}: the water holds up ${kg(lift)} of the block, and the block pushes down on the water just as hard.`}
          hit={explanation} />}
      </div>}>
      <Stage x={[-0.3, 0.3]} y={[-0.09, 0.53]} height={340} equal
        label={`A granite block on a spring scale reading ${kg(r.spring)}, ${r.submerged > 0 ? `${(r.submerged * 1e6).toFixed(0)} cm³ of it under water` : 'clear of the water'}. The kitchen scale under the beaker ${hidden ? 'is covered' : `reads ${kg(r.kitchen)}`}.`}>
        {(s) => <>
          {/* kitchen scale */}
          <rect x={s.sx(-0.15)} y={s.sy(-0.012)} width={s.len(0.3)} height={s.len(0.012)} rx={2} fill={C.surface} stroke={C.soft} strokeWidth={1.5} />
          <rect x={s.sx(-0.13)} y={s.sy(-0.012)} width={s.len(0.26)} height={s.len(0.07)} rx={4} fill={C.surface} stroke={C.soft} strokeWidth={1.5} />
          <rect x={s.sx(-0.06)} y={s.sy(-0.025)} width={s.len(0.12)} height={s.len(0.042)} rx={3} fill={hidden ? C.ghost : 'none'} stroke={C.faint} />
          <text x={s.sx(0)} y={s.sy(-0.046) + 1} textAnchor="middle" fontSize={15} fontFamily="var(--font-mono)" fill={C.ink}>{hidden ? '' : kg(r.kitchen)}</text>
          {/* beaker and water */}
          <rect x={s.sx(-BW / 2)} y={s.sy(level)} width={s.len(BW)} height={s.sy(0) - s.sy(level)} fill={WATER_FILL} />
          <line x1={s.sx(-BW / 2)} x2={s.sx(BW / 2)} y1={s.sy(level)} y2={s.sy(level)} stroke={WATER_LINE} strokeWidth={2} />
          <path d={`M${s.sx(-BW / 2)},${s.sy(WALL)}V${s.sy(0)}H${s.sx(BW / 2)}V${s.sy(WALL)}`} fill="none" stroke={C.soft} strokeWidth={2.5} />
          {/* block, string, spring scale, hand */}
          <rect x={s.sx(-SW / 2)} y={s.sy(bottom + ST.height)} width={s.len(SW)} height={s.len(ST.height)} rx={2} fill={C.surface} stroke={C.ink} strokeWidth={2} />
          <text x={s.sx(0)} y={s.sy(bottom + ST.height / 2) + 4} textAnchor="middle" fontSize={11} fill={C.soft}>{kg(ST.mass)}</text>
          <line x1={s.sx(0)} x2={s.sx(0)} y1={s.sy(bottom + ST.height)} y2={s.sy(scaleBot)} stroke={C.soft} strokeWidth={1.5} />
          <rect x={s.sx(-0.022)} y={s.sy(scaleTop)} width={s.len(0.044)} height={s.len(SCALE_H)} rx={4} fill={C.surface} stroke={C.ink} strokeWidth={2} />
          <text x={s.sx(0.035)} y={s.sy(scaleBot + SCALE_H / 2) + 5} fontSize={14} fontFamily="var(--font-mono)" fill={C.ink}>{kg(r.spring)}</text>
          <text x={s.sx(0.035)} y={s.sy(scaleBot + SCALE_H / 2) - 13} fontSize={11} fill={C.faint}>spring scale</text>
          {N > 0.05 && <>
            <Arrow s={s} from={[-SW / 2 - 0.02, bottom + 0.01]} to={[-SW / 2 - 0.02, bottom + 0.01 + N * PER_N]} color={C.force} label="water on block" labelSide={1} />
            <Arrow s={s} from={[SW / 2 + 0.02, level - 0.005]} to={[SW / 2 + 0.02, level - 0.005 - N * PER_N]} color={C.force} label="block on water" labelSide={1} />
          </>}
          <Handle s={s} at={[0, scaleTop]} color={C.ink} step={0.002} label="Your hand on the spring scale: drag down to lower the block"
            clamp={(p) => [0, Math.min(HIGH, Math.max(LOW, p[1] - ST.height - STRING - SCALE_H)) + ST.height + STRING + SCALE_H]}
            onChange={(p) => { setBottom(p[1] - ST.height - STRING - SCALE_H); task.touch(); }} />
        </>}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Granite block 1.35 kg, 0.50 litres · beaker and water 2.00 kg · amber: the push between block and water, from each side
      </p>
    </SceneCard>
  );
}
