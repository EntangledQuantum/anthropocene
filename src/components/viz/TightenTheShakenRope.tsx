import { useEffect, useRef, useState } from 'react';
import { waveSpeed } from '../../lib/physics/waves.ts';
import {
  beatRate, createHistory, crestTimes, crestsOnRope, gaps, motorHeight, record, ropeFromSource, type History,
} from '../../lib/physics/wave-beat-ch15.ts';
import { CrestGapPool, drawCrestGaps, useGapPool } from './crest-gaps.tsx';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * A motor shakes the near end of a long rope at a fixed beat; a damper near
 * the far end soaks the waves up; past it you hold the rope through a spring
 * balance. One control: how hard you pull. Each new pull restarts the motor on
 * a still rope, and the waves run out at the new speed √(F/μ).
 *
 * A painted bead halfway along counts its own bobs, measured from its motion.
 * It keeps the motor's beat at every pull; only the gaps between crests change.
 * With `id` and `posts`, the scene grades itself: pull until the crests are as
 * far apart as the posts.
 * Physics: wave-beat-ch15.ts (motor, crests, v = fλ) and waves.ts (v = √(F/μ)).
 */
export interface TightenTheShakenRopeProps {
  id?: string;
  prompt?: string;
  /** Starting pull, N. */
  start?: number;
  mu?: number;
  /** Motor beat, Hz. */
  freq?: number;
  /** Graded: posts this far apart, m; lay the crests to match. */
  posts?: number;
  /** How far off the crest spacing may be, m. */
  tolerance?: number;
  explanation?: string;
}

const LEN = 10, DAMP = 1.2, BEAD = 5, AMP = 0.15, N = 240;
const F_MIN = 0.25, F_MAX = 6, F_STEP = 0.05;
const HOOK = LEN + DAMP + 0.35;          // the balance's hook, m
const PER_N = 0.12;                       // spring stretch per newton, drawn, m
const handleX = (F: number) => HOOK + 0.35 + F * PER_N;

export default function TightenTheShakenRope({
  id, prompt, start = 1, mu = 0.25, freq = 1, posts, tolerance = 0.15, explanation,
}: TightenTheShakenRopeProps) {
  const graded = Boolean(id && posts);
  const task = useTask(graded ? id : undefined, 'tighten-the-shaken-rope');
  const [F, setF] = useState(start);
  const v = waveSpeed(F, mu);
  const t0 = useRef(performance.now());
  const motor = useRef<History>(createHistory());
  const bead = useRef<History>(createHistory());
  const api = useRef<StageApi | null>(null);
  const els = useRef<{ rope?: SVGPolylineElement | null; plunger?: SVGRectElement | null; bead?: SVGCircleElement | null }>({});
  const pool = useGapPool();
  const [shown, setShown] = useState<{ bobs: number | null; xs: number[] }>({ bobs: null, xs: [] });
  const [miss, setMiss] = useState('');

  const restart = () => { t0.current = performance.now(); motor.current = createHistory(); bead.current = createHistory(); };
  const now = () => (performance.now() - t0.current) / 1000;
  const crestsNow = () => crestsOnRope(crestTimes(motor.current, AMP / 3), now(), v, LEN);

  // A new pull restarts the motor on a still rope.
  useEffect(() => { restart(); setShown({ bobs: null, xs: [] }); }, [F]);

  useEffect(() => {
    let raf = 0, lastShown = 0;
    const src = (u: number) => motorHeight(u, freq, AMP);
    const frame = (ms: number) => {
      const t = now(), s = api.current, e = els.current;
      record(motor.current, t, src(t), LEN / v + 3);
      const yb = ropeFromSource(src, BEAD, t, v);
      record(bead.current, t, yb, 8);
      if (s) {
        const pts: string[] = [];
        for (let i = 0; i <= N; i++) {
          const x = (i / N) * (LEN + DAMP);
          const fade = x <= LEN ? 1 : Math.max(0, 1 - (x - LEN) / (0.8 * DAMP));
          pts.push(`${s.sx(x).toFixed(1)},${s.sy(fade * ropeFromSource(src, x, t, v)).toFixed(1)}`);
        }
        e.rope?.setAttribute('points', pts.join(' '));
        e.plunger?.setAttribute('y', String(s.sy(src(t)) - 12));
        e.bead?.setAttribute('cy', String(s.sy(yb)));
        const xs = crestsNow();
        drawCrestGaps(pool.current, s, xs, 0.3);
        if (ms - lastShown > 120) {
          lastShown = ms;
          setShown({ bobs: beatRate(crestTimes(bead.current, AMP / 3)), xs });
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [v, freq]);

  const fromX = (x: number) => Math.min(F_MAX, Math.max(F_MIN, Math.round((x - HOOK - 0.35) / PER_N / F_STEP) * F_STEP));

  const onCheck = () => {
    const g = gaps(crestsNow());
    const mean = g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0;
    const ok = g.length >= 1 && Math.abs(mean - posts!) <= tolerance;
    if (!ok) setMiss(g.length === 0
      ? `The motor has just restarted at ${F.toFixed(2)} N: wait until two crests are on the rope.`
      : `At ${F.toFixed(2)} N the crests are ${mean.toFixed(2)} m apart, ${mean < posts! ? 'short of' : 'past'} the ${posts} m between posts.`);
    task.check(ok, { pull: F, gap: mean });
  };

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label="Your pull" value={F.toFixed(2)} unit="N" color={C.force} />
          <Meter label="Motor's beat" value={freq.toFixed(2)} unit="per s" color={C.soft} />
          <Meter label="Bead's bobs" value={shown.bobs === null ? '–' : shown.bobs.toFixed(2)} unit="per s" color={C.position} />
          <Meter label="Wave speed" value={v.toFixed(2)} unit="m/s" color={C.velocity} />
        </div>
        {graded && <CheckBar verdict={task.verdict} done={task.done} onCheck={onCheck} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-1.1, handleX(F_MAX) + 0.3]} y={[-0.5, 0.5]} height={260}
        label={`A motor shakes a ${LEN} metre rope ${freq} times a second. You pull the far end with ${F.toFixed(2)} newtons.`}>
        {(s) => {
          api.current = s;
          const yb = -0.44, hx = handleX(F);
          const coils = 9, zig = Array.from({ length: coils * 2 + 1 }, (_, k) => {
            const x = HOOK + 0.12 + (k / (coils * 2)) * (hx - HOOK - 0.24);
            return `${s.sx(x).toFixed(1)},${s.sy(k === 0 || k === coils * 2 ? 0 : k % 2 ? 0.07 : -0.07).toFixed(1)}`;
          });
          return <>
            {/* the posts to match, standing on the floor */}
            {graded && Array.from({ length: Math.floor(LEN / posts!) + 1 }, (_, k) => (
              <g key={k}>
                <line x1={s.sx(k * posts!)} x2={s.sx(k * posts!)} y1={s.sy(yb)} y2={s.sy(-0.24)} stroke={C.ok} strokeWidth={3} opacity={0.7} />
              </g>
            ))}
            {/* floor ruler */}
            <line x1={s.sx(0)} x2={s.sx(LEN)} y1={s.sy(yb)} y2={s.sy(yb)} stroke={C.rule} />
            {Array.from({ length: LEN + 1 }, (_, k) => (
              <g key={`r${k}`}>
                <line x1={s.sx(k)} x2={s.sx(k)} y1={s.sy(yb)} y2={s.sy(yb) - (k % 2 ? 4 : 7)} stroke={C.faint} />
                {k % 2 === 0 && <text x={s.sx(k)} y={s.sy(yb) + 14} textAnchor="middle" fontSize={11} fill={C.faint} fontFamily="var(--font-mono)">{k} m</text>}
              </g>
            ))}
            {/* damper */}
            <rect x={s.sx(LEN)} y={s.sy(0.16)} width={s.len(DAMP)} height={s.sy(-0.16) - s.sy(0.16)} rx={4}
              fill={C.ghost} opacity={0.5} stroke={C.soft} strokeWidth={1.2} />
            <text x={s.sx(LEN + DAMP / 2)} y={s.sy(0.16) - 6} textAnchor="middle" fontSize={12} fill={C.faint}>damper</text>
            {/* rope past the damper to the balance, the spring, and your grip */}
            <line x1={s.sx(LEN + DAMP)} x2={s.sx(HOOK + 0.12)} y1={s.sy(0)} y2={s.sy(0)} stroke={C.ink} strokeWidth={3} />
            <polyline points={zig.join(' ')} fill="none" stroke={C.force} strokeWidth={1.8} />
            <text x={s.sx((HOOK + hx) / 2)} y={s.sy(0.16)} textAnchor="middle" fontSize={12} fill={C.force}>{F.toFixed(2)} N</text>
            <CrestGapPool pool={pool} />
            <polyline ref={(el) => { els.current.rope = el; }} fill="none" stroke={C.ink} strokeWidth={3} strokeLinejoin="round" />
            <circle ref={(el) => { els.current.bead = el; }} cx={s.sx(BEAD)} cy={s.sy(0)} r={6} fill={C.position} />
            <text x={s.sx(BEAD)} y={s.sy(-0.3)} textAnchor="middle" fontSize={12} fill={C.position}>bead</text>
            {/* the motor */}
            <rect x={s.sx(-1)} y={s.sy(-0.08)} width={s.len(0.8)} height={s.sy(-0.36) - s.sy(-0.08)} rx={4} fill={C.surface} stroke={C.soft} strokeWidth={1.5} />
            <text x={s.sx(-0.6)} y={s.sy(-0.22) + 4} textAnchor="middle" fontSize={12} fill={C.soft}>motor</text>
            <rect ref={(el) => { els.current.plunger = el; }} x={s.sx(-0.16)} y={s.sy(0) - 12} width={s.len(0.16)} height={24} rx={3}
              fill={C.surface} stroke={C.soft} strokeWidth={2} />
            <Handle s={s} at={[hx, 0]} color={C.force} step={F_STEP * PER_N} r={10}
              label="Your pull on the far end: drag right to pull harder, or use the arrow keys"
              clamp={(p) => [handleX(fromX(p[0])), 0]}
              onChange={(p) => { const next = fromX(p[0]); if (next !== F) { setF(next); task.touch(); } }} />
            <line x1={s.sx(LEN + DAMP + 0.6)} x2={s.sx(LEN + DAMP + 0.6)} y1={s.sy(-0.38)} y2={s.sy(-0.28)} stroke={C.faint} strokeWidth={1.2} />
            <text x={s.sx(LEN + DAMP + 0.6) + 5} y={s.sy(-0.33) + 4} fontSize={11} fill={C.faint}>10 cm</text>
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Rope {mu} kg/m · a new pull restarts the motor on a still rope · ticks mark each crest, brackets the gap{graded ? ' · green: the posts' : ''} · heights stretched
      </p>
    </SceneCard>
  );
}
