import { describe, expect, it } from "vitest";
import { about, dose, headline, list, muscle, noteFor, saved, step, time, times, weight } from "../../src/app/words";
import { isOurs } from "../../src/core/log";
import { fill, order, pilotMinutes } from "../../src/core/plan";
import { MARK, routineTitle, toBody } from "../../src/core/save";
import { usualWeek } from "../../src/core/week";
import { id, NAMES, NOW, set, weeks } from "./make";

const usual = usualWeek(weeks(6), NOW);
const steps = order(usual);
const [session] = fill(steps, 1, 4, pilotMinutes(steps, 1, 4));

describe("a routine for Hevy", () => {
  const body = toBody(
    session!,
    routineTitle(0),
    about(NOW),
    (l) => noteFor(l, "kg"),
    2.5,
    (l) => (l.lift.title === NAMES.SQUAT ? 180 : null),
  );
  const exercises = body.exercises as {
    exercise_template_id: string;
    rest_seconds: number | null;
    pinned_notes: { content: string }[];
    sets: object[];
  }[];
  it("has a name that this app recognises later", () => {
    expect(body.title).toBe("Pilot Light");
    expect([0, 1].map(routineTitle)).toEqual(["Pilot Light", "Pilot Light 2"]);
    expect(isOurs(routineTitle(1))).toBe(true);
  });
  it("carries the lighter sets, the hard one, the lifter's rest and a note", () => {
    const squat = exercises.find((e) => e.exercise_template_id === id(NAMES.SQUAT))!;
    expect(squat.rest_seconds).toBe(180);
    expect(squat.sets.at(-1)).toEqual({
      type: "normal",
      weight_kg: 100,
      reps: 6,
      distance_meters: null,
      duration_seconds: null,
      custom_metric: null,
    });
    expect(squat.pinned_notes).toHaveLength(1);
    expect(squat.pinned_notes[0]!.content).toMatch(
      /^One hard set\. Match 6 reps or beat them, at your usual weight \(100\u00a0kg × 6 on \d+ \w+( \d+)?\)\.$/,
    );
  });
  it("signs every note, so that a routine can be told from one that only has the name", () => {
    for (const e of exercises) expect(e.pinned_notes[0]!.content).toContain(MARK);
    expect(noteFor({ ...session!.lifts[0]!, sets: 3 }, "kg")).toContain(MARK);
  });
  it("speaks of a weight only when there is one, and says when it starts again lighter", () => {
    const [l] = session!.lifts;
    const pullUp = { ...l!, lift: { ...l!.lift, best: { ...set(null, 9), start: NOW } } };
    expect(noteFor(pullUp, "kg")).toMatch(/^One hard set\. Match 9 reps or beat them \(9 reps on \d+ \w+( \d+)?\)\.$/);
    const eased = {
      ...l!,
      lift: { ...l!.lift, best: { ...set(80, 6), start: NOW }, eased: { ...set(100, 6), start: NOW } },
    };
    expect(noteFor(eased, "kg")).toContain("Match 6 reps or beat them, lighter than your 100\u00a0kg × 6 of ");
  });
  it("says why there are two sets after a slip", () =>
    expect(noteFor({ ...session!.lifts[0]!, sets: 2 }, "kg", true)).toMatch(
      /^Two hard sets, because this lift slipped\. /,
    ));
});

describe("the sentence on top", () => {
  const shown = { sessions: 1, minutes: 43.2, pilot: 43.2, full: false, out: [], more: 0 };
  const week = { perWeek: 4, minutes: 280 };
  it.each([
    [{}, "43 minutes a week keeps it lit."],
    [{ sessions: 2, minutes: 29 }, "Two workouts of up to 29 minutes keep it lit."],
    [{ minutes: 60, more: 4 }, "60 minutes a week keeps it lit, with 4 sets to spare."],
    [{ minutes: 60, more: 1 }, "60 minutes a week keeps it lit, with 1 set to spare."],
    [{ minutes: 30, out: ["calves", "abdominals"] }, "In 30 minutes, your calves and abs go out."],
    [{ minutes: 30, out: ["chest"] }, "In 30 minutes, your chest goes out."],
    [
      { minutes: 15, sessions: 2, out: ["back", "chest", "calves", "biceps", "triceps"] },
      "In 15 minutes twice a week, your back, chest and 3 more go out.",
    ],
    [{ full: true }, "Your usual week: 4 workouts, 4\u00a0h\u00a040."],
  ])("for %j", (part, text) => expect(headline({ ...shown, ...part }, week)).toBe(text));
});

describe("words and numbers", () => {
  it.each([
    [80, "kg", "80\u00a0kg"],
    [82.5, "kg", "82.5\u00a0kg"],
    [61.23496995, "lbs", "135\u00a0lb"],
  ] as const)("writes %f in %s as %s", (kg, unit, text) => expect(weight(kg, unit)).toBe(text));
  it("steps by 2.5 kg or 5 lb", () =>
    expect([step("kg"), Math.round(step("lbs") * 1000) / 1000]).toEqual([2.5, 2.268]));
  it.each([
    [set(80, 6), "80\u00a0kg × 6"],
    [set(null, 12), "12 reps"],
    [set(null, null, { seconds: 60 }), "60 seconds"],
    [set(40, null, { meters: 20 }), "40\u00a0kg × 20\u00a0m"],
    [set(40, null), "40\u00a0kg"],
  ])("writes the set %j", (s, text) => expect(dose(s, "kg")).toBe(text));
  it.each([
    [43.2, "43 minutes"],
    [60, "1 hour"],
    [280, "4\u00a0h\u00a040"],
    [185, "3\u00a0h\u00a005"],
  ])("writes %f minutes as %s", (m, text) => expect(time(m)).toBe(text));
  it.each([
    [17, "about 15 minutes"],
    [58, "about an hour"],
    [95, "about 1½ hours"],
    [237, "about 4 hours"],
  ])("rounds %i minutes won back to %s", (m, text) => expect(saved(m)).toBe(text));
  it("counts, lists and names", () => {
    expect([1, 2, 3].map(times)).toEqual(["once a week", "twice a week", "three times a week"]);
    expect([[], ["a"], ["a", "b"], ["a", "b", "c"]].map(list)).toEqual(["", "a", "a and b", "a, b and c"]);
    expect(["quadriceps", "lower_back", "chest"].map(muscle)).toEqual(["quads", "lower back", "chest"]);
  });
});
