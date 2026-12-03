import { useEffect, useRef, useState } from 'react';
import { waveSpeed } from '../../lib/physics/waves.ts';
import {
  beatRate, createHistory, crestTimes, crestsOnRope, gaps, historyAt, record, ropeFromSource, type History,
} from '../../lib/physics/wave-beat-ch15.ts';
import { CrestGapPool, drawCrestGaps, useGapPool } from './crest-gaps.tsx';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * You are the motor. Your hand holds the near end of a long rope; a damper at
 * the far end soaks up whatever arrives, so nothing comes back. Drag your end
 * up and down: the rope copies your hand, farther along and later,
 * y(x, t) = h(t − x/v), which makes it a record of your hand's past.
 *
 * Every crest on the rope is marked and the gap to its neighbour is measured
 * live. With `id`, the scene grades itself: lay the crests `gap` metres apart.
 * The only way to change the gap is the rhythm of your hand.
 * Physics: wave-beat-ch15.ts (history, crests, v = fλ) and waves.ts (v = √(F/μ)).
 */
export interface ShakeByHandProps {
  id?: string;
  prompt?: string;
  /** Rope tension, N. */
  tension?: number;
  /** Mass per metre, kg/m. */
  mu?: number;
  /** Graded: the crest spacing to lay down, m. */
  gap?: number;
  /** How far off each gap may be, m. */
  tolerance?: number;
  explanation?: string;
}

const LEN = 10;          // rope up to the damper, m
const DAMP = 1.2;        // damper length, m
const HAND = 0.3;        // hand reach, m
const THR = 0.06;        // a crest counts once the hand has gone above +THR and back below −THR
const N = 240;

export default function ShakeByHand({ id, prompt, tension = 1, mu = 0.25, gap = 4, tolerance = 0.5, explanation }: ShakeByHandProps) {
  const task = useTask(id, 'shake-by-hand');
  const v = waveSpeed(tension, mu);
  const [hand, setHand] = useState(0);
  const handY = useRef(0);
  const hist = useRef<History>(createHistory());
  const t0 = useRef(performance.now());
  const api = useRef<StageApi | null>(null);
  const rope = useRef<SVGPolylineElement | null>(null);
  const pool = useGapPool();
  const [shown, setShown] = useState<{ beat: number | null; crests: number }>({ beat: null, crests: 0 });
  const [miss, setMiss] = useState('');

  const now = () => (performance.now() - t0.current) / 1000;
  const crestsNow = () => {
    const t = now(), times = crestTimes(hist.current, THR);
    const onRope = times.filter((tk) => v * (t - tk) <= LEN);
    return { xs: crestsOnRope(times, t, v, LEN), onRope, times };
  };

  // The loop lives in refs; React hears about it at ~8 Hz.
  useEffect(() => {
    let raf = 0, lastShown = 0;
    const frame = (ms: number) => {
      const t = now(), s = api.current;
      record(hist.current, t, handY.current, LEN / v + 3);
      if (s) {
        const src = (u: number) => historyAt(hist.current, u);
        const pts: string[] = [];
        for (let i = 0; i <= N; i++) {
          const x = (i / N) * (LEN + DAMP);
          // inside the damper the wave is soaked up: drawn fading to nothing
          const fade = x <= LEN ? 1 : Math.max(0, 1 - (x - LEN) / (0.8 * DAMP));
          pts.push(`${s.sx(x).toFixed(1)},${s.sy(fade * ropeFromSource(src, x, t, v)).toFixed(1)}`);
        }
        rope.current?.setAttribute('points', pts.join(' '));
        const { xs, times } = crestsNow();
        drawCrestGaps(pool.current, s, xs, HAND + 0.07);
        if (ms - lastShown > 120) {
          lastShown = ms;
          const recent = times.filter((tk) => t - tk < 4);
          setShown({ beat: recent.length >= 2 ? beatRate(recent) : null, crests: xs.length });
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [v]);

  const onCheck = () => {
    const { xs, onRope } = crestsNow();
    const g = gaps(xs);
    const ok = g.length >= 1 && g.every((d) => Math.abs(d - gap) <= tolerance);
    if (!ok) {
      const rate = beatRate(onRope, onRope.length);
      setMiss(g.length === 0
        ? `${xs.length === 0 ? 'No crest is' : 'Only one crest is'} on the rope: shake until two are on it at once.`
        : `The crests on the rope are ${g.map((d) => d.toFixed(1)).join(' m and ')} m apart: your hand beat ${rate!.toFixed(2)} times a second.`);
    }
    task.check(ok, { gaps: g });
  };

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label="Your hand's beat" value={shown.beat === null ? '–' : shown.beat.toFixed(2)} unit="per s" color={C.force} />
          <Meter label="Crests on the rope" value={String(shown.crests)} color={C.position} />
          <Meter label="Wave speed" value={v.toFixed(1)} unit="m/s" color={C.velocity} />
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={onCheck} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-1.1, LEN + DAMP + 0.5]} y={[-0.5, 0.5]} height={260}
        label={`A ${LEN} metre rope held at its near end by your hand, with a damper at the far end. ${shown.crests} crests on the rope.`}>
        {(s) => {
          api.current = s;
          const yb = -0.44;
          return <>
            {/* the damper and its anchor */}
            <rect x={s.sx(LEN)} y={s.sy(0.16)} width={s.len(DAMP)} height={s.sy(-0.16) - s.sy(0.16)} rx={4}
              fill={C.ghost} opacity={0.5} stroke={C.soft} strokeWidth={1.2} />
            <text x={s.sx(LEN + DAMP / 2)} y={s.sy(0.16) - 6} textAnchor="middle" fontSize={12} fill={C.faint}>damper</text>
            <line x1={s.sx(LEN + DAMP)} x2={s.sx(LEN + DAMP)} y1={s.sy(-0.2)} y2={s.sy(0.2)} stroke={C.soft} strokeWidth={4} />
            {/* a floor ruler, 1 m ticks */}
            <line x1={s.sx(0)} x2={s.sx(LEN)} y1={s.sy(yb)} y2={s.sy(yb)} stroke={C.rule} />
            {Array.from({ length: LEN + 1 }, (_, k) => (
              <g key={k}>
                <line x1={s.sx(k)} x2={s.sx(k)} y1={s.sy(yb)} y2={s.sy(yb) - (k % 2 ? 4 : 7)} stroke={C.faint} />
                {k % 2 === 0 && <text x={s.sx(k)} y={s.sy(yb) + 14} textAnchor="middle" fontSize={11} fill={C.faint} fontFamily="var(--font-mono)">{k} m</text>}
              </g>
            ))}
            <CrestGapPool pool={pool} />
            <polyline ref={rope} fill="none" stroke={C.ink} strokeWidth={3} strokeLinejoin="round" />
            {/* your hand's slot */}
            <line x1={s.sx(0)} x2={s.sx(0)} y1={s.sy(-HAND)} y2={s.sy(HAND)} stroke={C.rule} strokeWidth={6} strokeLinecap="round" opacity={0.6} />
            <text x={s.sx(-0.55)} y={s.sy(0) + 4} textAnchor="middle" fontSize={12} fill={C.force}>you</text>
            <Handle s={s} at={[0, hand]} color={C.force} step={0.1} r={10}
              label="Your end of the rope: drag it up and down, or use the up and down arrow keys"
              clamp={(p) => [0, Math.max(-HAND, Math.min(HAND, p[1]))]}
              onChange={(p) => { handY.current = p[1]; setHand(p[1]); task.touch(); }} />
            {/* height scale: the picture is stretched upward */}
            <line x1={s.sx(LEN + DAMP + 0.3)} x2={s.sx(LEN + DAMP + 0.3)} y1={s.sy(0.25)} y2={s.sy(0.35)} stroke={C.faint} strokeWidth={1.2} />
            <text x={s.sx(LEN + DAMP + 0.3) - 5} y={s.sy(0.3) + 4} textAnchor="end" fontSize={11} fill={C.faint}>10 cm</text>
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Rope {tension} N, {mu} kg/m · ticks mark each crest, brackets the gap between neighbours · heights stretched
      </p>
    </SceneCard>
  );
}
