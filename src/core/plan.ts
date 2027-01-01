import { WARM } from "./evidence";
import { exercise, isJump, isOlympic, needsWarmUp, type Exercise, type Muscle, type Template } from "./exercises";
import { DAY, working, type Workout, type WorkSet } from "./log";
import { length, type Usual, type UsualLift } from "./week";

/**
 * Why a set is in the list.
 * asked: the lifter wants to keep this lift. muscle: it reaches a muscle that nothing before it reaches. slip: the lift fell, so it gets a set more.
 * lift: one set for another usual lift. more: a further set.
 */
export type Why = "asked" | "muscle" | "slip" | "lift" | "more";
export interface Step {
  lift: UsualLift;
  /** Which set of the lift in the week, from 1. */
  nth: number;
  why: Why;
  /** The muscles that this set reaches first. */
  reaches: Muscle[];
}
export type Choice = "keep" | "out";
export interface Wishes {
  choices?: Record<string, Choice>;
  /** Sets added to lifts that slipped. */
  extra?: Record<string, number>;
  /** Sets that this week already holds, to plan only what is left of it. */
  done?: Done[];
}
/** An exercise of the last seven days, and its hard sets. */
export interface Done {
  exercise: Exercise;
  sets: number;
}
/** What the last seven days hold: a muscle needs a set in each of them, whatever the day the week begins. */
export function lately(all: Workout[], now: number, custom: Record<string, Template> = {}): Done[] {
  const sets = new Map<string, Done>();
  for (const w of all)
    if (w.start > now - 7 * DAY && w.start <= now)
      for (const l of w.lifts) {
        const about = exercise(l.id, l.title, custom);
        const n = working(l.sets).length;
        if (!about.cardio && n > 0) sets.set(l.id, { exercise: about, sets: (sets.get(l.id)?.sets ?? 0) + n });
      }
  return [...sets.values()];
}

/** These work hard in the bigger lifts, and helping there counts as half a set, as in the studies of weekly sets. That is enough to keep the pilot lit. The other muscles need a lift of their own. */
const HELPED = new Set<Muscle>([
  "shoulders",
  "triceps",
  "biceps",
  "forearms",
  "traps",
  "glutes",
  "hamstrings",
  "lower_back",
]);
const HELP = 0.5;
/** A muscle with less than one set a week isn't part of the usual week. */
const TRAINED = 1;

const gives = ({ exercise: { main, helps } }: Pick<UsualLift, "exercise">): [Muscle, number][] => [
  ...(main ? [[main, 1] as [Muscle, number]] : []),
  // Two leg curls are no calf raise: for the others, helping counts for nothing.
  ...helps.filter((m) => HELPED.has(m)).map((m): [Muscle, number] => [m, HELP]),
];
/** How much a lift counts when two would do: the sets it usually gets, twice over for a big one that works two more muscles. */
const favour = ({ weekly, exercise }: UsualLift): number => weekly * (exercise.helps.length >= 2 ? 2 : 1);
const enough = (m: Muscle): number => (HELPED.has(m) ? HELP : 1);

/** The muscles that the usual week trains, with the sets of the lifts made for them. */
export function trained(pool: UsualLift[]): Map<Muscle, number> {
  const sets = new Map<Muscle, number>();
  for (const { exercise, weekly } of pool)
    if (exercise.main) sets.set(exercise.main, (sets.get(exercise.main) ?? 0) + weekly);
  for (const [m, n] of sets) if (n < TRAINED - 0.01) sets.delete(m);
  return sets;
}

/** What a list of lifts reaches, one set each, after the sets that are done. */
function reach(lifts: UsualLift[], done: Done[] = []): Map<Muscle, number> {
  const got = new Map<Muscle, number>();
  for (const d of done) for (const [m, n] of gives(d)) got.set(m, (got.get(m) ?? 0) + n * d.sets);
  for (const l of lifts) for (const [m, n] of gives(l)) got.set(m, (got.get(m) ?? 0) + n);
  return got;
}
const reachesAll = (lifts: UsualLift[], wanted: Map<Muscle, number>, done: Done[]): boolean => {
  const got = reach(lifts, done);
  return [...wanted.keys()].every((m) => (got.get(m) ?? 0) >= enough(m));
};

/** The fewest lifts that reach every muscle of the usual week, and among those the ones done most. A jump is taken only when nothing else is made for its muscle. */
function smallest(all: UsualLift[], asked: UsualLift[], wanted: Map<Muscle, number>, done: Done[]): UsualLift[] {
  const made = new Set(all.filter((l) => !isJump(l.exercise)).map((l) => l.exercise.main));
  const pool = all.filter((l) => !isJump(l.exercise) || !made.has(l.exercise.main));
  const chosen = [...asked];
  for (;;) {
    const got = reach(chosen, done);
    const score = (l: UsualLift): number =>
      gives(l).reduce((sum, [m, n]) => {
        const missing = wanted.has(m) ? Math.max(0, enough(m) - (got.get(m) ?? 0)) : 0;
        return sum + ((wanted.get(m) ?? 0) * Math.min(missing, n)) / enough(m);
      }, 0);
    const [best] = pool
      .filter((l) => !chosen.includes(l))
      .map((l) => ({ l, score: score(l) }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score + favour(b.l) - (a.score + favour(a.l)));
    if (!best) break;
    chosen.push(best.l);
  }
  // The first picks were made without knowing the later ones: drop what has become useless and trade for lifts that are done more, until nothing changes.
  const free = () => chosen.filter((l) => !asked.includes(l)).sort((a, b) => favour(a) - favour(b));
  for (let changed = true; changed;) {
    changed = false;
    for (const l of free())
      if (
        reachesAll(
          chosen.filter((c) => c !== l),
          wanted,
          done,
        )
      ) {
        chosen.splice(chosen.indexOf(l), 1);
        changed = true;
      }
    for (const l of free()) {
      const i = chosen.indexOf(l);
      const better = pool.find(
        (c) => favour(c) > favour(l) && !chosen.includes(c) && reachesAll(chosen.with(i, c), wanted, done),
      );
      if (better) {
        chosen[i] = better;
        changed = true;
      }
    }
  }
  return chosen;
}

/** Every set of the usual week, the most useful first. However many minutes there are, the plan is the start of this list. */
export function order(usual: Usual, { choices = {}, extra = {}, done = [] }: Wishes = {}): Step[] {
  const pool = usual.lifts.filter((l) => choices[l.id] !== "out");
  const count = new Map(done.map((d) => [d.exercise.id, d.sets]));
  const asked = pool.filter((l) => choices[l.id] === "keep" && !count.has(l.id));
  const wanted = trained(pool);
  const steps: Step[] = [];
  const got = reach([], done);
  const add = (lift: UsualLift, why: Why) => {
    const reaches: Muscle[] = [];
    for (const [m, n] of gives(lift)) {
      const had = got.get(m) ?? 0;
      got.set(m, had + n);
      if (wanted.has(m) && had < enough(m) && had + n >= enough(m)) reaches.push(m);
    }
    const nth = (count.get(lift.id) ?? 0) + 1;
    count.set(lift.id, nth);
    steps.push({ lift, nth, why, reaches });
  };

  for (const l of asked) add(l, "asked");
  // The lift that reaches the most training first, so that a very short week still has the biggest ones.
  const rest = smallest(pool, asked, wanted, done).filter((l) => !asked.includes(l));
  const worth = (l: UsualLift): number =>
    gives(l).reduce((n, [m, g]) => n + ((got.get(m) ?? 0) < enough(m) ? (wanted.get(m) ?? 0) * g : 0), 0) +
    l.weekly / 2;
  while (rest.length > 0) {
    const next = rest.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    rest.splice(rest.indexOf(next), 1);
    add(next, "muscle");
  }
  for (const s of [...steps]) for (let n = 0; n < (extra[s.lift.id] ?? 0); n++) add(s.lift, "slip");
  for (const l of pool) if (!count.has(l.id)) add(l, "lift");
  const lifts = [...new Set([...steps.map((s) => s.lift), ...pool])];
  const most = Math.max(0, ...pool.map((l) => Math.round(l.weekly)));
  for (let nth = 2; nth <= most; nth++)
    for (const l of lifts) if ((count.get(l.id) ?? 0) < nth && nth <= Math.round(l.weekly)) add(l, "more");
  return steps;
}

export interface PlannedLift {
  lift: UsualLift;
  /** Lighter sets before the hard ones. */
  warmUps: number;
  sets: number;
  why: Why;
  reaches: Muscle[];
}
export interface Session {
  lifts: PlannedLift[];
  /** Warm-ups included. */
  sets: number;
  minutes: number;
}

const DONE = new Set<Why>(["asked", "muscle", "slip"]);

/** The sets that fit, in order, over the workouts of a week. Each new lift goes to the workout that is the shortest so far. */
export function fill(steps: Step[], sessions: number, perSet: number, minutes: number): Session[] {
  const week: Session[] = Array.from({ length: sessions }, () => ({ lifts: [], sets: 0, minutes: 0 }));
  const shortest = () => week.reduce((a, b) => (b.sets < a.sets ? b : a));
  for (const s of steps) {
    const home = week.find((w) => w.lifts.some((l) => l.lift.id === s.lift.id)) ?? shortest();
    const there = home.lifts.find((l) => l.lift.id === s.lift.id);
    const warmUps = there ? 0 : warmUpsFor(s.lift, home);
    const sets = home.sets + warmUps + 1;
    if (length(sets, perSet) > minutes + 0.5) break;
    if (there) there.sets++;
    else home.lifts.push({ lift: s.lift, warmUps, sets: 1, why: s.why, reaches: s.reaches });
    home.sets = sets;
    home.minutes = length(sets, perSet);
  }
  for (const w of week) w.lifts.sort((a, b) => turn(a.lift) - turn(b.lift));
  return week;
}

/** The big lifts come first in the gym, while the lifter is fresh: the fast ones before all others, the squat before the deadlift, and the row after both, because it leans on a tired back. */
const FIRST: Muscle[] = ["quadriceps", "chest", "hamstrings", "glutes", "back", "shoulders"];
function turn({ exercise }: UsualLift): number {
  if (isOlympic(exercise)) return -1;
  const at = FIRST.indexOf(exercise.main ?? "");
  return (needsWarmUp(exercise) ? 0 : 100) + (at < 0 ? FIRST.length : at);
}

/** The muscles of the usual week that a plan leaves out. */
export function goneOut(
  usual: Usual,
  sessions: Session[],
  choices: Record<string, Choice> = {},
  done: Done[] = [],
): Muscle[] {
  const got = reach(
    sessions.flatMap((s) => s.lifts.map((l) => l.lift)),
    done,
  );
  return [...trained(usual.lifts.filter((l) => choices[l.id] !== "out"))]
    .filter(([m]) => (got.get(m) ?? 0) < enough(m))
    .sort((a, b) => b[1] - a[1])
    .map(([m]) => m);
}

/** From here on, a muscle that has just worked still needs a lighter set of this lift. */
const LOADED = 60;

/** Lighter sets before a big lift: more for a heavier one, two at least to begin with, and none for a light lift of a muscle that has just worked. */
function warmUpsFor({ exercise, best }: UsualLift, { lifts }: Session): number {
  const kg = (best.kg ?? 0) * (exercise.equipment === "dumbbell" ? 2 : 1);
  if (!needsWarmUp(exercise) || (best.kg ?? 0) < 20) return 0;
  // No lift before it warms up the speed of a clean.
  if (isOlympic(exercise)) return kg >= LOADED ? 3 : 2;
  const warm = lifts.some(
    (l) => l.lift.exercise.main === exercise.main || l.lift.exercise.helps.includes(exercise.main ?? ""),
  );
  if (warm && kg < LOADED) return 0;
  const own = kg >= WARM.very ? 3 : kg >= WARM.heavy ? 2 : 1;
  return lifts.some((l) => l.warmUps > 0) ? own : Math.max(2, own);
}

/** The smallest share of the usual sets that a study of keeping strength and muscle has tried (Bickel and others, 2011). */
export const STUDIED = 1 / 9;
/**
 * The sets that the smallest week starts from. One each for a few lifts can be very little next to a big week, so when they are less than half of what a
 * study has tried, it starts there instead.
 */
export function least(steps: Step[], usualSets: number): number {
  const few = steps.filter((s) => DONE.has(s.why)).length;
  return few < (usualSets * STUDIED) / 2 ? Math.min(steps.length, Math.ceil(usualSets * STUDIED)) : few;
}

/** The length of the smallest week: every muscle the lifter trains, and no fewer sets than `sets`. Minutes for each of its workouts. */
export function pilotMinutes(steps: Step[], sessions: number, perSet: number, sets = 0): number {
  const few = steps.filter((s) => DONE.has(s.why)).length;
  const week = fill(steps.slice(0, Math.max(few, sets)), sessions, perSet, Infinity);
  return Math.max(...week.map((w) => w.minutes));
}

/** The lighter sets and the hard ones, as they go into a routine. */
export function setsFor({ lift, warmUps, sets }: PlannedLift, step: number): WorkSet[] {
  const { kg, reps, meters, seconds } = lift.best;
  const best = { kg, reps, ...(meters ? { meters } : {}), ...(seconds ? { seconds } : {}) };
  const share = warmUps === 3 ? [0.4, 0.6, 0.8] : warmUps === 2 ? [0.5, 0.75] : [0.65];
  const round = (kg: number) => Math.max(step, Math.round(kg / step) * step);
  const lighter = share.slice(0, warmUps).map((s): WorkSet => ({
    type: "warmup",
    kg: round((best.kg ?? 0) * s),
    reps: s > 0.75 || isOlympic(lift.exercise) ? 3 : 5,
  }));
  return [...lighter, ...Array.from({ length: sets }, (): WorkSet => ({ ...best, type: "normal" }))];
}
