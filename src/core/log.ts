export const DAY = 86_400_000;

/** The parts of a Hevy workout that matter here. */
export interface WorkSet {
  type: string;
  kg: number | null;
  reps: number | null;
  meters?: number;
  seconds?: number;
}
export interface Lift {
  /** Hevy's exercise ID. */
  id: string;
  title: string;
  sets: WorkSet[];
}
export interface Workout {
  id: string;
  title: string;
  start: number;
  /** From the first to the last minute, as Hevy timed it. */
  minutes: number;
  lifts: Lift[];
}

export interface HevyWorkout {
  id: string;
  title?: string;
  start_time: string;
  end_time?: string;
  exercises: {
    title: string;
    exercise_template_id: string;
    sets: {
      type?: string;
      weight_kg?: number | null;
      reps?: number | null;
      distance_meters?: number | null;
      duration_seconds?: number | null;
    }[];
  }[];
}

export function toWorkout(w: HevyWorkout): Workout {
  const start = Date.parse(w.start_time);
  const end = Date.parse(w.end_time ?? "");
  return {
    id: w.id,
    title: w.title?.trim() || "Workout",
    start,
    minutes: end > start ? (end - start) / 60_000 : 0,
    lifts: w.exercises
      .filter((e) => e.sets.length > 0)
      .map((e) => ({
        id: e.exercise_template_id,
        title: e.title,
        sets: e.sets.map((s) => ({
          type: s.type ?? "normal",
          kg: s.weight_kg ?? null,
          reps: s.reps ?? null,
          ...(s.distance_meters ? { meters: s.distance_meters } : {}),
          ...(s.duration_seconds ? { seconds: s.duration_seconds } : {}),
        })),
      })),
  };
}

/** The routines of this app carry this name, so its workouts can be told from the usual ones. */
export const NAME = "Pilot Light";
/** The routine that finishes a week. Its workouts are ordinary ones. */
export const REST_NAME = "Rest of the week";
export const isOurs = (title: string): boolean => /^pilot light( [23])?$/i.test(title.trim());

export const working = (sets: WorkSet[]): WorkSet[] => sets.filter((s) => s.type !== "warmup");

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length === 0 ? 0 : s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}
