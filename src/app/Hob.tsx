import { useEffect, useMemo, useRef, useState } from "react";
import type { Ring } from "../core/flames";
import still from "./burner/base.webp";
import { burner, place, type Burner } from "./burner/gl";
import { capital, muscle } from "./words";

const CALM = "(prefers-reduced-motion: reduce)";

/** The burner: a flame for every set of the usual week, and the muscles around it. */
export function Hob({ ring, kept, total, usual }: { ring: Ring; kept: number; total: number; usual: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fire = useRef<Burner>(undefined);
  const latest = useRef(ring);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    let gone = false;
    if (canvas.current)
      burner(canvas.current, matchMedia(CALM).matches)
        .then((b) => {
          if (gone) return b.stop();
          fire.current = b;
          b.show(latest.current.flames, width(latest.current));
        })
        .catch(() => setPlain(true));
    return () => {
      gone = true;
      fire.current?.stop();
      fire.current = undefined;
    };
  }, []);
  useEffect(() => {
    latest.current = ring;
    fire.current?.show(ring.flames, width(ring));
  }, [ring]);

  const labels = useMemo(() => spaced(ring), [ring]);
  return (
    <figure
      className="hob"
      aria-label={`${kept} of ${total} weekly sets stay. ${ring.sectors.map((s) => `${capital(muscle(s.muscle))}: ${s.kept > 0 ? `${s.kept} of ${s.sets}` : s.helped ? "helps in another lift" : "out"}`).join(". ")}.`}
    >
      {plain ? <img src={still} alt="" /> : <canvas ref={canvas} />}
      <p className="cap" aria-hidden="true">
        <b>{kept === 1 ? "1 set" : `${kept} sets`}</b>
        <span>{usual ? "a week, as usual" : `instead of ${total}`}</span>
      </p>
      {labels.map(({ muscle: m, x, y, kept: k, helped }) => (
        <span
          key={m}
          className={`muscle${k > 0 ? "" : helped ? " helped" : " out"}`}
          style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          aria-hidden="true"
        >
          {capital(muscle(m))}
        </span>
      ))}
      <figcaption>
        One flame for each set. <span>A small one: the muscle helps in another lift.</span>
      </figcaption>
    </figure>
  );
}

/** As wide as the nearest flame allows: a full ring is a fence of thin ones, and a few alone are fuller. */
function width({ flames }: Ring): number {
  const lit = flames
    .filter((f) => f.lit > 0)
    .map((f) => f.angle)
    .sort((a, b) => a - b);
  const gaps = lit.map((a, i) => (lit[i + 1] ?? (lit[0] ?? 0) + 2 * Math.PI) - a);
  return Math.min(0.05, Math.max(0.018, Math.min(...gaps, 1) * 0.36));
}

/** The names of the muscles outside the flames. Where two would touch, the one with fewer sets goes. */
function spaced(ring: Ring) {
  const shown: (Ring["sectors"][number] & { x: number; y: number })[] = [];
  for (const s of [...ring.sectors].filter((s) => s.counted || s.kept > 0).sort((a, b) => b.sets - a.sets)) {
    const back = Math.max(0, Math.sin(s.angle));
    const p = place(s.angle, 9.5 - 2 * back, 0.3 + 5.2 * back);
    const room = (o: { x: number; y: number; muscle: string }) =>
      Math.abs(o.y - p.y) > 0.055 ||
      Math.abs(o.x - p.x) > 0.011 * (muscle(o.muscle).length + muscle(s.muscle).length) + 0.02;
    if (shown.every(room)) shown.push({ ...s, ...p });
  }
  return shown;
}
