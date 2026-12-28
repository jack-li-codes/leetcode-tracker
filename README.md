# LeetCode Tracker

A local practice tracker that schedules your next review and shows how your solve times change. Rate a problem on the web, then check what’s due from an iPhone or home screen widget.

[Jack Li](https://github.com/jack-li-codes) · TypeScript · Next.js · SQLite · SwiftUI · WidgetKit

<table>
  <tr>
    <td width="79%" align="center"><img src="docs/images/dashboard.png" alt="Dashboard with five problems due today, two overdue and 25 upcoming"></td>
    <td width="21%" align="center"><img src="docs/images/ios.png" alt="LeetReminder showing mock counts, daily reminder and problems ready for review"></td>
  </tr>
</table>

*The web demo uses synthetic practice history. The iPhone simulator shows the companion’s separate mock schedule.*

[Run locally](#try-the-web-app) · [iOS setup](#ios-preview) · [Solution tracker](docs/images/solutions.png) · [Tests](tests)

## A review in two steps

| 1. Rate recall | 2. Check progress |
| --- | --- |
| [![FSRS review queue with interval previews for four ratings](docs/images/schedule.png)](docs/images/schedule.png) | [![Analytics with median solve times, ratings and one problem’s history](docs/images/analytics.png)](docs/images/analytics.png) |
| Preview the next interval for each rating, from **Again** to **Easy**. The timer is optional. | Compare the last 30 timed reviews with your overall median, then inspect individual attempts. |

## Engineering decisions

**Separate recall from speed.** A careful explanation takes time even when the solution comes easily. The [review handler](lib/fsrs-review-persistence.js) passes the rating and review timestamp to the FSRS library, then saves the updated card and review record in one SQLite transaction. The [analytics code](lib/analytics-core.js) excludes untimed solves from the median while keeping their ratings.

**Find the latest review, even when a due date moves earlier.** Suppose two reviews in the same second schedule January 12 and then January 8. Choosing the largest due date would return January 12. The [snapshot query](lib/mobile-snapshot.js) ranks each problem’s reviews by timestamp and breaks ties by review ID. Cards without history keep their stored due date.

**Keep the phone useful offline.** The [snapshot endpoint](app/api/mobile/snapshot/route.ts) sends IDs, titles and dates. Notes stay on the computer. The [Swift app](LeetReminder/LeetReminder/ReminderDashboardViewModel.swift) keeps the last successful snapshot if a refresh fails and shares counts with the [widget](LeetReminder/LeetReminderWidget/LeetReminderWidget.swift) through an App Group.

<details>
<summary>Architecture diagram</summary>

```mermaid
flowchart LR
    Web[Next.js tracker] -->|Review rating| Scheduler[ts-fsrs]
    Scheduler -->|New schedule| DB[(SQLite)]
    Web -->|Notes and solve times| DB
    DB --> Stats[Analytics]
    DB -->|Read only| API[Snapshot API]
    API -->|Problem IDs, titles and dates| Phone[Swift companion]
    Phone --> Widget[WidgetKit]
```

</details>

## Try the web app

Use Node.js 22 LTS and npm. The native SQLite module may require a local compiler. Run these commands from the project root.

```sh
npm ci
npm test
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). Visit the home page to initialize the database. To try 49 sample problems, stop the server and run `node scripts/seed-pareto-problems.mjs` once, then restart. The importer refuses to overwrite a populated tracker.

For a production build on your machine, run `npm run build` and then `npm start`. Both web server commands bind to loopback. The tracker is single-user software without web account authentication. Keep it off the public internet.

## iOS preview

Open `LeetReminder/LeetReminder.xcodeproj` in Xcode. Run the debug app on an iOS simulator and select **Load Mock** for a sample schedule. For signing, choose unique bundle identifiers if needed and select your team. Set the same App Group in both entitlement files and both Swift references to `group.io.github.jack-li-codes.leetreminder`.

To try local sync, run `npm run reminder:setup` and restart the web server. Copy the token privately from `.env.local` to the simulator's secure field. Use `http://127.0.0.1:3000` and tap **Sync Now**. The app stores the token in Keychain. To replace it, run `npm run reminder:setup -- --force`, restart the server and update the simulator.

### Network limitations

The optional Bonjour prototype uses plain HTTP. It exposes the web UI on the network, and discovery does not verify the server identity. The bearer token protects only the snapshot endpoint. Use mock data or simulator loopback for demos. Physical-device LAN testing requires both the server's explicit trusted-LAN flag and the app's LEET_TRUSTED_LAN environment opt-in. Never use this mode on shared Wi-Fi or with personal records.

Keep the database, environment files, signing materials and Xcode user state out of Git. The repository contains no practice history.
