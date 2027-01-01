import { exercise, type Exercise, type Template } from "./exercises";
import { DAY, isOurs, working, type Workout } from "./log";
import { bests, strength, type Best } from "./week";
import { LOW } from "./watch";

/** Four weeks or more in which a lift got at most half of its usual sets. */
export interface LightWeeks {
  exercise: Exercise;
  from: number;
  to: number;
  /** Working sets a week, before and during. */
  before: number;
  during: number;
  was: Best;
  /** The best set of the last two weeks or of the two weeks after. */
  then: Best;
  held: boolean;
}

const WEEK = 7 * DAY;
const SPAN = 4 * WEEK;
const LONGEST = 12 * WEEK;

/** The light weeks that the log already holds, the latest first: what happened the last time there was less time. */
export function lightWeeks(all: Workout[], custom: Record<string, Template> = {}): LightWeeks[] {
  const usual = all.filter((w) => !isOurs(w.title)).sort((a, b) => a.start - b.start);
  const lifts = new Map<string, Exercise>();
  for (const w of usual)
    for (const l of w.lifts) if (!lifts.has(l.id)) lifts.set(l.id, exercise(l.id, l.title, custom));
  const end = usual.at(-1)?.start ?? 0;
  const found: LightWeeks[] = [];
  for (const e of lifts.values()) {
    if (e.cardio) continue;
    const tops = bests(usual, e).reverse();
    const sets = usual.flatMap((w) => {
      const n = working(w.lifts.filter((l) => l.id === e.id).flatMap((l) => l.sets)).length;
      return n > 0 ? [{ start: w.start, n }] : [];
    });
    const [first] = sets;
    if (!first) continue;
    const count = (from: number, to: number) => sets.filter((s) => s.start >= from && s.start < to);
    const total = (from: number, to: number) => count(from, to).reduce((n, s) => n + s.n, 0);
    const best = (from: number, to: number) =>
      tops
        .filter((t) => t.start >= from && t.start < to)
        .reduce<Best | undefined>((a, t) => (!a || strength(t, e) > strength(a, e) ? t : a), undefined);
    for (let t = first.start + 8 * WEEK; t + SPAN <= end;) {
      const eight = count(t - 8 * WEEK, t);
      const steady = eight.length >= 8 && new Set(eight.map((s) => Math.floor((t - s.start - 1) / WEEK))).size >= 7;
      const before = total(t - 8 * WEEK, t) / 8;
      // Still trained now and then: a lift left for another one tells nothing about less time.
      const light = (from: number) =>
        total(from, from + WEEK) <= before / 2 && count(from - WEEK, from + WEEK).length > 0;
      if (
        steady &&
        count(t - SPAN, t).length >= 3 &&
        count(t, t + SPAN).length >= 2 &&
        total(t, t + SPAN) / 4 <= before / 2
      ) {
        let to = t + SPAN;
        while (to + WEEK <= end && to - t < LONGEST && light(to)) to += WEEK;
        const was = best(t - SPAN, t);
        const then = best(to - 2 * WEEK, to + 2 * WEEK);
        if (was && then)
          found.push({
            exercise: e,
            from: t,
            to,
            before,
            during: total(t, to) / ((to - t) / WEEK),
            was,
            then,
            held: strength(then, e) >= LOW * strength(was, e),
          });
        t = to;
      } else t += WEEK;
    }
  }
  return found.sort((a, b) => b.to - a.to || b.before - a.before);
}
