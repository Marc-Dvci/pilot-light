import type { Muscle } from "./exercises";
import { trained, type Done, type Session, type Step } from "./plan";
import type { Usual } from "./week";

/** Around the burner, neighbours on the body stay neighbours. */
const AROUND: Muscle[] = [
  "abdominals",
  "chest",
  "shoulders",
  "triceps",
  "biceps",
  "forearms",
  "neck",
  "traps",
  "back",
  "lower_back",
  "glutes",
  "hamstrings",
  "abductors",
  "adductors",
  "quadriceps",
  "calves",
  "full_body",
];

export interface SetFlame {
  /** In radians, from the right, against the clock. */
  angle: number;
  lift: string;
  /** 1 for a set of its own, less for a muscle that only helps in a bigger lift, 0 when it is out. */
  lit: number;
}
/** The small flame of a muscle that works in another one's lift. */
export const HELPED = 0.4;
export interface Sector {
  muscle: Muscle;
  angle: number;
  /** Sets in the usual week, and how many of them the short one keeps. */
  sets: number;
  kept: number;
  helped: boolean;
  /** Part of the usual week, with a set or more in it. */
  counted: boolean;
}
export interface Ring {
  flames: SetFlame[];
  sectors: Sector[];
  /** Radians from one flame to the next. */
  gap: number;
}

/** One flame for every set of the usual week, by muscle. A set keeps its place whatever the minutes, and the first to stay is in the middle of its muscle. */
export function ring(usual: Usual, steps: Step[], sessions: Session[], full = false, done: Done[] = []): Ring {
  const kept = new Map(done.map((d) => [d.exercise.id, d.sets]));
  for (const s of sessions) for (const l of s.lifts) kept.set(l.lift.id, (kept.get(l.lift.id) ?? 0) + l.sets);
  const first = new Map<string, number>();
  steps.forEach((s, i) => {
    if (!first.has(s.lift.id)) first.set(s.lift.id, i);
  });
  const helped = new Set([
    ...done.flatMap((d) => d.exercise.helps),
    ...sessions.flatMap((s) => s.lifts.flatMap((l) => l.lift.exercise.helps)),
  ]);
  const groups = new Map<Muscle, { lift: string; lit: number }[]>();
  const lifts = [...usual.lifts].sort((a, b) => (first.get(a.id) ?? Infinity) - (first.get(b.id) ?? Infinity));
  for (const l of lifts) {
    const muscle = l.exercise.main ?? "full_body";
    const list = groups.get(muscle) ?? [];
    const sets = Math.max(1, Math.round(l.weekly));
    for (let n = 0; n < sets; n++) list.push({ lift: l.id, lit: full || n < (kept.get(l.id) ?? 0) ? 1 : 0 });
    groups.set(muscle, list);
  }
  const counted = trained(usual.lifts);
  const order = [...groups.keys()].sort((a, b) => AROUND.indexOf(a) - AROUND.indexOf(b));
  const total = [...groups.values()].reduce((n, g) => n + g.length, 0);
  const space = order.length > 1 ? 0.8 : 0;
  const gap = (2 * Math.PI) / Math.max(1, total + space * order.length);
  const flames: SetFlame[] = [];
  const sectors: Sector[] = [];
  // From the front of the burner, clockwise as seen from above.
  let at = -Math.PI / 2 + ((groups.get(order[0] ?? "")?.length ?? 1) / 2) * gap;
  for (const muscle of order) {
    const list = groups.get(muscle) ?? [];
    const keeps = list.filter((f) => f.lit > 0).length;
    const [front] = list;
    if (keeps === 0 && helped.has(muscle) && front) front.lit = HELPED;
    const places = list.map((_, i) => at - (i + 0.5) * gap);
    const middle = at - (list.length / 2) * gap;
    // The places nearest to the middle go to the first sets.
    [...places]
      .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b)
      .forEach((angle, i) => flames.push({ angle, ...(list[i] as { lift: string; lit: number }) }));
    sectors.push({
      muscle,
      angle: middle,
      sets: list.length,
      kept: keeps,
      helped: keeps === 0 && helped.has(muscle),
      counted: counted.has(muscle),
    });
    at -= (list.length + space) * gap;
  }
  return { flames, sectors, gap };
}
