import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALARM, LENGTH, LIGHT, middleOf, USUAL } from "../../src/core/evidence";

describe("the figures on the pages", () => {
  it("come out of the published counts", () => {
    expect(LIGHT).toEqual({ lifts: 459, held: 71, people: 46 });
    expect(USUAL).toEqual({ lifts: 1521, held: 80 });
    expect(ALARM).toEqual({ lifts: 2962, rang: 12, people: 62 });
    expect(LENGTH).toMatchObject({ workouts: 10165, off: 15, short: { workouts: 1785, off: 20, minutes: 9 } });
  });
  it("are the ones that the method page shows", () => {
    const page = readFileSync("public/method.html", "utf8").replaceAll(/\s+/g, " ");
    for (const text of [
      "10,165 workouts",
      "within 15% of the real one",
      "within 20%, or 9 minutes",
      "on 62 people",
      "rang for 12% of their lifts",
      "<b>80%</b>",
      "<b>71%</b>",
    ])
      expect(page).toContain(text);
  });
  it("finds the middle of a list of counts", () => {
    expect(middleOf([1, 1, 1])).toBe(1);
    expect(middleOf([5, 0, 1])).toBe(0);
    expect(middleOf([0, 0, 0, 4])).toBe(3);
  });
});
