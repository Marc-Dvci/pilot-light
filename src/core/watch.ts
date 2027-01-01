import { isOurs, type Workout } from "./log";
import { bests, started, strength, type Best, type Usual, type UsualLift } from "./week";

/** Below this share of the usual best set, a workout counts as low: about two reps fewer at the same weight. */
export const LOW = 0.95;
/** Low workouts in a row before a lift counts as slipped. One bad day says nothing. */
export const IN_A_ROW = 2;

export interface Watched {
  lift: UsualLift;
  /** The best set of each short workout, the earliest first. */
  results: { set: Best; low: boolean }[];
  /** How many times it slipped. Each time adds a set. */
  slips: number;
  /** slipped: at the latest workout. low: once so far. back: after a slip. */
  state: "held" | "low" | "slipped" | "back";
}
export interface Watch {
  since: number;
  /** Short workouts done so far, the earliest first. */
  workouts: Workout[];
  lifts: Watched[];
}

/** How each lift has done since the short weeks began. Everything comes from the log, so nothing has to be remembered. */
export function watch(usual: Usual, all: Workout[], now: number): Watch | undefined {
  const since = started(all, now);
  const workouts = all
    .filter((w) => isOurs(w.title) && w.start >= since && w.start <= now && w.lifts.length > 0)
    .sort((a, b) => a.start - b.start);
  if (workouts.length === 0) return undefined;
  const lifts = usual.lifts.flatMap((lift): Watched[] => {
    const asked = strength(lift.best, lift.exercise) * LOW;
    const results = bests(workouts, lift.exercise)
      .reverse()
      .map((set) => ({ set, low: strength(set, lift.exercise) < asked }));
    const last = results.at(-1);
    if (!last) return [];
    let run = 0;
    let slips = 0;
    let rang = false;
    for (const r of results) {
      run = r.low ? run + 1 : 0;
      rang = run === IN_A_ROW;
      if (rang) {
        slips++;
        run = 0;
      }
    }
    return [{ lift, results, slips, state: rang ? "slipped" : last.low ? "low" : slips > 0 ? "back" : "held" }];
  });
  return { since, workouts, lifts };
}

/** The sets to add, by lift: one for each slip, up to what the lifter usually does. */
export const extraSets = (watched: Watch | undefined): Record<string, number> =>
  Object.fromEntries(
    (watched?.lifts ?? [])
      .filter((w) => w.slips > 0)
      .map((w) => [w.lift.id, Math.min(w.slips, Math.max(1, Math.round(w.lift.weekly) - 1))]),
  );
