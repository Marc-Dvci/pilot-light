import { DAY, NAME, toWorkout, type HevyWorkout } from "../core/log";
import { fill, order, pilotMinutes, setsFor } from "../core/plan";
import { pace, usualWeek } from "../core/week";

/** The example: ten months of one lifter's training, written as Hevy would return it, with five thin weeks in the summer. */
type Row = [id: string, title: string, sets: number, reps: number, from: number, to: number, step: number];
const WEEK: [name: string, ...rows: Row[]][] = [
  [
    "Upper A",
    ["79D0BB3A", "Bench Press (Barbell)", 4, 6, 67.5, 82.5, 2.5],
    ["55E6546F", "Bent Over Row (Barbell)", 4, 8, 57.5, 70, 2.5],
    ["422B08F1", "Lateral Raise (Dumbbell)", 3, 12, 7, 10, 1],
    ["94B7239B", "Triceps Rope Pushdown", 3, 12, 22.5, 32.5, 2.5],
    ["37FCC2BB", "Bicep Curl (Dumbbell)", 3, 10, 12, 16, 1],
  ],
  [
    "Lower A",
    ["D04AC939", "Squat (Barbell)", 4, 6, 85, 107.5, 2.5],
    ["2B4B7310", "Romanian Deadlift (Barbell)", 3, 8, 75, 95, 5],
    ["75A4F6C4", "Leg Extension (Machine)", 3, 12, 45, 60, 5],
    ["E05C2C38", "Standing Calf Raise (Machine)", 4, 12, 70, 90, 5],
    ["EB43ADD4", "Crunch (Machine)", 3, 15, 35, 45, 5],
  ],
  [
    "Upper B",
    ["7B8D84E8", "Overhead Press (Barbell)", 4, 8, 37.5, 47.5, 2.5],
    ["6A6C31A5", "Lat Pulldown (Cable)", 4, 10, 50, 65, 5],
    ["07B38369", "Incline Bench Press (Dumbbell)", 3, 10, 22, 28, 2],
    ["BE640BA0", "Face Pull", 3, 15, 17.5, 25, 2.5],
    ["A5AC6449", "Bicep Curl (Barbell)", 3, 10, 25, 32.5, 2.5],
  ],
  [
    "Lower B",
    ["C7973E0E", "Leg Press (Machine)", 4, 10, 130, 180, 10],
    ["B8127AD1", "Lying Leg Curl (Machine)", 3, 12, 35, 45, 5],
    ["D04AC939", "Squat (Barbell)", 3, 6, 82.5, 105, 2.5],
    ["E05C2C38", "Standing Calf Raise (Machine)", 3, 12, 70, 90, 5],
    ["EB43ADD4", "Crunch (Machine)", 3, 15, 35, 45, 5],
  ],
];
const WEEKS = 44;
/** Weeks with one workout instead of four, counted back from the end. */
const THIN = [25, 24, 23, 22, 21];
/** Lifts that came out of those weeks a little weaker, and took a month to come back. */
const LOST = new Set(["422B08F1", "BE640BA0", "2B4B7310"]);
/** Small differences from one day to the next, the same at every visit. */
const wave = (n: number): number => Math.sin(n * 12.9898) * 0.5 + Math.sin(n * 4.1414) * 0.5;

/** The latest first. With `short`, the last three weeks are the short ones: one workout a week, and a row that slips. */
export function exampleLog(now: number, short = false): HevyWorkout[] {
  const d = new Date(now);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + 17.5 * 3_600_000;
  const end = today - (short ? 23 : 2) * DAY;
  const all: HevyWorkout[] = [];
  for (let back = WEEKS - 1; back >= 0; back--)
    WEEK.forEach(([title, ...rows], i) => {
      const thin = THIN.includes(back);
      if (thin && i !== back % 2) return;
      const n = back * 4 + (3 - i);
      const start = end - back * 7 * DAY - (6 - 2 * i) * DAY;
      const share = 1 - back / WEEKS;
      const sets = rows.reduce((k, r) => k + r[2], 0);
      all.push({
        id: `example-${n}`,
        title,
        start_time: new Date(start).toISOString(),
        end_time: new Date(start + Math.round((sets + 3) * (3.55 + 0.35 * wave(n))) * 60_000).toISOString(),
        exercises: rows.map(([id, name, count, reps, from, to, step], r) => {
          const kg = Math.round((from + (to - from) * share) / step) * step;
          const off = wave(n * 7 + r) < -0.55 ? 1 : 0;
          const weaker = LOST.has(id) && back <= 24 && back > 14 ? 3 : 0;
          return {
            title: name,
            exercise_template_id: id,
            sets: Array.from({ length: count }, (_, k) => ({
              type: "normal",
              weight_kg: kg,
              reps: reps - weaker - (k === count - 1 ? off : 0),
            })),
          };
        }),
      });
    });
  if (short) all.push(...shortWeeks(all, today));
  return all.sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
}

/** Three short workouts, as the app would have written them. The row loses reps twice. */
function shortWeeks(before: HevyWorkout[], today: number): HevyWorkout[] {
  const history = before.map(toWorkout);
  const usual = usualWeek(history, today);
  const perSet = pace(history).minutes;
  const steps = order(usual);
  const [plan] = fill(steps, 1, perSet, pilotMinutes(steps, 1, perSet));
  const change: Record<string, number[]> = { "55E6546F": [0, -2, -3], "79D0BB3A": [0, 1, 0], D04AC939: [0, 0, 1] };
  return [15, 8, 1].map((back, week) => {
    const start = today - back * DAY;
    const lifts = plan?.lifts ?? [];
    return {
      id: `short-${week}`,
      title: NAME,
      start_time: new Date(start).toISOString(),
      end_time: new Date(start + (plan?.minutes ?? 30) * 60_000).toISOString(),
      exercises: lifts.map((l) => ({
        title: l.lift.title,
        exercise_template_id: l.lift.id,
        sets: setsFor(l, 2.5).map((s) => ({
          type: s.type,
          weight_kg: s.kg,
          reps: (s.reps ?? 0) + (s.type === "warmup" ? 0 : (change[l.lift.id]?.[week] ?? 0)),
        })),
      })),
    };
  });
}
