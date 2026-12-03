import { useEffect, useRef, useState } from 'react';
import { FENCE_SPEAKER, intensityAtDistance, levelAtDistance, sphereArea } from '../../lib/physics/loudness.ts';
import { sci } from './AddTheMowers.tsx';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * A speaker on a pole in an open field, seen from the side, and a fence you
 * drag along the ground. Wavefronts leave the speaker and fade as they spread.
 *
 * The sphere that passes through the fence is drawn dashed, and the readouts
 * give its area and the intensity on it: the speaker's power shared over that
 * area. The decibel level stays hidden until Check, so placing the fence means
 * turning 80 dB into an intensity first.
 *
 * With `id`, graded: put the fence where the level is the limit.
 * Physics: `intensityAtDistance` / `levelAtDistance` in loudness.ts.
 */
export interface FenceTheSpeakerProps {
  id?: string;
  prompt?: string;
  explanation?: string;
}

const { power: P, limit: LIMIT, tolerance: TOL, start: START } = FENCE_SPEAKER;
const H = 2;          // speaker and meter height, m
const XMAX = 44;
const WAVE_GAP = 4;   // drawn spacing between wavefronts, m (not to scale)
const WAVE_SPEED = 3; // drawn speed, m/s (slowed)

export default function FenceTheSpeaker({ id, prompt, explanation }: FenceTheSpeakerProps) {
  const task = useTask(id, 'fence-the-speaker');
  const [r, setR] = useState<number>(START);
  const stage = useRef<StageApi | null>(null);
  const waves = useRef<SVGGElement>(null);

  const area = sphereArea(r);
  const I = intensityAtDistance(P, r);
  const beta = levelAtDistance(P, r);
  const off = beta - LIMIT;
  const hitNow = Math.abs(off) <= TOL;
  const revealed = task.verdict !== 'none' || task.done;
  const miss = `At ${r.toFixed(1)} m the sphere is ${Math.round(area).toLocaleString('en')} m², so ${sci(I, 2)} W/m² reaches the fence: ${beta.toFixed(1)} dB, ${Math.abs(off).toFixed(1)} dB ${off > 0 ? 'over' : 'under'} the limit.`;

  const move = (x: number) => { setR(Math.round(Math.min(XMAX - 2, Math.max(3, x)) * 10) / 10); task.touch(); };

  // Wavefronts drawn from a ref'd loop: rings that grow and fade as 1/r.
  useEffect(() => {
    let raf = 0;
    const frame = (now: number) => {
      const s = stage.current, g = waves.current;
      if (s && g) {
        const shift = ((now / 1000) * WAVE_SPEED) % WAVE_GAP;
        let html = '';
        for (let rr = shift + 0.6; rr < XMAX + 4; rr += WAVE_GAP) {
          const op = Math.min(0.85, 2.2 / rr);
          html += `<circle cx="${s.sx(0)}" cy="${s.sy(H)}" r="${s.len(rr)}" fill="none" stroke="var(--color-aqua)" stroke-width="1.6" opacity="${op.toFixed(3)}"/>`;
        }
        g.innerHTML = html;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label="Fence distance" value={r.toFixed(1)} unit="m" />
          <Meter label="Sphere through the fence" value={Math.round(area).toLocaleString('en')} unit="m²" />
          <Meter label="Intensity at the fence" value={sci(I, 2)} unit="W/m²" color={C.energy} />
          <Meter label="Level" value={revealed ? beta.toFixed(1) : '?'} unit="dB" />
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(hitNow, { r })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-3, XMAX]} y={[-3, 15]} height={260} equal
        label={`A ${P} watt speaker on a pole, and a fence ${r.toFixed(1)} metres away where the intensity is ${sci(I, 2)} watts per square metre.`}>
        {(s) => { stage.current = s; return <>
          <defs>
            <clipPath id="fence-sky"><rect x={0} y={0} width={s.W} height={s.sy(0)} /></clipPath>
          </defs>
          <g clipPath="url(#fence-sky)">
            <g ref={waves} />
            {/* the sphere through the fence */}
            <circle cx={s.sx(0)} cy={s.sy(H)} r={s.len(r)} fill="none" stroke={C.energy} strokeWidth={2} strokeDasharray="7 5" />
          </g>
          {/* ground, with a distance scale */}
          <rect x={0} y={s.sy(0)} width={s.W} height={s.H - s.sy(0)} fill={C.soft} opacity={0.08} />
          <line x1={0} x2={s.W} y1={s.sy(0)} y2={s.sy(0)} stroke={C.rule} strokeWidth={2} />
          {[0, 10, 20, 30, 40].map((d) => <g key={d}>
            <line x1={s.sx(d)} x2={s.sx(d)} y1={s.sy(0)} y2={s.sy(0) + 6} stroke={C.faint} />
            <text x={s.sx(d)} y={s.sy(0) + 20} textAnchor="middle" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{d} m</text>
          </g>)}
          {/* speaker on its pole */}
          <line x1={s.sx(0)} x2={s.sx(0)} y1={s.sy(0)} y2={s.sy(H - 0.5)} stroke={C.soft} strokeWidth={3} />
          <rect x={s.sx(-0.6)} y={s.sy(H + 0.7)} width={s.len(1.2)} height={s.len(1.4)} rx={3} fill={C.surface} stroke={C.ink} strokeWidth={2} />
          <circle cx={s.sx(0.15)} cy={s.sy(H)} r={s.len(0.38)} fill="none" stroke={C.ink} strokeWidth={1.6} />
          <text x={s.sx(-2.2)} y={s.sy(H + 2.9)} fontSize={13} fill={C.soft}
            stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">{P} W speaker</text>
          {/* the fence */}
          <g>
            {[-1.2, -0.6, 0, 0.6, 1.2].map((dx) =>
              <path key={dx} d={`M${s.sx(r + dx)},${s.sy(0)}V${s.sy(1.6)}l${s.len(0.15)},${-s.len(0.25)}l${s.len(0.15)},${s.len(0.25)}V${s.sy(0)}Z`}
                transform={`translate(${-s.len(0.15)},0)`} fill={C.surface} stroke={C.soft} strokeWidth={1.4} />)}
            <line x1={s.sx(r - 1.5)} x2={s.sx(r + 1.5)} y1={s.sy(0.5)} y2={s.sy(0.5)} stroke={C.soft} strokeWidth={2} />
            <line x1={s.sx(r - 1.5)} x2={s.sx(r + 1.5)} y1={s.sy(1.3)} y2={s.sy(1.3)} stroke={C.soft} strokeWidth={2} />
            {/* the level meter on the fence, at the speaker's height */}
            <line x1={s.sx(r)} x2={s.sx(r)} y1={s.sy(1.6)} y2={s.sy(H)} stroke={C.soft} strokeWidth={2} />
            <circle cx={s.sx(r)} cy={s.sy(H)} r={4} fill={C.ink} />
          </g>
          <text x={s.sx(r + 1.9)} y={s.sy(0.4)} fontSize={12} fill={C.faint}>neighbours →</text>
          {/* distance bracket */}
          <line x1={s.sx(0)} x2={s.sx(r)} y1={s.sy(H)} y2={s.sy(H)} stroke={C.position} strokeWidth={1.4} strokeDasharray="2 4" />
          <text x={s.sx(r / 2)} y={s.sy(H) - 8} textAnchor="middle" fontSize={13} fill={C.position}
            stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">r = {r.toFixed(1)} m</text>
          {(() => {
            const dy = Math.min(0.75 * r, 10.5), xc = Math.sqrt(r * r - dy * dy);
            return <text x={s.sx(xc) + 8} y={s.sy(H + dy) + 4} fontSize={12} fill={C.energy}
              stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">sphere through the fence, area 4πr²</text>;
          })()}
          <Handle s={s} at={[r, 0.9]} color={C.ink} step={0.5} label="Fence position: drag along the ground"
            clamp={(p) => [p[0], 0.9]} onChange={(p) => move(p[0])} />
        </>; }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>Open field, no echoes · the speaker sends its {P} W out evenly in every direction · wavefront spacing not to scale</p>
    </SceneCard>
  );
}
