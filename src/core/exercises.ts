import table from "../../data/exercises.json";

/** An exercise as Hevy describes it. */
export interface Template {
  id: string;
  title: string;
  type?: string;
  primary_muscle_group?: string;
  secondary_muscle_groups?: string[];
  equipment?: string;
  is_custom?: boolean;
}

/** Hevy's muscles, with the two halves of the back as one: every row and every pulldown trains both. */
export type Muscle = string;
const SAME: Record<string, Muscle> = { lats: "back", upper_back: "back" };
/** Labels that name no muscle. Cardio is another kind of fitness, and stays out of the plan. */
const NO_MUSCLE = new Set(["cardio", "other"]);
const muscle = (name: string | undefined): Muscle[] => (!name || NO_MUSCLE.has(name) ? [] : [SAME[name] ?? name]);

export interface Exercise {
  id: string;
  title: string;
  type: string;
  main?: Muscle;
  helps: Muscle[];
  equipment: string;
  cardio: boolean;
}

const TABLE = table as unknown as Record<string, [string, string, string, string[], string]>;

/** Hevy lists the hamstrings as helpers of every squat and leg press. Ten weeks of squats left them as they were (Kubo and others, 2019), so there they don't count. */
const UNMOVED: Record<Muscle, Muscle> = { quadriceps: "hamstrings" };

/** Hevy files deadlifts under the glutes. To a lifter they are the hinge: what trains the whole back of the legs, which a squat doesn't. */
const isHinge = (main: string | undefined, helps: string[]): boolean =>
  main === "glutes" && helps.includes("hamstrings") && helps.includes("lower_back");

function read(raw: Template): Exercise {
  const { primary_muscle_group: first, secondary_muscle_groups: others = [] } = raw;
  const t = isHinge(first, others)
    ? { ...raw, primary_muscle_group: "hamstrings", secondary_muscle_groups: ["glutes", ...others] }
    : raw;
  const [main] = muscle(t.primary_muscle_group);
  const helps = [...new Set((t.secondary_muscle_groups ?? []).flatMap(muscle))].filter(
    (m) => m !== main && m !== UNMOVED[main ?? ""],
  );
  const type = t.type ?? "weight_reps";
  return {
    id: t.id,
    title: t.title,
    type,
    ...(main ? { main } : {}),
    helps,
    equipment: t.equipment ?? "other",
    cardio:
      t.primary_muscle_group === "cardio" ||
      ["distance_duration", "floors_duration", "steps_duration"].includes(type) ||
      // Yoga, a general warm-up, stretches: nothing to keep heavy.
      (t.primary_muscle_group === "full_body" && type === "duration") ||
      /stretch|foam roll|mobility|warm[- ]?up\b/i.test(t.title),
  };
}

/** What is known about an exercise: from the table, or from Hevy's description of one that the lifter made. */
export function exercise(id: string, title: string, custom: Record<string, Template> = {}): Exercise {
  const row = TABLE[id];
  if (!row) return read(custom[id] ?? { id, title });
  const [name, type, primary_muscle_group, secondary_muscle_groups, equipment] = row;
  return read({ id, title: name, type, primary_muscle_group, secondary_muscle_groups, equipment });
}

/** Cleans, snatches and jerks with a bar: fast lifts, done fresh and after several lighter sets. */
export const isOlympic = (e: Exercise): boolean =>
  e.type === "weight_reps" &&
  !["dumbbell", "kettlebell", "machine"].includes(e.equipment) &&
  /\b(clean|snatch|jerk)\b/i.test(e.title);
/** Jumps train the legs to be fast. They don't stand in for a hard set. */
export const isJump = (e: Exercise): boolean => e.type !== "weight_reps" && /\bjump(s|ing)?\b/i.test(e.title);

/** Lifts that work several joints at a weight that needs a few lighter sets first. */
export const needsWarmUp = (e: Exercise): boolean =>
  isOlympic(e) || (e.type === "weight_reps" && e.helps.length > 0 && e.equipment !== "resistance_band");
