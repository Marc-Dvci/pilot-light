import { describe, expect, it } from "vitest";
import { exercise } from "../../src/core/exercises";
import { DAY } from "../../src/core/log";
import { bests, length, middle, pace, started, strength, TYPICAL_PACE, usualWeek } from "../../src/core/week";
import { id, lift, NAMES, NOW, set, weeks, workout } from "./make";

const about = (title: string) => exercise(id(title), title);
const BENCH = about(NAMES.BENCH);

describe("what counts as training", () => {
  it("leaves stretches, foam rolling and warm-ups out, whoever named them", () => {
    for (const title of ["Foam Rolling Back", "Hip flexor stretch", "Shoulder mobility", "Warm-up"])
      expect(
        exercise("own", title, { own: { id: "own", title, primary_muscle_group: "quadriceps" } }).cardio,
        title,
      ).toBe(true);
    expect(exercise(id("Stretching"), "Stretching").cardio).toBe(true);
    expect(BENCH.cardio).toBe(false);
  });
});

describe("the strength of a set", () => {
  it("is Epley's one-rep max for a weight and reps", () => expect(strength(set(90, 10), BENCH)).toBeCloseTo(120));
  it("drops by about 5% for two reps fewer, whatever the load", () => {
    for (const e of [BENCH, about("Pull Up")]) {
      const drop = strength(set(e === BENCH ? 80 : null, 8), e) / strength(set(e === BENCH ? 80 : null, 10), e);
      expect(drop).toBeCloseTo(0.95, 2);
    }
  });
  it("counts less help as more strength on an assisted pull-up", () => {
    const e = about("Pull Up (Assisted)");
    expect(strength(set(10, 8), e)).toBeGreaterThan(strength(set(20, 8), e));
  });
  it("adds the belt to the body on a weighted pull-up", () => {
    const e = about("Pull Up (Weighted)");
    expect(strength(set(20, 5), e)).toBeGreaterThan(strength(set(null, 5), e));
  });
  it("works for a plank and a carry, and is nothing for an empty set", () => {
    expect(strength(set(null, null, { seconds: 90 }), about("Plank"))).toBeGreaterThan(
      strength(set(null, null, { seconds: 60 }), about("Plank")),
    );
    expect(strength(set(40, null, { meters: 20 }), BENCH)).toBeGreaterThan(40);
    expect(strength(set(40, null), BENCH)).toBe(0);
  });
});

describe("the set to ask for again", () => {
  const day = (ago: number, ...sets: [number, number][]) =>
    workout(ago, "Push", [{ ...lift(NAMES.BENCH), sets: sets.map(([kg, reps]) => set(kg, reps)) }]);
  it("is the best of each workout, without singles and doubles when there is a longer set", () => {
    const list = bests([day(1, [100, 1], [80, 6], [80, 5]), day(3, [110, 1])], BENCH);
    expect(list.map((b) => [b.kg, b.reps])).toEqual([
      [80, 6],
      [110, 1],
    ]);
  });
  it("is the one in the middle, the lighter of two", () => {
    const list = bests([day(1, [90, 6]), day(2, [80, 6]), day(3, [85, 6])], BENCH);
    expect(middle(list, BENCH)?.kg).toBe(85);
    expect(middle(list.slice(0, 2), BENCH)?.kg).toBe(80);
    expect(middle([], BENCH)).toBeUndefined();
  });
});

describe("the pace", () => {
  it("is minutes over sets plus three, from the lifter's own workouts", () => {
    // 56 minutes for 11 sets, and 44 for 8: both are 4 a set with the three for getting started.
    expect(pace(weeks(3))).toEqual({ minutes: 4, from: 6 });
    expect(length(5, 4)).toBe(32);
    expect(length(0, 4)).toBe(0);
  });
  it("takes the logged cardio out of the minutes", () => {
    const run = { ...lift("Treadmill", 1), sets: [set(null, null, { seconds: 1200 })] };
    const days = [1, 3, 5].map((ago) => workout(ago, "Push", [lift(NAMES.BENCH, 5), run], 52));
    expect(pace(days).minutes).toBe(4);
  });
  it("leaves out a workout that was left running, and uses the last 20", () => {
    const old = Array.from({ length: 30 }, (_, i) => workout(100 + i, "Push", [lift(NAMES.BENCH, 5)], 80));
    const fresh = Array.from({ length: 20 }, (_, i) => workout(1 + i, "Push", [lift(NAMES.BENCH, 5)], 32));
    expect(pace([...old, ...fresh, workout(0, "Push", [lift(NAMES.BENCH, 5)], 900)])).toEqual({ minutes: 4, from: 20 });
  });
  it("falls back on the published logs without three timed workouts", () =>
    expect(pace([workout(1, "Push", [lift(NAMES.BENCH)], 0)])).toEqual({ minutes: TYPICAL_PACE, from: 0 }));
});

describe("the usual week", () => {
  it("leaves out a workout that is only a run", () => {
    const run = (ago: number) =>
      workout(ago, "Run", [{ ...lift("Running", 1), sets: [set(null, null, { seconds: 3000 })] }], 50);
    const u = usualWeek([...weeks(6), ...[2, 5, 9, 12, 16, 19].map(run)], NOW);
    expect(u.perWeek).toBe(2);
    expect(u.minutes).toBe(usualWeek(weeks(6), NOW).minutes);
  });
  it("is the average of the last four", () => {
    const u = usualWeek(weeks(10), NOW);
    expect(u).toMatchObject({ weeks: 4, perWeek: 2, minutes: 100, sets: 19 });
    expect(u.lifts.map((l) => [l.title, l.weekly])).toEqual([
      [NAMES.SQUAT, 5],
      [NAMES.BENCH, 4],
      [NAMES.ROW, 4],
      [NAMES.CURL, 3],
      [NAMES.CRUNCH, 3],
    ]);
  });
  it("knows a log of one week as one week", () =>
    expect(usualWeek(weeks(1), NOW)).toMatchObject({ weeks: 1, perWeek: 2 }));
  it("ends at the latest workout, so that weeks off don't count", () =>
    expect(usualWeek(weeks(10, 60), NOW)).toMatchObject({ perWeek: 2, sets: 19 }));
  it("isn't the month of holidays at the end, nor one workout after a long break", () => {
    const holidays = [workout(3, "Push", [lift(NAMES.BENCH, 2)]), workout(20, "Push", [lift(NAMES.BENCH, 2)])];
    expect(usualWeek([...holidays, ...weeks(10, 40)], NOW)).toMatchObject({ perWeek: 2, sets: 19 });
    expect(usualWeek([workout(1, "Push", [lift(NAMES.BENCH, 2)]), ...weeks(10, 200)], NOW)).toMatchObject({
      perWeek: 2,
      sets: 19,
    });
  });
  it("follows someone who has trained less for months", () => {
    const once = Array.from({ length: 45 }, (_, i) => workout(1 + 7 * i, "Push", [lift(NAMES.BENCH, 5)]));
    expect(usualWeek([...once, ...weeks(8, 320)], NOW)).toMatchObject({ perWeek: 1, sets: 5 });
  });
  it("starts again lighter after months away, from the lifter's own weights", () => {
    const u = usualWeek(weeks(8, 100), NOW);
    expect(u.ended).toBe(NOW - 100 * DAY);
    const bench = u.lifts.find((l) => l.title === NAMES.BENCH)!;
    expect(bench).toMatchObject({ best: { kg: 62.5, reps: 6 }, eased: { kg: 80 } });
    expect(usualWeek(weeks(8, 30), NOW).ended, "a month of holidays changes nothing").toBeUndefined();
  });
  it("asks for the last set of a lift that has been done since", () => {
    const back = [workout(3, "Push", [lift(NAMES.BENCH, 3, 70, 8)]), workout(9, "Push", [lift(NAMES.BENCH, 3, 60, 8)])];
    const u = usualWeek([...back, ...weeks(8, 100)], NOW);
    const bench = u.lifts.find((l) => l.title === NAMES.BENCH)!;
    expect(bench.best).toMatchObject({ kg: 70, reps: 8 });
    expect(bench.eased).toBeUndefined();
  });
  it("is empty for an empty log", () => expect(usualWeek([], NOW).lifts).toEqual([]));
  it("stays the week before the short ones began", () => {
    const short = [1, 8].map((ago) => workout(ago, "Pilot Light", [lift(NAMES.BENCH, 1, 80, 6)], 20));
    const u = usualWeek([...short, workout(5, "Arms", [lift(NAMES.CURL, 9)]), ...weeks(6, 12)], NOW);
    expect(u.lifts.find((l) => l.title === NAMES.CURL)?.weekly).toBe(3);
    expect(u.sets).toBe(19);
  });
  it("uses the predicted length of a workout without times", () =>
    expect(usualWeek([...weeks(1), workout(2, "Push", [lift(NAMES.BENCH, 5)], 0)], NOW).minutes).toBeCloseTo(
      100 + 8 * TYPICAL_PACE,
    ));
});

describe("the beginning of the short weeks", () => {
  const ours = (ago: number) => workout(ago, "Pilot Light", [lift(NAMES.BENCH, 1)]);
  it("is the first of the latest run", () => {
    expect(started([ours(1), ours(8), ours(15), ours(120)], NOW)).toBe(NOW - 15 * DAY);
    expect(started(weeks(4), NOW)).toBe(Infinity);
  });
  it("is over after three usual workouts", () => {
    const usual = [2, 4, 6].map((ago) => workout(ago, "Push", [lift(NAMES.BENCH)]));
    expect(started([ours(10), ...usual], NOW)).toBe(Infinity);
    expect(started([ours(10), ...usual.slice(1)], NOW)).toBe(NOW - 10 * DAY);
  });
});
