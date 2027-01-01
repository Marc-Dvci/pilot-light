import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import table from "../../data/exercises.json";
import { ring } from "../../src/core/flames";
import { fill, goneOut, lately, least, order, pilotMinutes, setsFor, trained, type Session } from "../../src/core/plan";
import { usualWeek } from "../../src/core/week";
import { id, lift, NAMES, NOW, weeks, workout } from "./make";

const usual = usualWeek(weeks(8), NOW);
const names = (week: Session[]) => week.map((s) => s.lifts.map((l) => l.lift.title));
const sets = (week: Session[]) => new Map(week.flatMap((s) => s.lifts.map((l) => [l.lift.id, l.sets] as const)));

describe("the order of the sets", () => {
  const steps = order(usual);
  it("starts with the fewest lifts that reach every muscle", () => {
    const first = steps.filter((s) => s.why === "muscle");
    expect(first.map((s) => s.lift.title)).toEqual(
      [NAMES.ROW, NAMES.BENCH, NAMES.SQUAT, NAMES.CRUNCH].sort(
        (a, b) => first.findIndex((s) => s.lift.title === a) - first.findIndex((s) => s.lift.title === b),
      ),
    );
    expect(first.flatMap((s) => s.reaches).sort()).toEqual(["abdominals", "back", "biceps", "chest", "quadriceps"]);
  });
  it("then gives the other lifts a set, and only then a second one to each", () => {
    const curl = steps.findIndex((s) => s.lift.title === NAMES.CURL);
    expect(steps[curl]!.why).toBe("lift");
    expect(steps.findIndex((s) => s.nth === 2)).toBeGreaterThan(curl);
  });
  it("holds the whole usual week, and not a set more", () => {
    const count = new Map<string, number>();
    for (const s of steps) count.set(s.lift.id, (count.get(s.lift.id) ?? 0) + 1);
    for (const l of usual.lifts) expect(count.get(l.id)).toBe(Math.round(l.weekly));
  });
  it("puts a lift first that the lifter wants to keep, and never brings back one that is out", () => {
    const wished = order(usual, { choices: { [id(NAMES.CURL)]: "keep", [id(NAMES.SQUAT)]: "out" } });
    expect(wished[0]).toMatchObject({ why: "asked", lift: { title: NAMES.CURL } });
    expect(wished.some((s) => s.lift.title === NAMES.SQUAT)).toBe(false);
  });
  it("gives a set more to a lift that slipped, before any other lift", () => {
    const more = order(usual, { extra: { [id(NAMES.ROW)]: 1 } });
    const slip = more.findIndex((s) => s.why === "slip");
    expect(more[slip]).toMatchObject({ nth: 2, lift: { title: NAMES.ROW } });
    expect(more.slice(slip + 1).every((s) => s.why === "lift" || s.why === "more")).toBe(true);
  });
  it("chooses the lift that is done most when two would do", () => {
    const two = [1, 8, 15, 22].map((ago) =>
      workout(ago, "Push", [lift("Chest Press (Machine)", 2), lift("Incline Bench Press (Barbell)", 6)]),
    );
    expect(order(usualWeek(two, NOW))[0]!.lift.title).toBe("Incline Bench Press (Barbell)");
  });
  it("prefers a press to a fly, unless the fly is done more than twice as often", () => {
    const first = (press: number, fly: number) => {
      const log = [1, 8, 15, 22].map((ago) =>
        workout(ago, "Push", [lift("Chest Press (Machine)", press), lift("Chest Fly (Machine)", fly)]),
      );
      return order(usualWeek(log, NOW))[0]!.lift.title;
    };
    expect(first(3, 5)).toBe("Chest Press (Machine)");
    expect(first(2, 6)).toBe("Chest Fly (Machine)");
  });
  it("keeps all three lifts of a powerlifter", () => {
    const log = [1, 8, 15, 22].map((ago) =>
      workout(ago, "SBD", [
        lift("Squat (Barbell)", 5, 140, 5),
        lift("Bench Press (Barbell)", 5, 100, 5),
        lift("Deadlift (Barbell)", 3, 180, 5),
      ]),
    );
    const first = order(usualWeek(log, NOW)).filter((s) => s.why === "muscle");
    expect(first.map((s) => s.lift.title).sort()).toEqual([
      "Bench Press (Barbell)",
      "Deadlift (Barbell)",
      "Squat (Barbell)",
    ]);
  });
  it("gives the calves a lift of their own, whatever helps them along", () => {
    const log = [1, 8, 15, 22].map((ago) =>
      workout(ago, "Legs", [
        lift("Squat (Barbell)", 4, 100, 6),
        lift("Seated Leg Curl (Machine)", 6, 50, 10),
        lift("Seated Calf Raise", 3, 60, 12),
      ]),
    );
    const first = order(usualWeek(log, NOW)).filter((s) => s.why === "muscle");
    expect(first.map((s) => s.lift.title)).toContain("Seated Calf Raise");
  });
  it("never takes a jump for the hard set of the legs, unless the legs have nothing else", () => {
    const week = (...lifts: ReturnType<typeof lift>[]) =>
      order(
        usualWeek(
          [1, 8, 15, 22].map((ago) => workout(ago, "Legs", lifts)),
          NOW,
        ),
      )
        .filter((s) => s.why === "muscle")
        .map((s) => s.lift.title);
    expect(week(lift("Box Jump", 8, null, 10), lift("Leg Press (Machine)", 2, 120, 10))).toEqual([
      "Leg Press (Machine)",
    ]);
    expect(week(lift("Box Jump", 8, null, 10))).toEqual(["Box Jump"]);
  });
  it("leaves out a muscle that gets less than one set a week", () => {
    const rare = [...weeks(8), workout(2, "Calves", [lift("Seated Calf Raise", 3)])];
    const u = usualWeek(rare, NOW);
    expect(u.lifts.find((l) => l.title === "Seated Calf Raise")?.weekly).toBe(0.75);
    expect(trained(u.lifts).has("calves")).toBe(false);
  });
});

describe("the sets that fit", () => {
  const steps = order(usual);
  it("warms up twice for the first big lift, once for the next, and not for a muscle that has just worked", () => {
    const [s] = fill(steps, 1, 4, pilotMinutes(steps, 1, 4));
    expect(s!.lifts.map((l) => l.warmUps)).toEqual([2, 1, 2, 0]);
    expect(s).toMatchObject({ sets: 9, minutes: 48 });
  });
  it("splits over two shorter workouts, without doing a lift twice", () => {
    const week = fill(steps, 2, 4, pilotMinutes(steps, 2, 4));
    expect(week).toHaveLength(2);
    const all = names(week).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(expect.arrayContaining(names(fill(steps, 1, 4, 48)).flat()));
    expect(Math.max(...week.map((w) => w.minutes))).toBeLessThan(48);
  });
  it("says which muscles go out when there is less time", () => {
    expect(goneOut(usual, fill(steps, 1, 4, 48))).toEqual([]);
    const out = goneOut(usual, fill(steps, 1, 4, 30));
    expect(out).toContain("abdominals");
    expect(out.length).toBeLessThan(5);
  });
  it("doesn't miss a muscle that the lifter has left out", () => {
    const choices = { [id(NAMES.SQUAT)]: "out" } as const;
    const week = fill(order(usual, { choices }), 1, 4, 60);
    expect(goneOut(usual, week)).toEqual(["quadriceps"]);
    expect(goneOut(usual, week, choices)).toEqual([]);
  });
  it("puts the big lifts first and keeps the lighter sets lighter", () => {
    const [s] = fill(steps, 1, 4, 48);
    expect(s!.lifts.at(-1)!.lift.title).toBe(NAMES.CRUNCH);
    const squat = s!.lifts.find((l) => l.lift.title === NAMES.SQUAT)!;
    const all = setsFor({ ...squat, warmUps: 2, sets: 2 }, 2.5);
    expect(all.map((x) => [x.type, x.kg, x.reps])).toEqual([
      ["warmup", 50, 5],
      ["warmup", 75, 5],
      ["normal", 100, 6],
      ["normal", 100, 6],
    ]);
  });
});

describe("the smallest week next to a big one", () => {
  const big = (sets: number) =>
    usualWeek(
      [1, 8, 15, 22].flatMap((ago) => [
        workout(ago, "Upper", [
          lift(NAMES.BENCH, sets, 80, 6),
          lift(NAMES.ROW, sets, 70, 8),
          lift(NAMES.CURL, sets, 14),
        ]),
        workout(ago + 2, "Arms", [lift("Lateral Raise (Dumbbell)", sets, 10), lift("Triceps Rope Pushdown", sets, 30)]),
      ]),
      NOW,
    );
  const count = (week: Session[]) => week.reduce((n, s) => n + s.lifts.reduce((k, l) => k + l.sets, 0), 0);
  it("keeps a ninth of the usual sets when a set for each muscle would be almost nothing", () => {
    const u = big(20);
    const steps = order(u);
    expect(steps.filter((s) => s.why === "muscle")).toHaveLength(2);
    expect(least(steps, u.sets)).toBe(12);
    for (const sessions of [1, 2])
      expect(
        count(fill(steps, sessions, 3, pilotMinutes(steps, sessions, 3, least(steps, u.sets)))),
      ).toBeGreaterThanOrEqual(12);
    // One set for each lift before a second one for any.
    expect(new Set(steps.slice(0, 5).map((s) => s.lift.id)).size).toBe(5);
  });
  it("stays as short as it was next to an ordinary week", () => {
    expect(least(order(big(4)), big(4).sets)).toBe(2);
    expect(least(order(usual), usual.sets)).toBe(order(usual).filter((s) => s.why === "muscle").length);
  });
});

describe("a week of heavy lifts", () => {
  const [SQUAT, PULL, BENCH, ROW] = [
    "Squat (Barbell)",
    "Deadlift (Barbell)",
    "Bench Press (Barbell)",
    "Bent Over Row (Barbell)",
  ] as const;
  const heavy = [1, 8, 15, 22].map((ago) =>
    workout(ago, "Heavy", [lift(PULL, 4, 240, 3), lift(SQUAT, 4, 180, 4), lift(BENCH, 5, 115, 6), lift(ROW, 4, 90, 8)]),
  );
  const steps = order(usualWeek(heavy, NOW));
  const [s] = fill(steps, 1, 5, pilotMinutes(steps, 1, 5));
  it("squats before it pulls, and rows after both", () => {
    expect(s!.lifts.map((l) => l.lift.title)).toEqual([SQUAT, BENCH, PULL, ROW]);
  });
  it("never starts one cold, and takes more lighter sets to a heavier one", () => {
    expect(s!.lifts.map((l) => l.warmUps)).toEqual([3, 2, 3, expect.any(Number)]);
    expect(s!.lifts.every((l) => l.warmUps > 0)).toBe(true);
    expect(setsFor(s!.lifts[0]!, 2.5).map((x) => [x.kg, x.reps])).toEqual([
      [72.5, 5],
      [107.5, 5],
      [145, 3],
      [180, 4],
    ]);
  });
});

describe("a week with Olympic lifts", () => {
  const log = [1, 8, 15, 22].map((ago) =>
    workout(ago, "Clean day", [
      lift("Squat (Barbell)", 4, 120, 5),
      lift("Bench Press (Barbell)", 4, 90, 6),
      lift("Power Clean", 5, 80, 3),
    ]),
  );
  const steps = order(usualWeek(log, NOW));
  const [s] = fill(steps, 1, 4, pilotMinutes(steps, 1, 4));
  it("cleans before anything else, after three lighter sets of three", () => {
    expect(s!.lifts.map((l) => l.lift.title)).toEqual(["Power Clean", "Squat (Barbell)", "Bench Press (Barbell)"]);
    expect(setsFor(s!.lifts[0]!, 2.5).map((x) => [x.type, x.kg, x.reps])).toEqual([
      ["warmup", 32.5, 3],
      ["warmup", 47.5, 3],
      ["warmup", 65, 3],
      ["normal", 80, 3],
    ]);
  });
});

describe("the rest of a week", () => {
  const plans = (...done: ReturnType<typeof workout>[]) => {
    const log = [...done, ...weeks(4, 9)];
    const held = lately(log, NOW);
    const all = usualWeek(weeks(4, 9), NOW);
    return { held, steps: order(all, { done: held }), all };
  };
  it("plans only the muscles without a set in the last seven days", () => {
    const { steps, held, all } = plans(workout(2, "Upper", [lift(NAMES.BENCH, 4, 80, 6), lift(NAMES.ROW, 4, 70, 8)]));
    expect(held.map((d) => [d.exercise.title, d.sets])).toEqual([
      [NAMES.BENCH, 4],
      [NAMES.ROW, 4],
    ]);
    const needed = steps.filter((x) => x.why === "muscle").map((x) => x.lift.title);
    expect(needed.sort()).toEqual([NAMES.CRUNCH, NAMES.SQUAT].sort());
    expect(goneOut(all, [], {}, held).sort()).toEqual(["abdominals", "quadriceps"]);
    expect(goneOut(all, fill(steps, 1, 4, pilotMinutes(steps, 1, 4)), {}, held)).toEqual([]);
  });
  it("gives missing calves a calf raise, and no leg curl", () => {
    const legs = [lift("Squat (Barbell)", 4, 100, 6), lift("Seated Leg Curl (Machine)", 6, 50, 10)];
    const usual = [9, 16, 23, 30].map((ago) => workout(ago, "Legs", [...legs, lift("Seated Calf Raise", 3, 60, 12)]));
    const held = lately([workout(2, "Legs", [legs[0]!, lift("Seated Leg Curl (Machine)", 1, 50, 10)]), ...usual], NOW);
    const steps = order(usualWeek(usual, NOW), { done: held });
    expect(steps.filter((x) => x.why === "muscle").map((x) => x.lift.title)).toEqual(["Seated Calf Raise"]);
  });
  it("is done when every muscle has had its sets, and more time adds what the usual week still has", () => {
    const { steps, all } = plans(
      workout(2, "All", [
        lift(NAMES.BENCH, 4, 80, 6),
        lift(NAMES.ROW, 4, 70, 8),
        lift(NAMES.SQUAT, 1, 100),
        lift(NAMES.CRUNCH, 1, 40),
      ]),
    );
    expect(pilotMinutes(steps, 1, 4)).toBe(0);
    expect(steps[0]).toMatchObject({ why: "lift", lift: { title: NAMES.CURL } });
    expect(steps.filter((x) => x.lift.title === NAMES.SQUAT)).toHaveLength(
      Math.round(all.lifts.find((l) => l.title === NAMES.SQUAT)!.weekly) - 1,
    );
  });
  it("leaves out older workouts and warm-ups", () => {
    const old = workout(8, "Old", [lift(NAMES.BENCH, 3, 80)]);
    const light = lift(NAMES.ROW, 2, 20);
    light.sets.forEach((x) => (x.type = "warmup"));
    expect(lately([old, workout(1, "Warm", [light])], NOW)).toEqual([]);
  });
});

const TITLES = Object.values(table).map((r) => r[0] as string);
const anyLog = fc.array(
  fc.record({
    ago: fc.integer({ min: 0, max: 60 }),
    minutes: fc.integer({ min: 0, max: 150 }),
    lifts: fc.uniqueArray(
      fc.record({
        title: fc.constantFrom(...TITLES),
        sets: fc.integer({ min: 1, max: 6 }),
        kg: fc.integer({ min: 0, max: 200 }),
        reps: fc.integer({ min: 1, max: 20 }),
      }),
      { minLength: 1, maxLength: 7, selector: (l) => l.title },
    ),
  }),
  { minLength: 1, maxLength: 12 },
);
const read = (
  log: { ago: number; minutes: number; lifts: { title: string; sets: number; kg: number; reps: number }[] }[],
) =>
  usualWeek(
    log.map((w) =>
      workout(
        w.ago,
        "Day",
        w.lifts.map((l) => lift(l.title, l.sets, l.kg || null, l.reps)),
        w.minutes,
      ),
    ),
    NOW,
  );

describe("whatever the log", () => {
  it("more minutes never take a set away, and the time is never passed", () => {
    fc.assert(
      fc.property(
        anyLog,
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 10, max: 90 }),
        fc.integer({ min: 0, max: 60 }),
        (log, sessions, minutes, extra) => {
          const steps = order(read(log));
          const [less, more] = [fill(steps, sessions, 3, minutes), fill(steps, sessions, 3, minutes + extra)];
          for (const [lift, n] of sets(less)) expect(sets(more).get(lift) ?? 0).toBeGreaterThanOrEqual(n);
          for (const s of less) expect(s.minutes).toBeLessThanOrEqual(minutes + 0.5);
        },
      ),
      { numRuns: 400, seed: 2027 },
    );
  });
  it("the pilot light reaches every muscle of the usual week, and no lift in it is useless", () => {
    fc.assert(
      fc.property(anyLog, (log) => {
        const u = read(log);
        const steps = order(u).filter((s) => s.why === "muscle");
        const week = (list: typeof steps) => fill(list, 1, 3, Infinity);
        expect(goneOut(u, week(steps))).toEqual([]);
        for (const s of steps) expect(goneOut(u, week(steps.filter((o) => o !== s))).length).toBeGreaterThan(0);
      }),
      { numRuns: 400, seed: 2027 },
    );
  });
  it("there is one flame for each set, they never share a place, and as many burn as there are sets", () => {
    fc.assert(
      fc.property(anyLog, fc.integer({ min: 10, max: 90 }), (log, minutes) => {
        const u = read(log);
        const steps = order(u);
        const week = fill(steps, 1, 3, minutes);
        const r = ring(u, steps, week);
        expect(r.flames).toHaveLength(u.lifts.reduce((n, l) => n + Math.max(1, Math.round(l.weekly)), 0));
        expect(new Set(r.flames.map((f) => f.angle.toFixed(6))).size).toBe(r.flames.length);
        expect(r.flames.filter((f) => f.lit === 1)).toHaveLength([...sets(week).values()].reduce((a, b) => a + b, 0));
      }),
      { numRuns: 400, seed: 2027 },
    );
  });
});
