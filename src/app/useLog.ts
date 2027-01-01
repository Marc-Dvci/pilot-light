import { useCallback, useEffect, useRef, useState } from "react";
import { toWorkout, type Workout } from "../core/log";
import type { Template } from "../core/exercises";
import { exampleLog } from "../example/log";
import * as hevy from "../hevy/client";
import { forget, keepLog, lastUser, readLog } from "./keep";
import { forgetSettings } from "./settings";
import type { Unit } from "./words";

export interface Log {
  mine: boolean;
  signIn: boolean;
  /** The example, three weeks into the short ones. */
  short?: boolean;
  /** Someone has just signed in or used this device before, and the page is finding out whether they are connected. */
  waiting?: boolean;
  username?: string;
  workouts: Workout[];
  custom: Record<string, Template>;
  unit: Unit;
  /** Share of the history read so far, while it is being read. */
  progress?: number;
  /** The recent workouts, the exercises and the unit are there: the page can answer while the older ones come in. */
  enough?: boolean;
  failed?: boolean;
  /** Hevy's limit on requests holds up the reading. */
  slow?: boolean;
}

interface Saved {
  version: 1;
  username: string;
  synced: number;
  unit: Unit;
  workouts: Workout[];
  custom: Record<string, Template>;
}
/** Coming back to the page after this long, it looks for new workouts by itself. */
const STALE = 20_000;
/** Time between two drawings of a history that is still being read. */
const REDRAW = 700;
/** Pages of ten workouts that settle the usual week and the pace. */
const RECENT = 10;

const example = (signIn: boolean, short = false): Log => ({
  mine: false,
  signIn,
  short,
  unit: "kg",
  workouts: exampleLog(Date.now(), short).map(toWorkout),
  custom: {},
});
const latestFirst = (all: Map<string, Workout>) => [...all.values()].sort((a, b) => b.start - a.start);

/** What changed in Hevy since the last reading, on top of what was kept. */
async function caughtUp(saved: Saved): Promise<Saved> {
  const synced = Date.now();
  const { updated, deleted } = await hevy.changes(saved.synced);
  const byId = new Map(saved.workouts.map((w) => [w.id, w]));
  for (const w of updated) byId.set(w.id, toWorkout(w));
  for (const id of deleted) byId.delete(id);
  return { ...saved, synced, workouts: latestFirst(byId) };
}

export function useLog() {
  const [log, setLog] = useState<Log>(() => {
    const username = lastUser();
    // Back from Hevy, or back on a device that knows them: their own log comes next, so the example stays away.
    return username || new URLSearchParams(location.search).get("sign-in") === "done"
      ? { mine: true, signIn: true, waiting: true, username, unit: "kg", workouts: [], custom: {} }
      : example(false);
  });
  const checked = useRef(0);

  const load = useCallback(async () => {
    const account = await hevy.account();
    if (!account.connected || !account.username) {
      // The access ended in Hevy, so nothing read through it stays here.
      if (account.signIn && lastUser()) await forget();
      setLog(example(account.signIn));
      return;
    }
    const { username } = account;
    const saved = await readLog<Saved>();
    const usable = saved?.version === 1 && saved.username === username ? saved : undefined;
    const { workouts = [], custom = {}, unit = "kg" } = usable ?? {};
    setLog({ mine: true, signIn: true, username, workouts, custom, unit, progress: usable ? undefined : 0 });
    const read = new Map<string, Workout>();
    try {
      const about = Promise.all([hevy.customExercises(), hevy.weightUnit()]);
      let told = false;
      about.then(
        ([mine, weights]) => {
          told = true;
          setLog((l) => (l.username === username ? { ...l, custom: mine, unit: weights } : l));
        },
        () => undefined, // Reported below, once the workouts are in.
      );
      let next: Saved;
      if (usable) next = await caughtUp(usable);
      else {
        const synced = Date.now();
        let drawn = 0;
        let shown = false;
        await hevy.workouts((list, recent, done, of) => {
          for (const w of list) read.set(w.id, toWorkout(w));
          const enough = told && recent >= RECENT;
          const draw = Date.now() - drawn > REDRAW || (enough && !shown);
          shown ||= enough;
          if (draw) drawn = Date.now();
          setLog((l) => ({
            ...l,
            progress: done / Math.max(1, of),
            enough,
            ...(draw ? { workouts: latestFirst(read) } : {}),
          }));
        });
        next = { version: 1, username, synced, unit, workouts: latestFirst(read), custom };
      }
      const [mine, weights] = await about;
      next = { ...next, custom: mine, unit: weights };
      await keepLog(username, next);
      setLog((l) => ({ ...l, workouts: next.workouts, custom: mine, unit: weights, progress: undefined }));
      checked.current = Date.now();
    } catch {
      setLog((l) => ({
        ...l,
        workouts: read.size > 0 ? latestFirst(read) : l.workouts,
        progress: undefined,
        failed: true,
      }));
    }
  }, []);

  useEffect(() => {
    hevy.whenSlow((slow) => setLog((l) => (!!l.slow === slow ? l : { ...l, slow })));
    void load();
  }, [load]);

  /** Back from the gym: the workout counts without reloading the page. */
  useEffect(() => {
    const back = async () => {
      if (document.visibilityState !== "visible" || !checked.current || Date.now() - checked.current < STALE) return;
      checked.current = Date.now();
      const saved = await readLog<Saved>();
      if (!saved || saved.username !== lastUser()) return;
      try {
        const next = await caughtUp(saved);
        await keepLog(next.username, next);
        setLog((l) => (l.mine ? { ...l, workouts: next.workouts } : l));
      } catch {
        // The page keeps what it shows, and looks again next time.
      }
    };
    const listen = () => void back();
    document.addEventListener("visibilitychange", listen);
    return () => document.removeEventListener("visibilitychange", listen);
  }, []);

  const leave = async () => {
    checked.current = 0;
    try {
      await hevy.disconnect();
    } finally {
      await forget();
      forgetSettings();
      setLog(example(true));
    }
  };
  return {
    log,
    leave,
    retry: () => void load(),
    showExample: (short = false) => setLog((l) => example(l.signIn, short)),
  };
}
