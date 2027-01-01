/** Writes the method and privacy pages from the rules in the code: node scripts/build_pages.ts */
import { writeFileSync } from "node:fs";
import { ALARM, LENGTH, LIGHT, USUAL, WARM } from "../src/core/evidence.ts";

const page = (name: string, description: string, body: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${name}, Pilot Light</title>
    <meta name="description" content="${description}" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="/page.css" />
  </head>
  <body>
    <header><a href="/">Pilot Light</a></header>
    <main>
${body}
    </main>
  </body>
</html>
`;
const study = (id: number, text: string) => `<a href="https://pubmed.ncbi.nlm.nih.gov/${id}/">${text}</a>`;

writeFileSync(
  "public/method.html",
  page(
    "Method",
    "How the smallest week is chosen from a Hevy log, how its minutes are counted, and what the studies and 67 published logs say.",
    `      <h1>How a week is turned down</h1>
      <p>Pilot Light starts from your last four weeks of ordinary training in Hevy: weeks with at least two thirds as many workouts as your busiest ones, so that a month of holidays doesn't pass for your usual one. It puts every one of those sets in a single list, the most useful first. The minutes you have decide how far down the list you go, so
      turning the knob up only ever adds.</p>

      <h2>Which sets come first</h2>
      <ol>
        <li><b>A short list of lifts that reaches every muscle you train, with none to spare.</b> Quads, chest, back, calves and abs each need a lift of their own, and helping in another one counts for nothing there. Shoulders, arms, glutes, hamstrings and lower back are also
        reached when they help in a bigger lift, which counts as half a set, as in the ${study(41343037, "largest review of weekly sets")}. A squat doesn't count for the hamstrings: in ${study(31230110, "ten weeks of squats")}, they didn't grow. When
        two lifts would do, the one you do more often stays, and a big lift counts double. A jump is only taken when nothing else trains the legs. This is the pilot light.
        Next to a big week, a set for a few lifts can be very little. The smallest dose that ${study(21131862, "one study")} tried was a ninth of the earlier one, and over 32 weeks it kept the muscle that young adults had gained, though not that of older ones. So when the list comes to less than half of
        a ninth, the week starts at a ninth, with one set each for the other lifts you do most.</li>
        <li><b>One more set for a lift that slipped.</b></li>
        <li><b>One set for each of your other lifts,</b> the ones you do most first.</li>
        <li><b>Second sets, then third ones,</b> up to your usual week.</li>
      </ol>
      <p>You can keep any lift or leave it out, and the list is made again around your choice. A muscle that gets less than one set a week isn't counted. Cardio stays out of it, and so does a workout that is only a run.</p>
      <p>Choose "once more this week" and the same list starts from what you have already done. A muscle with its sets in the last seven days is taken as fed, and the minutes go to the others.</p>

      <h2>Which weight</h2>
      <p>The one you already lift. For each exercise, the page takes your best set of every workout in those four weeks and picks the middle one: what you can do on an ordinary day. A single or a double is a test of
      strength, so a longer set is preferred. After six weeks or more without a lift, it starts again at 80% of that weight, because reviews
      find strength slipping ${study(23529287, "after about three weeks without training")}. Every big lift gets lighter sets before it: one, two from ${WARM.heavy} kg and for the first of the day, three from ${WARM.very} kg. They count in the minutes. Cleans, snatches and jerks come first of all, with two or three lighter sets of their own. Then the squat comes before the deadlift, and the row after both.</p>

      <h2>How long it takes</h2>
      <p>Hevy knows when each of your workouts began and ended. Pilot Light divides the minutes by the number of sets plus three, for getting started and moving around, and takes the median of your last 20 workouts. I
      fixed this rule on half of the lifters in a collection of logs that people have published, then tried it on the others. Over all ${LENGTH.workouts.toLocaleString("en")} workouts, the predicted length was within ${LENGTH.off}% of the real one half of
      the time. For short ones of six to twelve sets, like those written here, it was within ${LENGTH.short.off}%, or ${LENGTH.short.minutes} minutes.</p>

      <h2>When a lift has slipped</h2>
      <p>Each time you do the short workout, your best set is compared with the usual one. Low means at least 5% under it, which is about two reps fewer at the same weight. One low day says nothing. Two in a row, and the lift
      gets one more set, which it keeps until the short weeks are over. I tried the same alarm on ${ALARM.people} people who were training as usual, when it should stay silent, counting only the first hard set of each day, as in a short
      workout. Over six weeks it rang for ${ALARM.rang}% of their lifts. A false alarm costs one set.</p>

      <h2>What the studies and the logs say</h2>
      <p>A ${study(33629972, "2021 review")} concludes that younger adults can keep their strength and muscle for up to 32 weeks with one session a week and one set per exercise, as long as the weight stays heavy. Older
      adults may need two sessions and two or three sets to keep their muscle, so past 60 it is worth setting the page to twice a week and turning the knob further up. Among ${study(21873897, "14 professional soccer players")}, one session a week
      kept the strength won before the season for 12 weeks, and one every second week didn't.</p>
      <p>I found no study that followed experienced lifters on this little for months, so I looked at what happened to people who log. In the logs of ${LIGHT.people} of them, a lift sometimes got half of its usual sets or fewer for four
      weeks. Here is how often its best set of the last two of them, or of the two weeks after, came within 5% of the best one before.</p>
      <div class="wide"><table>
        <thead><tr><th scope="col">Four weeks with</th><th scope="col">Lifts</th><th scope="col">Sets a week</th><th scope="col">Within 5% of the best before</th></tr></thead>
        <tbody>
          <tr><th scope="row">The usual sets</th><td>${USUAL.lifts.toLocaleString("en")}</td><td>4.5</td><td><b>${USUAL.held}%</b></td></tr>
          <tr><th scope="row">Half of them or fewer</th><td>${LIGHT.lifts}</td><td>2</td><td><b>${LIGHT.held}%</b></td></tr>
        </tbody>
      </table></div>
      <p>Those lifts still got about two sets a week. The smallest week here goes below that: one set for a few lifts, while the others rest. So the figure shows what less training did, and it isn't a forecast for this week.</p>
      <p>Most lifts hold, and a few slip that would have held. That is why the page watches each one instead of giving everybody more sets to be safe. It also looks for such weeks in your own log, and shows you how each lift came out of them. If fewer than seven in ten held, the page says so, and suggests a little more time.</p>

      <h2>What gets saved in Hevy</h2>
      <p>A routine named Pilot Light, or two or three with a number, with the rest times of your own routines and a note on each exercise. Saving again updates the same routines. Your own routines are never changed, so the day you have time again,
      they are where you left them.</p>`,
  ),
);

writeFileSync(
  "public/privacy.html",
  page(
    "Privacy",
    "What Pilot Light reads from Hevy, where it goes and how to remove it.",
    `      <h1>Your log stays in your browser</h1>
      <p>Pilot Light is an independent companion for Hevy, run by Marc Donovici in France. It is not made or endorsed by Hevy.</p>
      <h2>What it reads from Hevy, and why</h2>
      <ul>
        <li><b>Workouts</b>, to know your usual week, your weights and your pace.</li>
        <li><b>Exercises</b>, for the muscles of the ones that you made yourself.</li>
        <li><b>Routines</b>, to keep your rest times and to find the routines it saved before. It adds and changes only its own, when you press Save.</li>
        <li><b>Your username and weight unit</b>, to show them.</li>
      </ul>
      <h2>Where it is kept</h2>
      <p>Everything is worked out in your browser, and your workouts are stored there so that the next visit is quick. So are the minutes, the date and your choices. The server signs you in and passes your requests to Hevy without storing
      them. Your sign-in is kept in an encrypted cookie that only this server can read. It ends 90 days after your last visit to the page.</p>
      <p>There are no ads, no analytics and no artificial intelligence service. Nothing is shared with anyone, and the workouts of connected accounts are never put together. The figures on the method page come from files that lifters have put on GitHub themselves. The site runs on Cloudflare.</p>
      <h2>How to remove it</h2>
      <p>Press Disconnect. That deletes the workouts and your choices from this browser, and the sign-in cookie. You can also end the access from Hevy, under Settings, in Apps and AI plugins. Routines that you saved stay in
      Hevy until you delete them there.</p>
      <h2>Your rights</h2>
      <p>Pilot Light relies on your consent, which you give when you connect and take back when you disconnect. For a question or a request under the GDPR, write through
      <a href="https://github.com/Marc-Dvci">GitHub</a>. You can also complain to the <a href="https://www.cnil.fr/en">CNIL</a>.</p>`,
  ),
);
console.log("method.html, privacy.html");
