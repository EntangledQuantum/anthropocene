import { useEffect, useRef, useState } from 'react';
import {
  RAIN_DT, STROLL, WALKER, canopy, createRain, rainRelative, stepRain, walkSteps, walkerX, warmSteps, type Rain,
} from '../../lib/physics/relative-ch03.ts';
import { Arrow, C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi, type Vec } from './scene.tsx';

/**
 * Rain falling straight down, a walker, and one handle: the umbrella's tilt.
 * The picture is the pavement's view, so every drop falls vertically. Press
 * Walk and the walker crosses at 2 m/s; any drop whose path reaches the body
 * before the canopy leaves a mark where it landed, and the count is the grade.
 * Upright keeps you dry standing still and soaks your shins walking: for you,
 * the rain arrives slanted from the front. After a walk the three velocities
 * are drawn tip to tail, ending on the canopy.
 *
 * Physics: `createRain` / `stepRain` / `walkerX` from relative-ch03.ts, the
 * same steps `walkInRain` takes, so the count is the count the tests pin.
 */
export interface TiltTheUmbrellaProps {
  id?: string;
  prompt?: string;
  /** Starting tilt, degrees, + toward the way you walk. */
  tilt?: number;
  explanation?: string;
}

const SLOW = 0.5;   // simulated seconds per real second
const VK = 0.25;    // m of arrow per m/s
const SPLASH = 'var(--color-rose)';
const half = WALKER.bodyW / 2;

export default function TiltTheUmbrella({ id, prompt, tilt = 0, explanation }: TiltTheUmbrellaProps) {
  const task = useTask(id, 'tilt-the-umbrella');
  const [deg, setDeg] = useState(tilt);
  const [phase, setPhase] = useState<'idle' | 'walk' | 'done'>('idle');
  const [wet, setWet] = useState<Vec[]>([]);
  const [shownWet, setShownWet] = useState(0);
  const sRef = useRef<StageApi | null>(null);
  const drops = useRef<SVGPathElement>(null), person = useRef<SVGGElement>(null), marks = useRef<SVGGElement>(null);
  const sim = useRef<{ rain: Rain; k: number; x: number; t0: number; hits: Vec[]; walking: boolean }>({
    rain: createRain({ x0: STROLL.x0, x1: STROLL.x1, top: STROLL.top, dx: STROLL.dx, dy: STROLL.dy, speed: STROLL.rain }),
    k: 0, x: STROLL.start, t0: 0, hits: [], walking: false,
  });
  const degRef = useRef(deg);
  degRef.current = deg;

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const S = sim.current, s = sRef.current;
      if (S.walking) {
        const target = Math.min(walkSteps(STROLL), Math.floor(((now - S.t0) / 1000) * SLOW / RAIN_DT));
        for (; S.k < target; S.k++) {
          const hits = stepRain(S.rain, WALKER, degRef.current, RAIN_DT, walkerX(STROLL, S.k), walkerX(STROLL, S.k + 1));
          S.hits.push(...hits);
        }
        S.x = walkerX(STROLL, S.k);
        if (now - lastShown > 120) { lastShown = now; setShownWet(S.hits.length); }
        if (S.k >= walkSteps(STROLL)) {
          S.walking = false;
          setShownWet(S.hits.length); setWet([...S.hits]); setPhase('done');
          task.check(S.hits.length === 0, { tilt: degRef.current, wet: S.hits.length });
        }
      } else {
        // Standing: the rain keeps falling on a walker who is not moving.
        const n = Math.round(Math.min(0.05, (now - last) / 1000) * SLOW / RAIN_DT);
        for (let i = 0; i < n; i++) stepRain(S.rain, WALKER, degRef.current, RAIN_DT, S.x, S.x);
      }
      last = now;
      if (s && drops.current) {
        let d = '';
        const { x: xs, y: ys, alive } = S.rain;
        for (let k = 0; k < xs.length; k++) {
          if (!alive[k] || xs[k] < s.x[0] || xs[k] > s.x[1]) continue;
          d += `M${s.sx(xs[k]).toFixed(1)},${s.sy(ys[k] + 0.14).toFixed(1)}V${s.sy(ys[k]).toFixed(1)}`;
        }
        drops.current.setAttribute('d', d);
        const tx = `translate(${s.len(S.x - STROLL.start)},0)`;
        person.current?.setAttribute('transform', tx);
        marks.current?.setAttribute('transform', tx);
        if (S.walking && marks.current) {
          marks.current.innerHTML = S.hits.map((h) => `<circle cx="${s.sx(h[0] + STROLL.start)}" cy="${s.sy(h[1])}" r="2.6" style="fill:${SPLASH}"/>`).join('');
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [task.check]);

  const walk = () => {
    const S = sim.current;
    if (S.walking) return;
    // Warm up off-stage so the rain is already in its steady state for a walker
    // at this speed: exactly the walk `walkInRain` counts.
    S.rain = createRain({ x0: STROLL.x0, x1: STROLL.x1, top: STROLL.top, dx: STROLL.dx, dy: STROLL.dy, speed: STROLL.rain });
    for (let k = -warmSteps(STROLL); k < 0; k++) stepRain(S.rain, WALKER, deg, RAIN_DT, walkerX(STROLL, k), walkerX(STROLL, k + 1));
    S.k = 0; S.x = STROLL.start; S.hits = []; S.t0 = performance.now(); S.walking = true;
    if (marks.current) marks.current.innerHTML = '';
    setWet([]); setShownWet(0); setPhase('walk'); task.touch();
  };

  const edit = (p: Vec) => {
    if (phase === 'walk') return;
    const a = Math.max(-40, Math.min(60, (Math.atan2(p[0] - WALKER.hand[0], p[1] - WALKER.hand[1]) * 180) / Math.PI));
    setDeg(Math.round(a)); task.touch();
    if (wet.length || shownWet) {
      setWet([]); setShownWet(0);
      if (marks.current) marks.current.innerHTML = '';
    }
  };

  const cp = canopy(WALKER, deg);
  const axis: Vec = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
  const knob: Vec = [cp.centre[0] + axis[0] * 0.38, cp.centre[1] + axis[1] * 0.38];
  const rel = rainRelative(STROLL.rain, STROLL.walk);
  const front = wet.filter((h) => h[0] >= half - 1e-6).length, back = wet.filter((h) => h[0] <= -half + 1e-6).length;
  const head = wet.length - front - back;
  const parts = [front && `${front} on your front`, head && `${head} on top of your head`, back && `${back} on your back`].filter(Boolean).join(', ');
  const miss = wet.length ? `${wet.length} drops hit you: ${parts}. The highest landed ${Math.max(...wet.map((h) => h[1])).toFixed(2)} m up.` : undefined;
  const offset = phase === 'idle' ? 0 : STROLL.walk * STROLL.duration;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label="Tilt" value={deg === 0 ? 'upright' : `${Math.abs(deg)}° ${deg > 0 ? 'forward' : 'back'}`} />
          <Meter label="Drops on you" value={String(shownWet)} color={shownWet ? SPLASH : C.ink} />
          <Meter label="Rain" value={`${STROLL.rain}`} unit="m/s down" color={C.velocity} />
        </div>
        {id
          ? <CheckBar label="Walk" onCheck={walk} verdict={task.verdict} done={task.done} disabled={phase === 'walk'} miss={miss} hit={explanation} />
          : <div><button type="button" className="anth-btn anth-btn-primary" onClick={walk} disabled={phase === 'walk'}>Walk</button></div>}
      </div>}>
      <Stage x={[-1, 7]} y={[-0.35, 3.2]} height={300} equal ground
        label={`Rain falling straight down at ${STROLL.rain} metres per second. A walker with an umbrella tilted ${deg} degrees.`}>
        {(s) => { sRef.current = s; const X = (x: number) => s.sx(x + STROLL.start); return <>
          {[0, 1, 2, 3, 4, 5, 6].map((m) => <text key={m} x={X(m)} y={s.sy(0) + 16} textAnchor="middle" fontSize={11} fill={C.faint} fontFamily="var(--font-mono)">{m} m</text>)}
          <path ref={drops} stroke={C.faint} strokeWidth={1.4} strokeLinecap="round" />
          <g ref={person}>
            <circle cx={X(0)} cy={s.sy(1.6)} r={s.len(0.13)} fill={C.surface} stroke={C.ink} strokeWidth={2} />
            <rect x={X(-half)} y={s.sy(1.45)} width={s.len(2 * half)} height={s.len(0.62)} rx={6} fill={C.surface} stroke={C.ink} strokeWidth={2} />
            <line x1={X(-0.08)} x2={X(-0.1)} y1={s.sy(0.83)} y2={s.sy(0)} stroke={C.ink} strokeWidth={4} strokeLinecap="round" />
            <line x1={X(0.08)} x2={X(0.12)} y1={s.sy(0.83)} y2={s.sy(0)} stroke={C.ink} strokeWidth={4} strokeLinecap="round" />
            <line x1={X(0.05)} y1={s.sy(1.4)} x2={X(WALKER.hand[0])} y2={s.sy(WALKER.hand[1])} stroke={C.ink} strokeWidth={3} strokeLinecap="round" />
            <line x1={X(WALKER.hand[0])} y1={s.sy(WALKER.hand[1])} x2={X(cp.centre[0] + axis[0] * 0.3)} y2={s.sy(cp.centre[1] + axis[1] * 0.3)} stroke={C.soft} strokeWidth={2.5} />
            <path d={`M${X(cp.back[0])},${s.sy(cp.back[1])}Q${X(cp.centre[0] + axis[0] * 0.5)},${s.sy(cp.centre[1] + axis[1] * 0.5)} ${X(cp.front[0])},${s.sy(cp.front[1])}Z`}
              fill={C.surface} stroke={C.ink} strokeWidth={2} />
            {phase === 'idle' && <Arrow s={s} from={[STROLL.start + 0.35, 1.0]} to={[STROLL.start + 0.35 + STROLL.walk * VK, 1.0]} color={C.velocity} label={`you ${STROLL.walk} m/s`} />}
          </g>
          <g ref={marks} />
          {phase === 'done' && (() => {
            // Tip to tail, behind the walker: rain over ground + (− you) = rain as you meet it.
            // Its slanted side is the direction the shaft has to point along.
            const E: Vec = [STROLL.start + offset - 2.0, 1.35];
            const p0: Vec = [E[0] - rel[0] * VK, E[1] - rel[1] * VK];
            const mid: Vec = [p0[0], E[1]];
            const tag = (at: Vec, dx: number, dy: number, anchor: 'start' | 'middle' | 'end', color: string, text: string) =>
              <text x={s.sx(at[0]) + dx} y={s.sy(at[1]) + dy} textAnchor={anchor} fontSize={13} fontWeight={600} fill={color}
                stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">{text}</text>;
            return <g>
              <Arrow s={s} from={p0} to={mid} color={C.velocity} dash="6 4" />
              <Arrow s={s} from={mid} to={E} color={C.soft} />
              <Arrow s={s} from={p0} to={E} color={C.velocity} width={3.5} />
              {tag([p0[0], (p0[1] + mid[1]) / 2], 8, 4, 'start', C.velocity, `rain ${STROLL.rain} m/s`)}
              {tag([(mid[0] + E[0]) / 2, E[1]], 0, 20, 'middle', C.soft, `− you ${STROLL.walk} m/s`)}
              {tag([(p0[0] + E[0]) / 2, (p0[1] + E[1]) / 2], -10, 0, 'end', C.velocity, 'rain as you meet it')}
            </g>;
          })()}
          {phase !== 'walk' && !task.done && <Handle s={s} at={[knob[0] + STROLL.start + offset, knob[1]]} step={0.05} label="Umbrella: drag to tilt it"
            onChange={(p) => edit([p[0] - STROLL.start - offset, p[1]])} />}
        </>; }}
      </Stage>
    </SceneCard>
  );
}
