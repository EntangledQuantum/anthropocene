import { useEffect, useRef, useState } from 'react';
import { boatThroughWater, crossRiver, ferryAt, raftAt, type Crossing, type River } from '../../lib/physics/relative-ch03.ts';
import { Arrow, C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi, type Vec } from './scene.tsx';

/**
 * A river seen from above, flowing left to right, a ferry at the near jetty
 * and one handle: the bow. Cast off and the ferry crabs across, pointing one
 * way and moving another. A raft let go at the same moment drifts with the
 * water, and every five seconds a faint line is drawn from the raft to the
 * boat: those lines are the trip as the raft tells it, dead straight along the
 * bow. After a run, the three velocities sit on the river tip to tail.
 *
 * Graded with `id` and a `goal`: 'opposite' lands on the far jetty;
 * 'quickest' reaches the far bank in the least time, anywhere.
 * Physics: `crossRiver`, `ferryAt`, `raftAt` in relative-ch03.ts.
 */
export interface FerryAcrossTheCurrentProps {
  id?: string;
  prompt?: string;
  /** Boat through the water, m/s. */
  boat?: number;
  /** Water over the ground, m/s, left to right. */
  current?: number;
  /** Jetty to jetty, m. */
  width?: number;
  /** Starting heading, degrees from straight across, + upstream. */
  heading?: number;
  goal?: 'opposite' | 'quickest';
  /** 'opposite': metres from the jetty. 'quickest': fraction over the least time. */
  tolerance?: number;
  explanation?: string;
}

const K = 10;         // m of arrow per m/s
const PIER = 6;       // pier length, m
const SPEEDUP = 6;    // simulated seconds per real second
const STROBE = 5;     // s between raft-to-boat lines
const X: [number, number] = [-70, 165];

const fmt = (v: number, d = 1) => (Math.abs(v) < 0.05 ? '0' : v.toFixed(d));

export default function FerryAcrossTheCurrent({
  id, prompt, boat = 4, current = 3, width = 100, heading = 0, goal, tolerance, explanation,
}: FerryAcrossTheCurrentProps) {
  const graded = Boolean(id && goal);
  const task = useTask(graded ? id : undefined, 'ferry-across-the-current');
  const river: River = { width, current, boat };
  const [deg, setDeg] = useState(heading);
  const [run, setRun] = useState<Crossing | null>(null);
  const [going, setGoing] = useState(false);
  const [clock, setClock] = useState(0);
  const sRef = useRef<StageApi | null>(null);
  const hull = useRef<SVGPolygonElement>(null), raft = useRef<SVGRectElement>(null);
  const trail = useRef<SVGPolylineElement>(null), flow = useRef<SVGPathElement>(null), strobes = useRef<SVGGElement>(null);
  const live = useRef<{ t0: number; c: Crossing; tEnd: number; pts: string[]; shown: number } | null>(null);

  const hullPoints = (s: StageApi, at: Vec, h: number) => {
    const b = boatThroughWater(1, h), n: Vec = [b[1], -b[0]];
    const p = (f: number, q: number): string => `${s.sx(at[0] + b[0] * f + n[0] * q)},${s.sy(at[1] + b[1] * f + n[1] * q)}`;
    return [p(7, 0), p(2.5, 2.8), p(-6, 2.8), p(-6, -2.8), p(2.5, -2.8)].join(' ');
  };

  // One loop for the water and the trip. It lives in refs; React hears at ~8 Hz.
  useEffect(() => {
    let raf = 0, lastShown = 0;
    const frame = (now: number) => {
      const s = sRef.current;
      if (s && flow.current) {
        const span = X[1] - X[0], off = ((now / 1000) * current * SPEEDUP) % 24;
        let d = '';
        for (let j = 0; j < 7; j++) for (let x = X[0] - 24; x < X[1]; x += 24) {
          const xx = x + off + (j % 2) * 12, yy = (j + 0.5) * (width / 7);
          if (xx > X[0] && xx + 5 < X[0] + span) d += `M${s.sx(xx)},${s.sy(yy)}h${s.len(5)}`;
        }
        flow.current.setAttribute('d', d);
      }
      const L = live.current;
      if (s && L) {
        const t = Math.min(L.tEnd, ((now - L.t0) / 1000) * SPEEDUP);
        const at = ferryAt(river, L.c.headingDeg, t), r = raftAt(river, t);
        hull.current?.setAttribute('points', hullPoints(s, at, L.c.headingDeg));
        raft.current?.setAttribute('x', `${s.sx(r[0] - 2)}`);
        L.pts.push(`${s.sx(at[0])},${s.sy(at[1])}`);
        trail.current?.setAttribute('points', L.pts.join(' '));
        const g = strobes.current;
        if (g) [...g.children].forEach((el, i) => el.setAttribute('visibility', (i + 1) * STROBE <= t ? 'visible' : 'hidden'));
        if (now - lastShown > 120 || t >= L.tEnd) { lastShown = now; setClock(t); }
        if (t >= L.tEnd) {
          live.current = null; setGoing(false); setRun(L.c);
          if (graded) {
            const ok = goal === 'opposite' ? Math.abs(L.c.landX) <= (tolerance ?? 3)
              : L.c.time <= (width / boat) * (1 + (tolerance ?? 0.01));
            task.check(ok, { heading: L.c.headingDeg, landX: L.c.landX, time: L.c.time });
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, width, boat, deg, goal, tolerance, graded, task.check]);

  const castOff = () => {
    if (going) return;
    const c = crossRiver(river, deg);
    // Stop at the far bank, or when the boat leaves the picture.
    const g = c.ground, xEdge = g[0] > 0 ? (X[1] - 6) / g[0] : g[0] < 0 ? (X[0] + 6) / g[0] : Infinity;
    live.current = { t0: performance.now(), c, tEnd: Math.min(c.time, xEdge), pts: [], shown: 0 };
    setRun(null); setGoing(true); setClock(0); task.touch();
  };

  const edit = (p: Vec) => {
    if (going) return;
    const h = Math.max(-75, Math.min(75, (Math.atan2(-p[0], p[1]) * 180) / Math.PI));
    setDeg(+h.toFixed(1)); setRun(null); task.touch();
    const s = sRef.current; if (!s) return;
    trail.current?.setAttribute('points', '');
    hull.current?.setAttribute('points', hullPoints(s, [0, 0], h));
    raft.current?.setAttribute('x', `${s.sx(-2)}`);
    if (strobes.current) [...strobes.current.children].forEach((el) => el.setAttribute('visibility', 'hidden'));
  };

  const c = crossRiver(river, deg);
  const bow = boatThroughWater(boat, deg);
  const tip: Vec = [bow[0] * K, bow[1] * K];
  const nStrobe = Number.isFinite(c.time) ? Math.floor(Math.min(c.time, 60) / STROBE) : 0;
  const side = (x: number) => (x > 0 ? 'downstream' : 'upstream');
  const where = !run ? '–' : Math.abs(run.landX) < 0.05 ? 'on the jetty' : `${fmt(Math.abs(run.landX))} m ${side(run.landX)}`;

  let miss: string | undefined;
  if (run && goal === 'opposite') {
    const bowPart = run.wonBack >= 0 ? `your bow won back ${fmt(run.wonBack)} m` : `your bow added ${fmt(-run.wonBack)} m more`;
    miss = `Landed ${fmt(Math.abs(run.landX))} m ${side(run.landX)} of the jetty. In ${fmt(run.time)} s the water carried you ${fmt(run.carried)} m and ${bowPart}.`;
  } else if (run && goal === 'quickest') {
    miss = `That took ${fmt(run.time)} s. Only ${fmt(Math.cos((run.headingDeg * Math.PI) / 180) * boat, 2)} of your ${boat} m/s pointed across the river.`;
  }

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label="Bow" value={Math.abs(deg) < 0.05 ? 'straight across' : `${fmt(Math.abs(deg))}° ${deg > 0 ? 'upstream' : 'downstream'}`} />
          <Meter label="Time" value={fmt(clock)} unit="s" />
          <Meter label="Landed" value={where} color={C.position} />
        </div>
        {graded
          ? <CheckBar label="Cast off" onCheck={castOff} verdict={task.verdict} done={task.done} disabled={going} miss={miss} hit={explanation} />
          : <div><button type="button" className="anth-btn anth-btn-primary" onClick={castOff} disabled={going}>Cast off</button></div>}
      </div>}>
      <Stage x={X} y={[-PIER - 16, width + PIER + 16]} height={390} equal
        label={`River ${width} metres wide flowing right at ${current} metres per second. Ferry pointed ${fmt(Math.abs(deg))} degrees ${deg >= 0 ? 'upstream' : 'downstream'}.`}>
        {(s) => { sRef.current = s; const top = width + PIER, x0 = s.x[0], x1 = s.x[1]; return <>
          <rect x={s.sx(x0)} y={s.sy(top)} width={s.len(x1 - x0)} height={s.sy(-PIER) - s.sy(top)} fill="var(--color-raised)" />
          <line x1={s.sx(x0)} x2={s.sx(x1)} y1={s.sy(top)} y2={s.sy(top)} stroke={C.rule} strokeWidth={2} />
          <line x1={s.sx(x0)} x2={s.sx(x1)} y1={s.sy(-PIER)} y2={s.sy(-PIER)} stroke={C.rule} strokeWidth={2} />
          <path ref={flow} stroke={C.ghost} strokeWidth={2} strokeLinecap="round" />
          {[-50, -25, 0, 25, 50, 75, 100, 125, 150].filter((m) => m > x0 + 4 && m < x1 - 4).map((m) => <g key={m}>
            <line x1={s.sx(m)} x2={s.sx(m)} y1={s.sy(top)} y2={s.sy(top) - 6} stroke={C.faint} />
            <text x={s.sx(m)} y={s.sy(top) - 10} textAnchor="middle" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{m === 0 ? 'jetty' : `${m} m`}</text>
          </g>)}
          <rect x={s.sx(-2)} y={s.sy(top)} width={s.len(4)} height={s.len(PIER)} fill={C.soft} />
          <rect x={s.sx(-2)} y={s.sy(0)} width={s.len(4)} height={s.len(PIER)} fill={C.soft} />
          <text x={s.sx(x1) - 8} y={s.sy(-PIER) + 18} textAnchor="end" fontSize={13} fill={C.soft}>current {current} m/s →</text>
          <text x={s.sx(-2) - 8} y={s.sy(-PIER) + 18} textAnchor="end" fontSize={12} fill={C.faint}>start</text>
          <g ref={strobes}>{Array.from({ length: nStrobe }, (_, i) => {
            const t = (i + 1) * STROBE, b = ferryAt(river, deg, t), r = raftAt(river, t);
            return <g key={i} visibility="hidden">
              <line x1={s.sx(r[0])} y1={s.sy(r[1])} x2={s.sx(b[0])} y2={s.sy(b[1])} stroke={C.faint} strokeDasharray="3 4" />
              <circle cx={s.sx(b[0])} cy={s.sy(b[1])} r={3} fill={C.position} />
            </g>;
          })}</g>
          <polyline ref={trail} fill="none" stroke={C.position} strokeWidth={2} />
          <rect ref={raft} x={s.sx(-2)} y={s.sy(2)} width={s.len(4)} height={s.len(4)} fill="none" stroke={C.ink} strokeWidth={1.5} />
          <polygon ref={hull} points={hullPoints(s, [0, 0], deg)} fill={C.surface} stroke={C.ink} strokeWidth={2} />
          {run && (() => {
            const w: Vec = [tip[0] + current * K, tip[1]], g: Vec = [run.ground[0] * K, run.ground[1] * K];
            const tag = (at: Vec, dx: number, dy: number, anchor: 'start' | 'middle' | 'end', color: string, text: string) =>
              <text x={s.sx(at[0]) + dx} y={s.sy(at[1]) + dy} textAnchor={anchor} fontSize={13} fontWeight={600} fill={color}
                stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">{text}</text>;
            return <g>
              {current >= boat && <line x1={s.sx(0)} x2={s.sx(0)} y1={s.sy(0)} y2={s.sy(width)} stroke={C.faint} strokeDasharray="2 5" />}
              {current >= boat && <circle cx={s.sx(current * K)} cy={s.sy(0)} r={s.len(boat * K)} fill="none" stroke={C.faint} strokeDasharray="2 5" />}
              <Arrow s={s} from={[0, 0]} to={tip} color={C.velocity} dash="6 4" />
              <Arrow s={s} from={tip} to={w} color={C.soft} />
              <Arrow s={s} from={[0, 0]} to={g} color={C.velocity} width={4} />
              {tag([tip[0] / 2, tip[1] / 2], tip[0] < -1 ? -10 : 10, 0, tip[0] < -1 ? 'end' : 'start', C.velocity, `through water ${boat} m/s`)}
              {tag([(tip[0] + w[0]) / 2, tip[1]], 0, -10, 'middle', C.soft, `+ water ${current} m/s`)}
              {tag([g[0] / 2, g[1] / 2], 12, 14, 'start', C.velocity, `= over ground ${run.groundSpeed.toFixed(1)} m/s`)}
            </g>;
          })()}
          {!run && <g>
            <Arrow s={s} from={[0, 0]} to={tip} color={C.velocity} />
            <text x={s.sx(tip[0] / 2) + (tip[0] < -1 ? -12 : 12)} y={s.sy(tip[1] / 2)} textAnchor={tip[0] < -1 ? 'end' : 'start'} fontSize={13} fontWeight={600}
              fill={C.velocity} stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">{boat} m/s through water</text>
          </g>}
          {!going && !task.done && <Handle s={s} at={tip} step={0.5} label="Bow: drag to turn the ferry" onChange={edit} color={C.velocity}
            clamp={(p) => { const m = Math.hypot(p[0], p[1]) || 1; return [p[0] / m * boat * K, Math.max(0.1, p[1]) / m * boat * K]; }} />}
        </>; }}
      </Stage>
    </SceneCard>
  );
}
