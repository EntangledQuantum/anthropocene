import { useEffect, useRef, useState } from 'react';
import { ramp, slideStep, slipAngle } from '../../lib/physics/friction.ts';
import {
  MOTOR_CRATE, firstMove, loadRange, loadedBlock, rockStep, uniformBlock, type Block,
} from '../../lib/physics/tipping-ch11.ts';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * Crates on a mat whose far end you raise. Each crate either tips over its
 * lower edge or slides, whichever its threshold reaches first: the plumb line
 * from its centre of gravity (amber) shows the race.
 *
 * `crates` are uniform boxes. `motor` puts in MOTOR_CRATE instead, a tall crate
 * with a 40 kg motor inside that you drag up or down before you tilt. With
 * `id` the scene grades itself: the motor crate must slide, not tip.
 * Physics: `slideStep` from friction.ts, `rockStep` / `firstMove` from tipping-ch11.ts.
 */
export interface TipOrSlideProps {
  id?: string;
  prompt?: string;
  crates?: { w: number; h: number; mass: number; at: number; label?: string }[];
  motor?: { at: number; start: number };
  length?: number;
  muS?: number;
  muK?: number;
  explanation?: string;
}

type Mode = 'rest' | 'tip' | 'slide' | 'down';
interface Run { P: number; v: number; phi: number; omega: number; mode: Mode; at: number | null }

const DT = 1 / 480;
const MAXDEG = 45;
const LIP = 0.04;
const toDeg = (r: number) => (r * 180) / Math.PI;

export default function TipOrSlide({
  id, prompt, crates = [], motor, length = 3, muS = 0.6, muK = 0.45, explanation,
}: TipOrSlideProps) {
  const graded = Boolean(id && motor);
  const task = useTask(graded ? id : undefined, 'tip-or-slide');
  const [loadY, setLoadY] = useState(motor?.start ?? 0);
  const specs = motor
    ? [{ w: MOTOR_CRATE.w, h: MOTOR_CRATE.h, mass: MOTOR_CRATE.shellMass + MOTOR_CRATE.load.m, at: motor.at, label: '' }]
    : crates.map((c) => ({ label: `${c.mass} kg`, ...c }));
  const blocks: Block[] = motor ? [loadedBlock(MOTOR_CRATE, loadY)] : crates.map((c) => uniformBlock(c.w, c.h, c.mass));
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const fresh = (): Run[] => specs.map((c) => ({ P: c.at, v: 0, phi: 0, omega: 0, mode: 'rest', at: null }));
  const runs = useRef<Run[]>(fresh());
  const degRef = useRef(0);
  const [deg, setDeg] = useState(0);
  const sRef = useRef<StageApi | null>(null);
  const groups = useRef<(SVGGElement | null)[]>([]);
  const plumbs = useRef<(SVGGElement | null)[]>([]);
  const [shown, setShown] = useState<Run[]>(runs.current.map((r) => ({ ...r })));

  const reset = () => { runs.current = fresh(); degRef.current = 0; setDeg(0); setShown(runs.current.map((r) => ({ ...r }))); task.touch(); };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const th = (degRef.current * Math.PI) / 180;
      const surf = ramp(degRef.current, muS, muK);
      const bl = blocksRef.current;
      for (let k = 0; k < Math.round(dt / DT); k++) {
        runs.current.forEach((r, i) => {
          const b = bl[i];
          if (r.mode === 'rest' && firstMove(b, muS).kind === 'tip') {
            const o = rockStep(r, b, th, DT);
            if (o !== 'rest') { r.mode = 'tip'; r.at = degRef.current; }
            return;
          }
          if (r.mode === 'tip') {
            const o = rockStep(r, b, th, DT);
            if (o === 'over') r.mode = 'down';
            if (o === 'back') { r.mode = 'rest'; r.at = null; }
            return;
          }
          const ss = { s: r.P, v: r.v };
          slideStep(ss, b.m, surf, 0, DT);
          if (r.mode === 'rest' && ss.v !== 0) { r.mode = 'slide'; r.at = degRef.current; }
          // stop against the lip, or against the crate below
          const lo = r.phi > 0 ? b.h : 0;
          let floor = LIP;
          runs.current.forEach((o, j) => {
            if (j === i || o.P >= r.P) return;
            floor = Math.max(floor, o.phi > 0 ? o.P + 0.005 : o.P + bl[j].w + 0.005);
          });
          if (ss.s - lo < floor) { ss.s = floor + lo; ss.v = 0; }
          r.P = ss.s; r.v = ss.v;
        });
      }
      const s = sRef.current;
      if (s) runs.current.forEach((r, i) => {
        const b = bl[i];
        const a = th + r.phi;
        const px = r.P * Math.cos(th), py = r.P * Math.sin(th);
        groups.current[i]?.setAttribute('transform', `translate(${s.sx(px)} ${s.sy(py)}) rotate(${-toDeg(a)})`);
        const gx = px + b.cgX * Math.cos(a) - b.cgH * Math.sin(a);
        const gy = py + b.cgX * Math.sin(a) + b.cgH * Math.cos(a);
        const g = plumbs.current[i];
        if (g) {
          const [ln, dot] = g.children as unknown as [SVGLineElement, SVGCircleElement];
          const fy = gx * Math.tan(th);
          ln.setAttribute('x1', `${s.sx(gx)}`); ln.setAttribute('y1', `${s.sy(gy)}`);
          ln.setAttribute('x2', `${s.sx(gx)}`); ln.setAttribute('y2', `${s.sy(fy)}`);
          dot.setAttribute('cx', `${s.sx(gx)}`); dot.setAttribute('cy', `${s.sy(fy)}`);
        }
      });
      if (now - lastShown > 120) { lastShown = now; setShown(runs.current.map((r) => ({ ...r }))); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [muS, muK]);

  const th = (deg * Math.PI) / 180;
  const u = [Math.cos(th), Math.sin(th)] as const, n = [-Math.sin(th), Math.cos(th)] as const;
  const r0 = shown[0];
  const slipDeg = toDeg(slipAngle(muS));
  const word = (r: Run) => r.mode === 'rest' ? 'standing' : r.mode === 'slide' ? `slid at ${r.at!.toFixed(1)}°` : `tipped at ${r.at!.toFixed(1)}°`;
  const hit = graded && r0.mode === 'slide';
  const b0 = blocks[0];
  const miss = r0.mode === 'rest'
    ? `At ${deg.toFixed(1)}° nothing has moved yet. Keep raising the ramp.`
    : `It tipped over at ${r0.at!.toFixed(1)}°. With the motor ${loadY.toFixed(2)} m up, the centre of gravity sat ${b0.cgH.toFixed(2)} m high, and its plumb line passed the lower edge before the wood let go at ${slipDeg.toFixed(1)}°.`;
  const [lo, hi] = loadRange(MOTOR_CRATE);

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
          <Meter label="Tilt" value={deg.toFixed(1)} unit="°" />
          {shown.map((r, i) => <Meter key={i} label={motor ? 'Crate' : `${specs[i].w} × ${specs[i].h} m crate`} value={word(r)} color={r.mode === 'rest' ? C.ink : r.mode === 'slide' ? C.velocity : C.warn} />)}
          {motor && <Meter label="Motor's centre" value={loadY.toFixed(2)} unit="m up" color={C.position} />}
          <button type="button" className="anth-btn" style={{ marginLeft: 'auto' }} onClick={reset}>Start over</button>
        </div>
        {graded && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(hit, { loadY, at: r0.at, mode: r0.mode })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-0.3, length + 0.3]} y={[-0.25, length * 0.71 + 0.85]} height={340} equal
        label={`Mat tilted ${deg.toFixed(1)} degrees. ${shown.map((r, i) => `${specs[i].label || 'crate'} ${word(r)}`).join('; ')}.`}>
        {(s) => {
          sRef.current = s;
          const k = s.len(1);
          const P = (a: number, d = 0) => `${s.sx(a * u[0] + d * n[0])},${s.sy(a * u[1] + d * n[1])}`;
          return <>
            <line x1={0} x2={s.W} y1={s.sy(0)} y2={s.sy(0)} stroke={C.rule} strokeWidth={2} />
            <polygon points={[P(0), P(length), P(length, -0.08), P(0, -0.08)].join(' ')} fill={C.surface} stroke={C.rule} strokeWidth={2} />
            <polygon points={[P(0), P(LIP), P(LIP, 0.12), P(0, 0.12)].join(' ')} fill={C.faint} />
            <text x={s.sx(0.55)} y={s.sy(0) - 8} fontSize={14} fill={C.soft}>{deg.toFixed(1)}°</text>
            {specs.map((c, i) => {
              const b = blocks[i];
              return <g key={i} ref={(el) => { groups.current[i] = el; }} pointerEvents="none">
                <rect x={0} y={-c.h * k} width={c.w * k} height={c.h * k} rx={3} fill={C.surface} stroke={C.soft} strokeWidth={2} />
                {motor && <rect x={2} y={-(loadY + MOTOR_CRATE.load.h / 2) * k} width={c.w * k - 4} height={MOTOR_CRATE.load.h * k}
                  rx={2} fill={C.position} fillOpacity={0.35} stroke={C.position} strokeWidth={1.5} />}
                {!motor && <text x={(c.w * k) / 2} y={-c.h * k + 18} textAnchor="middle" fontSize={12} fill={C.faint}>{c.label}</text>}
                <g stroke={C.ink} strokeWidth={2} fill="none">
                  <circle cx={b.cgX * k} cy={-b.cgH * k} r={6} />
                  <line x1={b.cgX * k - 9} x2={b.cgX * k + 9} y1={-b.cgH * k} y2={-b.cgH * k} />
                  <line x1={b.cgX * k} x2={b.cgX * k} y1={-b.cgH * k - 9} y2={-b.cgH * k + 9} />
                </g>
              </g>;
            })}
            {specs.map((_, i) => <g key={`p${i}`} ref={(el) => { plumbs.current[i] = el; }} pointerEvents="none">
              <line stroke={C.force} strokeWidth={2} strokeDasharray="6 5" />
              <circle r={4.5} fill={C.force} />
            </g>)}
            {motor && r0.mode === 'rest' && (() => {
              const base = specs[0].at + MOTOR_CRATE.w / 2;
              return <Handle s={s} at={[base * u[0] + loadY * n[0], base * u[1] + loadY * n[1]]} color={C.position} step={0.05}
                label="The motor inside the crate: drag up or down"
                onChange={(p) => {
                  const y = (p[0] - base * u[0]) * n[0] + (p[1] - base * u[1]) * n[1];
                  setLoadY(Math.round(Math.max(lo, Math.min(hi, y)) * 100) / 100); task.touch();
                }} />;
            })()}
            <Handle s={s} at={[length * u[0], length * u[1]]} step={0.03} label="Raised end of the mat: drag up or down"
              onChange={(p) => {
                const d = Math.max(0, Math.min(MAXDEG, toDeg(Math.atan2(p[1], Math.max(p[0], 0.01)))));
                const v = Math.round(d * 10) / 10;
                degRef.current = v; setDeg(v); task.touch();
              }} />
          </>;
        }}
      </Stage>
    </SceneCard>
  );
}
