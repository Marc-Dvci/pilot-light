import { exercise, type Exercise, type Template } from "./exercises";
import { DAY, isOurs, median, working, type Workout, type WorkSet } from "./log";

/** A set that the lifter did, with the day. */
export interface Best extends WorkSet {
  start: number;
}
export interface UsualLift {
  id: string;
  title: string;
  exercise: Exercise;
  /** Working sets in an average week. */
  weekly: number;
  /** The middle one of the best sets of each workout: what they can do on an ordinary day. */
  best: Best;
  /** After months without this lift, `best` starts lighter than this set, the last one they did. */
  eased?: Best;
}
export interface Usual {
  /** Workouts of the last four weeks of usual training, the latest first. */
  workouts: Workout[];
  weeks: number;
  perWeek: number;
  /** Minutes and working sets in an average week, without the cardio. */
  minutes: number;
  sets: number;
  lifts: UsualLift[];
  /** When those weeks ended, if that is long ago. */
  ended?: number;
}

/** For exercises without a weight, a body of 75 kg stands in. Only changes count, and it cancels out of them. */
const BODY = 75;

/** How much strength a set shows, to compare sets of the same exercise. With a weight and reps it is Epley's estimate of a one-rep max. */
export function strength(s: WorkSet, e: Exercise): number {
  const kg = s.kg ?? 0;
  const load =
    e.type === "bodyweight_assisted"
      ? Math.max(5, BODY - kg)
      : e.type === "bodyweight_weighted" || e.type === "reps_only"
        ? BODY + kg
        : kg || BODY;
  if (s.reps) return load * (1 + Math.min(s.reps, 30) / 30);
  if (s.seconds) return load * (1 + s.seconds / 200);
  if (s.meters) return load * (1 + s.meters / 200);
  return 0;
}

/** The best working set of each workout with an exercise, the latest first. */
export function bests(workouts: Workout[], e: Exercise): Best[] {
  return workouts
    .flatMap((w) => {
      const all = working(w.lifts.filter((l) => l.id === e.id).flatMap((l) => l.sets));
      // A single or a double is a test of strength, and no set to repeat in a busy week.
      const long = all.filter((s) => !s.reps || s.reps > 2);
      const sets = long.length > 0 ? long : all;
      const top = sets.reduce<WorkSet | undefined>(
        (a, s) => (!a || strength(s, e) > strength(a, e) ? s : a),
        undefined,
      );
      return top && strength(top, e) > 0 ? [{ ...top, start: w.start }] : [];
    })
    .sort((a, b) => b.start - a.start);
}

/** The set in the middle by strength. Of two in the middle, the lighter day is the safer one to ask for again. */
export function middle(list: Best[], e: Exercise): Best | undefined {
  const sorted = [...list].sort((a, b) => strength(a, e) - strength(b, e) || a.start - b.start);
  return sorted[(sorted.length - 1) >> 1];
}

const WINDOW = 28 * DAY;
/** A workout left running, or added later without its times, says nothing about pace. */
const timed = (w: Workout): boolean => w.minutes >= 10 && w.minutes <= 240;

/** Sets that take time in the gym, and the minutes left for them once the logged cardio is taken out. */
function effort(w: Workout, custom: Record<string, Template>): { sets: number; minutes: number } {
  let sets = 0;
  let cardio = 0;
  for (const l of w.lifts)
    if (exercise(l.id, l.title, custom).cardio) cardio += l.sets.reduce((n, s) => n + (s.seconds ?? 0), 0) / 60;
    else sets += l.sets.length;
  return { sets, minutes: w.minutes - cardio };
}

/** Getting started and changing places costs about as much as three sets. */
export const START = 3;
/** Minutes per set of the people in the published logs, for a log without times. */
export const TYPICAL_PACE = 2.9;

/** Minutes per set, rest included, from the last 20 timed workouts. */
export function pace(all: Workout[], custom: Record<string, Template> = {}): { minutes: number; from: number } {
  const rates = [...all]
    .sort((a, b) => b.start - a.start)
    .filter(timed)
    .map((w) => effort(w, custom))
    .filter((e) => e.sets >= 3 && e.minutes >= 5)
    .slice(0, 20)
    .map((e) => e.minutes / (e.sets + START));
  return rates.length >= 3 ? { minutes: median(rates), from: rates.length } : { minutes: TYPICAL_PACE, from: 0 };
}
export const length = (sets: number, perSet: number): number => (sets > 0 ? perSet * (sets + START) : 0);

/** Workouts to look back on for the lifter's ordinary rhythm. */
const RHYTHM = 40;
/** The end of the last four weeks of ordinary training: at least two thirds as many workouts as in the busiest four weeks. So a month of holidays, or one workout after a long break, isn't taken for the usual week. */
function lastOrdinary(latestFirst: Workout[]): number {
  const ends = latestFirst.slice(0, RHYTHM).map((w) => w.start);
  const near = latestFirst.slice(0, 2 * RHYTHM);
  const count = ends.map((end) => near.filter((w) => w.start <= end && w.start > end - WINDOW).length);
  return ends[count.findIndex((n) => n >= (Math.max(...count) * 2) / 3)] ?? -Infinity;
}

/** From here on, a lift starts again lighter: reviews find strength kept for about three weeks without training, and a seventh of it gone after seven. */
const AWAY = 42 * DAY;
const EASED = 0.8;

/** What to ask after a long time away: the last set if they have lifted since, or else a lighter version of the usual one. */
function returning(usual: Best, since: Best | undefined, step: number): Pick<UsualLift, "best" | "eased"> {
  if (since) return { best: since };
  const kg = usual.kg && Math.max(step, Math.floor((usual.kg * EASED) / step + 1e-9) * step);
  return kg ? { best: { ...usual, kg }, eased: usual } : { best: usual };
}

/** The last four weeks of ordinary training, before the first short workout. `step` is the smallest jump on the rack, in kilograms. */
export function usualWeek(all: Workout[], now: number, custom: Record<string, Template> = {}, step = 2.5): Usual {
  const since = started(all, now);
  const before = all
    .filter(
      (w) =>
        w.start <= now &&
        w.start < since &&
        !isOurs(w.title) &&
        // A run on its own is another kind of training, and stays out of the week.
        w.lifts.some((l) => !exercise(l.id, l.title, custom).cardio),
    )
    .sort((a, b) => b.start - a.start);
  const end = lastOrdinary(before);
  const usual = before.filter((w) => w.start <= end);
  const [latest] = usual;
  if (!latest) return { workouts: [], weeks: 1, perWeek: 0, minutes: 0, sets: 0, lifts: [] };
  const workouts = usual.filter((w) => w.start > latest.start - WINDOW);
  const first = workouts.at(-1) ?? latest;
  const known = workouts.length < usual.length ? 4 : Math.ceil((latest.start - first.start + DAY) / (7 * DAY));
  const weeks = Math.min(4, Math.max(1, known));
  const perSet = pace(before, custom).minutes;
  const away = Math.min(now, since) - latest.start > AWAY;
  const later = before.filter((w) => w.start > end);
  const lifts = new Map<string, UsualLift>();
  let sets = 0;
  let minutes = 0;
  for (const w of workouts) {
    const e = effort(w, custom);
    minutes += timed(w) && e.minutes > 0 ? e.minutes : length(e.sets, perSet);
    for (const l of w.lifts) {
      const about = exercise(l.id, l.title, custom);
      const done = working(l.sets).length;
      if (about.cardio || done === 0) continue;
      sets += done;
      const seen = lifts.get(l.id);
      if (seen) seen.weekly += done / weeks;
      else {
        const best = middle(bests(workouts, about), about);
        const ask = best && (away ? returning(best, bests(later, about)[0], step) : { best });
        if (ask) lifts.set(l.id, { id: l.id, title: about.title, exercise: about, weekly: done / weeks, ...ask });
      }
    }
  }
  return {
    workouts,
    weeks,
    perWeek: workouts.length / weeks,
    minutes: minutes / weeks,
    sets: sets / weeks,
    lifts: [...lifts.values()].sort((a, b) => b.weekly - a.weekly || a.title.localeCompare(b.title)),
    ...(away ? { ended: latest.start } : {}),
  };
}

/** Usual workouts in a row that say the short weeks are over. */
const BACK = 3;
/** When the short weeks began: the first workout of the latest run of ours. Two months without one end a run, and so does going back to the usual workouts. */
export function started(all: Workout[], now: number): number {
  const ours = all.filter((w) => isOurs(w.title) && w.start <= now).sort((a, b) => b.start - a.start);
  const [latest] = ours;
  if (!latest || all.filter((w) => !isOurs(w.title) && w.start > latest.start && w.start <= now).length >= BACK)
    return Infinity;
  let first = Infinity;
  for (const w of ours) {
    if (first !== Infinity && first - w.start > 2 * WINDOW) break;
    first = w.start;
  }
  return first;
}
