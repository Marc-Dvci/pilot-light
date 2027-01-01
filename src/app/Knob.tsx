import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import knob from "./burner/knob.webp";

export interface Stop {
  /** Minutes, or the usual week at the end of the turn. */
  at: number | "usual";
  pilot: boolean;
  /** Spoken and shown when the knob is there. */
  text: string;
}
const TURN = 135;
const FLAME = "M0-5c.6 2.4 3.2 3.6 3.2 6.2a3.2 3.2 0 0 1-6.4 0c0-1.4.7-2.2 1.4-2.9.5.7.8 1 1.2 1 .6-1.2.1-2.8.6-4.3z";
/** Degrees from straight up. The minutes share the turn, and the usual week is at its end. */
function angleOf(stops: Stop[], stop: Stop): number {
  if (stop.at === "usual") return TURN;
  const minutes = stops.flatMap((s) => (s.at === "usual" ? [] : [s.at]));
  const [low, high] = [Math.min(...minutes), Math.max(...minutes)];
  return -TURN + ((stop.at - low) / Math.max(1, high - low)) * (TURN * 2 - 38);
}
const around = (degrees: number, radius: number) => ({
  x: 50 + radius * Math.sin((degrees * Math.PI) / 180),
  y: 50 - radius * Math.cos((degrees * Math.PI) / 180),
});

interface Props {
  stops: Stop[];
  now: Stop;
  onTurn: (stop: Stop) => void;
}

/** The gas knob: minutes for each workout, with a click at the pilot light. */
export function Knob({ stops, now, onTurn }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const index = stops.indexOf(now);
  const turn = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const angle = (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180) / Math.PI;
    const near = stops.reduce((a, b) =>
      Math.abs(angleOf(stops, b) - angle) < Math.abs(angleOf(stops, a) - angle) ? b : a,
    );
    if (near !== now) onTurn(near);
  };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -stops.length, End: stops.length }[
      e.key
    ];
    if (by === undefined) return;
    e.preventDefault();
    const next = stops[Math.min(stops.length - 1, Math.max(0, index + by))];
    if (next && next !== now) onTurn(next);
  };
  const shown = stops.filter((s) => s.pilot || s.at === "usual" || s.at % 15 === 0);
  const pilot = stops.find((s) => s.pilot);
  return (
    <div
      ref={box}
      className="knob"
      role="slider"
      tabIndex={0}
      aria-label="Minutes for each workout"
      aria-valuemin={0}
      aria-valuemax={stops.length - 1}
      aria-valuenow={index}
      aria-valuetext={now.text}
      onKeyDown={keys}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        turn(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && turn(e)}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {stops.map((s) => {
          const [a, b] = [around(angleOf(stops, s), 36.5), around(angleOf(stops, s), shown.includes(s) ? 40 : 38.5)];
          return <line key={s.at} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={s.pilot ? "at-pilot" : undefined} />;
        })}
        {shown.map((s) => {
          const p = around(angleOf(stops, s), 46);
          if (s.pilot)
            return <path key="pilot" className="at-pilot" transform={`translate(${p.x} ${p.y})`} d={FLAME} />;
          // A minute mark under the flame would only crowd it.
          if (s.at !== "usual" && pilot && Math.abs(angleOf(stops, s) - angleOf(stops, pilot)) < 17) return null;
          return (
            <text key={s.at} x={p.x} y={p.y}>
              {s.at === "usual" ? "usual" : s.at}
            </text>
          );
        })}
        <text x={50} y={96}>
          minutes
        </text>
      </svg>
      <img src={knob} alt="" draggable={false} />
      <i style={{ rotate: `${angleOf(stops, now)}deg` }} />
    </div>
  );
}
