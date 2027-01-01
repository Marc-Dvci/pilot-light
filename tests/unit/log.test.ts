import { describe, expect, it } from "vitest";
import { exercise, needsWarmUp } from "../../src/core/exercises";
import { isOurs, median, toWorkout, working } from "../../src/core/log";
import { id, set } from "./make";

describe("a workout from Hevy", () => {
  const raw = {
    id: "w",
    title: " Push ",
    start_time: "2027-01-08T17:00:00Z",
    end_time: "2027-01-08T18:05:00Z",
    exercises: [
      {
        title: "Plank",
        exercise_template_id: "P",
        sets: [{ type: "normal", weight_kg: null, reps: null, duration_seconds: 60, distance_meters: null }],
      },
      { title: "Empty", exercise_template_id: "E", sets: [] },
      { title: "Sled", exercise_template_id: "S", sets: [{ distance_meters: 20, weight_kg: 50 }] },
    ],
  };
  it("keeps its length, and only the lifts that have sets", () => {
    const w = toWorkout(raw);
    expect(w).toMatchObject({ id: "w", title: "Push", minutes: 65 });
    expect(w.lifts.map((l) => l.id)).toEqual(["P", "S"]);
    expect(w.lifts[0]!.sets[0]).toEqual({ type: "normal", kg: null, reps: null, seconds: 60 });
    expect(w.lifts[1]!.sets[0]).toEqual({ type: "normal", kg: 50, reps: null, meters: 20 });
  });
  it("has no length when the end is missing or before the start", () => {
    expect(toWorkout({ ...raw, end_time: undefined }).minutes).toBe(0);
    expect(toWorkout({ ...raw, end_time: "2027-01-08T16:00:00Z" }).minutes).toBe(0);
    expect(toWorkout({ ...raw, title: "  " }).title).toBe("Workout");
  });
});

describe("small things", () => {
  it.each([
    ["Pilot Light", true],
    ["pilot light 2", true],
    ["Pilot Light Day", false],
    [" Pilot Light ", true],
    ["My Pilot Light", false],
    ["Push", false],
  ])("knows whether %s is one of its own routines", (title, ours) => expect(isOurs(title)).toBe(ours));
  it("leaves warm-up sets out of the working ones", () =>
    expect(working([set(20, 5, { type: "warmup" }), set(80, 5), set(60, 12, { type: "dropset" })])).toHaveLength(2));
  it.each([
    [[], 0],
    [[3], 3],
    [[5, 1, 3], 3],
    [[4, 1, 3, 2], 2.5],
  ])("takes the median of %j", (list, middle) => expect(median(list)).toBe(middle));
});

describe("an exercise", () => {
  it("joins the two halves of the back, and lists the muscles that help", () => {
    const row = exercise(id("Bent Over Row (Barbell)"), "");
    expect(row).toMatchObject({ main: "back", helps: ["biceps", "forearms"], cardio: false });
    expect(exercise(id("Pull Up"), "").main).toBe("back");
  });
  it("doesn't credit the hamstrings with a squat, and does with a hinge", () => {
    expect(exercise(id("Squat (Barbell)"), "").helps).toEqual(["glutes"]);
    expect(exercise(id("Leg Press (Machine)"), "").helps).not.toContain("hamstrings");
    expect(exercise(id("Back Extension (Hyperextension)"), "").helps).toContain("hamstrings");
  });
  it("knows a deadlift as the lift for the back of the legs, and a hip thrust as one for the glutes", () => {
    expect(exercise(id("Deadlift (Barbell)"), "")).toMatchObject({ main: "hamstrings" });
    expect(exercise(id("Deadlift (Barbell)"), "").helps).toContain("glutes");
    expect(exercise(id("Hip Thrust (Barbell)"), "").main).toBe("glutes");
  });
  it("keeps cardio and yoga out of the plan", () => {
    expect(exercise(id("Treadmill"), "").cardio).toBe(true);
    expect(exercise(id("Yoga"), "").cardio).toBe(true);
    expect(exercise(id("Plank"), "").cardio).toBe(false);
  });
  it("reads one that the lifter made from Hevy's description, and accepts one that nobody describes", () => {
    const mine = {
      id: "x",
      title: "My press",
      type: "weight_reps",
      primary_muscle_group: "chest",
      secondary_muscle_groups: ["triceps"],
      equipment: "machine",
    };
    expect(exercise("x", "My press", { x: mine })).toMatchObject({ main: "chest", helps: ["triceps"] });
    const unknown = exercise("y", "Secret lift");
    expect(unknown).toMatchObject({ title: "Secret lift", helps: [], cardio: false });
    expect(unknown.main).toBeUndefined();
  });
  it.each([
    ["Squat (Barbell)", true],
    ["Leg Press (Machine)", true],
    ["Crunch (Machine)", false],
    ["Pull Up", false],
    ["Plank", false],
  ])("warms up for %s: %s", (title, warm) => expect(needsWarmUp(exercise(id(title), ""))).toBe(warm));
});
