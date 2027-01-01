import { isOurs, type HevyWorkout, REST_NAME } from "../core/log";
import type { Template } from "../core/exercises";
import { MARK } from "../core/save";

export interface Account {
  connected: boolean;
  /** Whether this server can sign people in. */
  signIn: boolean;
  username?: string;
  /** When the access ends, in milliseconds. */
  until?: number;
}

export class HevyError extends Error {
  constructor(
    readonly status: number,
    /** Hevy's own code for the refusal, such as `routine-limit-exceeded`. */
    readonly code?: string,
  ) {
    super(`Hevy answered ${status}`);
  }
}

const OWN = { "X-Pilot-Light": "1" };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function account(): Promise<Account> {
  try {
    const r = await fetch("/api/session");
    if (r.ok && r.headers.get("Content-Type")?.includes("json")) return (await r.json()) as Account;
  } catch {
    // Without a server the example still works.
  }
  return { connected: false, signIn: false };
}

export const disconnect = () => fetch("/auth/logout", { method: "POST", headers: OWN });

/** Hevy accepts a refresh token once, so one tab renews while the others wait, then look again. */
async function renew(): Promise<boolean> {
  return navigator.locks.request("pilot-light-renew", async () => {
    const now = await account();
    if (!now.connected) return false;
    if ((now.until ?? 0) > Date.now() + 60_000) return true;
    return (await fetch("/auth/renew", { method: "POST", headers: OWN })).ok;
  });
}

/** Hevy counts requests over five minutes, for all the people who come through one server, so the limit can last that long. */
const PATIENCE = 6 * 60_000;
let onSlow: (slow: boolean) => void = () => undefined;
/** Calls back when Hevy's limit holds up the reading, and when it goes on. */
export const whenSlow = (tell: (slow: boolean) => void): void => void (onSlow = tell);

/** A connection that drops, or an answer that is cut off on the way. */
const lost = () => undefined;

async function ask<T>(path: string, init?: RequestInit): Promise<T> {
  let since = 0;
  for (let attempt = 0; ; attempt++) {
    // Only a reading may be asked again. A change could be made twice.
    const again = attempt < 4 && !init;
    const r = await fetch(`/api/hevy/${path}`, init).catch(lost);
    const body: unknown = await r?.json().catch(lost);
    if (r?.ok && (init || body !== undefined)) {
      if (since) onSlow(false);
      return body as T;
    }
    if (r?.status === 401 && attempt === 0 && (await renew())) continue;
    if (r?.status === 429 && !init && Date.now() - (since ||= Date.now()) < PATIENCE) {
      onSlow(true);
      await wait(Math.min(20_000, 1500 * 2 ** attempt));
      continue;
    }
    if (since) onSlow(false);
    if (again && (!r || r.ok || r.status >= 500)) {
      await wait((!r || r.ok ? 300 : 1500) * 2 ** attempt);
      continue;
    }
    const said = body as { error?: unknown } | undefined;
    throw new HevyError(r?.status ?? 0, typeof said?.error === "string" ? said.error : undefined);
  }
}

interface Page {
  page_count: number;
}

/** Every page of a list, newest first, a few at a time. `onPage` receives each page as soon as it is there. */
async function pages<T extends Page>(
  path: string,
  size: number,
  onPage: (page: T, done: number, of: number) => void,
): Promise<void> {
  const url = (n: number) => `${path}${path.includes("?") ? "&" : "?"}page=${n}&pageSize=${size}`;
  const first = await ask<T>(url(1));
  let done = 1;
  onPage(first, done, first.page_count);
  const rest = Array.from({ length: Math.max(0, first.page_count - 1) }, (_, i) => i + 2);
  const worker = async () => {
    for (let n = rest.shift(); n !== undefined; n = rest.shift())
      onPage(await ask<T>(url(n)), ++done, first.page_count);
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

/** The latest first. `recent` counts the pages in a row that are there from the first one on. */
export async function workouts(
  onPage: (list: HevyWorkout[], recent: number, done: number, of: number) => void,
): Promise<void> {
  const there = new Set<number>();
  let recent = 0;
  await pages<Page & { page?: number; workouts?: HevyWorkout[] }>("workouts", 10, (p, done, of) => {
    there.add(p.page ?? done);
    while (there.has(recent + 1)) recent++;
    onPage(p.workouts ?? [], recent, done, of);
  });
}

export interface Changes {
  updated: HevyWorkout[];
  deleted: string[];
}

export async function changes(since: number): Promise<Changes> {
  type Event = { type: "updated"; workout: HevyWorkout } | { type: "deleted"; id: string };
  const all: Changes = { updated: [], deleted: [] };
  await pages<Page & { events?: Event[] }>(`workouts/events?since=${new Date(since).toISOString()}`, 10, (p) => {
    for (const e of p.events ?? []) {
      if (e.type === "updated") all.updated.push(e.workout);
      else all.deleted.push(e.id);
    }
  });
  return all;
}

/** The exercises that the lifter made, by their ID. Hevy's own are in the table. */
export async function customExercises(): Promise<Record<string, Template>> {
  const all: Record<string, Template> = {};
  await pages<Page & { exercise_templates?: Template[] }>("exercise_templates", 100, (p) => {
    for (const { is_custom, ...t } of p.exercise_templates ?? [])
      if (is_custom)
        all[t.id] = {
          id: t.id,
          title: t.title,
          type: t.type,
          equipment: t.equipment,
          primary_muscle_group: t.primary_muscle_group,
          secondary_muscle_groups: t.secondary_muscle_groups,
        };
  });
  return all;
}

export const weightUnit = async (): Promise<"kg" | "lbs"> =>
  (await ask<{ data?: { weight_unit?: "kg" | "lbs" } }>("user/info")).data?.weight_unit ?? "kg";

export interface SavedRoutine {
  id: string;
  title: string;
  /** Written by this app, and not only named like it. */
  ours: boolean;
  /** Seconds of rest, by exercise. */
  rests: Record<string, number>;
}
interface HevyRoutine {
  id: string;
  title: string;
  exercises?: {
    exercise_template_id: string;
    rest_seconds?: number | null;
    pinned_notes?: { content: string }[];
    notes?: string | null;
  }[];
}
export async function routines(): Promise<SavedRoutine[]> {
  const all: SavedRoutine[] = [];
  await pages<Page & { routines?: HevyRoutine[] }>("routines", 10, (p) => {
    for (const { id, title, exercises = [] } of p.routines ?? []) {
      const rests = exercises.flatMap((e) =>
        e.rest_seconds ? [[e.exercise_template_id, e.rest_seconds] as const] : [],
      );
      const notes = exercises.flatMap((e) => [e.notes ?? "", ...(e.pinned_notes ?? []).map((n) => n.content)]);
      all.push({
        id,
        title,
        ours: (isOurs(title) || title === REST_NAME) && notes.some((n) => n.includes(MARK)),
        rests: Object.fromEntries(rests),
      });
    }
  });
  return all;
}

const write = <T>(path: string, method: "POST" | "PUT", body: object) =>
  ask<T>(path, { method, headers: { ...OWN, "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const addRoutine = (routine: object) => write<unknown>("routines", "POST", { routine });
export const changeRoutine = (id: string, routine: object) => write<unknown>(`routines/${id}`, "PUT", { routine });
