import { useMemo, useRef, useState } from 'react';
import { G, SIM_DT, pushAt, startAt, stepCart, type CartState } from '../../lib/physics/coaster-ch7.ts';
import { BEND, bendRail, nudgeRun } from '../../lib/physics/equilibrium-ch7.ts';
import { Arrow, C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';
import { Cart, Rail, cartPose, fitHeight, setPush, useCartRefs, useFrames } from './coaster-kit.tsx';

/**
 * Bend the rail until a nudged cart comes back.
 *
 * The cart rests on the level middle of a short rail, so it is in equilibrium
 * however the rail is bent. Drag the rail's end up or down (both ends move
 * together) to make a crest, a flat or a valley, then nudge it at 0.5 m/s.
 * The amber arrow is the push along the rail: on a valley it points back to
 * the middle, on a crest it points away, on a flat rail there is none.
 *
 * Graded on `nudgeRun`, the same run you watch: the cart must stay inside the
 * marks for the whole four seconds.
 */
export interface BendTheRailProps {
  id?: string;
  prompt?: string;
  explanation?: string;
}

const X: [number, number] = [-1.2, 1.2];
const Y: [number, number] = [-0.05, 1.3];
const PX_PER_N = 4;

export default function BendTheRail({ id, prompt, explanation }: BendTheRailProps) {
  const task = useTask(id, 'bend-the-rail');
  const [kappa, setKappa] = useState(-0.5);
  const [phase, setPhase] = useState<'rest' | 'run' | 'done'>('rest');
  const [far, setFar] = useState(0);
  const track = bendRail(kappa);
  const st = useRef<CartState>(startAt(track, 0));
  const go = useRef(false);
  const farRef = useRef(0);
  const lastShown = useRef(0);
  const pending = useRef<null | (() => void)>(null);
  const stage = useRef<StageApi | null>(null);
  const cart = useCartRefs();
  const outcome = useMemo(() => nudgeRun(kappa), [kappa]);

  useFrames((dt, now) => {
    const s = stage.current;
    if (!s) return;
    const t = bendRail(kappa);
    if (go.current) {
      const n = Math.round(dt / SIM_DT);
      for (let k = 0; k < n && go.current; k++) {
        st.current = stepCart(t, st.current, SIM_DT);
        farRef.current = Math.max(farRef.current, Math.abs(t.xAt(st.current.s)));
        const atBuffer = st.current.s <= 0 || st.current.s >= t.length;
        if (st.current.t >= BEND.seconds || atBuffer) {
          go.current = false;
          setFar(farRef.current);
          pending.current?.();
          pending.current = null;
        }
      }
      if (now - lastShown.current > 125) { lastShown.current = now; setFar(farRef.current); }
    }
    cart.g.current?.setAttribute('transform', cartPose(s, t, st.current.s));
    setPush(cart, phase === 'rest' ? 0 : pushAt(t, st.current.s) * PX_PER_N);
  });

  const lift = (endY: number) => {
    const k = Math.round(((endY - BEND.centre) * 2) / BEND.half ** 2 / 0.05) * 0.05;
    const nk = Math.min(BEND.range[1], Math.max(BEND.range[0], k));
    setKappa(+nk.toFixed(2));
    st.current = startAt(bendRail(nk), 0);
    go.current = false;
    pending.current = null;
    farRef.current = 0;
    setFar(0);
    setPhase('rest');
    task.touch();
  };

  const nudge = () => {
    st.current = startAt(track, 0, BEND.nudge);
    farRef.current = 0;
    setFar(0);
    go.current = true;
    setPhase('run');
    pending.current = () => { setPhase('done'); task.check(outcome.stayed, { kappa, farthest: outcome.farthest }); };
  };

  const miss = outcome.kind === 'unstable'
    ? `Over a crest the push points outward: it passed the mark after ${outcome.crossedAt!.toFixed(2)} s, already doing ${outcome.speedAtMark!.toFixed(2)} m/s and speeding up.`
    : outcome.kind === 'neutral'
      ? `On a flat rail nothing pushes back: it coasted past the mark at a steady ${outcome.speedAtMark!.toFixed(2)} m/s.`
      : `It came back, but only after swinging ${outcome.farthest.toFixed(2)} m out, past the ${BEND.mark} m mark.`;

  const endH = BEND.centre + 0.5 * kappa * BEND.half ** 2;
  const shape = kappa > BEND.flat ? 'a valley' : kappa < -BEND.flat ? 'a crest' : 'flat';
  const H = fitHeight(X, Y);
  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label="Rail bend h″" value={`${kappa > 0 ? '+' : ''}${kappa.toFixed(2)}`} unit="/m" color={C.position} />
          <Meter label="Farthest from the middle" value={far.toFixed(2)} unit="m" />
        </div>
        {id ? <CheckBar verdict={task.verdict} done={task.done} label="Nudge it" disabled={phase === 'run'} onCheck={nudge}
          miss={miss} hit={explanation} />
          : <div><button type="button" className="anth-btn anth-btn-primary" onClick={nudge} disabled={phase === 'run'}>Nudge it</button></div>}
      </div>}>
      <Stage x={X} y={Y} height={H} equal label={`A short rail bent into ${shape}, with a cart resting at its level middle.`}>
        {(s) => {
          stage.current = s;
          return <>
            <line x1={s.sx(-BEND.half)} x2={s.sx(BEND.half)} y1={s.sy(BEND.centre)} y2={s.sy(BEND.centre)}
              stroke={C.ghost} strokeDasharray="4 6" />
            <Rail s={s} track={track} floor={-0.05} />
            {[-BEND.mark, BEND.mark].map((m) => <g key={m}>
              <line x1={s.sx(m)} x2={s.sx(m)} y1={s.sy(track.h(m)) + 6} y2={s.sy(track.h(m)) - 30}
                stroke={C.position} strokeWidth={2} strokeDasharray="5 4" />
              <text x={s.sx(m)} y={s.sy(track.h(m)) + 22} textAnchor="middle" fontSize={12} fill={C.position}>mark</text>
            </g>)}
            {phase === 'rest' && <Arrow s={s} from={[0.06, BEND.centre + 0.2]} to={[0.36, BEND.centre + 0.2]}
              color={C.velocity} label={`${BEND.nudge} m/s`} />}
            <Cart refs={cart} pose={cartPose(s, track, st.current.s)} />
            <Handle s={s} at={[BEND.half, endH]} step={0.025} label="Rail end: drag up or down to bend the rail"
              onChange={(p) => lift(p[1])} color={C.position} />
          </>;
        }}
      </Stage>
      <p style={{ margin: '6px 0 0', fontSize: 13, color: C.faint }}>Cart 2 kg on frictionless wheels; g = {G} m/s².</p>
    </SceneCard>
  );
}
