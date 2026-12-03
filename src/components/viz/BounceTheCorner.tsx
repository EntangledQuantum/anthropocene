import { useEffect, useMemo, useRef, useState } from 'react';
import { CAR, bodyForces, bounces, criticalDamping, goodShock, overshoot, released, settleTime } from '../../lib/physics/damping-ch14.ts';
import { C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * The mechanic's shock-absorber test: one corner of a car on its spring and
 * damper. Press it 6 cm down, let go, and watch it come back to level.
 *
 * Two controls: the damper setting, and the press. The motion after release is
 * the exact solution of m ẍ + b ẋ + k x = 0 (`released`), and the two amber
 * arrows on the body are the spring's extra push −kx and the damper's −bẋ. When
 * the damper is far too stiff, the arrows nearly cancel and the car creeps. The
 * strip is the body's height since release, drawn as it happens.
 *
 * Graded (`id`): the fastest return that never rises past level (`goodShock`).
 */
export interface BounceTheCornerProps {
  id?: string;
  prompt?: string;
  /** Starting damper setting, kN·s/m. */
  start?: number;
  explanation?: string;
}

const MAX = 20, PRESS_T = 0.6, HOLD_T = 0.25, SPAN = 4;
const Y0 = 0.62; // body underside at rest, m
const TR = { x0: 0.22, x1: 1.27, y0: 0.27, y1: 0.83, cm: 7 };
const F_SCALE = 0.17 / 1000; // m of arrow per newton

type Run = { phase: 'idle' | 'press' | 'run'; t: number; b: number };

export default function BounceTheCorner({ id, prompt, start = 1, explanation }: BounceTheCornerProps) {
  const task = useTask(id, 'bounce-the-corner');
  const [kn, setKn] = useState(start);
  const knRef = useRef(start);
  const [ran, setRan] = useState<number | null>(null); // damper (N·s/m) of the last completed release
  const [shown, setShown] = useState({ x: 0, phase: 'idle' as Run['phase'] });
  const stage = useRef<StageApi | null>(null);
  const run = useRef<Run>({ phase: 'idle', t: 0, b: start * 1000 });
  const hist = useRef<{ t: number; x: number }[]>([]);
  const els = useRef<Record<string, SVGElement | null>>({});

  const press = () => {
    run.current = { phase: 'press', t: 0, b: knRef.current * 1000 };
    hist.current = [];
    setRan(null);
    task.touch();
  };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const r = run.current;
      let x = 0, f = { spring: 0, damper: 0 };
      if (r.phase === 'press') {
        r.t += dt;
        const u = Math.min(r.t / PRESS_T, 1);
        x = -CAR.press * u * u * (3 - 2 * u);
        f = { spring: -CAR.k * x, damper: 0 };
        if (r.t >= PRESS_T + HOLD_T) { r.phase = 'run'; r.t = 0; hist.current = [{ t: 0, x: -CAR.press }]; setRan(r.b); }
      } else if (r.phase === 'run') {
        r.t += dt;
        x = released(r.b, r.t).x;
        f = bodyForces(r.b, r.t);
        if (r.t <= SPAN) hist.current.push({ t: r.t, x });
      }
      const s = stage.current;
      if (s) {
        const dy = s.sy(Y0 + x) - s.sy(Y0);
        els.current.body?.setAttribute('transform', `translate(0,${dy.toFixed(2)})`);
        els.current.spring?.setAttribute('d', coil(s, -0.42, 0.27, Y0 + x));
        els.current.rod?.setAttribute('y1', String(s.sy(Y0 + x)));
        els.current.rod?.setAttribute('y2', String(s.sy(Y0 + x - 0.2)));
        els.current.piston?.setAttribute('y1', String(s.sy(Y0 + x - 0.2)));
        els.current.piston?.setAttribute('y2', String(s.sy(Y0 + x - 0.2)));
        const tx = (t: number) => s.sx(TR.x0 + (t / SPAN) * (TR.x1 - TR.x0));
        const ty = (v: number) => s.sy((TR.y0 + TR.y1) / 2 + ((v * 100) / TR.cm) * ((TR.y1 - TR.y0) / 2));
        els.current.trace?.setAttribute('points', hist.current.map((p) => `${tx(p.t).toFixed(1)},${ty(p.x).toFixed(1)}`).join(' '));
        const by = Y0 + x;
        setArrow(s, els.current.push, -0.75, by + 0.55, r.phase === 'press' ? by + 0.36 : by + 0.55);
        setArrow(s, els.current.spring_f, -0.86, by + 0.1, by + 0.1 + f.spring * F_SCALE);
        setArrow(s, els.current.damper_f, -0.62, by + 0.1, by + 0.1 + f.damper * F_SCALE);
      }
      if (now - lastShown > 125) {
        lastShown = now;
        setShown({ x, phase: r.phase });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const stats = useMemo(() => ran === null ? null : {
    settle: settleTime(ran), rise: overshoot(ran) * 1000, bounces: bounces(ran), good: goodShock(ran),
  }, [ran]);
  const slow = stats ? stats.settle > 1.25 * settleTime(criticalDamping()) : false;

  const miss = !stats
    ? 'Press and let go first, then check.'
    : stats.rise > CAR.flat * 1000
      ? `At ${(ran! / 1000).toFixed(1)} kN·s/m the body rises ${stats.rise.toFixed(1)} mm past level${stats.bounces > 1 ? ` and swings through ${stats.bounces} times` : ''}, and takes ${stats.settle.toFixed(2)} s to settle within 2 mm.`
      : slow
        ? `At ${(ran! / 1000).toFixed(1)} kN·s/m it never rises past level, but it creeps: ${stats.settle.toFixed(2)} s to settle within 2 mm.`
        : '';

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label style={{ flex: '1 1 220px' }}>
            <span className="hud-label">Damper setting</span>
            <input type="range" className="anth-slider" min={0.5} max={MAX} step={0.1} value={kn} aria-label="Damper setting, kilonewton seconds per metre"
              onChange={(e) => {
                const v = +e.target.value; setKn(v); knRef.current = v;
                run.current = { phase: 'idle', t: 0, b: v * 1000 }; hist.current = []; setRan(null); task.touch();
              }} />
          </label>
          <button type="button" className="anth-btn" onClick={press} disabled={shown.phase === 'press'}>Press and let go</button>
          <span style={{ display: 'flex', gap: 22 }}>
            <Meter label="Damper" value={kn.toFixed(1)} unit="kN·s/m" color={C.force} />
            <Meter label="Settled in" value={stats ? stats.settle.toFixed(2) : '–'} unit="s" />
            <Meter label="Rose past level" value={stats ? stats.rise.toFixed(1) : '–'} unit="mm" color={C.position} />
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(Boolean(stats?.good), { b: ran })}
          miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-1.1, 1.2]} y={[-0.12, 1.15]} height={340} equal
        label={`A car corner on a spring and a ${kn.toFixed(1)} kilonewton-second-per-metre damper, ${(shown.x * 100).toFixed(1)} centimetres from level`}>
        {(s) => {
          stage.current = s;
          return <>
            {/* road and the unsprung part: wheel and axle bar stay put */}
            <line x1={s.sx(-1.15)} x2={s.sx(0.02)} y1={s.sy(0)} y2={s.sy(0)} stroke={C.rule} strokeWidth={2} />
            <circle cx={s.sx(-0.75)} cy={s.sy(0.24)} r={s.len(0.24)} fill={C.surface} stroke={C.soft} strokeWidth={6} />
            <circle cx={s.sx(-0.75)} cy={s.sy(0.24)} r={s.len(0.12)} fill="none" stroke={C.faint} strokeWidth={2} />
            <line x1={s.sx(-0.75)} x2={s.sx(-0.12)} y1={s.sy(0.255)} y2={s.sy(0.255)} stroke={C.soft} strokeWidth={6} strokeLinecap="round" />
            {/* damper body (fixed to the axle) */}
            <rect x={s.sx(-0.25)} y={s.sy(0.53)} width={s.len(0.07)} height={s.len(0.26)} rx={3} fill={C.surface} stroke={C.soft} strokeWidth={2} />
            <line ref={(el) => { els.current.rod = el; }} x1={s.sx(-0.215)} x2={s.sx(-0.215)} y1={s.sy(Y0)} y2={s.sy(Y0 - 0.2)} stroke={C.ink} strokeWidth={3} />
            <line ref={(el) => { els.current.piston = el; }} x1={s.sx(-0.245)} x2={s.sx(-0.185)} y1={s.sy(Y0 - 0.2)} y2={s.sy(Y0 - 0.2)} stroke={C.ink} strokeWidth={3} />
            <path ref={(el) => { els.current.spring = el; }} d={coil(s, -0.42, 0.27, Y0)} fill="none" stroke={C.soft} strokeWidth={2} />
            <text x={s.sx(-0.42)} y={s.sy(0.17)} textAnchor="middle" fontSize={13} fill={C.faint}>spring</text>
            <text x={s.sx(-0.215)} y={s.sy(0.17)} textAnchor="middle" fontSize={13} fill={C.faint}>damper</text>
            {/* level */}
            <line x1={s.sx(-1.15)} x2={s.sx(0.05)} y1={s.sy(Y0)} y2={s.sy(Y0)} stroke={C.ink} strokeDasharray="4 5" strokeWidth={1} opacity={0.6} />
            <text x={s.sx(0.05)} y={s.sy(Y0) - 6} textAnchor="end" fontSize={12} fill={C.faint}>level</text>
            {/* the sprung body */}
            <g ref={(el) => { els.current.body = el; }}>
              <path d={`M${s.sx(-1.1)},${s.sy(Y0)} L${s.sx(-0.08)},${s.sy(Y0)} L${s.sx(-0.08)},${s.sy(Y0 + 0.16)} L${s.sx(-0.3)},${s.sy(Y0 + 0.19)} L${s.sx(-0.45)},${s.sy(Y0 + 0.33)} L${s.sx(-1.1)},${s.sy(Y0 + 0.33)} Z`}
                fill={C.surface} stroke={C.position} strokeWidth={2.2} strokeLinejoin="round" />
              <path d={`M${s.sx(-0.52)},${s.sy(Y0 + 0.21)} L${s.sx(-0.42)},${s.sy(Y0 + 0.3)} L${s.sx(-1.05)},${s.sy(Y0 + 0.3)} L${s.sx(-1.05)},${s.sy(Y0 + 0.21)} Z`}
                fill="none" stroke={C.faint} strokeWidth={1.5} />
            </g>
            {/* forces on the body, beyond the weight the spring carries at rest */}
            {(['push', 'spring_f', 'damper_f'] as const).map((k) => (
              <g key={k} ref={(el) => { els.current[k] = el; }} visibility="hidden" fill={C.force} stroke={C.force}>
                <line strokeWidth={3} strokeLinecap="round" strokeDasharray={k === 'damper_f' ? '5 4' : undefined} />
                <path stroke="none" />
                <text fontSize={14} fontWeight={600} stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke"
                  textAnchor={k === 'damper_f' ? 'start' : 'end'}>{k === 'push' ? 'your push' : k === 'spring_f' ? 'spring' : 'damper'}</text>
              </g>
            ))}
            {/* the strip: body height since release */}
            {[-6, -3, 0, 3, 6].map((v) => {
              const y = s.sy((TR.y0 + TR.y1) / 2 + (v / TR.cm) * ((TR.y1 - TR.y0) / 2));
              return <g key={v}>
                <line x1={s.sx(TR.x0)} x2={s.sx(TR.x1)} y1={y} y2={y} stroke={v === 0 ? C.rule : C.grid} />
                <text x={s.sx(TR.x0) - 6} y={y + 4} textAnchor="end" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{v > 0 ? `+${v}` : v}</text>
              </g>;
            })}
            {[0, 1, 2, 3, 4].map((t) => <text key={t} x={s.sx(TR.x0 + (t / SPAN) * (TR.x1 - TR.x0))} y={s.sy(TR.y0) + 18} textAnchor="middle" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{t}</text>)}
            <text x={s.sx(TR.x0)} y={s.sy(TR.y1) - 10} fontSize={13} fill={C.soft}>body height (cm)</text>
            <text x={s.sx(TR.x1)} y={s.sy(TR.y0) + 36} textAnchor="end" fontSize={13} fill={C.faint}>seconds since you let go</text>
            <polyline ref={(el) => { els.current.trace = el; }} points="" fill="none" stroke={C.position} strokeWidth={2.2} />
          </>;
        }}
      </Stage>
    </SceneCard>
  );
}

/** Point an arrow group (line, head, label) straight up or down at x, from y0
 *  to y1 in world units; hide it when it is too short to read. */
function setArrow(s: StageApi, g: SVGElement | null | undefined, x: number, y0: number, y1: number) {
  if (!g) return;
  const px = s.sx(x), p0 = s.sy(y0), p1 = s.sy(y1), L = Math.abs(p1 - p0);
  if (L < 8) { g.setAttribute('visibility', 'hidden'); return; }
  g.setAttribute('visibility', 'visible');
  const d = Math.sign(p1 - p0), h = Math.min(11, L * 0.5), base = p1 - d * h;
  const [line, head, text] = Array.from(g.children);
  line.setAttribute('x1', String(px)); line.setAttribute('x2', String(px));
  line.setAttribute('y1', String(p0)); line.setAttribute('y2', String(base));
  head.setAttribute('d', `M${px},${p1}L${px - 6},${base}L${px + 6},${base}Z`);
  const left = text.getAttribute('text-anchor') === 'end';
  text.setAttribute('x', String(px + (left ? -9 : 9)));
  text.setAttribute('y', String((p0 + p1) / 2 + 5));
}

/** A coil spring standing at x from y0 (bottom) up to y1 (top), world units. */
function coil(s: StageApi, x: number, y0: number, y1: number) {
  const n = 7, w = s.len(0.045), pts = [`M${s.sx(x)},${s.sy(y0)}`];
  for (let i = 1; i < 2 * n; i++) pts.push(`L${(s.sx(x) + (i % 2 ? -w : w)).toFixed(1)},${s.sy(y0 + ((y1 - y0) * i) / (2 * n)).toFixed(1)}`);
  pts.push(`L${s.sx(x)},${s.sy(y1)}`);
  return pts.join('');
}
