import { useEffect, useRef, useState } from 'react';
import { HOUR, MOON, cityAngle, cityAngleFromMoon, cityTide, equilibriumTide, highTideInterval, moonAngle } from '../../lib/physics/tides.ts';
import { C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * The Earth seen from above the North Pole, turning once a day, inside its two
 * bulges of sea, which stay lined up with the Moon. A city on the equator
 * starts directly under the Moon, at high water. One control: run the clock,
 * and stop it. The Moon creeps round its own orbit as the hours pass.
 *
 * A tide gauge at the city writes its record underneath as the clock runs.
 * With `id`, graded: stop at the city's next high tide, 12.4 h, when it faces
 * away from the Moon. Physics: `cityTide`, `cityAngleFromMoon` from tides.ts.
 */
export interface WaitForHighTideProps {
  id?: string;
  prompt?: string;
  /** Hours either side of the next high tide that count. */
  tolerance?: number;
  explanation?: string;
}

const RATE = 2.4; // clock hours per real second
const TMAX = 30; // hours
const SEA = 0.16 / equilibriumTide(MOON, 0); // stage units per metre of tide
const R_MOON = 2.6; // stage radius of the Moon's (not to scale) orbit
const NEXT = highTideInterval() / HOUR;

const fmt = (m: number) => `${m >= 0 ? '+' : '−'}${Math.abs(m).toFixed(2)}`;

export default function WaitForHighTide({ id, prompt, tolerance = 0.6, explanation }: WaitForHighTideProps) {
  const task = useTask(id, 'wait-for-high-tide');
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  const [running, setRunning] = useState(false);
  const [shown, setShown] = useState(0); // hours, throttled readout
  const t = useRef(0);
  const api = useRef<StageApi | null>(null);
  const gauge = useRef<StageApi | null>(null);
  const spin = useRef<SVGGElement>(null);
  const moon = useRef<SVGGElement>(null);
  const sea = useRef<SVGGElement>(null);
  const trace = useRef<SVGPolylineElement>(null);
  const record = useRef<string[]>([]);

  const draw = () => {
    const s = api.current, g = gauge.current;
    const h = t.current;
    if (s) {
      const deg = (x: number) => (-x * 180) / Math.PI; // SVG turns clockwise
      const cx = s.sx(0), cy = s.sy(0);
      spin.current?.setAttribute('transform', `rotate(${deg(cityAngle(h * HOUR))} ${cx} ${cy})`);
      const m = moonAngle(h * HOUR); // move the Moon without turning its label
      moon.current?.setAttribute('transform', `translate(${s.sx(R_MOON * Math.cos(m)) - s.sx(R_MOON)},${s.sy(R_MOON * Math.sin(m)) - cy})`);
      sea.current?.setAttribute('transform', `rotate(${deg(moonAngle(h * HOUR))} ${cx} ${cy})`);
    }
    if (g && trace.current) {
      record.current.push(`${g.sx(h)},${g.sy(cityTide(h * HOUR))}`);
      trace.current.setAttribute('points', record.current.join(' '));
    }
  };

  useEffect(() => {
    if (!running) return;
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      t.current = Math.min(TMAX, t.current + ((now - last) / 1000) * RATE);
      last = now;
      draw();
      if (now - lastShown > 120) { lastShown = now; setShown(t.current); }
      if (t.current >= TMAX) { setRunning(false); setShown(t.current); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  const toggle = () => {
    if (running) { setRunning(false); setShown(t.current); return; }
    if (t.current >= TMAX) reset();
    setRunning(true); task.touch();
  };
  const reset = () => {
    setRunning(false); t.current = 0; record.current = []; setShown(0); draw(); task.touch();
  };

  const h = shown;
  const water = cityTide(h * HOUR);
  const rising = cityTide((h + 0.05) * HOUR) > water;
  const a = ((cityAngleFromMoon(h * HOUR) * 180) / Math.PI) % 360;
  const round = Math.round(a > 180 ? 360 - a : a);
  const hit = !running && h > 0 && Math.abs(h - NEXT) <= tolerance;
  const miss = h === 0 ? 'The clock has not run yet: the city is still under the Moon at the start.'
    : `You stopped at ${h.toFixed(1)} h. The city is ${round}° round from the Moon, its water ${fmt(water)} m from average` +
      (h > NEXT + tolerance ? `, and it already passed a high tide at ${NEXT.toFixed(1)} h, facing away from the Moon.`
        : Math.abs(round - 90) <= 7 ? ': low water.' : rising ? ', and still rising.' : ', and falling.');

  const seaPath = (s: StageApi) => {
    let d = '';
    for (let i = 0; i <= 180; i++) {
      const th = (i / 180) * 2 * Math.PI;
      const r = 1 + SEA * equilibriumTide(MOON, th);
      d += `${i ? 'L' : 'M'}${s.sx(r * Math.cos(th))},${s.sy(r * Math.sin(th))}`;
    }
    return d + 'Z';
  };

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" style={{ padding: '10px 20px', fontSize: 15 }} onClick={toggle}>
            {running ? 'Stop the clock' : h > 0 && h < TMAX ? 'Run on' : 'Run the clock'}
          </button>
          <button type="button" className="anth-btn" onClick={reset} disabled={running || h === 0}>Reset</button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
            <Meter label="Clock" value={h.toFixed(1)} unit="h" />
            <Meter label="Water at the city" value={fmt(water)} unit="m" color={C.position} />
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={live && task.done} disabled={running}
          onCheck={() => task.check(hit, { h })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-3.1, 3.1]} y={[-1.55, 1.55]} height={300} equal
        label={`Earth from above the pole at ${h.toFixed(1)} hours. The city is ${round} degrees round from the Moon; its water is ${fmt(water)} metres.`}>
        {(s) => {
          api.current = s;
          const cx = s.sx(0), cy = s.sy(0), R = s.len(1 - SEA * 0.25); // land just below the lowest water
          return <>
            <g ref={sea}><path d={seaPath(s)} fill="var(--color-ink-ghost)" fillOpacity={0.35} stroke={C.soft} strokeWidth={1.5} /></g>
            <circle cx={cx} cy={cy} r={R} fill={C.surface} stroke={C.rule} strokeWidth={2} />
            <g ref={spin}>
              {[0, 45, 90, 135].map((d) => <line key={d} x1={cx - R * Math.cos(d * Math.PI / 180)} y1={cy - R * Math.sin(d * Math.PI / 180)}
                x2={cx + R * Math.cos(d * Math.PI / 180)} y2={cy + R * Math.sin(d * Math.PI / 180)} stroke={C.grid} />)}
              <circle cx={cx + s.len(1)} cy={cy} r={7} fill={C.position} />
            </g>
            <circle cx={cx} cy={cy} r={5} fill={C.soft} />
            <circle cx={cx} cy={cy} r={s.len(R_MOON)} fill="none" stroke={C.grid} strokeDasharray="3 6" />
            <g ref={moon}>
              <circle cx={s.sx(R_MOON)} cy={cy} r={s.len(0.27)} fill={C.surface} stroke={C.soft} strokeWidth={2} />
              <text x={s.sx(R_MOON)} y={cy + 5} textAnchor="middle" fontSize={12} fill={C.soft}>Moon</text>
            </g>
            <text x={s.sx(-3.0)} y={s.sy(1.35)} fontSize={12} fill={C.faint}>seen from above the North Pole</text>
            <text x={s.sx(-3.0)} y={s.sy(1.35) + 16} fontSize={12} fill={C.faint}>Earth turns once a day, anticlockwise</text>
          </>;
        }}
      </Stage>
      <Stage x={[0, TMAX]} y={[-0.25, 0.45]} height={150}
        axes={{ x: 'hours', y: 'water at the city (m)', xTicks: [0, 6, 12, 18, 24, 30], yTicks: [-0.2, 0, 0.2, 0.4] }}
        label="Tide gauge at the city: water height against time, written as the clock runs.">
        {(s) => { gauge.current = s; return <polyline ref={trace} points="" fill="none" stroke={C.position} strokeWidth={2.2} />; }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        iris dot: the city · grey: the sea, heights exaggerated · the bulges stay lined up with the Moon while the Earth turns inside them · below: the city's tide gauge
      </p>
    </SceneCard>
  );
}
