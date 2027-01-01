import type { Muscle } from "../core/exercises";
import { DAY, type WorkSet } from "../core/log";
import type { PlannedLift } from "../core/plan";
import type { UsualLift } from "../core/week";

export const KG_PER_LB = 0.45359237;
export type Unit = "kg" | "lbs";
export function weight(kg: number, unit: Unit): string {
  const n = unit === "kg" ? kg : kg / KG_PER_LB;
  // The space keeps the number and its unit on one line.
  return `${Number(n.toFixed(n % 1 > 0.04 && n % 1 < 0.96 ? 1 : 0))}\u00a0${unit === "kg" ? "kg" : "lb"}`;
}
/** The smallest jump on most machines, in kilograms. */
export const step = (unit: Unit): number => (unit === "lbs" ? 5 * KG_PER_LB : 2.5);

export function day(ms: number, now = Date.now()): string {
  const far = Math.abs(now - ms) > 300 * DAY;
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    ...(far ? { year: "numeric" } : {}),
  });
}
export const plain = (title: string): string => title.replace(/ \((.*)\)$/, "");
export const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
export const list = (words: string[]): string =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** 4 h 40, or 43 minutes. */
export function time(minutes: number): string {
  const m = Math.round(minutes);
  const [h, rest] = [Math.floor(m / 60), m % 60];
  return h === 0
    ? many(m, "minute")
    : rest === 0
      ? many(h, "hour")
      : `${h}\u00a0h\u00a0${String(rest).padStart(2, "0")}`;
}

const MUSCLES: Record<string, string> = {
  quadriceps: "quads",
  abdominals: "abs",
  lower_back: "lower back",
  full_body: "whole body",
};
export const muscle = (m: Muscle): string => MUSCLES[m] ?? m.replaceAll("_", " ");
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** One set: 80 kg × 6, 12 reps or 60 seconds. */
export function dose(s: WorkSet, unit: Unit): string {
  const much = s.reps
    ? s.kg
      ? String(s.reps)
      : many(s.reps, "rep")
    : s.seconds
      ? many(s.seconds, "second")
      : s.meters
        ? `${s.meters}\u00a0m`
        : "";
  return s.kg ? `${weight(s.kg, unit)}${much ? ` × ${much}` : ""}` : much;
}

export interface Shown {
  sessions: number;
  /** For each workout of the week. */
  minutes: number;
  /** The smallest week that reaches everything, in the same terms. */
  pilot: number;
  full: boolean;
  out: Muscle[];
  /** Lifts and sets beyond the smallest week. */
  more: number;
}
/** The sentence on top, for a week that hasn't started yet. */
export function headline(
  { sessions, minutes, pilot, full, out, more }: Shown,
  usual: { perWeek: number; minutes: number },
): string {
  if (full)
    return `Your usual week: ${many(Math.max(1, Math.round(usual.perWeek)), "workout")}, ${time(usual.minutes)}.`;
  const m = Math.round(minutes);
  if (out.length > 0 && minutes < pilot - 0.5) {
    const names = out.slice(0, out.length === 3 ? 3 : 2).map(muscle);
    const rest = out.length - names.length;
    const what = rest > 0 ? `${names.join(", ")} and ${rest} more` : list(names);
    return `In ${m} minutes${sessions > 1 ? ` ${times(sessions)}` : ""}, your ${what} ${out.length === 1 && !what.endsWith("s") ? "goes" : "go"} out.`;
  }
  const keeps =
    sessions === 1
      ? `${m} minutes a week keeps it lit`
      : `${capital(NUMBERS[sessions] ?? "")} workouts of up to ${m} minutes keep it lit`;
  return more > 0 ? `${keeps}, with ${many(more, "set")} to spare.` : `${keeps}.`;
}
/** The sentence on top when only the rest of this week is planned. */
export function finishing(minutes: number, pilot: number, left: Muscle[], more: number): string {
  if (pilot === 0 && more === 0) return "Every muscle has had its sets this week.";
  if (left.length > 0) return `${many(Math.round(minutes), "minute")} leave your ${some(left)} for next week.`;
  return `${many(Math.round(minutes), "minute")} finish your week${more > 0 ? `, with ${many(more, "set")} to spare` : ""}.`;
}
/** Three names at most, and how many more there are. */
export const some = (muscles: Muscle[]): string => {
  const names = muscles.slice(0, muscles.length === 4 ? 4 : 3).map(muscle);
  const rest = muscles.length - names.length;
  return rest > 0 ? `${names.join(", ")} and ${rest} more` : list(names);
};
const NUMBERS = ["no", "one", "two", "three", "four", "five", "six"];
export const number = (n: number): string => NUMBERS[n] ?? String(n);
export const times = (n: number): string =>
  n === 1 ? "once a week" : n === 2 ? "twice a week" : `${number(n)} times a week`;

/** Time won back, in round figures: a prediction doesn't deserve minutes. */
export function saved(minutes: number): string {
  const half = Math.round(minutes / 30) / 2;
  if (half < 1) return `about ${Math.max(5, Math.round(minutes / 5) * 5)} minutes`;
  return half === 1 ? "about an hour" : `about ${Number.isInteger(half) ? half : `${Math.floor(half)}½`} hours`;
}

/** The note that Hevy shows on the exercise during the workout. */
export function noteFor({ lift, sets }: PlannedLift, unit: Unit, slipped = false): string {
  const hard = sets === 1 ? "One hard set" : `${capital(number(sets))} hard sets`;
  const last = `${dose(lift.best, unit)} on ${day(lift.best.start)}`;
  const at = lift.eased
    ? `, lighter than your ${dose(lift.eased, unit)} of ${day(lift.eased.start)}`
    : lift.best.kg
      ? `, at your usual weight (${last})`
      : ` (${last})`;
  const goal = lift.best.reps
    ? `Match ${many(lift.best.reps, "rep")} or beat ${lift.best.reps === 1 ? "it" : "them"}`
    : "Match it or beat it";
  return `${hard}${slipped ? ", because this lift slipped" : ""}. ${goal}${at}.`;
}
/** The note on the routine itself. */
export const about = (until: number): string =>
  `The small week that keeps the big one alive, until ${day(until)}. Few sets, usual weights.`;

/** The note on the routine that finishes a week. */
export const aboutRest = (now: number): string =>
  `What was left of the week on ${day(now)}: the muscles without a hard set in seven days, at the usual weights.`;

/** What a lift keeps alive. */
export function keeps({ exercise }: UsualLift): { main: string; helps: string } {
  return { main: exercise.main ? muscle(exercise.main) : "", helps: list(exercise.helps.slice(0, 3).map(muscle)) };
}
