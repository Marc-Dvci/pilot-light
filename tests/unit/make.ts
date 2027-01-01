import table from "../../data/exercises.json";
import { DAY, type Lift, type WorkSet, type Workout } from "../../src/core/log";

export const NOW = Date.parse("2027-01-10T12:00:00Z");
const IDS = new Map(Object.entries(table).map(([id, row]) => [row[0] as string, id]));
/** Hevy's ID of a built-in exercise. */
export const id = (title: string): string => {
  const found = IDS.get(title);
  if (!found) throw new Error(`No exercise is called ${title}`);
  return found;
};
export const set = (kg: number | null, reps: number | null, more: Partial<WorkSet> = {}): WorkSet => ({
  type: "normal",
  kg,
  reps,
  ...more,
});
export const lift = (title: string, sets = 3, kg: number | null = 60, reps = 8): Lift => ({
  id: id(title),
  title,
  sets: Array.from({ length: sets }, () => set(kg, reps)),
});
/** A workout some days ago. */
export const workout = (ago: number, title: string, lifts: Lift[], minutes = 60): Workout => ({
  id: `${title} ${ago}`,
  title,
  start: NOW - ago * DAY,
  minutes,
  lifts,
});

const BENCH = "Bench Press (Barbell)";
const ROW = "Bent Over Row (Barbell)";
const SQUAT = "Squat (Barbell)";
const CURL = "Bicep Curl (Dumbbell)";
const CRUNCH = "Crunch (Machine)";
export const NAMES = { BENCH, ROW, SQUAT, CURL, CRUNCH };
/** Some weeks of two workouts: push and pull, then legs. They end a number of days ago. */
export const weeks = (count: number, ends = 1): Workout[] =>
  Array.from({ length: count }, (_, w) => [
    workout(ends + 7 * w, "Upper", [lift(BENCH, 4, 80, 6), lift(ROW, 4, 70, 8), lift(CURL, 3, 14, 10)], 56),
    workout(ends + 3 + 7 * w, "Lower", [lift(SQUAT, 5, 100, 6), lift(CRUNCH, 3, 40, 15)], 44),
  ]).flat();
