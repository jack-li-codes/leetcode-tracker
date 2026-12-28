import Foundation
import UserNotifications

struct ReminderRequest: Equatable {
    var hour: Int
    var minute: Int
    var dueToday: Int
    var overdue: Int

    var formattedTime: String {
        "\(String(format: "%02d", hour)):\(String(format: "%02d", minute))"
    }
}

protocol NotificationScheduling {
    func scheduleDailyReminder(_ request: ReminderRequest) async throws
    func cancelDailyReminder()
}

struct LocalNotificationScheduler: NotificationScheduling {
    private let center: UNUserNotificationCenter
    private let identifier = "daily-leet-reminder"

    init(center: UNUserNotificationCenter = .current()) {
        self.center = center
    }

    func scheduleDailyReminder(_ request: ReminderRequest) async throws {
        let granted = try await center.requestAuthorization(options: [.alert, .sound, .badge])
        guard granted else { return }

        let content = UNMutableNotificationContent()
        content.title = "LeetCode review"
        content.body = "\(request.dueToday) due today, \(request.overdue) overdue"
        content.sound = .default

        var dateComponents = DateComponents()
        dateComponents.hour = request.hour
        dateComponents.minute = request.minute

        let trigger = UNCalendarNotificationTrigger(dateMatching: dateComponents, repeats: true)
        let notificationRequest = UNNotificationRequest(
            identifier: identifier,
            content: content,
            trigger: trigger
        )

        center.removePendingNotificationRequests(withIdentifiers: [identifier])
        try await center.add(notificationRequest)
    }

    func cancelDailyReminder() {
        center.removePendingNotificationRequests(withIdentifiers: [identifier])
    }
}

struct NoopNotificationScheduler: NotificationScheduling {
    func scheduleDailyReminder(_ request: ReminderRequest) async throws {}
    func cancelDailyReminder() {}
}
