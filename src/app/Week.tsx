import { useState } from "react";
import type { Choice, PlannedLift, Session } from "../core/plan";
import type { Watched } from "../core/watch";
import type { UsualLift } from "../core/week";
import { capital, day, dose, keeps, many, noteFor, plain, time, type Unit } from "./words";

interface Props {
  sessions: Session[];
  resting: UsualLift[];
  watched: Map<string, Watched>;
  unit: Unit;
  choices: Record<string, Choice>;
  onChoose: (id: string, choice: Choice | undefined) => void;
}

/** The short week, lift by lift, then the lifts that rest. */
export function Week({ sessions, resting, watched, unit, choices, onChoose }: Props) {
  const [open, setOpen] = useState<string>();
  return (
    <>
      {sessions.map((s, i) => (
        <section key={i} className="workout" aria-label={sessions.length > 1 ? `Workout ${i + 1}` : undefined}>
          {sessions.length > 1 && (
            <h3>
              Workout {i + 1} <small>{time(s.minutes)}</small>
            </h3>
          )}
          {watched.size > 0 && (
            <p className="columns-head" aria-hidden="true">
              <span>Best set, week by week</span>
            </p>
          )}
          <ul className={watched.size > 0 ? "seen" : undefined}>
            {s.lifts.map((l) => (
              <Row
                key={l.lift.id}
                planned={l}
                seen={watched.get(l.lift.id)}
                unit={unit}
                choice={choices[l.lift.id]}
                open={open === l.lift.id}
                onOpen={() => setOpen(open === l.lift.id ? undefined : l.lift.id)}
                onChoose={onChoose}
              />
            ))}
          </ul>
        </section>
      ))}
      {resting.length > 0 && (
        <section className="resting" aria-labelledby="resting-title">
          <h3 id="resting-title">
            Resting <small>at the weights you left them</small>
          </h3>
          <ul>
            {resting.map((l) => (
              <li key={l.id}>
                <span>
                  {resting.some((o) => o !== l && plain(o.title) === plain(l.title)) ? l.title : plain(l.title)}{" "}
                  <small>
                    {dose(l.best, unit)}
                    {choices[l.id] === "out" && ", left out by you"}
                  </small>
                </span>
                <button className="link" onClick={() => onChoose(l.id, "keep")} aria-label={`Keep it: ${l.title}`}>
                  Keep it
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

interface RowProps {
  planned: PlannedLift;
  seen: Watched | undefined;
  unit: Unit;
  choice: Choice | undefined;
  open: boolean;
  onOpen: () => void;
  onChoose: (id: string, choice: Choice | undefined) => void;
}
function Row({ planned, seen, unit, choice, open, onOpen, onChoose }: RowProps) {
  const { lift, sets, warmUps } = planned;
  const { main, helps } = keeps(lift);
  return (
    <li className="row">
      <button className="line" aria-expanded={open} onClick={onOpen}>
        <b className="name">{lift.title}</b>
        <span className="dose">
          {many(sets, "hard set")}, <b>{dose(lift.best, unit)}</b>
          {warmUps > 0 && <small> after {many(warmUps, "lighter one")}</small>}
        </span>
        <span className="keeps">
          {capital(main)}
          {helps && <small> with {helps}</small>}
        </span>
        {seen && <Results seen={seen} unit={unit} />}
        <svg className="arrow" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div className="detail">
          <p>
            {seen && seen.slips > 0 && "It came back low twice in a row or more, which is what added a set. "}
            {lift.eased
              ? `You last did ${dose(lift.eased, unit)}, on ${day(lift.eased.start)}. After that long, it starts again at about 80% of the weight.`
              : `${dose(lift.best, unit)} is your ordinary best for this lift: the middle one of your top sets in four weeks, done on ${day(lift.best.start)}.`}{" "}
            You usually do {many(Math.round(lift.weekly * 10) / 10, "set")} a week.
          </p>
          <p>
            Hevy shows this note on the exercise: <q>{noteFor(planned, unit, (seen?.slips ?? 0) > 0)}</q>
          </p>
          <div className="actions">
            {(["as proposed", "keep", "out"] as const).map((c) => (
              <button
                key={c}
                className="soft"
                aria-pressed={(choice ?? "as proposed") === c}
                onClick={() => onChoose(lift.id, c === "as proposed" ? undefined : c)}
              >
                {c === "keep" ? "Keep it" : c === "out" ? "Leave it out" : "As proposed"}
              </button>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

const STATES: Record<Watched["state"], string> = {
  held: "holding",
  low: "one low day",
  slipped: "slipped",
  back: "back",
};
function Results({ seen, unit }: { seen: Watched; unit: Unit }) {
  const weight = seen.lift.best.kg;
  return (
    <span className={`results is-${seen.state}`}>
      <span>
        {seen.results.map((r, i) => (
          <span key={i} className={r.low ? "low" : undefined}>
            {r.set.kg === weight && r.set.reps ? r.set.reps : dose(r.set, unit)}
          </span>
        ))}
      </span>
      <small>{STATES[seen.state]}</small>
    </span>
  );
}
