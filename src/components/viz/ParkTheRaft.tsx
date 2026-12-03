import { useEffect, useRef, useState } from 'react';
import { raftAt, raftSlide, raftTouchesAt, type RaftSetup } from '../../lib/physics/center-of-mass.ts';
import { Arrow, C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi, type Vec } from './scene.tsx';

/**
 * A raft on still water beside a dock, a person standing at its dock end.
 * One control: drag the raft to choose where it is parked. Then the person
 * walks to the far end. Their feet push the deck back, the deck pushes them
 * forward, and the iris ⊕ (person + raft) does not move — so the raft slides
 * toward the dock by mPerson/(mPerson + mRaft) of the walk. Park it too close
 * and the raft hits the dock, which pushes back (amber) and drags the ⊕ off
 * its mark: the dock is outside the system.
 *
 * Graded (`id`): park it so the raft just reaches the dock as the walk ends.
 * Physics: `raftAt` / `raftSlide` in center-of-mass.ts.
 */
export interface ParkTheRaftProps {
  id?: string;
  prompt?: string;
  mPerson?: number;
  mRaft?: number;
  length?: number;
  /** How far the person walks along the deck, m. */
  walk?: number;
  gapStart?: number;
  tolerance?: number;
  explanation?: string;
}

const WALK_S = 3.2;   // seconds the walk takes on screen

export default function ParkTheRaft({
  id, prompt, mPerson = 60, mRaft = 120, length = 7, walk = 6, gapStart = 4, tolerance = 0.15, explanation,
}: ParkTheRaftProps) {
  const task = useTask(id, 'park-the-raft');
  const [gap, setGap] = useState(gapStart);
  const from = (length - walk) / 2;
  const setup: RaftSetup = { mPerson, mRaft, length, from, to: from + walk, gap };
  const need = raftSlide(setup);
  const end = raftAt(setup, setup.to);
  const parkedOk = Math.abs(gap - need) <= tolerance;
  const cm0 = raftAt(setup, from).cm;

  const sRef = useRef<StageApi | null>(null);
  const raftG = useRef<SVGGElement>(null), personG = useRef<SVGGElement>(null), cmG = useRef<SVGGElement>(null), push = useRef<SVGGElement>(null);
  const raf = useRef(0);
  const [shown, setShown] = useState({ walking: false, walked: false, gapNow: gap });
  const grade = useRef(() => {});
  grade.current = () => task.check(parkedOk, { gap });

  const paint = (sDeck: number) => {
    const s = sRef.current;
    if (!s) return raftAt(setup, sDeck);
    const st = raftAt(setup, sDeck);
    raftG.current?.setAttribute('transform', `translate(${s.len(st.raftX)},0)`);
    personG.current?.setAttribute('transform', `translate(${s.len(st.personX)},0)`);
    cmG.current?.setAttribute('transform', `translate(${s.len(st.cm)},0)`);
    if (push.current) push.current.style.display = st.touching && sDeck > from ? '' : 'none';
    return st;
  };

  const reset = () => { cancelAnimationFrame(raf.current); paint(from); setShown({ walking: false, walked: false, gapNow: gap }); };
  useEffect(reset, [gap, mPerson, mRaft, length, walk]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const play = () => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    let lastShown = 0;
    setShown({ walking: true, walked: false, gapNow: gap });
    const frame = (now: number) => {
      const f = Math.min((now - t0) / 1000 / WALK_S, 1);
      const st = paint(from + walk * f);
      if (f >= 1 || now - lastShown > 120) { lastShown = now; setShown({ walking: f < 1, walked: f >= 1, gapNow: st.raftX }); }
      if (f >= 1) { grade.current(); return; }
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  };

  const touchLeft = setup.to - raftTouchesAt(setup);
  const miss = gap < need
    ? `The raft hit the dock with you still ${touchLeft.toFixed(1)} m from the far end. The dock pushed it to a stop.`
    : `The raft stopped ${end.raftX.toFixed(1)} m short of the dock.`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'flex', gap: 22, alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <CheckBar label="Walk" verdict={task.verdict} done={task.done} disabled={shown.walking} onCheck={play} miss={miss} hit={explanation} />
        </div>
        <Meter label="Gap to the dock" value={shown.gapNow.toFixed(2)} unit="m" color={C.position} />
      </div>}>
      <Stage x={[-3, 13]} y={[-1.6, 3.6]} height={230} equal
        label={`Raft parked ${gap.toFixed(1)} metres from the dock. A ${mPerson} kilogram person on a ${mRaft} kilogram raft.`}>
        {(s) => {
          sRef.current = s;
          const x0 = s.sx(0), w0 = s.sy(0);
          return <>
            {/* the water and a metre scale out from the dock edge */}
            <rect x={x0} y={w0} width={s.W - x0} height={s.H - w0} fill={C.velocity} fillOpacity={0.05} />
            <line x1={x0} x2={s.W} y1={w0} y2={w0} stroke={C.velocity} strokeOpacity={0.5} strokeWidth={1.5} />
            {Array.from({ length: 13 }, (_, i) => <g key={i}>
              <line x1={s.sx(i)} x2={s.sx(i)} y1={s.sy(-0.75)} y2={s.sy(-0.95)} stroke={C.faint} />
              <text x={s.sx(i)} y={s.sy(-0.95) + 15} textAnchor="middle" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{i}</text>
            </g>)}
            <text x={s.sx(12.9)} y={s.sy(-0.95) + 15} textAnchor="end" fontSize={12} fill={C.faint}>m</text>
            {/* the dock */}
            <rect x={s.sx(-3.2)} y={s.sy(0.7)} width={s.len(3.2)} height={s.len(0.3)} fill={C.surface} stroke={C.soft} strokeWidth={2} />
            {[-2.8, -1.6, -0.45].map((x) => <rect key={x} x={s.sx(x) - 4} y={s.sy(0.4)} width={8} height={s.len(1.6)} fill={C.ghost} />)}
            <text x={s.sx(-1.6)} y={s.sy(0.7) - 8} textAnchor="middle" fontSize={13} fill={C.soft}>dock</text>
            {/* where the centre of mass started */}
            <line x1={s.sx(cm0)} x2={s.sx(cm0)} y1={s.sy(-0.6)} y2={s.sy(3.1)} stroke={C.position} strokeOpacity={0.45} strokeDasharray="3 5" />
            <g ref={raftG}>
              <rect x={s.sx(0)} y={s.sy(0.3)} width={s.len(length)} height={s.len(0.45)} rx={3} fill={C.surface} stroke={C.ink} strokeWidth={2} />
              {Array.from({ length: Math.floor(length) - 1 }, (_, i) => <line key={i} x1={s.sx(i + 1)} x2={s.sx(i + 1)} y1={s.sy(0.3)} y2={s.sy(-0.15)} stroke={C.ghost} />)}
              <text x={s.sx(length / 2)} y={s.sy(-0.15) + 17} textAnchor="middle" fontSize={12} fill={C.soft}>{mRaft} kg raft</text>
            </g>
            <g ref={personG}>
              <path d={`M${s.sx(-0.2)},${s.sy(0.3)} L${s.sx(0)},${s.sy(0.8)} L${s.sx(0.2)},${s.sy(0.3)} M${s.sx(0)},${s.sy(0.8)} L${s.sx(0)},${s.sy(1.45)} M${s.sx(-0.3)},${s.sy(0.95)} L${s.sx(0)},${s.sy(1.3)} L${s.sx(0.3)},${s.sy(0.95)}`}
                fill="none" stroke={C.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={s.sx(0)} cy={s.sy(1.75)} r={s.len(0.26)} fill={C.surface} stroke={C.ink} strokeWidth={2.5} />
              <text x={s.sx(0)} y={s.sy(2.2)} textAnchor="middle" fontSize={12} fill={C.soft}>{mPerson} kg</text>
            </g>
            <g ref={cmG}>
              <line x1={s.sx(0)} x2={s.sx(0)} y1={s.sy(2.45)} y2={s.sy(3.1)} stroke={C.position} strokeWidth={2} />
              <g transform={`translate(${s.sx(0)},${s.sy(2.75)})`}>
                <circle r={8} fill={C.surface} stroke={C.position} strokeWidth={2} />
                <line x1={-8} x2={8} stroke={C.position} strokeWidth={2} /><line y1={-8} y2={8} stroke={C.position} strokeWidth={2} />
              </g>
            </g>
            <g ref={push} style={{ display: 'none' }}>
              <Arrow s={s} from={[0, 0.08]} to={[1.6, 0.08]} color={C.force} label="dock pushes" labelSide={-1} />
            </g>
            {!shown.walking && <Handle s={s} at={[(shown.walked ? shown.gapNow : gap) + length / 2, 0.08]} step={0.1} label="Raft: drag to park it"
              onChange={(p: Vec) => { reset(); setGap(Math.round(Math.min(6, Math.max(0, p[0] - length / 2)) * 10) / 10); task.touch(); }} />}
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Still water, no drag · iris ⊕: centre of mass of person and raft · dashed: where it started
      </p>
    </SceneCard>
  );
}
