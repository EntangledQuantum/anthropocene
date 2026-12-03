import { useEffect, useMemo, useRef, useState } from 'react';
import {
  HAMMER, STICK, centreOfMass, hammerElements, hammerHeadCentre, hammerLength, spinSplit, stickElements,
} from '../../lib/physics/axis-shift.ts';
import { TAU } from '../../lib/physics/rotation.ts';
import { Arrow, C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * A body lying on ice, seen from above, with a pin through it. One control:
 * slide the pin along the body. Spin turns it about the pin at a fixed rate,
 * and the meter reads what that spin costs, ½ I ω², with I summed over the
 * body's pieces about wherever the pin is.
 *
 * Once revealed (ungraded, or after the first Check) the scene shows the
 * balance point, the circle it rides round the pin, and the energy split in
 * two: turning about the balance point (never changes) and carrying it round
 * (grows as the square of the distance).
 *
 * With `id`, the scene grades itself: pin it where it is easiest to spin.
 * Physics: `spinSplit` from axis-shift.ts.
 */
export interface MoveThePinProps {
  id?: string;
  prompt?: string;
  body?: 'hammer' | 'stick';
  /** Where the pin starts, m from the left end. */
  pin?: number;
  /** How close to the balance point counts, m. */
  tolerance?: number;
  explanation?: string;
}

const K_ARROW = 0.035; // metres of arrow per m/s

export default function MoveThePin({ id, prompt, body = 'hammer', pin: pin0, tolerance = 0.0125, explanation }: MoveThePinProps) {
  const task = useTask(id, 'move-the-pin');
  const hammer = body === 'hammer';
  const els = useMemo(() => (hammer ? hammerElements() : stickElements()), [hammer]);
  const cmX = useMemo(() => centreOfMass(els)[0], [els]);
  const len = hammer ? hammerLength : STICK.L;
  const rps = hammer ? HAMMER.rps : STICK.rps;
  const omega = TAU * rps;
  const snap = hammer ? 0.0025 : 0.01;
  const worst = useMemo(() => spinSplit(els, [0, 0], omega).total, [els, omega]);

  const [pin, setPin] = useState(pin0 ?? len / 2);
  const [spinning, setSpinning] = useState(false);
  const [spunAt, setSpunAt] = useState<number | null>(null);
  const revealed = !id || task.attempts > 0 || task.done;
  const split = spinSplit(els, [pin, 0], omega);

  const group = useRef<SVGGElement>(null);
  const stage = useRef<StageApi | null>(null);
  const spinRef = useRef(false);
  spinRef.current = spinning;
  const pinRef = useRef(pin);
  pinRef.current = pin;

  // The turning lives in a ref'd transform; React never hears about frames.
  useEffect(() => {
    let raf = 0, last = performance.now(), angle = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (spinRef.current) angle += omega * dt; else angle = 0;
      const s = stage.current;
      if (s && group.current) {
        group.current.setAttribute('transform', `rotate(${(-angle * 180) / Math.PI},${s.sx(pinRef.current)},${s.sy(0)})`);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [omega]);

  const toggle = () => {
    if (!spinning) setSpunAt(pin);
    setSpinning(!spinning);
    task.touch();
  };

  const tried = spunAt !== null && Math.abs(spunAt - pin) < 1e-9;
  const off = pin - cmX;
  const hit = tried && Math.abs(off) <= tolerance;
  const cm = (v: number) => (v * 100).toFixed(1);
  const miss = !tried
    ? 'Spin it first: this pin has not been tried.'
    : `Pinned ${cm(pin)} cm from the ${hammer ? 'butt' : 'end'}, it takes ${split.total.toFixed(2)} J. ${split.carry.toFixed(2)} J of that carries its balance point round a circle ${cm(2 * split.d)} cm across.`;

  const R = len + 0.012;
  const half = hammer ? HAMMER.head.across / 2 : STICK.w / 2;
  const samples = hammer ? [0, 0.08, 0.16, 0.24, hammerHeadCentre] : [0, 0.25, 0.5, 0.75, 1];

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" onClick={toggle}>{spinning ? 'Stop' : 'Spin'}</button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
            <Meter label="Pin from the left end" value={cm(pin)} unit="cm" color={C.position} />
            <Meter label={`Energy to spin at ${rps} turn${rps === 1 ? '' : 's'}/s`} value={tried ? split.total.toFixed(2) : '–'} unit="J" color={C.energy} />
          </span>
        </div>
        {revealed && tried && <div aria-label="Where the energy goes">
          <div style={{ display: 'flex', height: 14, borderRadius: 3, overflow: 'hidden', background: 'var(--color-rule)' }}>
            <div style={{ width: `${(split.aboutCm / worst) * 100}%`, background: C.energy }} />
            <div style={{ width: `${(split.carry / worst) * 100}%`, background: C.energy, opacity: 0.4 }} />
          </div>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 6, fontSize: 13, color: C.soft }}>
            <span><b style={{ color: C.energy }}>{split.aboutCm.toFixed(2)} J</b> turning about the balance point</span>
            <span><b style={{ color: C.energy, opacity: 0.7 }}>{split.carry.toFixed(2)} J</b> carrying the balance point round at {split.cmSpeed.toFixed(2)} m/s</span>
          </div>
        </div>}
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(hit, { pin })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-R, len + R]} y={[-R, R]} height={hammer ? 400 : 320} equal
        label={`A ${hammer ? 'hammer' : 'metre stick'} on ice, pinned ${cm(pin)} centimetres from its left end${spinning ? ', spinning about the pin' : ''}.`}>
        {(s) => {
          stage.current = s;
          const px = s.sx(pin), py = s.sy(0);
          return <>
            {revealed && spinning && split.d > 0.002 &&
              <circle cx={px} cy={py} r={s.len(split.d)} fill="none" stroke={C.position} strokeDasharray="5 5" strokeWidth={1.5} />}
            <g ref={group}>
              {hammer ? <>
                <rect x={s.sx(0)} y={s.sy(HAMMER.handle.w / 2)} width={s.len(HAMMER.handle.L)} height={s.len(HAMMER.handle.w)} rx={4}
                  fill={C.surface} stroke={C.soft} strokeWidth={2} />
                <rect x={s.sx(HAMMER.handle.L)} y={s.sy(half)} width={s.len(HAMMER.head.along)} height={s.len(2 * half)} rx={2}
                  fill={C.faint} stroke={C.ink} strokeWidth={2} />
              </> : <>
                <rect x={s.sx(0)} y={s.sy(half)} width={s.len(STICK.L)} height={s.len(2 * half)} rx={2} fill={C.surface} stroke={C.soft} strokeWidth={2} />
                {[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((x) =>
                  <line key={x} x1={s.sx(x)} x2={s.sx(x)} y1={s.sy(half)} y2={s.sy(half * 0.2)} stroke={C.faint} />)}
              </>}
              {spinning && samples.map((x) => {
                const v = omega * (x - pin);
                return <Arrow key={x} s={s} from={[x, 0]} to={[x, v * K_ARROW]} color={C.velocity} width={2.5} />;
              })}
              {revealed && <circle cx={s.sx(cmX)} cy={py} r={5} fill={C.position} stroke={C.surface} strokeWidth={1.5} />}
            </g>
            {revealed && !spinning &&
              <text x={s.sx(cmX)} y={s.sy(-half) + 18} textAnchor="middle" fontSize={12} fill={C.position}>balance point</text>}
            {spinning
              ? <circle cx={px} cy={py} r={5} fill={C.ink} />
              : <Handle s={s} at={[pin, 0]} step={snap} color={C.ink} label="Pin: drag along the body"
                  clamp={(p) => [Math.round(Math.max(0, Math.min(len, p[0])) / snap) * snap, 0]}
                  onChange={(p) => { setPin(p[0]); task.touch(); }} />}
            <line x1={s.sx(-R)} x2={s.sx(-R + 0.1)} y1={s.sy(-R * 0.9)} y2={s.sy(-R * 0.9)} stroke={C.faint} strokeWidth={2} />
            <text x={s.sx(-R + 0.1) + 6} y={s.sy(-R * 0.9) + 4} fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">10 cm</text>
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Seen from above · {hammer ? '120 g wooden handle, 450 g steel head' : '300 g metre stick'} · cyan: speed of each part while it spins
      </p>
    </SceneCard>
  );
}
