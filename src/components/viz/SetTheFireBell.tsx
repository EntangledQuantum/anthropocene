import { useRef, useState } from 'react';
import { FIRE_BELL as BELL, bimetalCurvature, stripPoint, temperatureForDrop, tipDrop } from '../../lib/physics/expansion.ts';
import { C, CheckBar, Handle, SceneCard, Stage, useTask } from './scene.tsx';
import { HOT, Thermometer, useSim } from './heat-kit-ch17.tsx';

/**
 * A fire alarm: a 15 cm strip of brass bonded on top of steel, clamped at one
 * end. Its free tip closes the bell circuit when it touches the contact. You
 * place the contact (drag it up or down past the tip), then light the fire:
 * the room warms from 20 °C and the strip curls. Lengths are true; heights
 * are drawn 2× so a millimetre of droop shows, and the thickness larger still
 * so you can see the two layers.
 *
 * Graded with `id`: the bell must ring at 60 °C, ±3 °C. The tip's path is
 * Timoshenko's bimetal curvature on a true arc (`tipDrop`, expansion.ts), and
 * the ringing temperature is solved from it, not read off a frame.
 */
export interface SetTheFireBellProps {
  id?: string;
  prompt?: string;
  tolerance?: number;
  explanation?: string;
}

const T_MAX = 100;       // the fire stops here, °C
const RATE = 10;         // °C per second of playback
const LO = -24, HI = 10; // contact range, mm from the tip's start
const mm = 1000;
// Heights are drawn twice as large as lengths, so a millimetre of droop is visible.
const VERT = 2, X: [number, number] = [-50, 200], H = 280;
const Y: [number, number] = [-34, -34 + ((H - 24) * (X[1] - X[0])) / (616 * VERT)];

export default function SetTheFireBell({ id, prompt, tolerance = 3, explanation }: SetTheFireBellProps) {
  const task = useTask(id, 'set-the-fire-bell');
  const [contact, setContact] = useState(4);    // mm, + up
  const [burning, setBurning] = useState(false);
  const T = useRef(BELL.T0);
  const rang = useRef<number | null>(null);

  const ringAt = temperatureForDrop(BELL, -contact / mm);

  useSim((dt) => {
    if (!burning || rang.current !== null || T.current >= T_MAX) return false;
    const next = Math.min(T_MAX, T.current + RATE * dt);
    if (next >= ringAt) { T.current = ringAt; rang.current = ringAt; } else T.current = next;
    return true;
  });

  const light = () => { T.current = BELL.T0; rang.current = null; setBurning(true); task.touch(); };
  const putOut = () => { T.current = BELL.T0; rang.current = null; setBurning(false); task.touch(); };

  const Tn = T.current;
  const over = Tn >= T_MAX && rang.current === null;
  const finished = rang.current !== null || over;
  const ringT = rang.current;
  const kappa = bimetalCurvature(BELL.under, BELL.over, Tn - BELL.T0);
  const drop = tipDrop(BELL, Tn) * mm;
  const hit = ringT !== null && Math.abs(ringT - BELL.Tring) <= tolerance;

  const miss = !burning ? 'Nothing has happened yet: light the fire.'
    : !finished ? 'The room is still warming. Let it run.'
      : ringT !== null
        ? `It rang at ${ringT.toFixed(0)} °C, ${Math.abs(ringT - BELL.Tring).toFixed(0)} °C ${ringT < BELL.Tring ? 'early: a hot afternoon would set it off' : 'late: the room is well alight by then'}. The contact is ${Math.abs(contact).toFixed(1)} mm below the tip's start.`
        : contact > 0
          ? `The strip curled down, away from your contact ${contact.toFixed(1)} mm above it. At ${T_MAX} °C its tip is ${drop.toFixed(1)} mm below where it began, and the bell never rang.`
          : `At ${T_MAX} °C the tip has dropped ${drop.toFixed(1)} mm and still not reached your contact, ${Math.abs(contact).toFixed(1)} mm down. The bell never rang.`;

  const strip = (s: { sx: (v: number) => number; sy: (v: number) => number }, off: number) => {
    let d = '';
    for (let i = 0; i <= 60; i++) {
      const [x, y] = stripPoint(kappa, (BELL.L * i) / 60);
      d += `${i ? 'L' : 'M'}${s.sx(x * mm).toFixed(1)},${(s.sy(y * mm) + off).toFixed(1)}`;
    }
    return d;
  };
  const tip = stripPoint(kappa, BELL.L).map((v) => v * mm);
  const ringing = ringT !== null;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {burning
            ? <button type="button" className="anth-btn" onClick={putOut}>Put the fire out</button>
            : <button type="button" className="anth-btn" onClick={light}>Light the fire</button>}
          <span style={{ marginLeft: 'auto', fontSize: '0.98rem', color: ringing ? C.ok : C.faint }}>
            {ringing ? `The bell rang at ${ringT!.toFixed(0)} °C` : over ? `${T_MAX} °C and silent` : burning ? 'Warming…' : 'Contact set; room at 20 °C'}
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(burning && hit, { contact, ringT })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={X} y={Y} height={H}
        label={`A brass-on-steel strip at ${Tn.toFixed(0)} degrees; its tip has dropped ${drop.toFixed(1)} millimetres. The contact is ${contact.toFixed(1)} millimetres ${contact >= 0 ? 'above' : 'below'} the tip's start.`}>
        {(s) => {
          const cx = s.sx(152);
          return <>
            {/* the clamp in the wall */}
            <rect x={s.sx(-22)} y={s.sy(6)} width={s.len(22)} height={s.sy(-6) - s.sy(6)} fill="var(--color-raised)" stroke={C.soft} strokeWidth={1.5} />
            <text x={s.sx(-11)} y={s.sy(-6) + 16} textAnchor="middle" fontSize={12} fill={C.faint}>clamp</text>
            {/* the strip: brass above, steel below */}
            <path d={strip(s, -2)} fill="none" stroke={C.ink} strokeWidth={3.5} strokeLinecap="round" />
            <path d={strip(s, 2)} fill="none" stroke={C.ghost} strokeWidth={3.5} strokeLinecap="round" />
            <text x={s.sx(10)} y={s.sy(0) - 10} fontSize={13} fill={C.ink}>brass</text>
            <text x={s.sx(10)} y={s.sy(0) + 20} fontSize={13} fill={C.faint}>steel</text>
            {/* where the tip started */}
            <line x1={s.sx(140)} x2={s.sx(176)} y1={s.sy(0)} y2={s.sy(0)} stroke={C.faint} strokeDasharray="3 4" />
            {/* the ruler beside the tip */}
            {Array.from({ length: (HI - LO) / 2 + 1 }, (_, i) => LO + 2 * i).map((v) => (
              <g key={v}>
                <line x1={s.sx(172)} x2={s.sx(v % 10 === 0 ? 177 : 175)} y1={s.sy(v)} y2={s.sy(v)} stroke={C.faint} />
                {v % 10 === 0 && <text x={s.sx(179)} y={s.sy(v) + 4} fontSize={11} fill={C.faint} fontFamily="var(--font-mono)">{v}</text>}
              </g>
            ))}
            <text x={s.sx(172)} y={s.sy(HI) - 8} fontSize={11} fill={C.faint}>mm</text>
            {/* the contact, wired to the bell */}
            <line x1={cx - 9} x2={cx + 9} y1={s.sy(contact)} y2={s.sy(contact)} stroke={ringing ? C.ok : C.soft} strokeWidth={3} />
            <path d={`M${cx + 9},${s.sy(contact)}L${s.sx(166)},${s.sy(contact)}L${s.sx(166)},${s.sy(13)}L${s.sx(186)},${s.sy(13)}`} fill="none" stroke={C.faint} strokeWidth={1.2} />
            <path d={`M${s.sx(186) - 9},${s.sy(13) + 12}Q${s.sx(186)},${s.sy(13) - 14} ${s.sx(186) + 9},${s.sy(13) + 12}Z`}
              fill={ringing ? C.ok : 'none'} stroke={ringing ? C.ok : C.soft} strokeWidth={1.5}
              transform={ringing ? `rotate(-14 ${s.sx(186)} ${s.sy(13)})` : undefined} />
            <text x={s.sx(186)} y={s.sy(13) + 28} textAnchor="middle" fontSize={12} fill={ringing ? C.ok : C.faint}>{ringing ? 'ringing' : 'bell'}</text>
            {tip[1] < -0.3 && <text x={s.sx(tip[0]) - 8} y={s.sy(tip[1]) + 18} textAnchor="end" fontSize={12} fill={C.position}>
              tip {Math.abs(tip[1]).toFixed(1)} mm down
            </text>}
            {!burning && <Handle s={s} at={[152, contact]} color={C.soft} step={0.1} label="Contact: drag up or down"
              onChange={(p) => { setContact(Math.round(Math.min(HI, Math.max(LO, p[1])) * 10) / 10); task.touch(); }} />}
            <Thermometer x={s.sx(-50) + 22} y={s.sy(-30)} h={150} T={Tn} lo={0} hi={T_MAX} step={20} label="room" readout />
            {burning && !finished && <text x={s.sx(-11)} y={s.sy(-6) + 34} textAnchor="middle" fontSize={12} fill={HOT}>room warming</text>}
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Brass 0.25 mm on steel 0.25 mm, 15 cm long, straight at 20 °C · heights drawn 2× larger than lengths, thickness larger still · dashed: where the tip starts
      </p>
    </SceneCard>
  );
}
