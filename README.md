# LeetCode Tracker

By [Jack Li](https://github.com/jack-li-codes)

A local coding practice tracker with spaced repetition and an iOS companion. The web app answers two separate questions. **Which problem should I revisit today?** And **am I solving it faster?**

[Review scheduler](lib/fsrs.ts) · [Analytics](lib/analytics-core.js) · [Snapshot query](lib/mobile-snapshot.js) · [Swift companion](LeetReminder/LeetReminder) · [Tests](tests)

## From one review to the next

1. Add a problem to the solution tracker and record notes.
2. Time a review if you want to measure speed. Rate recall as Again, Hard, Good or Easy.
3. The FSRS library calculates the next due date. SQLite stores the rating, schedule and optional solve time.
4. Compare your overall median with the most recent 30 timed attempts. Untimed attempts still count toward recall statistics.

The schedule uses recall ratings independently of the timer. For example, pausing to write a careful explanation can lengthen a solve without reducing the next review interval.

## Design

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

**Choosing the right due date.** A second review can move a problem's due date earlier. Selecting the largest due date would keep the wrong schedule. The [snapshot query](lib/mobile-snapshot.js) ranks reviews per problem by review timestamp and breaks ties by review ID. A card with no history keeps its own due date.

**Keeping reminders available.** The [iOS view model](LeetReminder/LeetReminder/ReminderDashboardViewModel.swift) keeps the last successful snapshot when a refresh fails. The app shares counts with the widget using an App Group. The mobile endpoint omits notes and solution details.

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
