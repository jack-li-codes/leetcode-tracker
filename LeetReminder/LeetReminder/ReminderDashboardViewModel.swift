import Foundation
import Combine
import WidgetKit

@MainActor
final class ReminderDashboardViewModel: ObservableObject {
    @Published private(set) var snapshot: ReviewSnapshot?
    @Published private(set) var counts = ScheduleCounts()
    @Published private(set) var scheduledMessage: String?
    @Published private(set) var syncStatus: String?
    @Published private(set) var isSyncing = false
    @Published private(set) var discoveredTracker: DiscoveredTracker?
    @Published var baseURLString: String {
        didSet {
            configurationStore.saveBaseURLString(baseURLString)
        }
    }
    @Published var bearerToken: String = ""
    @Published var notificationsEnabled: Bool {
        didSet {
            UserDefaults.standard.set(notificationsEnabled, forKey: Self.notificationsEnabledKey)
            scheduleReminderIfNeeded()
        }
    }
    @Published var reminderTime: Date {
        didSet {
            UserDefaults.standard.set(reminderTime, forKey: Self.reminderTimeKey)
            scheduleReminderIfNeeded()
        }
    }

    private let snapshotStore: SnapshotStoring
    private let notificationScheduler: NotificationScheduling
    private let configurationStore: SyncConfigurationStore
    private let tokenStore: TokenStoring
    private let snapshotClient: LANSnapshotClient
    private let trackerDiscovery: TrackerDiscovering
    private static let notificationsEnabledKey = "notificationsEnabled"
    private static let reminderTimeKey = "reminderTime"

    init(
        snapshotStore: SnapshotStoring,
        notificationScheduler: NotificationScheduling,
        configurationStore: SyncConfigurationStore? = nil,
        tokenStore: TokenStoring? = nil,
        snapshotClient: LANSnapshotClient? = nil,
        trackerDiscovery: TrackerDiscovering? = nil,
        defaults: UserDefaults = .standard
    ) {
        let configurationStore = configurationStore ?? SyncConfigurationStore()
        let tokenStore = tokenStore ?? KeychainTokenStore()
        let trackerDiscovery = trackerDiscovery ?? BonjourDiscovery()
        self.snapshotStore = snapshotStore
        self.notificationScheduler = notificationScheduler
        self.configurationStore = configurationStore
        self.tokenStore = tokenStore
        self.snapshotClient = snapshotClient ?? LANSnapshotClient(tokenStore: tokenStore)
        self.trackerDiscovery = trackerDiscovery
        baseURLString = configurationStore.loadBaseURLString()
        bearerToken = (try? tokenStore.loadToken()) ?? ""
        notificationsEnabled = defaults.object(forKey: Self.notificationsEnabledKey) as? Bool ?? true
        reminderTime = defaults.object(forKey: Self.reminderTimeKey) as? Date
            ?? Calendar.current.date(from: DateComponents(hour: 9, minute: 0))
            ?? Date()

        self.trackerDiscovery.onUpdate = { [weak self] tracker in
            Task { @MainActor in
                await self?.handleDiscoveryUpdate(tracker)
            }
        }
    }

    var readyItems: [ReviewItem] {
        snapshot?.readyItems.sorted { $0.due < $1.due } ?? []
    }

    var upcomingItems: [ReviewItem] {
        snapshot?.upcomingItems.sorted { $0.due < $1.due } ?? []
    }

    func load() async {
        trackerDiscovery.start()

        if let cached = try? snapshotStore.loadSnapshot() {
            apply(cached)
            syncStatus = status(for: cached)
        } else {
            syncStatus = "No cached snapshot."
        }

        await syncWhenActive()
    }

    func loadMockSnapshot() {
        let mock = ReviewSnapshot.mock()
        try? snapshotStore.saveSnapshot(mock)
        apply(mock)
        syncStatus = "Showing mock data."
    }

    func syncNow() async {
        guard persistTokenIfNeeded() else { return }

        guard let baseURL = selectedBaseURL() else {
            syncStatus = "Enter a valid base URL."
            return
        }

        isSyncing = true
        defer { isSyncing = false }

        if await sync(from: baseURL) {
            return
        }
        syncStatus = "Sync failed. Cached snapshot preserved."
    }

    func appDidBecomeActive() async {
        if snapshot == nil, let cached = try? snapshotStore.loadSnapshot() {
            apply(cached)
            syncStatus = status(for: cached)
        }

        await syncWhenActive()
    }

    private func syncWhenActive() async {
        guard !bearerToken.isEmpty else { return }
        guard persistTokenIfNeeded() else { return }

        isSyncing = true
        defer { isSyncing = false }

        if let discoveredBaseURL = discoveredTracker?.baseURL,
           await sync(from: discoveredBaseURL) {
            return
        }

        trackerDiscovery.stop()
        discoveredTracker = nil
        trackerDiscovery.start()

        if let rediscoveredBaseURL = await waitForDiscoveredBaseURL(),
           await sync(from: rediscoveredBaseURL) {
            return
        }

        if let manualBaseURL = SyncConfiguration(baseURLString: baseURLString).baseURL,
           await sync(from: manualBaseURL) {
            if let snapshot {
                syncStatus = "\(status(for: snapshot)) Using manual host."
            }
            return
        }

        syncStatus = "Sync failed. Cached snapshot preserved."
    }

    private func persistTokenIfNeeded() -> Bool {
        do {
            try tokenStore.saveToken(bearerToken)
            return true
        } catch {
            syncStatus = "Token could not be saved."
            return false
        }
    }

    private func sync(from baseURL: URL) async -> Bool {
        do {
            let snapshot = try await snapshotClient.fetchSnapshot(from: baseURL)
            try snapshotStore.saveSnapshot(snapshot)
            configurationStore.saveLastSuccessfulSync(snapshot.generatedAt)
            apply(snapshot)
            syncStatus = status(for: snapshot)
            return true
        } catch {
            return false
        }
    }

    private func apply(_ snapshot: ReviewSnapshot) {
        self.snapshot = snapshot
        counts = snapshot.counts(on: .today())
        let shared = UserDefaults(suiteName: "group.io.github.jack-li-codes.leetreminder")
        shared?.set(counts.dueToday, forKey: "dueToday")
        shared?.set(counts.overdue, forKey: "overdue")
        shared?.set(Date(), forKey: "lastUpdated")
        WidgetCenter.shared.reloadAllTimelines()
        scheduleReminderIfNeeded()
    }

    private func selectedBaseURL() -> URL? {
        if let discoveredBaseURL = discoveredTracker?.baseURL {
            return discoveredBaseURL
        }

        return SyncConfiguration(baseURLString: baseURLString).baseURL
    }

    func handleDiscoveryUpdate(_ tracker: DiscoveredTracker?) async {
        discoveredTracker = tracker

        guard tracker != nil else {
            syncStatus = SyncConfiguration(baseURLString: baseURLString).baseURL == nil
                ? "Tracker not found."
                : "Using manual host."
            return
        }

        syncStatus = "Connected."
        if !bearerToken.isEmpty, !isSyncing {
            await syncNow()
        }
    }

    private func waitForDiscoveredBaseURL() async -> URL? {
        for _ in 0..<10 {
            if let baseURL = discoveredTracker?.baseURL {
                return baseURL
            }
            try? await Task.sleep(nanoseconds: 200_000_000)
        }
        return nil
    }

    private func status(for snapshot: ReviewSnapshot) -> String {
        switch snapshot.source {
        case .mock:
            return "Showing mock data."
        case .real:
            return "Last synced \(snapshot.generatedAt.formatted(date: .abbreviated, time: .shortened))."
        }
    }

    private func scheduleReminderIfNeeded() {
        guard notificationsEnabled, counts.dueToday + counts.overdue > 0 else {
            scheduledMessage = nil
            notificationScheduler.cancelDailyReminder()
            return
        }

        let components = Calendar.current.dateComponents([.hour, .minute], from: reminderTime)
        let request = ReminderRequest(
            hour: components.hour ?? 9,
            minute: components.minute ?? 0,
            dueToday: counts.dueToday,
            overdue: counts.overdue
        )

        Task {
            do {
                try await notificationScheduler.scheduleDailyReminder(request)
                scheduledMessage = "Reminder scheduled for \(request.formattedTime)."
            } catch {
                scheduledMessage = "Reminder could not be scheduled."
            }
        }
    }
}
