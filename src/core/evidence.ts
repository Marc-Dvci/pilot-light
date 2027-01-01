import published from "../../data/published.json" with { type: "json" };

/** What the published logs say, counted again from data/published.json each time a page is built or tested. */
const column = (i: number): number => published.people.reduce((n, p) => n + (p[i] ?? 0), 0);
const people = (i: number): number => published.people.filter((p) => (p[i] ?? 0) > 0).length;

/** The middle of a list of counts, by position: how far off the predicted length was, in percent or in minutes. */
export function middleOf(counts: number[]): number {
  const half = counts.reduce((a, b) => a + b, 0) / 2;
  let seen = 0;
  return counts.findIndex((n) => (seen += n) >= half);
}
const workouts = (counts: number[]): number => counts.reduce((a, b) => a + b, 0);
const percent = (part: number, of: number): number => Math.round((100 * part) / of);

export const LIGHT = { lifts: column(0), held: percent(column(1), column(0)), people: people(0) };
export const USUAL = { lifts: column(2), held: percent(column(3), column(2)) };
export const ALARM = { lifts: column(4), rang: percent(column(5), column(4)), people: people(4) };
export const LENGTH = {
  workouts: workouts(published.length.all),
  off: middleOf(published.length.all),
  short: {
    workouts: workouts(published.length.short),
    off: middleOf(published.length.short),
    minutes: middleOf(published.minutes.short),
  },
};

/** From these weights on, in kilograms and in both hands together, a big lift gets two lighter sets before it, then three. */
export const WARM = { heavy: 100, very: 160 };
