import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";
import table from "../../data/exercises.json" with { type: "json" };

const SIZES = [
  { name: "small laptop", width: 1366, height: 650 },
  { name: "720p", width: 1280, height: 720 },
  { name: "laptop", width: 1440, height: 900 },
  { name: "full HD", width: 1920, height: 1080 },
  { name: "phone", width: 390, height: 844 },
];
const DAY = 86_400_000;
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const knob = (page: Page) => page.getByRole("slider");
const row = (page: Page, text: string) => page.locator(".row", { hasText: text });
const id = (title: string) => Object.entries(table).find(([, r]) => r[0] === title)![0];
const PILOT = /^\d+ minutes a week keeps it lit\.$/;

test.use({ contextOptions: { reducedMotion: "reduce" } });

test.describe("the example", () => {
  test.beforeEach(({ page }) => page.clock.setFixedTime(new Date("2027-01-10T12:00:00Z")));

  for (const size of SIZES)
    test(`fits a ${size.name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.route("**/api/session", (r) => r.fulfill({ json: { connected: false, signIn: true } }));
      await page.goto("/");
      await expect(h1(page)).toHaveText(PILOT);
      await expect(page.getByRole("link", { name: "Connect Hevy", exact: true })).toBeVisible();
      expect((await page.locator(".logo").boundingBox())!.height, "the name stays on one line").toBeLessThan(50);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      const main = (await page.locator(size.width < 500 ? "h1" : ".dials").boundingBox())!;
      expect(main.y + main.height, "the knob, or the answer on a phone, is in the window").toBeLessThan(size.height);
      const [cap, hob] = await Promise.all([page.locator(".cap").boundingBox(), page.locator(".hob").boundingBox()]);
      expect(Math.abs(cap!.x + cap!.width / 2 - hob!.x - hob!.width / 2), "the count is on the cap").toBeLessThan(3);
      expect(cap!.y + cap!.height / 2).toBeLessThan(hob!.y + hob!.height / 2);
      // Nothing that is written lies over something else that is written.
      const over = await page.evaluate(() => {
        const box = (e: Element) => e.getBoundingClientRect();
        const all = [
          ...document.querySelectorAll(
            ".logo, .account > *, .muscle, .cap, .hob figcaption, h1, .controls .lead, .sentence, .stove .main",
          ),
        ];
        return all.flatMap((a, i) =>
          all.slice(i + 1).flatMap((b) => {
            const [p, q] = [box(a), box(b)];
            const clear = p.right <= q.left || q.right <= p.left || p.bottom <= q.top + 1 || q.bottom <= p.top + 1;
            return clear ? [] : [`${a.textContent} / ${b.textContent}`];
          }),
        );
      });
      expect(over).toEqual([]);
    });

  test("draws the flames, or keeps the still picture without WebGL", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".hob canvas")).toBeVisible();
    /** How much of the picture is the blue of a flame. */
    const blue = async () => {
      const png = (await page.locator(".hob canvas").screenshot()).toString("base64");
      return page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const c = document.createElement("canvas");
        [c.width, c.height] = [image.width, image.height];
        const g = c.getContext("2d")!;
        g.drawImage(image, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 2]! > 170 && d[i]! < 120) n++;
        return n;
      }, png);
    };
    await expect.poll(blue).toBeGreaterThan(200);
    const few = await blue();
    await knob(page).focus();
    await page.keyboard.press("End");
    await expect.poll(blue, "the usual week has many more flames").toBeGreaterThan(few * 4);
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.reload();
    await expect(page.locator(".hob > img")).toBeVisible();
    await expect(h1(page)).toHaveText(/^Your usual week/);
  });

  test("turns from a very short week to the usual one, with the keys and with a finger", async ({ page }) => {
    await page.goto("/");
    await knob(page).focus();
    await page.keyboard.press("Home");
    await expect(h1(page)).toHaveText(/^In \d+ minutes, your .+ go out\.$/);
    await expect(page.locator(".muscle.out").first()).toBeVisible();
    await page.keyboard.press("End");
    await expect(h1(page)).toHaveText("Your usual week: 4 workouts, 4\u00a0h\u00a040.");
    await expect(page.locator(".cap")).toContainText("67 sets");
    await expect(page.locator("#week-title")).toHaveCount(0);
    const box = (await knob(page).boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.85, box.y + box.height * 0.45);
    await expect(h1(page)).toHaveText(/^\d+ minutes a week keeps it lit, with \d+ sets? to spare\.$/);
    await expect(knob(page)).toHaveAttribute("aria-valuetext", /^\d+ minutes$/);
  });

  for (const { name, ...size } of [SIZES[0]!, SIZES[1]!, SIZES[4]!])
    test(`keeps the knob under the finger at every minute, on a ${name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/");
      await knob(page).focus();
      await page.keyboard.press("Home");
      const places = new Set<number>();
      for (let last = ""; ;) {
        const now = (await knob(page).getAttribute("aria-valuetext"))!;
        if (now === last) break;
        last = now;
        places.add(Math.round(await knob(page).evaluate((e) => e.getBoundingClientRect().top + scrollY)));
        await page.keyboard.press("ArrowRight");
      }
      expect([...places]).toHaveLength(1);
    });

  test("keeps the knob, the workouts and the date for the next visit", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Workouts a week").selectOption("2");
    await page.getByLabel("Last day of the short weeks").fill("2027-02-14");
    await expect(h1(page)).toHaveText(/^Two workouts of up to \d+ minutes keep it lit\.$/);
    await expect(page.locator(".workout")).toHaveCount(2);
    await expect(page.locator("main .lead").first()).toContainText("10 workouts to go until 14 February.");
    await page.reload();
    await expect(h1(page)).toHaveText(/^Two workouts/);
    await expect(page.locator(".date")).toContainText("14 February");
    await page.getByLabel("Last day of the short weeks").fill("2027-01-01");
    await expect(page.locator("main .lead").first()).toContainText("The short weeks are over");
    await expect(page.locator(".controls .lead")).not.toContainText("No time until");
  });

  test("opens a lift in place, and follows the lifter's own choice", async ({ page }) => {
    await page.goto("/");
    const squat = row(page, "Squat (Barbell)");
    await squat.getByRole("button").first().click();
    await expect(squat.locator("q")).toContainText("One hard set. Match 6 reps or beat them, at your usual weight");
    await squat.getByRole("button", { name: "Leave it out" }).click();
    await expect(squat).toHaveCount(0);
    await expect(page.locator(".resting")).toContainText("Squat");
    await expect(h1(page), "another lift takes over").toHaveText(PILOT);
    await page.getByRole("button", { name: "Keep it: Squat (Barbell)" }).click();
    await expect(squat).toBeVisible();
    await expect(page.locator(".row").first()).toContainText("Squat");
  });

  test("shows the same lifter three weeks later, with a lift that slipped", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "See it after three short weeks" }).click();
    await expect(h1(page)).toHaveText("Week 3: Bent Over Row slipped, so it gets one more set.");
    await expect(page.locator(".controls .lead")).toContainText(
      "The usual set is 70\u00a0kg × 8, and the last two were 70\u00a0kg × 6 and 70\u00a0kg × 5.",
    );
    await expect(row(page, "Bent Over Row")).toContainText("2 hard sets");
    await expect(row(page, "Bent Over Row")).toContainText("slipped");
    await expect(row(page, "Bench Press")).toContainText("holding");
    await page.getByRole("button", { name: "Back to the day before" }).click();
    await expect(h1(page)).toHaveText(PILOT);
  });

  for (const key of ["End", "Home"])
    test(`tells that story from the small week, with the knob left at its ${key.toLowerCase()}`, async ({ page }) => {
      await page.goto("/");
      await expect(h1(page)).toHaveText(PILOT);
      await page.getByRole("slider").focus();
      for (let i = 0; i < 40; i++) await page.keyboard.press(key === "End" ? "ArrowUp" : "ArrowDown");
      await expect(h1(page)).not.toHaveText(PILOT);
      await page.getByRole("button", { name: "See it after three short weeks" }).click();
      await expect(h1(page)).toHaveText("Week 3: Bent Over Row slipped, so it gets one more set.");
    });

  test("plans only what is left of this week, when asked", async ({ page }) => {
    await page.goto("/");
    await expect(h1(page)).toHaveText(PILOT);
    await page.getByLabel("Workouts a week").selectOption({ label: "once more this week" });
    await expect(h1(page)).toHaveText(/^(\d+ minutes finish your week|Every muscle has had its sets this week)\.$/);
    await expect(page.locator(".controls .lead")).toContainText("In the last seven days this lifter's");
    await expect(page.getByLabel("Last day of the short weeks")).toHaveCount(0);
    await page.getByLabel("Workouts a week").selectOption({ label: "once a week" });
    await expect(h1(page)).toHaveText(PILOT);
  });

  test("shows how the lifts came out of earlier light weeks", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".proof")).toContainText(/In \d+ stretches of four weeks or more/);
    await expect(page.locator(".light li")).toHaveCount(4);
    await expect(page.locator(".light .low")).toHaveCount(1);
  });

  test("passes the accessibility rules, closed and open, on every page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "See it after three short weeks" }).click();
    for (const open of [false, true]) {
      if (open) await page.locator(".line").nth(2).click();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html.slice(0, 90))])).toEqual([]);
    }
    for (const path of ["/method.html", "/privacy.html"]) {
      await page.goto(path);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    }
  });

  test("says what happened when Hevy wasn't connected", async ({ page }) => {
    await page.goto("/?sign-in=declined");
    await expect(page.getByRole("alert")).toContainText("access was declined");
    expect(new URL(page.url()).search).toBe("");
  });
});

test.describe("with movement", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });
  test("opens on the whole week burning, then turns itself down without moving the page", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { shift: number };
      w.shift = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number }[]) w.shift += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    await expect(page.locator(".cap")).toContainText("67 sets");
    await expect(page.locator(".cap")).toContainText("6 sets");
    await expect(knob(page)).toHaveAttribute("aria-valuetext", /the pilot light$/);
    expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.1);
  });
});

test.describe("a connected account", () => {
  const now = Date.now();
  type Row = [title: string, sets: number, kg: number | null, reps: number];
  const workout = (ago: number, title: string, lifts: Row[], minutes = 60) => ({
    id: `${title}${ago}`,
    title,
    start_time: new Date(now - ago * DAY).toISOString(),
    end_time: new Date(now - ago * DAY + minutes * 60_000).toISOString(),
    exercises: lifts.map(([name, sets, kg, reps]) => ({
      title: name,
      exercise_template_id: name.startsWith("My ") ? name : id(name),
      sets: Array.from({ length: sets }, () => ({ type: "normal", weight_kg: kg, reps })),
    })),
  });
  const PUSH: Row[] = [
    ["Bench Press (Barbell)", 5, 80, 6],
    ["My calf thing", 3, 50, 12],
  ];
  const PULL: Row[] = [
    ["Bent Over Row (Barbell)", 5, 70, 8],
    ["Squat (Barbell)", 5, 100, 5],
  ];
  const log = [0, 1, 2, 3, 4, 5].flatMap((w) => [
    workout(2 + 7 * w, "Push", PUSH, 44),
    workout(4 + 7 * w, "Pull", PULL, 52),
  ]);
  interface Routine {
    id: string;
    title: string;
    notes?: string;
    exercises: {
      exercise_template_id: string;
      rest_seconds?: number | null;
      pinned_notes?: { content: string }[];
      sets?: { type: string; weight_kg: number; reps: number }[];
    }[];
  }
  interface Over {
    workouts?: object[];
    limit?: number;
    failAfter?: number;
    pages?: number;
    /** Answers a call to Hevy in place of the usual answers, when it returns true. */
    before?: (route: Route) => boolean;
  }

  async function connect(page: Page, over: Over = {}) {
    let connected = true;
    const routines: Routine[] = [
      { id: "r-pull", title: "Pull", exercises: [{ exercise_template_id: id("Squat (Barbell)"), rest_seconds: 180 }] },
    ];
    const writes: string[] = [];
    const asked: string[] = [];
    const events: object[] = [];
    await page.route("**/api/session", (r) =>
      r.fulfill({
        json: connected
          ? { connected, signIn: true, username: "ana", until: now + 3.6e6 }
          : { connected, signIn: true },
      }),
    );
    await page.route("**/auth/logout", (r) => ((connected = false), r.fulfill({ json: { connected } })));
    await page.route("**/api/hevy/**", (r) => {
      if (over.before?.(r)) return;
      const url = new URL(r.request().url());
      const method = r.request().method();
      const path = url.pathname.split("/hevy/")[1]!;
      const n = Number(url.searchParams.get("page"));
      const one = { page: 1, page_count: 1 };
      asked.push(`${method} ${path}`);
      if (method !== "GET") {
        writes.push(`${method} ${path}`);
        const { routine } = r.request().postDataJSON() as { routine: Routine };
        if (method === "PUT") {
          Object.assign(
            routines.find((x) => path.endsWith(x.id))!,
            routine,
          );
          return r.fulfill({ json: {} });
        }
        if (over.limit !== undefined && routines.length >= over.limit)
          return r.fulfill({ status: 403, json: { error: "routine-limit-exceeded", message: "Upgrade" } });
        routines.push({ ...routine, id: `new-${routines.length}` });
        return r.fulfill({ status: 201, json: {} });
      }
      if (path === "workouts") {
        if (over.failAfter && n > over.failAfter) return r.fulfill({ status: 404, json: {} });
        if (over.pages) {
          const workouts = Array.from({ length: 10 }, (_, i) => {
            const k = (n - 1) * 10 + i;
            return { ...workout(1 + k * 2.3, "Push", PUSH), id: `long${k}` };
          });
          return r.fulfill({ json: { page: n, page_count: over.pages, workouts } });
        }
        const all = over.workouts ?? log;
        const page_count = Math.ceil(all.length / 10);
        return r.fulfill({ json: { page: n, page_count, workouts: all.slice((n - 1) * 10, n * 10) } });
      }
      if (path === "workouts/events") return r.fulfill({ json: { ...one, events } });
      if (path === "user/info") return r.fulfill({ json: { data: { weight_unit: "kg" } } });
      if (path === "routines") return r.fulfill({ json: { ...one, routines } });
      return r.fulfill({
        json: {
          ...one,
          exercise_templates: [
            {
              id: "My calf thing",
              title: "My calf thing",
              type: "weight_reps",
              equipment: "machine",
              primary_muscle_group: "calves",
              secondary_muscle_groups: [],
              is_custom: true,
            },
          ],
        },
      });
    });
    await page.goto("/");
    await expect(page.getByText("ana", { exact: true })).toBeVisible();
    return { routines, writes, asked, events };
  }

  test("turns down the lifter's own week, with the exercises they made", async ({ page }) => {
    await connect(page);
    // Four sets and five lighter ones, with three for getting started, at 4 minutes each.
    await expect(h1(page)).toHaveText("48 minutes a week keeps it lit.");
    await expect(page.locator(".cap")).toContainText("4 sets");
    await expect(row(page, "My calf thing")).toContainText("Calves");
    await expect(row(page, "Squat (Barbell)")).toContainText("100\u00a0kg × 5");
    await expect(page.getByText("No lift of yours has had four light weeks yet.")).toBeVisible();
  });

  test("starts someone lighter who comes back after months", async ({ page }) => {
    await connect(page, {
      workouts: log.map((w) => ({
        ...w,
        start_time: new Date(Date.parse(w.start_time) - 120 * DAY).toISOString(),
        end_time: new Date(Date.parse(w.end_time) - 120 * DAY).toISOString(),
      })),
    });
    await expect(page.locator(".controls .lead")).toContainText(
      /^Your last ordinary weeks ended on \d+ \w+( \d+)?, with 2 workouts/,
    );
    await expect(row(page, "Squat (Barbell)")).toContainText("80\u00a0kg × 5");
    await row(page, "Squat (Barbell)").getByRole("button").first().click();
    await expect(row(page, "Squat (Barbell)")).toContainText("You last did 100\u00a0kg × 5");
  });

  test("says so when the usual week is already small", async ({ page }) => {
    await connect(page, { workouts: [0, 1, 2, 3].map((w) => workout(2 + 7 * w, "Push", PUSH, 30)) });
    await expect(page.locator(".controls .lead")).toContainText(
      "Your usual week is 1 workout and 30 minutes, so there is little to turn down.",
    );
  });

  test("saves one routine, only after showing what goes to Hevy", async ({ page }) => {
    const { routines, writes } = await connect(page);
    await page.getByRole("button", { name: "Save it in Hevy" }).click();
    await expect(page.locator(".preview")).toContainText(
      "This adds Pilot Light (4 exercises, 48 minutes) to your Hevy routines.",
    );
    await page.getByText("Read the notes that go with it").click();
    await expect(page.locator(".preview li")).toHaveCount(5);
    await expect(page.locator(".preview li").first()).toContainText(
      "The small week that keeps the big one alive, until ",
    );
    expect(writes).toEqual([]);
    await page.getByRole("button", { name: "Save 1 routine" }).click();
    await expect(page.getByRole("status")).toContainText("Saved. Pilot Light is in your Hevy routines.");
    await expect(page.getByRole("link", { name: "See it in Hevy" })).toHaveAttribute(
      "href",
      "https://hevy.com/routines",
    );
    expect(routines.map((r) => r.title)).toEqual(["Pull", "Pilot Light"]);
    const squat = routines[1]!.exercises.find((e) => e.exercise_template_id === id("Squat (Barbell)"))!;
    expect(squat.rest_seconds, "the rest time of their own routine").toBe(180);
    expect(squat.sets!.at(-1)).toMatchObject({ type: "normal", weight_kg: 100, reps: 5 });
    expect(squat.pinned_notes![0]!.content).toMatch(/^One hard set\. Match 5 reps or beat them/);
  });

  test("changes the saved routine the second time, instead of adding another", async ({ page }) => {
    const { routines, writes } = await connect(page);
    for (const key of ["Home", "End"]) {
      await knob(page).focus();
      await page.keyboard.press(key);
      if (key === "End") await page.keyboard.press("ArrowLeft");
      await page.getByRole("button", { name: "Save it in Hevy" }).click();
      await page.getByRole("button", { name: "Save 1 routine" }).click();
      await expect(page.getByRole("status")).toContainText("Saved.");
    }
    expect(routines).toHaveLength(2);
    expect(writes).toEqual(["POST routines", "PUT routines/new-1"]);
  });

  test("leaves alone a routine that only has the same name", async ({ page }) => {
    const { routines, writes } = await connect(page);
    routines.push({ id: "theirs", title: "Pilot Light", exercises: [{ exercise_template_id: id("Plank") }] });
    await page.getByRole("button", { name: "Save it in Hevy" }).click();
    await page.getByRole("button", { name: "Save 1 routine" }).click();
    await expect(page.getByRole("status")).toContainText("Saved.");
    expect(writes).toEqual(["POST routines"]);
    expect(routines.find((r) => r.id === "theirs")!.exercises).toHaveLength(1);
  });

  test("keeps one routine when the number of workouts changes, and names the one to delete", async ({ page }) => {
    const { routines, writes } = await connect(page);
    for (const n of ["2", "1"]) {
      await page.getByLabel("Workouts a week").selectOption(n);
      await page.getByRole("button", { name: "Save it in Hevy" }).click();
      await page.getByRole("button", { name: /^Save \d routines?$/ }).click();
      await expect(page.getByRole("status")).toContainText("Saved.");
    }
    expect(routines.map((r) => r.title)).toEqual(["Pull", "Pilot Light", "Pilot Light 2"]);
    expect(writes).toEqual(["POST routines", "POST routines", "PUT routines/new-1"]);
    await expect(page.getByRole("status")).toContainText("Pilot Light 2 is no longer part of it");
  });

  test("answers from the recent workouts while the older ones are still on their way", async ({ page }) => {
    let held: Route | undefined;
    await connect(page, {
      pages: 40,
      before: (r) => (r.request().url().includes("workouts?page=30") ? ((held = r), true) : false),
    });
    await expect(h1(page)).toHaveText(PILOT);
    await expect(page.getByRole("button", { name: "Save it in Hevy" })).toBeVisible();
    await expect(page.getByText(/^Still reading your older workouts, \d+%\.$/)).toBeVisible();
    await expect.poll(() => !!held).toBe(true);
    await held!.fulfill({ json: { page: 30, page_count: 40, workouts: [] } });
    await expect(page.getByText("Still reading")).toHaveCount(0);
  });

  test("explains Hevy's limit of four routines, and keeps count of what was saved", async ({ page }) => {
    await connect(page, { limit: 2 });
    await page.getByLabel("Workouts a week").selectOption("2");
    await page.getByRole("button", { name: "Save it in Hevy" }).click();
    await page.getByRole("button", { name: "Save 2 routines" }).click();
    await expect(page.getByRole("alert")).toContainText("Hevy's free plan holds four routines");
    await expect(page.getByRole("alert")).toContainText("1 routine was saved");
    await expect(page.getByRole("alert")).toContainText("or choose once a week, which needs a single routine");
  });

  test("follows each lift after the short workouts, without a reload, and proposes the extra set", async ({ page }) => {
    await page.clock.install({ time: now });
    const { events } = await connect(page);
    await expect(h1(page)).toHaveText("48 minutes a week keeps it lit.");
    const short = (ago: number, bench: number) =>
      workout(
        ago,
        "Pilot Light",
        [
          ["Bench Press (Barbell)", 1, 80, bench],
          ["Squat (Barbell)", 1, 100, 5],
        ],
        30,
      );
    const back = async () => {
      await page.clock.fastForward(60_000);
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    };
    events.push({ type: "updated", workout: short(1.5, 4) });
    await back();
    await expect(h1(page)).toHaveText("Week 1: Bench Press had a low day. The rest is holding.");
    events.push({ type: "updated", workout: short(0.5, 3) });
    await back();
    await expect(h1(page)).toHaveText("Week 1: Bench Press slipped, so it gets one more set.");
    await expect(row(page, "Bench Press")).toContainText("2 hard sets");
    await expect(page.getByRole("button", { name: "Update it in Hevy" })).toBeVisible();
  });

  test("finishes the week in a routine of its own, and leaves the other one alone", async ({ page }) => {
    // The pulling day of this week is still to come.
    const { routines } = await connect(page, { workouts: log.filter((_, i) => i !== 1) });
    await page.getByLabel("Workouts a week").selectOption({ label: "once more this week" });
    await expect(h1(page)).toHaveText(/^\d+ minutes finish your week\.$/);
    await expect(row(page, "Squat (Barbell)")).toBeVisible();
    await expect(row(page, "Bench Press")).toHaveCount(0);
    for (let time = 0; time < 2; time++) {
      await page.getByRole("button", { name: "Save it in Hevy" }).click();
      await page.getByRole("button", { name: "Save 1 routine" }).click();
      await expect(page.getByRole("status")).toContainText("Rest of the week is in your Hevy routines");
      await page.reload();
      await expect(page.getByRole("button", { name: "Save it in Hevy" })).toBeVisible();
    }
    expect(routines.filter((r) => r.title === "Rest of the week")).toHaveLength(1);
  });

  test("says so when the week holds everything already", async ({ page }) => {
    await connect(page);
    await page.getByLabel("Workouts a week").selectOption({ label: "once more this week" });
    await expect(h1(page)).toHaveText("Every muscle has had its sets this week.");
    await expect(page.locator(".controls .lead")).toContainText("Nothing of the usual week is left.");
    await expect(page.getByRole("button", { name: "Save it in Hevy" })).toHaveCount(0);
  });

  test("welcomes an account without workouts, and opens the example", async ({ page }) => {
    await connect(page, { workouts: [] });
    await expect(h1(page)).toHaveText("No workouts yet to turn down.");
    await page.getByRole("button", { name: "Open the example" }).click();
    await expect(page.locator(".row")).toHaveCount(6);
  });

  test("keeps what it has read when Hevy stops answering, and offers to try again", async ({ page }) => {
    await connect(page, { failAfter: 1, pages: 3 });
    await expect(page.getByRole("alert")).toContainText("Hevy stopped answering");
    await expect(h1(page)).toHaveText(PILOT);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  for (const [what, fail] of [
    [
      "is cut off on the way",
      (r: Route) => r.fulfill({ status: 200, contentType: "application/json", body: '{"page":2,"wor' }),
    ],
    ["never arrives", (r: Route) => r.abort("connectionreset")],
  ] as const)
    test(`asks again when an answer ${what}`, async ({ page }) => {
      let failed = 0;
      await connect(page, {
        pages: 3,
        before: (r) => (r.request().url().includes("workouts?page=2") && failed++ === 0 ? (void fail(r), true) : false),
      });
      await expect(h1(page)).toHaveText(PILOT);
      await expect.poll(() => page.evaluate(() => localStorage.getItem("pilot-light.who"))).toBe("ana");
      await expect(page.getByRole("alert")).toHaveCount(0);
      expect(failed).toBe(2);
    });

  test("starts a very big week at a ninth of its sets, and says why", async ({ page }) => {
    const names = [
      "Bench Press (Barbell)",
      "Bent Over Row (Barbell)",
      "Bicep Curl (Dumbbell)",
      "Lateral Raise (Dumbbell)",
    ];
    const big = [0, 1, 2, 3, 4].flatMap((w) =>
      [1, 3, 5].map((d) =>
        workout(
          d + 7 * w,
          "Upper",
          names.map((n): Row => [n, 7, 30, 10]),
          100,
        ),
      ),
    );
    await connect(page, { workouts: big });
    await expect(page.locator(".cap")).toContainText("10 sets");
    await expect(page.locator(".cap")).toContainText("instead of 84");
    await expect(page.locator(".controls .lead")).toContainText("keeps a ninth of the sets");
    await expect(page.locator(".row")).toHaveCount(4);
  });

  test("leads from the burner to the workout on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await connect(page);
    await page.getByRole("link", { name: "See the workout" }).click();
    await expect(page.locator("#week-title")).toBeInViewport();
  });

  test("waits for Hevy's limit on requests, and says so", async ({ page }) => {
    let refused = 0;
    await connect(page, {
      pages: 3,
      before: (r) =>
        r.request().url().includes("workouts?page=2") && refused++ < 2
          ? (void r.fulfill({ status: 429, json: {} }), true)
          : false,
    });
    await expect(page.getByRole("status")).toContainText("The rest of your history follows by itself");
    await expect(page.getByRole("status")).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(h1(page)).toHaveText(PILOT);
  });

  test("explains the minutes as a sum, for those who open it", async ({ page }) => {
    await connect(page);
    const count = page.locator(".count");
    await expect(count.locator("p")).toBeHidden();
    await count.getByText(/^How the \d+ minutes are counted$/).click();
    await expect(count.locator("p")).toHaveText(
      /^\d+ hard sets?, \d+ lighter sets? and the time of three more to get started make \d+ times [\d.]+ minutes\. /,
    );
    const text = (await count.locator("p").textContent())!;
    const [hard, lighter, times, each] = [...text.matchAll(/\d+(\.\d+)?/g)].map((m) => Number(m[0]));
    expect(hard! + lighter! + 3).toBe(times);
    const minutes = Number(/\d+/.exec((await count.locator("summary").textContent())!)![0]);
    expect(Math.abs(times! * each! - minutes)).toBeLessThan(2);
  });

  test("reads ten years of training with the burner already lit, and keeps it for the next visit", async ({ page }) => {
    const { asked } = await connect(page, { pages: 156 });
    await expect(page.locator(".hob")).toBeVisible({ timeout: 2000 });
    await expect(h1(page)).toHaveText(PILOT, { timeout: 15_000 });
    await expect.poll(() => asked.filter((a) => a === "GET workouts").length, { timeout: 15_000 }).toBe(156);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("pilot-light.who"))).toBe("ana");
    asked.length = 0;
    await page.reload();
    await expect(h1(page)).toHaveText(PILOT, { timeout: 2000 });
    await expect.poll(() => asked).toContain("GET workouts/events");
    expect(asked).not.toContain("GET workouts");
  });

  test("forgets everything on Disconnect, the choices included", async ({ page }) => {
    await connect(page);
    await page.getByLabel("Workouts a week").selectOption("2");
    await page.getByRole("button", { name: "Disconnect" }).click();
    await expect(page.getByText("Example", { exact: true })).toBeVisible();
    await expect(h1(page), "the page starts afresh").toHaveText(PILOT);
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
    const kept = await page.evaluate(
      () =>
        new Promise((done) => {
          const r = indexedDB.open("pilot-light");
          r.onsuccess = () => {
            const count = r.result.transaction("kept").objectStore("kept").count();
            count.onsuccess = () => done(count.result);
          };
        }),
    );
    expect(kept).toBe(0);
  });
});
