/**
 * Chapter 8, lesson 3: the firework field shared by `BurstTheShell` and
 * `CatchTheOtherHalf`, which differ only in what the learner touches. Not a
 * widget itself.
 *
 * The picture: a shell on its dashed parabola, the burst at the top, two
 * pieces joined by a faint rod, and an iris ⊕ on the rod at their centre of
 * mass, leaving a trail. The trail is bright while both pieces fly and dim
 * once the first one lands, because from then on the ground is pushing.
 *
 * The run is `shellStateAt` from center-of-mass.ts, painted from refs onto
 * SVG elements; React only hears about it at ~8 Hz (AGENTS.md §2, rule 5).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { shellPathAt, shellStateAt, type ShellRun } from '../../lib/physics/center-of-mass.ts';
import { C, Stage, type StageApi } from './scene.tsx';

export const FIELD = { x: [-2, 77] as const, y: [-3.5, 24] as const, height: 240 };

/** Radius in world metres for a piece of mass m. */
const rad = (m: number) => 0.55 + 0.35 * Math.cbrt(m);

export interface Flight {
  play: () => void;
  reset: () => void;
  running: boolean;
  /** Has a run finished since the last reset? */
  landed: boolean;
  offPath: number;
}

/**
 * Animate `run` in real time. `onLanded` fires once, when the last piece is
 * down. Changing the run (a new kick, a new catcher) resets it.
 */
export function useShellFlight(run: ShellRun, onLanded?: () => void) {
  const sRef = useRef<StageApi | null>(null);
  const el = {
    shell: useRef<SVGCircleElement>(null), a: useRef<SVGCircleElement>(null), b: useRef<SVGCircleElement>(null),
    rod: useRef<SVGLineElement>(null), cm: useRef<SVGGElement>(null),
    trail: useRef<SVGPolylineElement>(null), after: useRef<SVGPolylineElement>(null),
  };
  const raf = useRef(0);
  const pts = useRef<{ live: string[]; after: string[] }>({ live: [], after: [] });
  const landedCb = useRef(onLanded);
  landedCb.current = onLanded;
  const [shown, setShown] = useState({ running: false, landed: false, offPath: 0 });

  const paint = (t: number) => {
    const s = sRef.current;
    if (!s) return;
    const st = shellStateAt(run, t);
    const P = (p: readonly [number, number]) => `${s.sx(p[0]).toFixed(1)},${s.sy(p[1]).toFixed(1)}`;
    const put = (c: SVGCircleElement | null, p: readonly [number, number], on: boolean) => {
      if (!c) return;
      c.setAttribute('cx', `${s.sx(p[0])}`); c.setAttribute('cy', `${s.sy(p[1])}`);
      c.style.display = on ? '' : 'none';
    };
    put(el.shell.current, shellPathAt(run, t), !st.burst);
    put(el.a.current, st.pieces[0], st.burst);
    put(el.b.current, st.pieces[1], st.burst);
    const rod = el.rod.current;
    if (rod) {
      rod.style.display = st.burst ? '' : 'none';
      rod.setAttribute('x1', `${s.sx(st.pieces[0][0])}`); rod.setAttribute('y1', `${s.sy(st.pieces[0][1])}`);
      rod.setAttribute('x2', `${s.sx(st.pieces[1][0])}`); rod.setAttribute('y2', `${s.sy(st.pieces[1][1])}`);
    }
    el.cm.current?.setAttribute('transform', `translate(${s.sx(st.cm[0])},${s.sy(st.cm[1])})`);
    if (el.cm.current) el.cm.current.style.display = st.burst ? '' : 'none';
    if (st.burst) {
      const bucket = t < run.tFirstLand ? pts.current.live : pts.current.after;
      if (bucket === pts.current.after && bucket.length === 0) bucket.push(pts.current.live.at(-1) ?? P(st.cm));
      bucket.push(P(st.cm));
    }
    el.trail.current?.setAttribute('points', pts.current.live.join(' '));
    el.after.current?.setAttribute('points', pts.current.after.join(' '));
    return st;
  };

  const reset = () => {
    cancelAnimationFrame(raf.current);
    pts.current = { live: [], after: [] };
    paint(0);
    setShown({ running: false, landed: false, offPath: 0 });
  };

  const play = () => {
    reset();
    const t0 = performance.now();
    let lastShown = 0;
    setShown({ running: true, landed: false, offPath: 0 });
    const frame = (now: number) => {
      const t = Math.min((now - t0) / 1000, run.tEnd + 0.05);
      const st = paint(t);
      const done = t >= run.tEnd + 0.05;
      if (done || now - lastShown > 120) {
        lastShown = now;
        setShown({ running: !done, landed: done, offPath: st?.offPath ?? 0 });
      }
      if (done) { landedCb.current?.(); return; }
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  };

  useEffect(() => { reset(); return () => cancelAnimationFrame(raf.current); }, [run]);

  const flight: Flight = { play, reset, ...shown };
  return { flight, sRef, el };
}

/** The field: ground with a metre scale, the launcher, the dashed path, the moving parts. */
export function ShellField({ run, rig, label, children, under }: {
  run: ShellRun;
  rig: ReturnType<typeof useShellFlight>;
  label: string;
  /** Drawn on top of everything: handles, arrows. */
  children?: (s: StageApi) => ReactNode;
  /** Drawn under the moving parts: flags, catchers. */
  under?: (s: StageApi) => ReactNode;
}) {
  const { sRef, el } = rig;
  const T = 2 * run.launch.tApex;
  const ghost = Array.from({ length: 61 }, (_, i) => shellPathAt(run, (i / 60) * T));
  return (
    <Stage x={FIELD.x} y={FIELD.y} height={FIELD.height} equal label={label}>
      {(s) => {
        sRef.current = s;
        const ticks = [];
        for (let x = 0; x <= 70; x += 10) ticks.push(x);
        return <>
          <line x1={0} x2={s.W} y1={s.sy(0)} y2={s.sy(0)} stroke={C.rule} strokeWidth={2} />
          {ticks.map((x) => <g key={x}>
            <line x1={s.sx(x)} x2={s.sx(x)} y1={s.sy(0)} y2={s.sy(0) + 6} stroke={C.rule} />
            <text x={s.sx(x)} y={s.sy(0) + 20} textAnchor="middle" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{x}</text>
          </g>)}
          <text x={s.sx(74)} y={s.sy(0) + 20} textAnchor="end" fontSize={12} fill={C.faint}>m</text>
          <rect x={s.sx(-0.7)} y={s.sy(1.4)} width={s.len(1.4)} height={s.len(1.4)} fill={C.surface} stroke={C.faint} strokeWidth={1.5} />
          <polyline points={ghost.map((p) => `${s.sx(p[0])},${s.sy(p[1])}`).join(' ')} fill="none" stroke={C.faint} strokeWidth={1.5} strokeDasharray="5 6" />
          <text x={s.sx(run.launch.range)} y={s.sy(0) - 8} textAnchor="middle" fontSize={12} fill={C.faint}>▾</text>
          {under?.(s)}
          <polyline ref={el.after} fill="none" stroke={C.position} strokeOpacity={0.4} strokeWidth={2} strokeDasharray="2 5" />
          <polyline ref={el.trail} fill="none" stroke={C.position} strokeWidth={2.5} />
          <line ref={el.rod} stroke={C.ghost} strokeWidth={1.5} strokeDasharray="3 4" style={{ display: 'none' }} />
          <circle ref={el.shell} r={s.len(rad(run.m1 + run.m2))} cx={s.sx(0)} cy={s.sy(0)} fill={C.surface} stroke={C.ink} strokeWidth={2} />
          <circle ref={el.a} r={s.len(rad(run.m1))} fill={C.surface} stroke={C.soft} strokeWidth={2} style={{ display: 'none' }} />
          <circle ref={el.b} r={s.len(rad(run.m2))} fill={C.soft} stroke={C.ink} strokeWidth={2} style={{ display: 'none' }} />
          <g ref={el.cm} style={{ display: 'none' }}>
            <circle r={7} fill="none" stroke={C.position} strokeWidth={2} />
            <line x1={-7} x2={7} stroke={C.position} strokeWidth={2} />
            <line y1={-7} y2={7} stroke={C.position} strokeWidth={2} />
          </g>
          {children?.(s)}
        </>;
      }}
    </Stage>
  );
}

/** One line under the field saying what each mark is. */
export function ShellKey({ m1, m2, extra }: { m1: number; m2: number; extra?: string }) {
  return (
    <p className="hud-label" style={{ margin: '6px 0 0' }}>
      Hollow: {m1} kg piece · filled: {m2} kg piece · iris ⊕: their centre of mass · dashed: the unburst shell’s path, landing at ▾{extra ? ` · ${extra}` : ''}
    </p>
  );
}
