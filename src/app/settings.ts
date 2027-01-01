import { DAY } from "../core/log";
import type { Choice } from "../core/plan";

/** What the lifter decided. It stays on this device. */
export interface Settings {
  /** Workouts a week, or 0 for one that finishes this week. */
  sessions: number;
  /** Minutes for each of them, or the position of the knob. */
  minutes: number | "pilot" | "usual";
  /** The last day of the short weeks, as year-month-day. */
  until: string;
  choices: Record<string, Choice>;
}
const KEY = "pilot-light.settings";

export const iso = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** Noon of that day, so that no time zone moves it to the day before. */
export const noon = (date: string): number => new Date(`${date}T12:00:00`).getTime();

const first = (): Settings => ({ sessions: 1, minutes: "pilot", until: iso(Date.now() + 28 * DAY), choices: {} });

export function readSettings(): Settings {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Settings> | null;
    return { ...first(), ...kept };
  } catch {
    return first();
  }
}
export function keepSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // It is asked again next time.
  }
}
export const forgetSettings = (): void => localStorage.removeItem(KEY);
