import { useEffect, useState } from 'react';
import { MOON, equilibriumTide, pullAt, pullAtCentre, surfacePoint, tidalUpAlong } from '../../lib/physics/tides.ts';
import { R_EARTH } from '../../lib/physics/orbits.ts';
import { Arrow, C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type Vec } from './scene.tsx';

/**
 * The Earth seen side-on, the Moon off to the right. A probe sits on the sea
 * and can be dragged round the coast. At the probe: the Moon's pull there
 * (orchid), and the leftover once the pull on the whole Earth (dashed orchid,
 * at the centre) is taken away (magenta, drawn 20 times longer). The whole
 * Earth falls toward the Moon at the centre's rate, so only the leftover moves
 * the sea relative to the ground.
 *
 * The two orchid arrows look the same: the Moon's pull changes by only 3%
 * across the Earth. The leftover points out on both the near and the far side.
 *
 * With `id`, graded: put the probe where the sea is pulled straight down. The
 * sea's bulging shape and the leftover all round the coast appear once solved;
 * ungraded, they show from the start. Physics: tides.ts.
 */
export interface TideProbeProps {
  id?: string;
  prompt?: string;
  /** Starting angle of the probe from the Moon's direction, degrees. */
  start?: number;
  /** Degrees either side of 90° that count as "straight down". */
  tolerance?: number;
  explanation?: string;
}

const MICRO = 1e6;
const PULL = 0.9 / pullAtCentre(MOON); // stage units per m/s² for the full pull
const LEFT = PULL * 20; // the leftover, drawn 20× longer
const SEA = 0.13 / equilibriumTide(MOON, 0); // stage units per metre of tide
const DEG = 180 / Math.PI;
const LAND = 1 - SEA * 0.25; // the solid Earth, drawn just below the lowest water

function direction(up: number, along: number, theta: number): string {
  const m = Math.hypot(up, along);
  if (up > 0.94 * m) return 'straight up, away from the Earth';
  if (up < -0.94 * m) return 'straight down, into the Earth';
  // "along" points toward increasing θ; the nearer bulge is the way the water is drawn
  const towardNear = (along < 0) === (Math.sin(theta) > 0);
  const bulge = towardNear ? 'the bulge under the Moon' : 'the bulge on the far side';
  return `${up > 0 ? 'slanting up' : 'slanting down'} and along the ground toward ${bulge}`;
}

export default function TideProbe({ id, prompt, start = 35, tolerance = 10, explanation }: TideProbeProps) {
  const task = useTask(id, 'tide-probe');
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  const [theta, setTheta] = useState((start * Math.PI) / 180);
  const reveal = !id || (live && task.done);

  const p = surfacePoint(theta, 1) as Vec;
  const here = pullAt(MOON, surfacePoint(theta));
  const { up, along } = tidalUpAlong(MOON, theta);
  const leftover = Math.hypot(up, along);
  const a: Vec = [up * Math.cos(theta) - along * Math.sin(theta), up * Math.sin(theta) + along * Math.cos(theta)];
  const deg = Math.round(Math.abs(((theta * DEG + 540) % 360) - 180));
  const fromMoon = 180 - deg; // 0 under the Moon, 180 on the far side
  const hit = Math.abs(Math.cos(theta)) <= Math.sin((tolerance * Math.PI) / 180);
  const dir = direction(up, along, theta);
  const miss = `${fromMoon}° round from the Moon, the leftover is ${(leftover * MICRO).toFixed(2)} µm/s², ${dir}.`;

  const sea = (() => {
    const pts: string[] = [];
    for (let i = 0; i <= 180; i++) {
      const t = (i / 180) * 2 * Math.PI;
      const r = 1 + SEA * equilibriumTide(MOON, t);
      pts.push(`${r * Math.cos(t)},${r * Math.sin(t)}`);
    }
    return pts;
  })();

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Meter label="Moon's pull here" value={(Math.hypot(...here) * MICRO).toFixed(1)} unit="µm/s²" color={C.field} />
          <Meter label="On the whole Earth" value={(pullAtCentre(MOON) * MICRO).toFixed(1)} unit="µm/s²" color={C.field} />
          <Meter label="Leftover" value={(leftover * MICRO).toFixed(2)} unit={`µm/s² ${up >= 0 ? 'up' : 'down'}`} color={C.accel} />
        </div>
        {id && <CheckBar verdict={task.verdict} done={live && task.done} onCheck={() => task.check(hit, { deg: fromMoon })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-1.75, 3.35]} y={[-1.3, 1.3]} height={330} equal
        label={`The Earth with the Moon to the right. The probe is ${fromMoon} degrees round from the Moon; the leftover pull there points ${dir}.`}>
        {(s) => {
          const path = (pts: string[]) => pts.map((q, i) => { const [x, y] = q.split(',').map(Number); return `${i ? 'L' : 'M'}${s.sx(x)},${s.sy(y)}`; }).join('') + 'Z';
          return <>
            {reveal && <path d={path(sea)} fill="var(--color-ink-ghost)" fillOpacity={0.35} stroke={C.soft} strokeWidth={1.5} />}
            <circle cx={s.sx(0)} cy={s.sy(0)} r={s.len(reveal ? LAND : 1)} fill={C.surface} stroke={C.rule} strokeWidth={2} />
            <circle cx={s.sx(2.95)} cy={s.sy(0)} r={s.len(0.27)} fill={C.surface} stroke={C.soft} strokeWidth={2} />
            <text x={s.sx(2.95)} y={s.sy(0) + 5} textAnchor="middle" fontSize={13} fill={C.soft}>Moon</text>
            <text x={s.sx(2.95)} y={s.sy(-0.45)} textAnchor="middle" fontSize={12} fill={C.faint}>60 Earth radii away</text>
            <text x={s.sx(2.95)} y={s.sy(-0.45) + 16} textAnchor="middle" fontSize={12} fill={C.faint}>(not to scale)</text>
            <Arrow s={s} from={[0, 0]} to={[pullAtCentre(MOON) * PULL, 0]} color={C.field} width={2} dash="6 4" />
            {reveal && Array.from({ length: 12 }, (_, i) => {
              const t = (i / 12) * 2 * Math.PI;
              const q = surfacePoint(t, 1);
              const u = tidalUpAlong(MOON, t);
              const v: Vec = [u.up * Math.cos(t) - u.along * Math.sin(t), u.up * Math.sin(t) + u.along * Math.cos(t)];
              return <Arrow key={i} s={s} from={q} to={[q[0] + v[0] * LEFT, q[1] + v[1] * LEFT]} color={C.accel} width={1.6} />;
            })}
            <Arrow s={s} from={p} to={[p[0] + here[0] * PULL, p[1] + here[1] * PULL]} color={C.field} width={2.5} />
            <Arrow s={s} from={p} to={[p[0] + a[0] * LEFT, p[1] + a[1] * LEFT]} color={C.accel} width={3.5} label="leftover ×20" />
            <Handle s={s} at={p} color={C.ink} step={0.12} label="Probe on the sea: drag round the coast"
              clamp={(q) => { const t = Math.atan2(q[1], q[0]); return [Math.cos(t), Math.sin(t)]; }}
              onChange={(q) => { setTheta(Math.atan2(q[1], q[0])); task.touch(); }} />
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        side view · orchid: the Moon's pull at the probe · dashed orchid: its pull on the whole Earth · magenta: the difference, drawn 20× longer
        {reveal ? ` · grey: the sea, heights exaggerated ${(SEA * R_EARTH / 1e6).toFixed(1)} million times` : ''}
      </p>
    </SceneCard>
  );
}
