# Pilot Light

[![tests](https://github.com/Marc-Dvci/pilot-light/actions/workflows/tests.yml/badge.svg)](https://github.com/Marc-Dvci/pilot-light/actions/workflows/tests.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-10161c)](LICENSE)
[![open the app](https://img.shields.io/badge/open-pilot--light--hevy.pages.dev-0b62c4)](https://pilot-light-hevy.pages.dev)

[![A gas burner with 67 blue flames, one for each weekly set. A knob turns it down until six sets and 50 minutes are left, then below that, where muscles go out, and back](docs/images/turn.gif)](https://pilot-light-hevy.pages.dev)

**Pilot Light turns your Hevy training down to the smallest week that still works every muscle, and watches each lift until you are back.**

[Open it](https://pilot-light-hevy.pages.dev) · [Method](https://pilot-light-hevy.pages.dev/method) · [How it works](#how-it-works) · [Run it](#run-it)

The baby is three weeks old, or the exams are in February, and four evenings a week at the gym are over for now. Many people stop completely, because nobody tells them how little would be enough to keep going. Pilot Light answers with a
number of minutes, from your own log: which few lifts still reach every muscle you train, at which weight, and how long that takes you.

Press Save and the workout is in Hevy. After each one, the page compares every lift with what it was before. Most hold. When one comes back low twice in a row, it gets one more set, and the others stay as they are. Your usual routines are never
touched, so the day you have time again they are where you left them.

It also helps in an ordinary week that got away from you. Choose "once more this week", and it plans only the muscles without a set in the last seven days. Miss leg day, and what you get is one short workout for your legs.

![Three weeks later: the row came back with 8, 6 and 5 reps, so it has slipped and gets a second set, while the other lifts are holding](docs/images/slipped.png)

## For judges

| Criterion (Utility) | Where it is answered |
|---|---|
| One problem, solved | A week too busy to train. You get a workout you can do on Monday, and a reason to come back to the page after it |
| Useful every week | "Once more this week" finishes any week that was cut short, from what you have already done ([`lately`](src/core/plan.ts)) |
| Quick to set up | Connect, Save, confirm. The page opens on the answer, and the knob is there for people who have less time, or more |
| Saves real time | The example goes from 4 h 40 a week to 50 minutes. In 35 published logs, the median week went from 237 minutes to 37 |
| Reliable | The minutes come from your own pace, and every rule was tried on 67 logs that lifters have put on GitHub ([`data/published.json`](data/published.json)). The page answers from your recent workouts while years of history still come in, and works without WebGL |
| Fit with Hevy | It reads what you did and gives back one routine, with your rest times and a note on each exercise ([`src/core/save.ts`](src/core/save.ts)) |

Open [pilot-light-hevy.pages.dev](https://pilot-light-hevy.pages.dev) and turn the knob. Without an account the page shows an example, and a link takes it three weeks further, when a lift has slipped. Press **Connect Hevy** to turn down your own week.

## How it works

1. The server signs you in with Hevy and passes your requests on. It stores nothing: the sign-in lives in an encrypted cookie in your browser, and so do your workouts.
2. Every set of your last four ordinary weeks goes into one list, the most useful first ([`src/core/plan.ts`](src/core/plan.ts)). A short list of lifts that reaches every muscle, with none to spare, opens it, and it never falls far below a ninth of your usual sets, the least that a study of keeping strength and muscle has tried. Then come the lifts that slipped, one set
   for each other lift, and second sets. The minutes decide how far down the list you go, so more time never takes a set away.
3. The weight is the one you already lift: the middle one of your best sets in those weeks ([`src/core/week.ts`](src/core/week.ts)). Every big lift gets lighter sets first, up to three for a heavy one. Olympic lifts open the workout, and the squat comes before the deadlift.
4. The length is your own pace, in minutes for each set, times the sets plus three for getting started. Over 10,165 published workouts, the predicted length was within 15% of the real one half of the time. For short workouts of six to twelve sets it was
   within 20%, or 9 minutes.
5. After each short workout, a best set at least 5% below the usual one is a low day. Two in a row are a slip ([`src/core/watch.ts`](src/core/watch.ts)), and the lift keeps its extra set until the short weeks are over. On people who trained as usual, the
   same alarm rang for 12% of lifts in six weeks.
6. The page also looks for the light weeks that your log already holds, and shows how each lift came out of them ([`src/core/light.ts`](src/core/light.ts)).

The [method page](https://pilot-light-hevy.pages.dev/method) has the studies behind it, and what happened to 459 lifts that went down to about two sets a week for four weeks, in 46 people's logs. Every figure is counted again from [`data/published.json`](data/published.json) when the page is built, and a test checks it.

The burner is a Blender render. One flame stands for each weekly set, and a small WebGL program draws them on top from the same camera ([`src/app/burner/gl.ts`](src/app/burner/gl.ts)).

| Hevy API | What it does here |
|---|---|
| OAuth | Connects the account, with read access to workouts and permission to add routines |
| `GET /v1/workouts`, `/v1/workouts/events` | The history once, then only the changes |
| `GET /v1/exercise_templates` | The muscles of the exercises you made |
| `GET`, `POST`, `PUT /v1/routines` | Your rest times, and the routine Pilot Light, with a note on every exercise |
| `GET /v1/user/info` | Shows weights in your unit |

## Run it

Node 22 or newer.

```sh
npm ci
npm run dev            # the page on the example, no keys: http://localhost:5173
```

With sign-in, create an app at [developers.hevy.com/apps](https://developers.hevy.com/apps) with `http://localhost:8787/auth/callback` as its redirect address and the permissions
`read-workout`, `modify-routine`, `read-exercise` and `read-profile`. Copy `.dev.vars.example` to `.dev.vars`, fill it in, then:

```sh
npm run build
npm start              # http://localhost:8787
```

## Tests

| Kind | Tests | What they cover |
|---|---|---|
| Unit | 129 | The usual week, the rest of a week, the lighter sets, the pace, the order of the sets, the watch, the light weeks, the routine for Hevy, the words. For any log, more minutes never take a set away, and the pilot light reaches every muscle with no useless lift |
| Integration | 24 | Sign-in, the encrypted session, the short list of Hevy calls the server passes on |
| Browser | 42 | The built page at five sizes, a knob that never moves under the finger, saving and saving again, a lift that slips, a routine that only shares the name, answers lost on the way, Hevy's limit of four routines, a ten-year history, axe-core accessibility rules |

`npm test` runs the first two in a new random order, with the coverage of `src/core`. `npm run test:e2e` runs the third.

## Layout

- `src/core/` from a workout to the short week, the watch and the routine
- `src/app/` the page, with the burner in `src/app/burner/`
- `src/hevy/` the calls to Hevy, `worker/` sign-in and relay on Cloudflare Pages
- `data/` Hevy's 452 built-in exercises and their muscles, the counts from the published logs, `scripts/` the method and privacy pages

## Licence

[MIT](LICENSE). Pilot Light is an independent companion for Hevy.
