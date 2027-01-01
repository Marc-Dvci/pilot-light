import { NAME } from "./log";
import { setsFor, type PlannedLift, type Session } from "./plan";

export const routineTitle = (index: number, sessions: number): string => (sessions > 1 ? `${NAME} ${index + 1}` : NAME);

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
