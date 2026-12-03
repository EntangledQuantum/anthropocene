import { useRef, useState } from 'react';
import { CART_MASS, SIM_DT, startAt, stepCart, type CartState } from '../../lib/physics/coaster-ch7.ts';
import { VALLEY, floorBend, springX, timeMatch, valleyStiffness, valleyTrack } from '../../lib/physics/equilibrium-ch7.ts';
import { C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';
import { Cart, Rail, cartPose, fitHeight, useCartRefs, useFrames } from './coaster-kit.tsx';

/**
 * A cart in a valley, and under it a cart on a spring on flat ground. Both
 * are let go from rest at the same mark. Choose the spring that keeps time.
 *
 * The valley's walls flatten out higher up (a Gaussian dip), so it is only a
 * spring near its floor. With `release="near"` (graded) the swing is small and
 * the matching stiffness is the floor's U″ = m g h″. With `release="far"`
 * (an ungraded picture) the spring is fixed at U″ and the valley cart falls
 * behind it, because up the walls the push back is weaker than −U″x.
 *
 * The valley cart is rolled by the shared Verlet step; the spring cart is
 * x₀ cos ωt. Graded on `timeMatch`: the two periods agree within 4 %.
 */
export interface KeepTimeWithTheValleyProps {
  id?: string;
  prompt?: string;
  explanation?: string;
  release?: 'near' | 'far';
}

const X: [number, number] = [-1.45, 1.4];
const Y_FULL: [number, number] = [-0.42, 1.2];
const Y_FIXED: [number, number] = [-0.08, 1.2];
const SPRING_Y = 0.05;
const WALL = -1.4;
const SCALE: [number, number] = [-0.9, 1.2];
const SCALE_Y = -0.3;
const KR = VALLEY.kRange;
const kx = (k: number) => SCALE[0] + ((k - KR[0]) / (KR[1] - KR[0])) * (SCALE[1] - SCALE[0]);
const xk = (x: number) => KR[0] + ((x - SCALE[0]) / (SCALE[1] - SCALE[0])) * (KR[1] - KR[0]);

function coil(s: StageApi, xCart: number): string {
  const y = s.sy(SPRING_Y) - 14, a = s.sx(WALL), b = s.sx(xCart) - 15, n = 14;
  const pts = [`M${a},${y}`, `L${a + 8},${y}`];
  for (let i = 1; i < n; i++) pts.push(`L${a + 8 + ((b - a - 16) * i) / n},${y + (i % 2 ? -7 : 7)}`);
  pts.push(`L${b - 8},${y}`, `L${b},${y}`);
  return pts.join('');
}

export default function KeepTimeWithTheValley({ id, prompt, explanation, release = 'near' }: KeepTimeWithTheValleyProps) {
  const task = useTask(id, 'keep-time-with-the-valley');
  const track = valleyTrack();
  const x0 = release === 'far' ? VALLEY.far : VALLEY.near;
  const fixed = release === 'far';
  const [k, setK] = useState(fixed ? valleyStiffness() : 20);
  const [phase, setPhase] = useState<'rest' | 'run' | 'done'>('rest');
  const st = useRef<CartState>(startAt(track, x0));
  const go = useRef(false);
  const kRef = useRef(k);
  kRef.current = k;
  const pending = useRef<null | (() => void)>(null);
  const stage = useRef<StageApi | null>(null);
  const valleyCart = useCartRefs();
  const springCart = useCartRefs();
  const spring = useRef<SVGPathElement>(null);

  const match = timeMatch(k, x0);
  const duration = (fixed ? 3 : 4) * match.valley + 0.15;

  useFrames((dt) => {
    const s = stage.current;
    if (!s) return;
    if (go.current) {
      const n = Math.round(dt / SIM_DT);
      for (let i = 0; i < n && go.current; i++) {
        st.current = stepCart(track, st.current, SIM_DT);
        if (st.current.t >= duration) { go.current = false; pending.current?.(); pending.current = null; }
      }
    }
    const xs = springX(x0, CART_MASS, kRef.current, st.current.t);
    valleyCart.g.current?.setAttribute('transform', cartPose(s, track, st.current.s));
    springCart.g.current?.setAttribute('transform', `translate(${s.sx(xs).toFixed(2)},${s.sy(SPRING_Y).toFixed(2)})`);
    spring.current?.setAttribute('d', coil(s, xs));
  });

  const choose = (nx: number) => {
    const nk = Math.round(xk(Math.min(SCALE[1], Math.max(SCALE[0], nx))));
    setK(nk);
    st.current = startAt(track, x0);
    go.current = false;
    pending.current = null;
    setPhase('rest');
    task.touch();
  };

  const letGo = () => {
    st.current = startAt(track, x0);
    go.current = true;
    setPhase('run');
    pending.current = () => { setPhase('done'); if (id) task.check(match.matched, { k, error: match.error }); };
  };

  const lagText = match.lag > 0 ? `${match.lag.toFixed(2)} s behind` : `${(-match.lag).toFixed(2)} s ahead`;
  const miss = `After four valley swings the spring cart is ${lagText}: it swings in ${match.spring.toFixed(2)} s, the valley cart in ${match.valley.toFixed(2)} s.`;
  const Y = fixed ? Y_FIXED : Y_FULL;
  const H = fitHeight(X, Y);
  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label={fixed ? 'Spring k, set to U″' : 'Spring k'} value={k.toFixed(fixed ? 1 : 0)} unit="N/m" />
          <Meter label="Valley floor bend h″" value={floorBend().toFixed(2)} unit="/m" color={C.position} />
          {phase === 'done' && <Meter label="One valley swing" value={match.valley.toFixed(2)} unit="s" />}
          {phase === 'done' && <Meter label="One spring swing" value={match.spring.toFixed(2)} unit="s" />}
        </div>
        {id ? <CheckBar verdict={task.verdict} done={task.done} label="Let both go" disabled={phase === 'run'} onCheck={letGo}
          miss={miss} hit={explanation} />
          : <div><button type="button" className="anth-btn anth-btn-primary" onClick={letGo} disabled={phase === 'run'}>Let both go</button></div>}
      </div>}>
      <Stage x={X} y={Y} height={H} equal label={`A cart in a valley and a cart on a spring, both let go ${x0} metres from rest. Spring stiffness ${k.toFixed(0)} newtons per metre.`}>
        {(s) => {
          stage.current = s;
          return <>
            {[0, x0].map((m) => <line key={m} x1={s.sx(m)} x2={s.sx(m)} y1={s.sy(SPRING_Y) + 4} y2={s.sy(track.h(m)) - 30}
              stroke={m === 0 ? C.ghost : C.position} strokeDasharray="4 5" />)}
            <text x={s.sx(x0) + 6} y={s.sy(track.h(x0)) - 34} fontSize={12} fill={C.position}
              stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">let go here</text>
            <Rail s={s} track={track} floor={0.25} />
            <line x1={s.sx(WALL)} x2={s.sx(1.35)} y1={s.sy(SPRING_Y)} y2={s.sy(SPRING_Y)} stroke={C.soft} strokeWidth={3} />
            <line x1={s.sx(WALL)} x2={s.sx(WALL)} y1={s.sy(SPRING_Y)} y2={s.sy(SPRING_Y) - 34} stroke={C.soft} strokeWidth={5} />
            <path ref={spring} d={coil(s, springX(x0, CART_MASS, k, st.current.t))} fill="none" stroke={C.ink}
              strokeWidth={1 + k / 30} strokeLinejoin="round" />
            <Cart refs={valleyCart} pose={cartPose(s, track, st.current.s)} label="2 kg" />
            <Cart refs={springCart} pose={`translate(${s.sx(x0)},${s.sy(SPRING_Y)})`} label="2 kg" />
            {!fixed && <g>
              <line x1={s.sx(SCALE[0])} x2={s.sx(SCALE[1])} y1={s.sy(SCALE_Y)} y2={s.sy(SCALE_Y)} stroke={C.rule} strokeWidth={2} />
              {[10, 20, 40, 60, 80, 100].map((v) => <g key={v}>
                <line x1={s.sx(kx(v))} x2={s.sx(kx(v))} y1={s.sy(SCALE_Y) - 4} y2={s.sy(SCALE_Y) + 4} stroke={C.rule} />
                <text x={s.sx(kx(v))} y={s.sy(SCALE_Y) + 19} textAnchor="middle" fontSize={11.5} fill={C.faint} fontFamily="var(--font-mono)">{v}</text>
              </g>)}
              <text x={s.sx(SCALE[0]) - 12} y={s.sy(SCALE_Y) + 4} textAnchor="end" fontSize={12} fill={C.soft}>spring k (N/m)</text>
              <Handle s={s} at={[kx(k), SCALE_Y]} step={(SCALE[1] - SCALE[0]) / (KR[1] - KR[0])}
                label="Spring stiffness: drag along the scale" onChange={(p) => choose(p[0])} />
            </g>}
          </>;
        }}
      </Stage>
    </SceneCard>
  );
}
