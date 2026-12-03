import { useEffect, useRef, useState } from 'react';
import { G, RHO_WATER, floatDraft, heaveStep, type Heave } from '../../lib/physics/fluids.ts';
import { ANCHOR_BOAT, ANCHOR_MASS, ANCHOR_TANK, RHO_STEEL, tankLevel, type AnchorPlace } from '../../lib/physics/flotation.ts';
import { C, Meter, SceneCard, Stage, type StageApi } from './scene.tsx';
import { WATER_FILL } from './fluid-kit.tsx';

/**
 * A model boat with a 400 g steel anchor on its deck, floating in a glass
 * tank. Heave the anchor over: it flies, splashes and sinks, the boat bobs
 * up, and a magnified ruler on the tank wall shows the level fall 5.0 mm the
 * moment the anchor leaves the boat, then win back 0.6 mm as it goes under.
 *
 * Ungraded: the payoff of the opening bet. Physics: `tankLevel` in
 * flotation.ts, the boat's bobbing from `heaveStep` in fluids.ts.
 */
export interface AnchorOverboardProps {
  prompt?: string;
}

const T = ANCHOR_TANK, B = ANCHOR_BOAT;
const V = ANCHOR_MASS / RHO_STEEL;
const SIDE = Math.cbrt(V);
const LOADED = floatDraft(B, B.mass + ANCHOR_MASS);
const L0 = tankLevel(T, B, LOADED, V, 'aboard');
const HALF = T.length / 2;
const BOAT_X = -0.07;
const DT = 1 / 240;
const MM_PX = 13;            // ruler: pixels per millimetre
const RULER = [-8, 3] as const; // millimetres about the starting level
// sinking: weight less the water's push, against quadratic drag on one face
const SINK_A = G * (1 - RHO_WATER / RHO_STEEL);
const SINK_K = (0.5 * RHO_WATER * 1.05 * SIDE * SIDE) / ANCHOR_MASS;

interface Sim { place: AnchorPlace; x: number; y: number; vx: number; vy: number; boat: Heave; landed: boolean }
const start = (): Sim => ({ place: 'aboard', x: BOAT_X + 0.03, y: 0, vx: 0, vy: 0, boat: { draft: LOADED, v: 0 }, landed: false });

export default function AnchorOverboard({ prompt }: AnchorOverboardProps) {
  const sim = useRef<Sim>(start());
  const stage = useRef<StageApi | null>(null);
  const boatG = useRef<SVGGElement>(null), anchorG = useRef<SVGGElement>(null);
  const water = useRef<SVGRectElement>(null), rulerWater = useRef<SVGRectElement>(null);
  const [shown, setShown] = useState({ level: L0, place: 'aboard' as AnchorPlace, landed: false });

  const levelOf = (r: Sim) => tankLevel(T, B, r.boat.draft, V, r.place);
  const deckY = (r: Sim, level: number) => level - r.boat.draft + B.height;

  const paint = () => {
    const s = stage.current, r = sim.current;
    if (!s) return;
    const level = levelOf(r);
    const ay = r.place === 'aboard' ? deckY(r, level) : r.y;
    boatG.current?.setAttribute('transform', `translate(0,${(s.sy(level - r.boat.draft) - s.sy(L0 - LOADED)).toFixed(2)})`);
    anchorG.current?.setAttribute('transform', `translate(${(s.sx(r.x) - s.sx(0)).toFixed(2)},${(s.sy(ay) - s.sy(0)).toFixed(2)})`);
    water.current?.setAttribute('y', s.sy(level).toFixed(2));
    water.current?.setAttribute('height', (s.sy(0) - s.sy(level)).toFixed(2));
    const top = rulerTop(s), py = top + (RULER[1] - (level - L0) * 1000) * MM_PX;
    rulerWater.current?.setAttribute('y', py.toFixed(2));
    rulerWater.current?.setAttribute('height', Math.max(0, top + (RULER[1] - RULER[0]) * MM_PX - py).toFixed(2));
  };

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const r = sim.current;
      for (let k = 0; k < Math.round(dt / DT); k++) {
        const carried = r.place === 'aboard' ? ANCHOR_MASS : 0;
        r.boat = heaveStep(B, B.mass + carried, r.boat, DT);
        const level = levelOf(r);
        if (r.place === 'air') {
          r.vy -= G * DT; r.x += r.vx * DT; r.y += r.vy * DT;
          if (r.y < level) { r.place = 'water'; r.vx *= 0.3; r.vy *= 0.3; }
        } else if (r.place === 'water' && !r.landed) {
          r.vy -= (SINK_A - SINK_K * r.vy * r.vy) * DT;
          r.vx *= 1 - 6 * DT;
          r.x += r.vx * DT; r.y += r.vy * DT;
          if (r.y <= 0) { r.y = 0; r.landed = true; }
        }
      }
      paint();
      if (now - lastShown > 120) {
        lastShown = now;
        setShown({ level: levelOf(r), place: r.place, landed: r.landed });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const heave = () => {
    const r = sim.current;
    if (r.place !== 'aboard') { sim.current = start(); return; }
    const level = levelOf(r);
    Object.assign(r, { place: 'air', y: deckY(r, level), vx: 0.75, vy: 0.75 });
  };

  const d = (shown.level - L0) * 1000;
  const mm = `${d > 0.05 ? '+' : d < -0.05 ? '−' : ''}${Math.abs(d).toFixed(1)}`;
  const word = shown.place === 'aboard' ? 'on the deck' : shown.place === 'air' ? 'in the air' : shown.landed ? 'on the floor of the tank' : 'sinking';

  return (
    <SceneCard prompt={prompt}
      footer={<div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="anth-btn anth-btn-primary" onClick={heave} disabled={shown.place !== 'aboard' && !shown.landed}>
          {shown.place === 'aboard' ? 'Heave the anchor over' : 'Put it back on the deck'}
        </button>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
          <Meter label="Anchor" value={word} />
          <Meter label="Water level" value={mm} unit="mm" color={C.position} />
        </span>
      </div>}>
      <Stage x={[-0.25, 0.33]} y={[-0.02, 0.25]} height={300} equal
        label={`A model boat in a glass tank, its anchor ${word}. The water level has moved ${mm} millimetres.`}>
        {(s) => { stage.current = s; const rt = rulerTop(s), rx = s.sx(0.245); return <>
          <rect ref={water} x={s.sx(-HALF)} y={s.sy(L0)} width={s.len(T.length)} height={s.sy(0) - s.sy(L0)} fill={WATER_FILL} />
          <line x1={s.sx(-HALF)} x2={s.sx(HALF)} y1={s.sy(L0)} y2={s.sy(L0)} stroke={C.faint} strokeDasharray="5 4" />
          <text x={s.sx(-HALF) + 6} y={s.sy(L0) - 6} fontSize={12} fill={C.faint}>start</text>
          <path d={`M${s.sx(-HALF)},${s.sy(0.23)}V${s.sy(0)}H${s.sx(HALF)}V${s.sy(0.23)}`} fill="none" stroke={C.soft} strokeWidth={3} />
          <g ref={boatG}>
            <rect x={s.sx(BOAT_X - B.length / 2)} y={s.sy(L0 - LOADED + B.height)} width={s.len(B.length)} height={s.len(B.height)} rx={4}
              fill={C.surface} stroke={C.ink} strokeWidth={2} />
            <text x={s.sx(BOAT_X - 0.02)} y={s.sy(L0 - LOADED + B.height / 2) + 4} textAnchor="middle" fontSize={12} fill={C.faint}>100 g</text>
          </g>
          <g ref={anchorG}>
            <rect x={s.sx(-SIDE / 2)} y={s.sy(SIDE)} width={s.len(SIDE)} height={s.len(SIDE)} rx={2} fill={C.soft} stroke={C.ink} strokeWidth={1.5} />
            <circle cx={s.sx(0)} cy={s.sy(SIDE + 0.008)} r={s.len(0.007)} fill="none" stroke={C.ink} strokeWidth={2} />
          </g>
          {/* the ruler on the wall, magnified */}
          <rect x={rx} y={rt} width={64} height={(RULER[1] - RULER[0]) * MM_PX} fill={C.surface} stroke={C.rule} />
          <rect ref={rulerWater} x={rx} y={rt + RULER[1] * MM_PX} width={64} height={-RULER[0] * MM_PX} fill={WATER_FILL} />
          {Array.from({ length: RULER[1] - RULER[0] + 1 }, (_, i) => RULER[1] - i).map((m) => <g key={m}>
            <line x1={rx} x2={rx + (m % 2 ? 8 : 16)} y1={rt + (RULER[1] - m) * MM_PX} y2={rt + (RULER[1] - m) * MM_PX} stroke={C.soft} />
            {m % 2 === 0 && <text x={rx + 20} y={rt + (RULER[1] - m) * MM_PX + 4} fontSize={11} fill={C.soft} fontFamily="var(--font-mono)">{m > 0 ? `+${m}` : m < 0 ? `−${-m}` : '0'}</text>}
          </g>)}
          <line x1={rx} x2={rx + 64} y1={rt + RULER[1] * MM_PX} y2={rt + RULER[1] * MM_PX} stroke={C.faint} strokeDasharray="5 4" />
          <text x={rx + 32} y={rt - 8} textAnchor="middle" fontSize={12} fill={C.faint}>level, mm</text>
          <line x1={s.sx(HALF)} x2={rx} y1={s.sy(L0)} y2={rt + RULER[1] * MM_PX} stroke={C.ghost} strokeDasharray="2 3" />
        </>; }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Tank 40 cm × 20 cm · boat 100 g · anchor 400 g of steel, 51 cm³ · the ruler is magnified 13 times
      </p>
    </SceneCard>
  );
}

function rulerTop(s: StageApi) {
  return s.sy(0.2);
}
