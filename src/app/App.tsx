import { useEffect, useMemo, useState } from "react";
import { LENGTH } from "../core/evidence";
import { ring } from "../core/flames";
import { lightWeeks } from "../core/light";
import { DAY } from "../core/log";
import { fill, goneOut, lately, least, order, pilotMinutes, trained, type Choice, type Session } from "../core/plan";
import { extraSets, IN_A_ROW, watch, type Watch } from "../core/watch";
import { length, pace, usualWeek, START } from "../core/week";
import { Hob } from "./Hob";
import { Knob, type Stop } from "./Knob";
import { Proof } from "./Proof";
import { Save } from "./Save";
import { iso, keepSettings, noon, readSettings, type Settings } from "./settings";
import { useLog, type Log } from "./useLog";
import { Week } from "./Week";
import {
  capital,
  day,
  dose,
  finishing,
  headline,
  list,
  many,
  muscle,
  number,
  plain,
  saved,
  some,
  step,
  time,
  times,
  type Unit,
} from "./words";

const NOTICES: Record<string, string> = {
  declined: "Hevy wasn't connected, because access was declined. You can connect at any time.",
  failed: "Hevy didn't confirm the sign-in. Please try once more.",
  off: "This copy of Pilot Light has no Hevy sign-in. The example works in full.",
};
/** What happened on the way back from Hevy, read once and cleared from the address. */
function signInNotice(): string | undefined {
  const why = new URLSearchParams(location.search).get("sign-in");
  if (why) history.replaceState(null, "", location.pathname);
  return why ? NOTICES[why] : undefined;
}
const WHAT = "The smallest training week that still reaches every muscle, from your own Hevy log";
const EVERY = 5;
/** Minutes a week that are not worth announcing. */
const LITTLE = 15;

export function App() {
  const { log, leave, retry, showExample } = useLog();
  const [notice] = useState(signInNotice);
  const [now] = useState(() => Date.now());
  const [settings, setSettings] = useState(readSettings);
  const change = (part: Partial<Settings>) => {
    const next = { ...settings, ...part };
    setSettings(next);
    keepSettings(next);
  };
  const choose = (id: string, choice: Choice | undefined) => {
    const others = Object.entries(settings.choices).filter(([key]) => key !== id);
    change({ choices: Object.fromEntries(choice ? [...others, [id, choice]] : others) });
  };

  const { workouts, custom } = log;
  const { choices } = settings;
  const usual = useMemo(() => usualWeek(workouts, now, custom, step(log.unit)), [workouts, custom, now, log.unit]);
  const light = useMemo(() => lightWeeks(workouts, custom), [workouts, custom]);
  const watched = useMemo(() => watch(usual, workouts, now), [usual, workouts, now]);
  const week7 = useMemo(() => lately(workouts, now, custom), [workouts, now, custom]);
  const finish = settings.sessions === 0 && week7.length > 0;
  const sessions = settings.sessions || 1;
  const done = useMemo(() => (finish ? week7 : []), [finish, week7]);
  const made = useMemo(() => {
    const perSet = pace(workouts, custom).minutes;
    const steps = order(usual, finish ? { choices, done } : { choices, extra: extraSets(watched) });
    const floor = finish ? 0 : least(steps, usual.sets);
    const pilot = pilotMinutes(steps, sessions, perSet, floor);
    const raised = pilot > pilotMinutes(steps, sessions, perSet) + 0.5;
    const shortest =
      Math.ceil(length(steps[0] ? (fill(steps.slice(0, 1), 1, perSet, Infinity)[0]?.sets ?? 1) : 1, perSet) / EVERY) *
      EVERY;
    const longest = Math.max(
      Math.ceil(usual.minutes / Math.max(1, usual.perWeek) / EVERY) * EVERY,
      Math.ceil(pilot / EVERY + 3) * EVERY,
    );
    return { perSet, steps, pilot, raised, stops: stopsFor(shortest, longest, pilot) };
  }, [usual, workouts, custom, choices, sessions, watched, finish, done]);

  const { perSet, steps, pilot, raised, stops } = made;
  const wanted = settings.minutes === "pilot" ? pilot : settings.minutes === "usual" ? Infinity : settings.minutes;
  const stop = stops.find((s) => s.at === settings.minutes) ?? nearest(stops, wanted);
  const full = stop.at === "usual";
  const week = useMemo(
    () => fill(steps, sessions, perSet, stop.pilot || full ? pilot : Number(stop.at)).filter((s) => s.lifts.length > 0),
    [steps, sessions, perSet, pilot, stop, full],
  );
  const sets = Math.round(usual.sets);
  const before = Math.min(
    sets,
    done.reduce((n, d) => n + d.sets, 0),
  );
  const kept = full
    ? Math.max(0, sets - before)
    : week.reduce((n, s) => n + s.lifts.reduce((k, l) => k + l.sets, 0), 0);

  // The page opens on the usual week, then turns itself down.
  const reads = log.enough ? undefined : log.progress;
  const ready = usual.lifts.length > 0 && reads === undefined;
  const opened = useOpened(ready);
  const flames = useMemo(
    () => ring(usual, steps, week, full || !opened, done),
    [usual, steps, week, full, opened, done],
  );

  const minutes = Math.max(0, ...week.map((s) => s.minutes));
  const inPlan = new Set(week.flatMap((s) => s.lifts.map((l) => l.lift.id)));
  const resting = usual.lifts.filter((l) => !inPlan.has(l.id));
  const atPilot = stop.pilot;
  const spent = week.reduce((n, s) => n + s.minutes, 0);
  const back = usual.minutes - spent;
  const until = noon(settings.until);
  const slipped = new Set((watched?.lifts ?? []).filter((l) => l.slips > 0).map((l) => l.lift.id));

  const whose = log.mine ? "Your" : "This lifter's";
  const [title, lead] = ((): [string, string] => {
    if (reads !== undefined) return [reading(reads), "One flame for every set of your usual week."];
    if (finish) {
      const left = goneOut(usual, week, choices, done);
      const missing = goneOut(usual, [], choices, done);
      const had = [...trained(usual.lifts).keys()].filter((m) => !missing.includes(m));
      const extra = setsOf(week) - setsOf(fill(steps, 1, perSet, pilot));
      const so =
        had.length > 0
          ? `In the last seven days ${log.mine ? "your" : "this lifter's"} ${some(had)} had their sets.`
          : "";
      return [
        finishing(spent, pilot, left, extra),
        missing.length === 0
          ? `${so} ${steps.length > 0 ? "With time left, turn the knob up for the next most useful ones." : "Nothing of the usual week is left."}`
          : `${so} ${left.length > 0 ? "" : `This adds your ${some(missing)}, at the usual weights.`}`.trim(),
      ];
    }
    if (watched && atPilot) return [progress(watched, now), since(watched, time(spent), time(usual.minutes), log.unit)];
    const more = setsOf(week) - setsOf(fill(steps, sessions, perSet, pilot));
    const shown = {
      sessions,
      minutes: typeof stop.at === "number" ? stop.at : minutes,
      pilot,
      full,
      out: goneOut(usual, week, choices),
      more,
    };
    if (full)
      return [
        headline(shown, usual),
        `That is ${sets} hard sets. Turn the knob down for the weeks when that can't happen.`,
      ];
    const theirs = `${whose} usual week is ${many(Math.max(1, Math.round(usual.perWeek)), "workout")} and ${time(usual.minutes)}`;
    const what = atPilot
      ? raised
        ? "This one reaches every muscle and keeps a ninth of the sets, the least that a study has tried, at the usual weights."
        : "This is the smallest one that still reaches every muscle, at the usual weights."
      : "This one keeps the usual weights and drops most of the sets.";
    if (back < LITTLE)
      return [
        headline(shown, usual),
        `${theirs}, so there is little to turn down. This one reaches every muscle once, at the usual weights.`,
      ];
    return [
      headline(shown, usual),
      usual.ended
        ? `${whose} last ordinary weeks ended on ${day(usual.ended)}, with ${many(Math.max(1, Math.round(usual.perWeek)), "workout")} and ${time(usual.minutes)} a week. ${atPilot ? "This one is the smallest that reaches every muscle" : "This one is shorter"}, and it starts again lighter.`
        : `${until > now ? `No time until ${day(until)}? ` : ""}${theirs}. ${what} It gives back ${saved(back)} a week.`,
    ];
  })();

  return (
    <>
      <div className="stove">
        <header>
          <a className="logo" href="/">
            Pilot Light
          </a>
          {!log.mine && <p className="what">{WHAT}</p>}
          <Account log={log} onLeave={() => void leave().finally(() => setSettings(readSettings()))} />
        </header>
        {log.waiting ? (
          <p className="top quiet">Opening your log…</p>
        ) : usual.lifts.length === 0 ? (
          <div className="top">
            {log.failed && <Failed retry={retry} />}
            <h1>{reads !== undefined ? reading(reads) : "No workouts yet to turn down."}</h1>
            {reads === undefined && (
              <button className="main" onClick={() => showExample()}>
                Open the example
              </button>
            )}
          </div>
        ) : (
          <section className="top" aria-label="The burner">
            <Hob
              ring={flames}
              kept={opened ? kept : sets}
              total={sets}
              usual={(full && !finish) || !opened}
              done={finish ? before : undefined}
            />
            <div className="controls">
              {notice && !log.mine && <p role="alert">{notice}</p>}
              {log.slow && (
                <p role="status">
                  Hevy lets a site read only so much at a time. The rest of your history follows by itself, within about
                  five minutes.
                </p>
              )}
              {log.failed && <Failed retry={retry} />}
              {!log.mine && <p className="what is-small">{WHAT}</p>}
              <h1 aria-live="polite">{title}</h1>
              <p className="lead">{lead}</p>
              {/* It keeps its place when there is nothing to lead to, so that the knob below stays under the finger. */}
              <a className={week.length > 0 && !full ? "down" : "down is-off"} href="#week-title">
                See the {week.length > 1 ? "workouts" : "workout"}
              </a>
              {reads === undefined && (
                <div className="dials">
                  {(!finish || steps.length > 0) && (
                    <Knob
                      stops={stops}
                      now={opened ? stop : (stops.at(-1) ?? stop)}
                      onTurn={(s) => change({ minutes: s.pilot ? "pilot" : s.at })}
                    />
                  )}
                  <div>
                    <p className="sentence">
                      I can train{" "}
                      <label>
                        <span className="hidden">Workouts a week</span>
                        <select
                          value={finish ? 0 : sessions}
                          onChange={(e) => change({ sessions: Number(e.target.value), minutes: "pilot" })}
                        >
                          {[1, 2, 3].map((n) => (
                            <option key={n} value={n}>
                              {times(n)}
                            </option>
                          ))}
                          {week7.length > 0 && <option value={0}>once more this week</option>}
                        </select>
                      </label>
                      {!finish && (
                        <>
                          {" "}
                          until{" "}
                          <label>
                            <span className="hidden">Last day of the short weeks</span>
                            <span className="date">
                              {day(until)}
                              <input
                                type="date"
                                value={settings.until}
                                min={iso(now)}
                                onChange={(e) => e.target.value && change({ until: e.target.value })}
                                onClick={(e) => e.currentTarget.showPicker?.()}
                              />
                            </span>
                          </label>
                        </>
                      )}
                      .
                    </p>
                    {(!full || !log.mine || finish) && week.length > 0 && (
                      <Save
                        key={JSON.stringify(settings)}
                        sessions={week}
                        settings={settings}
                        unit={log.unit}
                        connected={log.mine}
                        again={!!watched && !finish}
                        slipped={finish ? new Set() : slipped}
                        finish={finish}
                        now={now}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
      {ready && !log.waiting && (
        <main>
          {!log.mine && (
            <p className="example">
              This is an example log.{" "}
              <button
                className="link"
                onClick={() => {
                  // The story starts from the small week, wherever the knob was left.
                  change({ minutes: "pilot", sessions: 1, choices: {} });
                  showExample(!log.short);
                }}
              >
                {log.short
                  ? "Back to the day before the short weeks"
                  : "See it after three short weeks, when a lift has slipped"}
              </button>
            </p>
          )}
          {(!full || finish) && week.length > 0 && (
            <section aria-labelledby="week-title">
              <h2 id="week-title">
                {finish
                  ? "What is left of the week"
                  : sessions === 1
                    ? "The workout"
                    : `The ${number(sessions)} workouts`}
              </h2>
              <p className="lead">
                {explain(atPilot, raised, week, log.mine, finish)}
                {finish
                  ? ""
                  : until > now
                    ? ` ${capital(many(Math.max(1, Math.round(((until - now) / (7 * DAY)) * sessions)), "workout"))} to go until ${day(until)}. Then turn the knob back up: your usual training is still in Hevy, as you left it.`
                    : " The short weeks are over: turn the knob back up. Your usual training is in Hevy, as you left it."}
              </p>
              <details className="count">
                <summary>How the {many(Math.round(spent), "minute")} are counted</summary>
                <p>{counted(week, pace(workouts, custom).from, perSet, log.mine)}</p>
              </details>
              <Week
                sessions={week}
                resting={resting}
                watched={new Map((watched?.lifts ?? []).map((l) => [l.lift.id, l]))}
                unit={log.unit}
                choices={choices}
                onChoose={choose}
              />
            </section>
          )}
          <Proof older={log.progress} light={light} mine={log.mine} unit={log.unit} />
        </main>
      )}
      <footer>
        <a href="/method.html">Method</a>
        <a href="/privacy.html">Privacy</a>
        <a href="https://github.com/Marc-Dvci/pilot-light">Source code</a>
        <span>An independent companion for Hevy.</span>
      </footer>
    </>
  );
}

const reading = (share: number): string => `Reading your workouts, ${Math.round(share * 100)}%`;
const setsOf = (week: Session[]): number => week.reduce((n, s) => n + s.lifts.reduce((k, l) => k + l.sets, 0), 0);

/** Every five minutes, with a click where the pilot light is, and the usual week at the end. */
function stopsFor(shortest: number, longest: number, pilot: number): Stop[] {
  const exact = Math.round(pilot);
  const stops: Stop[] = [];
  for (let m = Math.min(shortest, exact); m <= longest; m += EVERY)
    if (Math.abs(m - exact) > 2) stops.push({ at: m, pilot: false, text: many(m, "minute") });
  stops.push({ at: exact, pilot: true, text: `${many(exact, "minute")}, the pilot light` });
  stops.sort((a, b) => Number(a.at) - Number(b.at));
  return [...stops, { at: "usual", pilot: false, text: "Your usual week" }];
}
const nearest = (stops: Stop[], minutes: number): Stop =>
  stops.reduce((a, b) => {
    const far = (s: Stop) => (s.at === "usual" ? (minutes === Infinity ? 0 : Infinity) : Math.abs(s.at - minutes));
    return far(b) < far(a) ? b : a;
  });

/** False for a second on the first sight of a log, so that the whole week is seen burning. */
function useOpened(ready: boolean): boolean {
  const [opened, setOpened] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (!ready || opened) return;
    const t = setTimeout(() => setOpened(true), 1100);
    return () => clearTimeout(t);
  }, [ready, opened]);
  return opened;
}

/** The sentence on top once the short weeks have begun. */
function progress({ since, lifts }: Watch, now: number): string {
  const week = `Week ${Math.floor((now - since) / (7 * DAY)) + 1}`;
  const named = (state: string) => lifts.filter((l) => l.state === state).map((l) => plain(l.lift.title));
  const [slipped, low] = [named("slipped"), named("low")];
  if (slipped.length > 0)
    return `${week}: ${list(slipped)} slipped, so ${slipped.length === 1 ? "it gets" : "they get"} one more set.`;
  if (low.length > 0)
    return `${week}: ${list(low)} had a low day. ${low.length === lifts.length ? "One doesn't count." : "The rest is holding."}`;
  return lifts.length === 1
    ? `${week}: your lift is holding.`
    : `${week}: all ${number(lifts.length)} lifts are holding.`;
}

/** Why, in the lifter's own numbers, and what comes next. */
function since({ lifts, workouts }: Watch, next: string, usual: string, unit: Unit): string {
  const slipped = lifts.find((l) => l.state === "slipped");
  const last = slipped?.results.slice(-IN_A_ROW).map((r) => dose(r.set, unit));
  const why =
    slipped && last
      ? `The usual set is ${dose(slipped.lift.best, unit)}, and the last ${number(IN_A_ROW)} were ${list(last)}.`
      : `${capital(number(workouts.length))} short ${workouts.length === 1 ? "workout" : "workouts"} done.`;
  return `${why} This week takes ${next}${slipped ? " with the extra set" : ""}, instead of ${usual}.`;
}

/** Which sets these are. */
function explain(atPilot: boolean, raised: boolean, week: Session[], mine: boolean, finish: boolean): string {
  return finish
    ? "The lifts that reach what the last seven days left out, the most useful sets first."
    : atPilot && raised
      ? `The lifts that reach every muscle ${mine ? "you train" : "of the usual week"}, then a set of the others done most.`
      : atPilot
        ? `A short list of lifts that reaches every muscle ${mine ? "you train" : "of the usual week"}, with none to spare, and the ones done most often.${alongside(week, mine)}`
        : "The most useful sets first, as many as fit.";
}

/** How the sets become minutes, as a sum. */
function counted(week: Session[], from: number, perSet: number, mine: boolean): string {
  const hard = setsOf(week);
  const lighter = week.reduce((n, s) => n + s.lifts.reduce((k, l) => k + l.warmUps, 0), 0);
  const start = START * week.length;
  const sum = [
    many(hard, "hard set"),
    ...(lighter > 0 ? [many(lighter, "lighter set")] : []),
    `the time of ${number(START)} more to get started${week.length > 1 ? " in each workout" : ""}`,
  ];
  const each = `${Number(perSet.toFixed(1))} minutes`;
  const whose =
    from > 0 ? `${each} is ${mine ? "your" : "this lifter's"} own pace` : `${each} is the usual pace in published logs`;
  return `${capital(list(sum))} make ${hard + lighter + start} times ${each}. ${capital(whose)}, rest included. Half of the time, a workout ends within ${LENGTH.short.minutes} minutes of such an estimate.`;
}

/** The muscles that only work along in another one's lift. */
function alongside(week: Session[], mine: boolean): string {
  const lifts = week.flatMap((s) => s.lifts.map((l) => l.lift.exercise));
  const own = new Set(lifts.map((e) => e.main));
  const along = [...new Set(lifts.flatMap((e) => e.helps))].filter((m) => !own.has(m) && ARMS.includes(m));
  return along.length > 0
    ? ` ${mine ? "Your" : "The"} ${list(along.map(muscle))} get half a set in each bigger lift.`
    : "";
}
const ARMS = ["shoulders", "triceps", "biceps"];

function Failed({ retry }: { retry: () => void }) {
  return (
    <p role="alert">
      Hevy stopped answering before the end of your history.{" "}
      <button className="link" onClick={retry}>
        Try again
      </button>
    </p>
  );
}

function Account({ log, onLeave }: { log: Log; onLeave: () => void }) {
  return (
    <div className="account">
      <span className={log.mine ? undefined : "is-example"}>{log.mine ? log.username : "Example"}</span>
      {log.mine ? (
        <button className="soft" onClick={onLeave}>
          Disconnect
        </button>
      ) : (
        log.signIn && (
          <a className="soft" href="/auth/login">
            Connect Hevy
          </a>
        )
      )}
    </div>
  );
}
