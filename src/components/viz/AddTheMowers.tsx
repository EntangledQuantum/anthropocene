import { useState } from 'react';
import { MOWER, intensityFromLevel, mowersAtMeter, soundLevel } from '../../lib/physics/loudness.ts';
import { C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * A sound meter in a ring of up to twelve identical mowers, each 2 m away.
 * One control, in two buttons: start a mower, stop one.
 *
 * Beside the ring, the intensity at the meter as a stack of equal blocks, one
 * per running mower, and the decibel scale drawn against the same stack. The
 * stack grows by the same block every time; the decibel ticks spread apart as
 * it climbs, so each extra mower buys less. 90, 93, … 100 dB only at ten.
 *
 * With `id`, graded: run exactly enough mowers to read the target level.
 * Physics: `mowersAtMeter` / `intensityFromLevel` in loudness.ts.
 */
export interface AddTheMowersProps {
  id?: string;
  prompt?: string;
  /** Mowers running at the start. */
  start?: number;
  /** Target level at the meter, dB. Graded with `id`. */
  target?: number;
  explanation?: string;
}

const N = MOWER.slots;
const RING = 2.55;                       // drawn ring radius
const I1 = intensityFromLevel(MOWER.level); // one mower at the meter, W/m²
const BAR_X = 5.4, BAR_W = 0.9, BAR_Y0 = -3.1, BLOCK = 0.5;
const TICKS = [90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100];
const LABELLED = new Set([90, 93, 95, 96, 97, 98, 99, 100]);

/** "1.0 × 10⁻³" */
export function sci(v: number, digits = 1): string {
  if (!(v > 0)) return '0';
  const e = Math.floor(Math.log10(v));
  const m = v / 10 ** e;
  const sup = String(e).replace('-', '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);
  return `${m.toFixed(digits)} × 10${sup}`;
}

function Mower({ s, x, y, on, facing }: { s: StageApi; x: number; y: number; on: boolean; facing: 1 | -1 }) {
  // Drawn side-on in local units; facing = +1 puts the handle on the right.
  const u = s.len(1);
  const col = on ? C.ink : C.ghost;
  const px = s.sx(x), py = s.sy(y);
  return <g transform={`translate(${px},${py}) scale(${facing},1)`}>
    <g>
      {on && <animateTransform attributeName="transform" type="translate" values="0,0;0.7,-0.6;-0.5,0.4;0,0" dur="0.11s" repeatCount="indefinite" />}
      {/* deck */}
      <path d={`M${-0.5 * u},${0.12 * u}L${-0.42 * u},${-0.14 * u}H${0.3 * u}L${0.38 * u},${0.12 * u}Z`}
        fill={C.surface} stroke={col} strokeWidth={2} strokeLinejoin="round" />
      {/* engine */}
      <rect x={-0.22 * u} y={-0.3 * u} width={0.3 * u} height={0.16 * u} rx={3} fill={C.surface} stroke={col} strokeWidth={1.8} />
      {/* wheels */}
      <circle cx={-0.36 * u} cy={0.16 * u} r={0.1 * u} fill={C.surface} stroke={col} strokeWidth={2} />
      <circle cx={0.26 * u} cy={0.16 * u} r={0.1 * u} fill={C.surface} stroke={col} strokeWidth={2} />
      {/* handle, outward */}
      <path d={`M${0.3 * u},${-0.08 * u}L${0.72 * u},${-0.6 * u}H${0.8 * u}`} fill="none" stroke={col} strokeWidth={2.2} strokeLinecap="round" />
    </g>
  </g>;
}

export default function AddTheMowers({ id, prompt, start = 1, target = MOWER.target, explanation }: AddTheMowersProps) {
  const task = useTask(id, 'add-the-mowers');
  const [n, setN] = useState(Math.max(0, Math.min(N, start)));
  const set = (k: number) => { setN(Math.max(0, Math.min(N, k))); task.touch(); };

  const I = n * I1;
  const beta = mowersAtMeter(n);
  const dbText = n > 0 ? beta.toFixed(1) : '—';
  const hitNow = n > 0 && Math.abs(beta - target) < 0.05;
  const gap = target - beta;
  const miss = n === 0
    ? 'Nothing is running. The meter reads only the quiet of the field.'
    : `${n} mower${n === 1 ? '' : 's'} put ${sci(I)} W/m² on the meter: ${beta.toFixed(1)} dB, ${Math.abs(gap).toFixed(1)} dB ${gap > 0 ? 'short of' : 'past'} ${target}.`;

  const by = (blocks: number) => BAR_Y0 + blocks * BLOCK;
  const slots = Array.from({ length: N }, (_, k) => {
    const th = Math.PI / 2 + Math.PI / 12 + (k * 2 * Math.PI) / N; // start upper left, go round
    return { x: RING * Math.cos(th), y: RING * Math.sin(th), facing: (Math.cos(th) >= 0 ? 1 : -1) as 1 | -1 };
  });

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" onClick={() => set(n + 1)} disabled={n >= N || task.done}>Start a mower</button>
          <button type="button" className="anth-btn" onClick={() => set(n - 1)} disabled={n <= 0 || task.done}>Stop one</button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22, flexWrap: 'wrap' }}>
            <Meter label="Mowers running" value={String(n)} />
            <Meter label="Intensity at the meter" value={n > 0 ? sci(I) : '0'} unit="W/m²" color={C.energy} />
            <Meter label="Level" value={dbText} unit="dB" />
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(hitNow, { n })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-3.6, 8.4]} y={[-3.6, 3.6]} height={330} equal
        label={`${n} of ${N} mowers running around a sound meter that reads ${dbText} decibels.`}>
        {(s) => <>
          {/* the ring the mowers stand on */}
          <circle cx={s.sx(0)} cy={s.sy(0)} r={s.len(RING)} fill="none" stroke={C.grid} strokeDasharray="3 6" />
          {/* sound from each running mower toward the meter */}
          {slots.map((p, k) => k < n && [0.62, 0.48, 0.34].map((f, j) =>
            <path key={`w${k}-${j}`} fill="none" stroke={C.energy} strokeWidth={1.6} opacity={0.75 - j * 0.2}
              d={(() => {
                const r = s.len(RING * f), a = Math.atan2(-p.y, -p.x), cx = s.sx(p.x), cy = s.sy(p.y);
                const a1 = a - 0.32, a2 = a + 0.32;
                return `M${cx + r * Math.cos(a1)},${cy - r * Math.sin(a1)}A${r},${r} 0 0,0 ${cx + r * Math.cos(a2)},${cy - r * Math.sin(a2)}`;
              })()} />))}
          {slots.map((p, k) => <Mower key={k} s={s} x={p.x} y={p.y} on={k < n} facing={p.facing} />)}
          {/* the meter */}
          <g>
            <line x1={s.sx(0)} x2={s.sx(0)} y1={s.sy(0.48)} y2={s.sy(0.68)} stroke={C.soft} strokeWidth={2} />
            <circle cx={s.sx(0)} cy={s.sy(0.76)} r={s.len(0.1)} fill={C.soft} />
            <rect x={s.sx(-0.66)} y={s.sy(0.48)} width={s.len(1.32)} height={s.len(0.98)} rx={6}
              fill={C.surface} stroke={C.soft} strokeWidth={2} />
            <text x={s.sx(0)} y={s.sy(0.04)} textAnchor="middle" fontSize={20} fill={C.ink} fontFamily="var(--font-mono)">{dbText}</text>
            <text x={s.sx(0)} y={s.sy(-0.36)} textAnchor="middle" fontSize={11} fill={C.faint}>dB</text>
          </g>

          {/* the intensity stack */}
          <text x={s.sx(BAR_X + BAR_W / 2)} y={s.sy(by(N)) - 14} textAnchor="middle" fontSize={13} fill={C.soft}>intensity</text>
          <rect x={s.sx(BAR_X)} y={s.sy(by(N))} width={s.len(BAR_W)} height={s.len(N * BLOCK)}
            fill="none" stroke={C.grid} />
          {Array.from({ length: n }, (_, k) =>
            <rect key={k} x={s.sx(BAR_X) + 2} y={s.sy(by(k + 1)) + 1.5} width={s.len(BAR_W) - 4} height={s.len(BLOCK) - 3}
              rx={2} fill={C.energy} opacity={0.8} />)}
          {/* the decibel scale, against the same stack */}
          <text x={s.sx(BAR_X + BAR_W) + 14} y={s.sy(by(N)) - 14} fontSize={13} fill={C.soft}>level</text>
          {TICKS.map((b) => {
            const yy = s.sy(by(10 ** ((b - MOWER.level) / 10)));
            return <g key={b}>
              <line x1={s.sx(BAR_X + BAR_W)} x2={s.sx(BAR_X + BAR_W) + (LABELLED.has(b) ? 10 : 6)} y1={yy} y2={yy} stroke={C.faint} />
              {LABELLED.has(b) && <text x={s.sx(BAR_X + BAR_W) + 14} y={yy + 4} fontSize={12}
                fill={b === target ? C.ink : C.faint} fontFamily="var(--font-mono)">{b} dB</text>}
            </g>;
          })}
          {n > 0 && <path d={`M${s.sx(BAR_X) - 2},${s.sy(by(n))}h-10l5,-5m-5,5l5,5`} stroke={C.ink} strokeWidth={1.6} fill="none" />}
          {n > 0 && <text x={s.sx(BAR_X) - 16} y={s.sy(by(n)) + 4} textAnchor="end" fontSize={12} fill={C.ink}
            fontFamily="var(--font-mono)">{soundLevel(I).toFixed(1)} dB</text>}
        </>}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>Each mower is 2 m from the meter and reads {MOWER.level} dB there alone · each block is one mower’s {sci(I1)} W/m²</p>
    </SceneCard>
  );
}
