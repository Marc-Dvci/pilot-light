import { useState } from "react";
import { isOurs, NAME, REST_NAME } from "../core/log";
import type { Session } from "../core/plan";
import { routineTitle, toBody } from "../core/save";
import * as hevy from "../hevy/client";
import { noon, type Settings } from "./settings";
import { about, aboutRest, list, many, noteFor, step, time, type Unit } from "./words";

type State =
  | { at: "idle" | "preview" | "saving" }
  | { at: "done"; spare: string[] }
  | { at: "failed"; saved: number; full: boolean };

interface Props {
  sessions: Session[];
  settings: Settings;
  unit: Unit;
  connected: boolean;
  /** Short workouts have been done, so the routine is there already. */
  again: boolean;
  slipped: Set<string>;
  /** Only what is left of this week, in a routine of its own. */
  finish: boolean;
  now: number;
}

/** The short week as routines: shown first, then saved in Hevy. */
export function Save({ sessions, settings, unit, connected, again, slipped, finish, now }: Props) {
  const [state, setState] = useState<State>({ at: "idle" });
  const titles = sessions.map((_, i) => (finish ? REST_NAME : routineTitle(i)));
  const note = finish ? aboutRest(now) : about(noon(settings.until));

  const save = async () => {
    setState({ at: "saving" });
    let saved = 0;
    try {
      const routines = await hevy.routines();
      for (const [i, s] of sessions.entries()) {
        const title = titles[i] ?? NAME;
        const old = routines.find((r) => r.ours && r.title === title);
        const rest = (id: string) => routines.find((r) => !r.ours && r.rests[id])?.rests[id] ?? old?.rests[id] ?? null;
        const body = toBody(
          s,
          title,
          note,
          (l) => noteFor(l, unit, slipped.has(l.lift.id)),
          step(unit),
          (l) => rest(l.lift.id),
        );
        if (old) await hevy.changeRoutine(old.id, body);
        else await hevy.addRoutine({ ...body, folder_id: null });
        saved++;
      }
      setState({
        at: "done",
        spare: finish
          ? []
          : routines.filter((r) => r.ours && isOurs(r.title) && !titles.includes(r.title)).map((r) => r.title),
      });
    } catch (e) {
      setState({ at: "failed", saved, full: e instanceof hevy.HevyError && e.code === "routine-limit-exceeded" });
    }
  };

  if (state.at === "idle")
    return connected ? (
      <button className="main" onClick={() => setState({ at: "preview" })}>
        {again ? "Update it in Hevy" : "Save it in Hevy"}
      </button>
    ) : (
      <>
        <a className="main" href="/auth/login">
          Connect Hevy to see yours
        </a>
        <p className="asks">
          Pilot Light reads your workouts and routines, and adds one only when you press Save. Your log stays in this
          browser.
        </p>
      </>
    );
  if (state.at === "done")
    return (
      <p role="status" className="said">
        Saved. {list(titles)} {titles.length === 1 ? "is" : "are"} in your Hevy routines. Start{" "}
        {titles.length === 1 ? "it" : "one"} at the gym
        {finish ? "." : ", then come back here to see what held."}{" "}
        <a href="https://hevy.com/routines" target="_blank" rel="noreferrer">
          See it in Hevy
        </a>
        {state.spare.length > 0 &&
          ` ${list(state.spare)} ${state.spare.length === 1 ? "is" : "are"} no longer part of it, and you can delete ${state.spare.length === 1 ? "it" : "them"} in Hevy.`}
      </p>
    );
  if (state.at === "failed")
    return (
      <p role="alert" className="said">
        {state.full
          ? `Hevy's free plan holds four routines, and yours are used up. ${state.saved === 0 ? "Nothing was saved." : `${many(state.saved, "routine")} ${state.saved === 1 ? "was" : "were"} saved.`} ${sessions.length > 1 ? "Delete one in Hevy, or choose once a week, which needs a single routine." : "Delete one in Hevy and try again."}`
          : `Hevy stopped before the end. ${state.saved === 0 ? "Nothing was saved" : `${many(state.saved, "routine")} ${state.saved === 1 ? "was" : "were"} saved`}, and your own are as they were.`}{" "}
        <button className="link" onClick={() => setState({ at: "preview" })}>
          Back
        </button>
      </p>
    );
  return (
    <div className="preview" role="group" aria-label="What goes to Hevy">
      <p>
        {again ? "This updates" : "This adds"}{" "}
        {list(sessions.map((x, i) => `${titles[i] ?? NAME} (${many(x.lifts.length, "exercise")}, ${time(x.minutes)})`))}{" "}
        {again ? "in" : "to"} your Hevy routines. Your own stay as they are, and you can delete{" "}
        {sessions.length === 1 ? "this one" : "these"} in Hevy at any time.
      </p>
      <details>
        <summary>Read the notes that go with it</summary>
        <ul>
          <li>
            <b>On the routine</b> {note}
          </li>
          {sessions.flatMap((x) =>
            x.lifts.map((l) => (
              <li key={l.lift.id}>
                <b>{l.lift.title}</b> {noteFor(l, unit, slipped.has(l.lift.id))}
              </li>
            )),
          )}
        </ul>
      </details>
      <div className="actions">
        <button className="main" disabled={state.at === "saving"} onClick={() => void save()}>
          {state.at === "saving" ? "Saving…" : again ? "Update" : `Save ${many(sessions.length, "routine")}`}
        </button>
        <button className="soft" onClick={() => setState({ at: "idle" })}>
          Cancel
        </button>
      </div>
    </div>
  );
}
