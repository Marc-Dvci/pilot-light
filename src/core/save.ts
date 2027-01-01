import { NAME } from "./log";
import { setsFor, type PlannedLift, type Session } from "./plan";

/** The first one keeps its name however many there are, so that another number of workouts a week changes it instead of adding to it. */
export const routineTitle = (index: number): string => (index > 0 ? `${NAME} ${index + 1}` : NAME);

/** Every note of this app says it. Hevy doesn't return the notes of a routine itself, so those of its exercises tell ours from one that only has the name. */
export const MARK = "hard set";

export interface Body {
  title: string;
  notes: string;
  exercises: object[];
}

/** A workout of the plan as Hevy takes it. */
export function toBody(
  session: Session,
  title: string,
  notes: string,
  note: (lift: PlannedLift) => string,
  step: number,
  rest: (lift: PlannedLift) => number | null = () => null,
): Body {
  return {
    title,
    notes,
    exercises: session.lifts.map((l) => ({
      exercise_template_id: l.lift.id,
      superset_id: null,
      rest_seconds: rest(l),
      pinned_notes: [{ content: note(l) }],
      sets: setsFor(l, step).map((s) => ({
        type: s.type,
        weight_kg: s.kg,
        reps: s.reps,
        distance_meters: s.meters ?? null,
        duration_seconds: s.seconds ?? null,
        custom_metric: null,
      })),
    })),
  };
}
