import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { blockTipAngle, cabinetBlock, CABINET, plumbOffset, rockStep, type RockState } from '../../lib/physics/tipping-ch11.ts';
import { C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * A filing cabinet, seen from the side, and your hand on its back corner.
 *
 * Drag the cabinet forward onto its front edge and let go. It rocks back onto
 * its base, or it goes over on its face, or, let go at just the right angle,
 * it hangs on the edge for a moment first. The cross is its centre of
 * gravity. The amber plumb line hangs from it to the floor; in the graded
 * scene it appears only once you have let go once, so the first judgement is
 * yours.
 *
 * With `id`, the scene grades itself: let go within `tolerance` degrees of the
 * balance angle. Physics: `rockStep` / `plumbOffset` from tipping-ch11.ts.
 */
export interface BalanceOnEdgeProps {
  id?: string;
  prompt?: string;
  /** Degrees either side of the balance angle that count. */
  tolerance?: number;
  explanation?: string;
}

const DT = 1 / 1000;
const MAX = (75 * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;
const W = CABINET.w, H = CABINET.h;
// the back-top corner, measured from the front-bottom edge the cabinet pivots on
const CORNER = Math.atan2(H, -W);

type Mode = 'rest' | 'held' | 'free' | 'back' | 'over';

export default function BalanceOnEdge({ id, prompt, tolerance = 1, explanation }: BalanceOnEdgeProps) {
  const task = useTask(id, 'balance-on-edge');
  const b = cabinetBlock();
  const tip = blockTipAngle(b);
  const st = useRef<RockState>({ phi: 0, omega: 0 });
  const mode = useRef<Mode>('rest');
  const grab = useRef<{ phi: number; beta: number } | null>(null);
  const sRef = useRef<StageApi | null>(null);
  const body = useRef<SVGGElement>(null);
  const plumb = useRef<SVGGElement>(null);
  const [released, setReleased] = useState<number | null>(null);
  const [shown, setShown] = useState({ phi: 0, mode: 'rest' as Mode });
  const plumbOn = !id || released !== null;
  const plumbOnRef = useRef(plumbOn);
  plumbOnRef.current = plumbOn;

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (mode.current === 'free') {
        for (let k = 0; k < Math.round(dt / DT); k++) {
          const o = rockStep(st.current, b, 0, DT);
          if (o === 'back' || o === 'rest') { mode.current = 'back'; break; }
          if (o === 'over') { mode.current = 'over'; break; }
        }
      }
      const s = sRef.current;
      if (s) {
        const phi = st.current.phi;
        body.current?.setAttribute('transform', `rotate(${toDeg(phi)} ${s.sx(0)} ${s.sy(0)})`);
        // the centre of gravity in the world, and the vertical through it
        const gx = -(W / 2) * Math.cos(phi) + (H / 2) * Math.sin(phi);
        const gy = (W / 2) * Math.sin(phi) + (H / 2) * Math.cos(phi);
        const g = plumb.current;
        if (g) {
          g.style.display = plumbOnRef.current ? '' : 'none';
          const [ln, dot] = g.children as unknown as [SVGLineElement, SVGCircleElement];
          ln.setAttribute('x1', `${s.sx(gx)}`); ln.setAttribute('y1', `${s.sy(gy)}`);
          ln.setAttribute('x2', `${s.sx(gx)}`); ln.setAttribute('y2', `${s.sy(0)}`);
          dot.setAttribute('cx', `${s.sx(gx)}`); dot.setAttribute('cy', `${s.sy(0)}`);
        }
      }
      if (now - lastShown > 120) { lastShown = now; setShown({ phi: st.current.phi, mode: mode.current }); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const world = (e: PointerEvent): [number, number] | null => {
    const s = sRef.current, svg = (e.currentTarget as SVGElement).ownerSVGElement;
    const ctm = svg?.getScreenCTM();
    if (!s || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [(p.x - s.sx(0)) / (s.sx(1) - s.sx(0)), (p.y - s.sy(0)) / (s.sy(1) - s.sy(0))];
  };
  const hold = (phi: number) => {
    st.current = { phi: Math.max(0, Math.min(MAX, phi)), omega: 0 };
    mode.current = 'held';
    task.touch();
  };
  const letGo = () => {
    if (mode.current !== 'held') return;
    grab.current = null;
    if (st.current.phi <= 0) { mode.current = 'rest'; return; }
    mode.current = 'free';
    setReleased(st.current.phi);
  };
  const reset = () => { st.current = { phi: 0, omega: 0 }; mode.current = 'rest'; grab.current = null; task.touch(); };

  const off = released === null ? 0 : plumbOffset(b, released);
  const hit = released !== null && Math.abs(released - tip) <= (tolerance * Math.PI) / 180;
  const miss = released === null
    ? 'Tilt it onto its edge and let go first.'
    : `You let go at ${toDeg(released).toFixed(1)}°. The plumb line from its centre of gravity landed ${Math.abs(off * 100).toFixed(1)} cm ${off < 0 ? 'inside the front edge, so it fell back' : 'past the front edge, so it went over'}.`;
  const status = { rest: 'standing', held: 'held on its edge', free: 'let go', back: 'fell back', over: 'fell over' }[shown.mode];

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
          <Meter label="Tilt" value={toDeg(shown.phi).toFixed(1)} unit="°" />
          <Meter label="Cabinet" value={status} />
          {released !== null && <Meter label="Let go at" value={toDeg(released).toFixed(1)} unit="°" color={C.force} />}
          <button type="button" className="anth-btn" style={{ marginLeft: 'auto' }} onClick={reset}>Stand it up</button>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(hit, { released })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-0.9, 1.5]} y={[-0.12, 1.55]} height={320} equal
        label={`Filing cabinet tilted ${toDeg(shown.phi).toFixed(0)} degrees onto its front edge, ${status}.`}>
        {(s) => {
          sRef.current = s;
          const k = s.len(1);
          const drawers = [0.35, 0.67, 0.99];
          return <>
            <line x1={0} x2={s.W} y1={s.sy(0)} y2={s.sy(0)} stroke={C.rule} strokeWidth={2} />
            {Array.from({ length: 26 }, (_, i) => i * 26).map((x) => (
              <line key={x} x1={x} y1={s.sy(0) + 3} x2={x - 9} y2={s.sy(0) + 12} stroke={C.grid} strokeWidth={1.2} />
            ))}
            <g ref={body} style={{ cursor: 'grab' }}
              onPointerDown={(e) => {
                const p = world(e); if (!p) return;
                (e.target as Element).setPointerCapture(e.pointerId);
                grab.current = { phi: st.current.phi, beta: Math.atan2(p[1], p[0]) };
                hold(st.current.phi);
              }}
              onPointerMove={(e) => {
                const p = world(e); if (!p || !grab.current) return;
                hold(grab.current.phi + grab.current.beta - Math.atan2(p[1], p[0]));
              }}
              onPointerUp={letGo} onPointerCancel={letGo}>
              <rect x={s.sx(-W)} y={s.sy(H)} width={W * k} height={H * k} rx={3} fill={C.surface} stroke={C.soft} strokeWidth={2} />
              {drawers.map((y) => <line key={y} x1={s.sx(-W)} x2={s.sx(0)} y1={s.sy(y)} y2={s.sy(y)} stroke={C.faint} strokeWidth={1.2} />)}
              {[0.2, 0.51, 0.83, 1.15].map((y) => <rect key={y} x={s.sx(0)} y={s.sy(y) - 8} width={5} height={16} rx={2} fill={C.faint} />)}
              <g stroke={C.ink} strokeWidth={2} fill="none">
                <circle cx={s.sx(-W / 2)} cy={s.sy(H / 2)} r={8} />
                <line x1={s.sx(-W / 2) - 12} x2={s.sx(-W / 2) + 12} y1={s.sy(H / 2)} y2={s.sy(H / 2)} />
                <line x1={s.sx(-W / 2)} x2={s.sx(-W / 2)} y1={s.sy(H / 2) - 12} y2={s.sy(H / 2) + 12} />
              </g>
              <circle cx={s.sx(-W)} cy={s.sy(H)} r={10} fill={C.surface} stroke={C.position} strokeWidth={2.5}
                tabIndex={0} role="slider" aria-label="Your hand on the cabinet's back corner: arrow keys tilt it, Enter lets go"
                aria-valuetext={`${toDeg(shown.phi).toFixed(1)} degrees`}
                onKeyDown={(e) => {
                  const d = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[e.key];
                  if (d !== undefined) { e.preventDefault(); if (mode.current !== 'held') st.current.omega = 0; hold(st.current.phi + (d * Math.PI) / 180); }
                  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); letGo(); }
                }} />
            </g>
            <g ref={plumb} pointerEvents="none">
              <line stroke={C.force} strokeWidth={2} strokeDasharray="6 5" />
              <circle r={5} fill={C.force} />
            </g>
            <circle cx={s.sx(0)} cy={s.sy(0)} r={4.5} fill={C.ink} pointerEvents="none" />
            <text x={s.sx(-W / 2)} y={s.sy(H) - 14} textAnchor="middle" fontSize={13} fill={C.faint}>35 kg, 0.5 m deep, 1.3 m tall</text>
          </>;
        }}
      </Stage>
    </SceneCard>
  );
}
