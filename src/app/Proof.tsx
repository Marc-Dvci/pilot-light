import { LIGHT, USUAL } from "../core/evidence";
import type { LightWeeks } from "../core/light";
import { day, dose, many, type Unit } from "./words";

const SHOWN = 4;
/** With fewer lifts that held, the lifter's own log says something else than the title would. */
const MOST = 0.7;
const sets = (n: number) => `${Number(n.toFixed(1))}`;

interface Props {
  light: LightWeeks[];
  mine: boolean;
  unit: Unit;
  /** Share of the history read so far, while the older workouts come in. */
  older?: number;
}

/** What happened the last time, in this very log, and what the studies found. */
export function Proof({ light, mine, unit, older }: Props) {
  const held = light.filter((l) => l.held).length;
  const enough = older !== undefined || held >= MOST * light.length;
  // The ones that fell come first when they are the news.
  const shown = enough ? light : [...light].sort((a, b) => Number(a.held) - Number(b.held));
  return (
    <section className="proof" aria-labelledby="proof-title">
      <h2 id="proof-title">{enough ? "Why so little can be enough" : "What less training did before"}</h2>
      <div className="columns">
        <div>
          <h3>In {mine ? "your" : "this"} log</h3>
          {older !== undefined ? (
            <p>Still reading your older workouts, {Math.round(older * 100)}%.</p>
          ) : light.length > 0 ? (
            <>
              <p>
                {mine ? "You have" : "This lifter has"} had less time before. In{" "}
                {many(light.length, "stretch", "stretches")} of four weeks or more, a lift got half of its usual sets or
                fewer.{" "}
                <b>
                  {held === light.length
                    ? held === 1
                      ? "It held."
                      : `All ${held} held.`
                    : held === 0
                      ? light.length === 1
                        ? "It didn't hold."
                        : `None of the ${light.length} held.`
                      : `${held} of the ${light.length} held.`}
                </b>
                {!enough &&
                  ` So ${mine ? "for you" : "here"} the smallest week is a floor, and a little more time is well spent.`}
              </p>
              <ul className="light">
                {shown.slice(0, SHOWN).map((l) => (
                  <li key={`${l.exercise.id} ${l.from}`}>
                    <b>{l.exercise.title}</b>
                    <span>
                      {sets(l.before)} sets a week became {sets(l.during)}, {day(l.from)} to {day(l.to)}
                    </span>
                    <span>
                      {dose(l.was, unit)} before, <b className={l.held ? undefined : "low"}>{dose(l.then, unit)}</b>{" "}
                      after
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              No lift of yours has had four light weeks yet. In the logs that {LIGHT.people} other people have put on
              GitHub, lifts that got half of their usual sets or fewer for four weeks stayed within 5% of their best{" "}
              {Math.round(LIGHT.held / 10)} times in 10. With usual training it was {Math.round(USUAL.held / 10)} in 10.
              They still had about two sets a week, and this week has fewer, so Pilot Light checks each lift.
            </p>
          )}
        </div>
        <div>
          <h3>In the studies</h3>
          <p>
            One session a week and one set per exercise can keep the strength and muscle of younger adults for up to 32
            weeks, as long as the weight stays heavy, says a{" "}
            <a href="https://pubmed.ncbi.nlm.nih.gov/33629972/">review from 2021</a>. Older adults may need two sessions
            and two or three sets. Among{" "}
            <a href="https://pubmed.ncbi.nlm.nih.gov/21873897/">14 professional soccer players</a>, one session a week
            was enough to keep leg strength through 12 weeks of the season. Those who trained every second week lost
            some.
          </p>
          <p>
            <b>I found no study that followed experienced lifters on a week this small for months.</b> So Pilot Light
            follows your lifts. When one comes back about two reps short twice in a row, it gets one more set, and the
            others stay as they are.
          </p>
        </div>
      </div>
    </section>
  );
}
