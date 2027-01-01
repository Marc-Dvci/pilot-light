import { describe, expect, it } from "vitest";
import { lightWeeks } from "../../src/core/light";
import { extraSets, watch } from "../../src/core/watch";
import { usualWeek } from "../../src/core/week";
import { exampleLog } from "../../src/example/log";
import { toWorkout } from "../../src/core/log";
import { id, lift, NAMES, NOW, weeks, workout } from "./make";

/** The bench in each short workout, the earliest first: weight and reps. */
const after = (...results: [number, number][]) => {
  const log = [
    ...results.map(([kg, reps], i) =>
      workout(1 + 7 * (results.length - 1 - i), "Pilot Light", [lift(NAMES.BENCH, 1, kg, reps)], 20),
    ),
    ...weeks(6, results.length * 7 + 2),
  ];
  const w = watch(usualWeek(log, NOW), log, NOW);
  return { state: w?.lifts[0]?.state, slips: w?.lifts[0]?.slips, extra: extraSets(w)[id(NAMES.BENCH)] ?? 0 };
};

describe("the watch on each lift", () => {
  it("begins with the first short workout", () =>
    expect(watch(usualWeek(weeks(6), NOW), weeks(6), NOW)).toBeUndefined());
  // The usual set is 80 kg for 6.
  it.each([
    ["the usual set holds", [[80, 6]], "held", 0],
    ["one rep fewer still holds", [[80, 5]], "held", 0],
    [
      "one low day is no slip",
      [
        [80, 6],
        [80, 4],
      ],
      "low",
      0,
    ],
    [
      "two low days in a row are one",
      [
        [80, 4],
        [80, 4],
      ],
      "slipped",
      1,
    ],
    [
      "two low days with a good one between are none",
      [
        [80, 4],
        [80, 6],
        [80, 4],
      ],
      "low",
      0,
    ],
    [
      "a third low day is still a slip, and adds nothing yet",
      [
        [80, 4],
        [80, 4],
        [80, 4],
      ],
      "slipped",
      1,
    ],
    [
      "a lift that recovers keeps its extra set",
      [
        [80, 4],
        [80, 4],
        [80, 6],
      ],
      "back",
      1,
    ],
    [
      "four low days add two sets",
      [
        [80, 4],
        [80, 4],
        [80, 3],
        [80, 3],
      ],
      "slipped",
      2,
    ],
    ["less weight for more reps can hold", [[70, 11]], "held", 0],
    ["less weight for the same reps is low", [[70, 6]], "low", 0],
  ] as [string, [number, number][], string, number][])("%s", (_, results, state, slips) => {
    expect(after(...results)).toMatchObject({ state, slips, extra: slips });
  });
  it("never asks for more sets than the lifter usually does", () => {
    const low = Array.from({ length: 12 }, (): [number, number] => [80, 3]);
    expect(after(...low)).toMatchObject({ slips: 6, extra: 3 });
  });
});

describe("light weeks in the log", () => {
  const bench = (ago: number, sets: number, kg = 80, reps = 6) =>
    workout(ago, "Push", [lift(NAMES.BENCH, sets, kg, reps)]);
  const steady = (from: number, to: number, sets = 6) =>
    Array.from({ length: Math.floor((to - from) / 7) }, (_, i) => bench(from + 7 * i, sets));
  const thin = (reps: number) => [
    ...steady(1, 30),
    ...[35, 42, 49, 56].map((ago) => bench(ago, 2, 80, reps)),
    ...steady(63, 150),
  ];
  it("finds four weeks at half of the sets or fewer, and says that the lift held", () => {
    const [found, ...others] = lightWeeks(thin(6));
    expect(others).toEqual([]);
    expect(found).toMatchObject({ before: 6, held: true, exercise: { title: NAMES.BENCH } });
    expect(found!.during).toBeLessThanOrEqual(3);
  });
  it("says so when the lift fell", () => {
    const log = [...[1, 8, 15, 22].map((ago) => bench(ago, 2, 80, 3)), ...steady(29, 120)];
    expect(lightWeeks(log)).toMatchObject([{ held: false, then: { reps: 3 } }]);
  });
  it("finds nothing in steady training, or in a lift that was simply dropped", () => {
    expect(lightWeeks(steady(1, 200))).toEqual([]);
    expect(lightWeeks([workout(1, "Legs", [lift(NAMES.SQUAT)]), ...steady(60, 200)])).toEqual([]);
    expect(lightWeeks([])).toEqual([]);
  });
  it("doesn't count the short weeks of this app as usual ones", () => {
    const ours = [1, 8, 15, 22].map((ago) => workout(ago, "Pilot Light", [lift(NAMES.BENCH, 1, 80, 6)]));
    expect(lightWeeks([...ours, ...steady(29, 120)])).toEqual([]);
  });
});

describe("the example", () => {
  const at = (short: boolean) => exampleLog(NOW, short).map(toWorkout);
  it("is the same at every visit, the latest first", () => {
    expect(exampleLog(NOW)).toEqual(exampleLog(NOW));
    const starts = at(false).map((w) => w.start);
    expect(starts).toEqual([...starts].sort((a, b) => b - a));
  });
  it("has light weeks where most lifts held and one didn't", () => {
    const held = lightWeeks(at(false)).map((l) => l.held);
    expect(held.filter(Boolean).length).toBeGreaterThan(5);
    expect(held).toContain(false);
  });
  it("shows a row that slipped three weeks later", () => {
    const log = at(true);
    const w = watch(usualWeek(log, NOW), log, NOW);
    expect(w?.workouts).toHaveLength(3);
    expect(w?.lifts.filter((l) => l.state === "slipped").map((l) => l.lift.title)).toEqual([NAMES.ROW]);
  });
});
