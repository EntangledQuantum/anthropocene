import { useEffect, useState } from 'react';
import { MOON, SUN, combinedTide, equilibriumTide, tideRange, tideRangeAt } from '../../lib/physics/tides.ts';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi, type Vec } from './scene.tsx';

/**
 * The Earth from above the pole, the Sun far off to the left, and the Moon on
 * its orbit (not to scale). One control: drag the Moon round. The sea's shape
 * is the Moon's tide plus the Sun's, computed from tides.ts; the two faint
 * outlines are each alone. The Sun's bulge is less than half the Moon's, even
 * though its pull on the Earth is 179 times stronger.
 *
 * With `id`, graded: put the Moon where the tides are weakest (neap tide, the
 * Moon at right angles to the Sun). Full moon is the tempting wrong answer:
 * bulges point both ways, so opposite is as lined up as together.
 */
export interface LineUpTheTidesProps {
  id?: string;
  prompt?: string;
  /** Starting angle between the Moon's and the Sun's directions, degrees. */
  start?: number;
  /** Degrees either side of a right angle that count. */
  tolerance?: number;
  explanation?: string;
}

const SUN_AT = Math.PI; // the Sun's direction: off to the left
const ORBIT = 2.3; // stage radius of the Moon's orbit, not to scale
const SEA = 0.2 / (equilibriumTide(MOON, 0) + equilibriumTide(SUN, 0)); // stage units per metre
const DEG = 180 / Math.PI;

function phaseName(psi: number): string {
  if (psi < 20) return 'new moon';
  if (psi > 160) return 'full moon';
  if (psi >= 70 && psi <= 110) return 'quarter moon';
  return psi < 90 ? 'crescent' : 'gibbous';
}

export default function LineUpTheTides({ id, prompt, start = 25, tolerance = 12, explanation }: LineUpTheTidesProps) {
  const task = useTask(id, 'line-up-the-tides');
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  const [phi, setPhi] = useState(SUN_AT - start / DEG); // the Moon's direction

  const psi = Math.round(Math.abs((((phi - SUN_AT) * DEG + 540) % 360) - 180)); // 0..180
  const range = tideRangeAt(phi - SUN_AT);
  const hit = Math.abs(psi - 90) <= tolerance;
  const phase = phaseName(psi);
  const lined = psi < 25 || psi > 155;
  const miss = `The Moon is ${psi}° from the Sun's direction (${phase}), and the sea ranges ${range.toFixed(2)} m from high water to low.` +
    (lined ? ' The Sun\'s bulges and the Moon\'s point the same ways, whichever side of the Earth the Moon is on.' : ' The two pairs of bulges still partly overlap.');

  const shape = (s: StageApi, h: (th: number) => number) => {
    let d = '';
    for (let i = 0; i <= 180; i++) {
      const th = (i / 180) * 2 * Math.PI;
      const r = 1 + SEA * h(th);
      d += `${i ? 'L' : 'M'}${s.sx(r * Math.cos(th))},${s.sy(r * Math.sin(th))}`;
    }
    return d + 'Z';
  };
  const m: Vec = [ORBIT * Math.cos(phi), ORBIT * Math.sin(phi)];

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Meter label="Moon from the Sun's direction" value={`${psi}°`} />
          <Meter label="Tide range, high to low" value={range.toFixed(2)} unit="m" color={C.position} />
        </div>
        {id && <CheckBar verdict={task.verdict} done={live && task.done} onCheck={() => task.check(hit, { psi })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-3.2, 3.2]} y={[-1.75, 1.75]} height={340} equal
        label={`Earth from above the pole, Sun to the left. The Moon is ${psi} degrees from the Sun's direction; the tide range is ${range.toFixed(2)} metres.`}>
        {(s) => {
          const r = s.len(0.24), mx = s.sx(m[0]), my = s.sy(m[1]);
          return <>
            <circle cx={s.sx(-3.55)} cy={s.sy(0)} r={s.len(0.75)} fill="var(--color-warn)" fillOpacity={0.25} stroke="var(--color-warn)" strokeWidth={1.5} />
            <text x={s.sx(-3.3)} y={s.sy(-1.0)} fontSize={13} fill={C.soft}>Sun</text>
            <text x={s.sx(-3.3)} y={s.sy(-1.0) + 16} fontSize={12} fill={C.faint}>23,500 Earth radii away</text>
            <circle cx={s.sx(0)} cy={s.sy(0)} r={s.len(ORBIT)} fill="none" stroke={C.grid} strokeDasharray="3 6" />
            <path d={shape(s, (th) => combinedTide(th, phi, SUN_AT))} fill="var(--color-ink-ghost)" fillOpacity={0.35} stroke={C.soft} strokeWidth={1.5} />
            <path d={shape(s, (th) => equilibriumTide(MOON, th - phi))} fill="none" stroke={C.faint} strokeWidth={1.2} strokeDasharray="5 4" />
            <path d={shape(s, (th) => equilibriumTide(SUN, th - SUN_AT))} fill="none" stroke="var(--color-warn)" strokeOpacity={0.7} strokeWidth={1.2} strokeDasharray="2 3" />
            <circle cx={s.sx(0)} cy={s.sy(0)} r={s.len(1 - SEA * 0.3)} fill={C.surface} stroke={C.rule} strokeWidth={2} />
            <text x={s.sx(0)} y={s.sy(0) + 5} textAnchor="middle" fontSize={13} fill={C.soft}>Earth</text>
            <circle cx={mx} cy={my} r={r} fill={C.surface} stroke={C.soft} strokeWidth={1.5} />
            <path d={`M${mx},${my - r}A${r},${r} 0 0 0 ${mx},${my + r}Z`} fill={C.soft} />
            <text x={mx} y={my + (m[1] >= 0 ? -r - 10 : r + 20)} textAnchor="middle" fontSize={13} fill={C.soft}
              stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">{phase}</text>
            <Handle s={s} at={m} color={C.ink} step={0.25} label="The Moon: drag it round its orbit"
              clamp={(q) => { const t = Math.atan2(q[1], q[0]); return [ORBIT * Math.cos(t), ORBIT * Math.sin(t)]; }}
              onChange={(q) => { setPhi(Math.atan2(q[1], q[0])); task.touch(); }} />
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        from above the pole, Moon's orbit not to scale · grey: the sea, Moon and Sun together, heights exaggerated · dashed: the Moon's tide alone ({tideRange(MOON).toFixed(2)} m) · dotted: the Sun's alone ({tideRange(SUN).toFixed(2)} m)
      </p>
    </SceneCard>
  );
}
