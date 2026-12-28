import WidgetKit
import SwiftUI

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> SimpleEntry {
        SimpleEntry(date: Date(), dueToday: 1, overdue: 10)
    }

    func getSnapshot(in context: Context, completion: @escaping (SimpleEntry) -> Void) {
        completion(loadEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SimpleEntry>) -> Void) {
        let entry = loadEntry()
        completion(Timeline(entries: [entry], policy: .never))
    }

    private func loadEntry() -> SimpleEntry {
        let shared = UserDefaults(suiteName: "group.io.github.jack-li-codes.leetreminder")

        return SimpleEntry(
            date: Date(),
            dueToday: shared?.integer(forKey: "dueToday") ?? 0,
            overdue: shared?.integer(forKey: "overdue") ?? 0
        )
    }
}

struct SimpleEntry: TimelineEntry {
    let date: Date
    let dueToday: Int
    let overdue: Int
}

struct LeetReminderWidgetEntryView: View {
    let entry: Provider.Entry

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("LeetCode")
                .font(.headline)

            Text("\(entry.dueToday) today · \(entry.overdue) overdue")
                .font(.caption)
        }
        .containerBackground(.fill.tertiary, for: .widget)
    }
}

struct LeetReminderWidget: Widget {
    let kind: String = "LeetReminderWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            LeetReminderWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("LeetCode Reviews")
        .description("Shows due and overdue LeetCode reviews.")
        .supportedFamilies([.accessoryRectangular])
    }
}

#Preview(as: .accessoryRectangular) {
    LeetReminderWidget()
} timeline: {
    SimpleEntry(date: Date(), dueToday: 1, overdue: 10)
}
