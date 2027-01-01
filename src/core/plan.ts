import { needsWarmUp, type Muscle } from "./exercises";
import type { WorkSet } from "./log";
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

const gives = ({ exercise: { main, helps } }: UsualLift): [Muscle, number][] => [
  ...(main ? [[main, 1] as [Muscle, number]] : []),
  ...helps.map((m): [Muscle, number] => [m, HELP]),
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

/** What a list of lifts reaches, one set each. */
function reach(lifts: UsualLift[]): Map<Muscle, number> {
  const got = new Map<Muscle, number>();
  for (const l of lifts) for (const [m, n] of gives(l)) got.set(m, (got.get(m) ?? 0) + n);
  return got;
}
const reachesAll = (lifts: UsualLift[], wanted: Map<Muscle, number>): boolean => {
  const got = reach(lifts);
  return [...wanted.keys()].every((m) => (got.get(m) ?? 0) >= enough(m));
};

/** The fewest lifts that reach every muscle of the usual week, and among those the ones done most. */
function smallest(pool: UsualLift[], asked: UsualLift[], wanted: Map<Muscle, number>): UsualLift[] {
  const chosen = [...asked];
  for (;;) {
    const got = reach(chosen);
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
        )
      ) {
        chosen.splice(chosen.indexOf(l), 1);
        changed = true;
      }
    for (const l of free()) {
      const i = chosen.indexOf(l);
      const better = pool.find(
        (c) => favour(c) > favour(l) && !chosen.includes(c) && reachesAll(chosen.with(i, c), wanted),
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
export function order(usual: Usual, { choices = {}, extra = {} }: Wishes = {}): Step[] {
  const pool = usual.lifts.filter((l) => choices[l.id] !== "out");
  const asked = pool.filter((l) => choices[l.id] === "keep");
  const wanted = trained(pool);
  const steps: Step[] = [];
  const count = new Map<string, number>();
  const got = new Map<Muscle, number>();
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
  const rest = smallest(pool, asked, wanted).filter((l) => !asked.includes(l));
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
  const lifts = [...new Set(steps.map((s) => s.lift))];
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
  // The big lifts come first in the gym, while the lifter is fresh.
  for (const w of week)
    w.lifts.sort((a, b) => Number(needsWarmUp(b.lift.exercise)) - Number(needsWarmUp(a.lift.exercise)));
  return week;
}

/** The muscles of the usual week that a plan leaves out. */
export function goneOut(usual: Usual, sessions: Session[], choices: Record<string, Choice> = {}): Muscle[] {
  const got = reach(sessions.flatMap((s) => s.lifts.map((l) => l.lift)));
  return [...trained(usual.lifts.filter((l) => choices[l.id] !== "out"))]
    .filter(([m]) => (got.get(m) ?? 0) < enough(m))
    .sort((a, b) => b[1] - a[1])
    .map(([m]) => m);
}

/** Two lighter sets before the first big lift, one before the next ones, none for a muscle that has just worked. */
function warmUpsFor(lift: UsualLift, { lifts }: Session): number {
  const { exercise } = lift;
  if (!needsWarmUp(exercise) || (lift.best.kg ?? 0) < 20) return 0;
  const warm = lifts.some(
    (l) => l.lift.exercise.main === exercise.main || l.lift.exercise.helps.includes(exercise.main ?? ""),
  );
  if (warm) return 0;
  return lifts.some((l) => l.warmUps > 0) ? 1 : 2;
}

/** The length of the smallest week that reaches every muscle the lifter trains: minutes for each of its workouts. */
export function pilotMinutes(steps: Step[], sessions: number, perSet: number): number {
  const week = fill(
    steps.filter((s) => DONE.has(s.why)),
    sessions,
    perSet,
    Infinity,
  );
  return Math.max(...week.map((w) => w.minutes));
}

/** The lighter sets and the hard ones, as they go into a routine. */
export function setsFor({ lift, warmUps, sets }: PlannedLift, step: number): WorkSet[] {
  const { kg, reps, meters, seconds } = lift.best;
  const best = { kg, reps, ...(meters ? { meters } : {}), ...(seconds ? { seconds } : {}) };
  const share = warmUps === 2 ? [0.5, 0.75] : [0.65];
  const round = (kg: number) => Math.max(step, Math.round(kg / step) * step);
  const lighter = share
    .slice(0, warmUps)
    .map((s): WorkSet => ({ type: "warmup", kg: round((best.kg ?? 0) * s), reps: 5 }));
  return [...lighter, ...Array.from({ length: sets }, (): WorkSet => ({ ...best, type: "normal" }))];
}
