import XCTest
@testable import LeetReminder

final class MilestoneOneTests: XCTestCase {
    func testMockSnapshotCountsUseDateOnlyBoundaries() {
        let today = DateOnly(year: 2026, month: 8, day: 28)
        let snapshot = ReviewSnapshot.mock(today: today)

        XCTAssertEqual(snapshot.counts(on: today), ScheduleCounts(dueToday: 1, overdue: 1, upcoming: 1))
    }

    func testCachedSnapshotPersists() throws {
        let fileURL = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString)
            .appendingPathExtension("json")
        let store = SnapshotStore(fileURL: fileURL)
        let snapshot = ReviewSnapshot.mock(today: DateOnly(year: 2026, month: 8, day: 28))

        try store.saveSnapshot(snapshot)

        XCTAssertEqual(try store.loadSnapshot(), snapshot)
    }

    func testValidRealSnapshotDecodes() throws {
        let data = Data(
            """
            {
              "generatedAt": "2026-08-28T22:45:00-04:00",
              "cards": [
                { "id": "1", "title": "Two Sum", "due": "2026-08-27" }
              ]
            }
            """.utf8
        )
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601

        let snapshot = try decoder.decode(ReviewSnapshot.self, from: data)

        XCTAssertEqual(snapshot.source, .real)
        XCTAssertEqual(snapshot.cards, [
            ReviewItem(id: "1", title: "Two Sum", due: DateOnly(year: 2026, month: 8, day: 27))
        ])
    }

    func testInvalidDateDoesNotDecode() {
        let data = Data(
            """
            {
              "generatedAt": "2026-08-28T22:45:00-04:00",
              "cards": [
                { "id": "1", "title": "Two Sum", "due": "2026-02-31" }
              ]
            }
            """.utf8
        )
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601

        XCTAssertThrowsError(try decoder.decode(ReviewSnapshot.self, from: data))
    }

    func testDuplicateIDsAreHandledDeterministically() throws {
        let data = Data(
            """
            {
              "generatedAt": "2026-08-28T22:45:00-04:00",
              "cards": [
                { "id": "2", "title": "Second", "due": "2026-08-29" },
                { "id": "1", "title": "First", "due": "2026-08-28" },
                { "id": "1", "title": "First duplicate", "due": "2026-08-30" }
              ]
            }
            """.utf8
        )
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601

        let snapshot = try decoder.decode(ReviewSnapshot.self, from: data)

        XCTAssertEqual(snapshot.cards.map(\.id), ["1", "2"])
        XCTAssertEqual(snapshot.cards.first?.title, "First")
    }

    @MainActor
    func testReminderTimeChangeSchedulesNotification() async {
        let scheduler = RecordingNotificationScheduler()
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        defaults.set(true, forKey: "notificationsEnabled")
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: InMemorySnapshotStore(snapshot: ReviewSnapshot.mock(today: .today())),
            notificationScheduler: scheduler,
            tokenStore: InMemoryTokenStore(),
            defaults: defaults
        )

        await viewModel.load()
        viewModel.reminderTime = Calendar.current.date(from: DateComponents(hour: 7, minute: 45))!
        try? await Task.sleep(nanoseconds: 100_000_000)

        XCTAssertEqual(scheduler.requests.last?.hour, 7)
        XCTAssertEqual(scheduler.requests.last?.minute, 45)
    }

    @MainActor
    func testDisablingNotificationsCancelsReminder() async {
        let scheduler = RecordingNotificationScheduler()
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        defaults.set(true, forKey: "notificationsEnabled")
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: InMemorySnapshotStore(snapshot: ReviewSnapshot.mock(today: .today())),
            notificationScheduler: scheduler,
            tokenStore: InMemoryTokenStore(),
            defaults: defaults
        )

        await viewModel.load()
        viewModel.notificationsEnabled = false

        XCTAssertTrue(scheduler.didCancel)
    }
}

final class MilestoneTwoTests: XCTestCase {
    @MainActor
    func testSuccessfulSyncReplacesCachedSnapshotAndRebuildsNotification() async {
        let oldSnapshot = ReviewSnapshot.mock(today: DateOnly(year: 2026, month: 8, day: 28))
        let newSnapshot = ReviewSnapshot(
            generatedAt: Date(timeIntervalSince1970: 1_788_000_000),
            cards: [
                ReviewItem(id: "99", title: "Recover BST", due: DateOnly.today())
            ],
            source: .real
        )
        let snapshotStore = InMemorySnapshotStore(snapshot: oldSnapshot)
        let tokenStore = InMemoryTokenStore(token: "secret")
        let scheduler = RecordingNotificationScheduler()
        let client = LANSnapshotClient(
            tokenStore: tokenStore,
            httpClient: StubHTTPClient.success(snapshot: newSnapshot)
        )
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        defaults.set(true, forKey: "notificationsEnabled")
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: snapshotStore,
            notificationScheduler: scheduler,
            configurationStore: SyncConfigurationStore(defaults: defaults),
            tokenStore: tokenStore,
            snapshotClient: client,
            defaults: defaults
        )

        await viewModel.load()
        viewModel.baseURLString = "http://localhost:3000"
        viewModel.bearerToken = "secret"
        await viewModel.syncNow()
        try? await Task.sleep(nanoseconds: 100_000_000)

        XCTAssertEqual(snapshotStore.snapshot, newSnapshot)
        XCTAssertEqual(viewModel.snapshot, newSnapshot)
        XCTAssertEqual(scheduler.requests.last?.dueToday, 1)
        XCTAssertEqual(scheduler.requests.last?.overdue, 0)
    }

    @MainActor
    func testInvalidAuthenticationDoesNotOverwriteCache() async {
        await assertFailedSyncPreservesCache(httpClient: StubHTTPClient.status(401))
    }

    @MainActor
    func testMalformedJSONDoesNotOverwriteCache() async {
        await assertFailedSyncPreservesCache(httpClient: StubHTTPClient.data(Data("{".utf8), statusCode: 200))
    }

    @MainActor
    func testInvalidDateDoesNotOverwriteCache() async {
        await assertFailedSyncPreservesCache(
            httpClient: StubHTTPClient.data(
                Data(
                    """
                    {
                      "generatedAt": "2026-08-28T22:45:00-04:00",
                      "cards": [{ "id": "1", "title": "Two Sum", "due": "2026-13-01" }]
                    }
                    """.utf8
                ),
                statusCode: 200
            )
        )
    }

    @MainActor
    func testNetworkFailurePreservesOldSnapshot() async {
        await assertFailedSyncPreservesCache(httpClient: StubHTTPClient.failure(URLError(.notConnectedToInternet)))
    }

    @MainActor
    private func assertFailedSyncPreservesCache(httpClient: SnapshotHTTPClient) async {
        let oldSnapshot = ReviewSnapshot.mock(today: DateOnly(year: 2026, month: 8, day: 28))
        let snapshotStore = InMemorySnapshotStore(snapshot: oldSnapshot)
        let tokenStore = InMemoryTokenStore(token: "secret")
        let scheduler = RecordingNotificationScheduler()
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        defaults.set(true, forKey: "notificationsEnabled")
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: snapshotStore,
            notificationScheduler: scheduler,
            configurationStore: SyncConfigurationStore(defaults: defaults),
            tokenStore: tokenStore,
            snapshotClient: LANSnapshotClient(tokenStore: tokenStore, httpClient: httpClient),
            defaults: defaults
        )

        await viewModel.load()
        viewModel.baseURLString = "http://localhost:3000"
        viewModel.bearerToken = "secret"
        await viewModel.syncNow()

        XCTAssertEqual(snapshotStore.snapshot, oldSnapshot)
        XCTAssertEqual(viewModel.snapshot, oldSnapshot)
    }
}

final class MilestoneThreeTests: XCTestCase {
    func testBonjourDiscoveredTrackerBuildsBaseURL() {
        let url = DiscoveredTracker.makeBaseURL(host: "LeetTracker.local.", port: 3000)

        XCTAssertEqual(url?.absoluteString, "http://LeetTracker.local:3000")
    }

    @MainActor
    func testDiscoveredHostIsPreferredOverManualFallback() async {
        let discovery = FakeTrackerDiscovery()
        let tokenStore = InMemoryTokenStore(token: "secret")
        let snapshotStore = InMemorySnapshotStore(snapshot: nil)
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        var requestedURL: URL?
        let client = StubHTTPClient { request in
            requestedURL = request.url
            let snapshot = ReviewSnapshot(
                generatedAt: Date(timeIntervalSince1970: 1_788_000_000),
                cards: [ReviewItem(id: "1", title: "Two Sum", due: .today())],
                source: .real
            )
            let encoder = JSONEncoder()
            encoder.dateEncodingStrategy = .iso8601
            let response = HTTPURLResponse(
                url: request.url!,
                statusCode: 200,
                httpVersion: nil,
                headerFields: nil
            )!
            return (try encoder.encode(snapshot), response)
        }
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: snapshotStore,
            notificationScheduler: RecordingNotificationScheduler(),
            configurationStore: SyncConfigurationStore(defaults: defaults),
            tokenStore: tokenStore,
            snapshotClient: LANSnapshotClient(tokenStore: tokenStore, httpClient: client),
            trackerDiscovery: discovery,
            defaults: defaults
        )

        viewModel.baseURLString = "http://manual.local:3000"
        await viewModel.load()
        discovery.trigger(DiscoveredTracker(name: "LeetTracker", host: "auto.local", port: 3000))
        try? await Task.sleep(nanoseconds: 100_000_000)

        XCTAssertEqual(requestedURL?.absoluteString, "http://auto.local:3000/api/mobile/snapshot")
    }

    @MainActor
    func testDiscoveryFailureUsesManualFallback() async {
        let discovery = FakeTrackerDiscovery()
        let tokenStore = InMemoryTokenStore(token: "secret")
        let snapshotStore = InMemorySnapshotStore(snapshot: nil)
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        var requestedURL: URL?
        let client = StubHTTPClient { request in
            requestedURL = request.url
            return try await StubHTTPClient.success(
                snapshot: ReviewSnapshot(
                    generatedAt: Date(timeIntervalSince1970: 1_788_000_000),
                    cards: [ReviewItem(id: "1", title: "Two Sum", due: .today())],
                    source: .real
                )
            ).data(for: request)
        }
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: snapshotStore,
            notificationScheduler: RecordingNotificationScheduler(),
            configurationStore: SyncConfigurationStore(defaults: defaults),
            tokenStore: tokenStore,
            snapshotClient: LANSnapshotClient(tokenStore: tokenStore, httpClient: client),
            trackerDiscovery: discovery,
            defaults: defaults
        )

        viewModel.baseURLString = "http://manual.local:3000"
        await viewModel.load()
        discovery.trigger(nil)
        await viewModel.syncNow()

        XCTAssertEqual(requestedURL?.absoluteString, "http://manual.local:3000/api/mobile/snapshot")
    }

    @MainActor
    func testFailedAutomaticSyncPreservesCachedSnapshot() async {
        let oldSnapshot = ReviewSnapshot.mock(today: DateOnly(year: 2026, month: 8, day: 28))
        let tokenStore = InMemoryTokenStore(token: "secret")
        let discovery = FakeTrackerDiscovery()
        let snapshotStore = InMemorySnapshotStore(snapshot: oldSnapshot)
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: snapshotStore,
            notificationScheduler: RecordingNotificationScheduler(),
            configurationStore: SyncConfigurationStore(defaults: defaults),
            tokenStore: tokenStore,
            snapshotClient: LANSnapshotClient(
                tokenStore: tokenStore,
                httpClient: StubHTTPClient.failure(URLError(.cannotFindHost))
            ),
            trackerDiscovery: discovery,
            defaults: defaults
        )

        await viewModel.load()
        discovery.trigger(DiscoveredTracker(name: "LeetTracker", host: "auto.local", port: 3000))
        try? await Task.sleep(nanoseconds: 100_000_000)

        XCTAssertEqual(snapshotStore.snapshot, oldSnapshot)
        XCTAssertEqual(viewModel.snapshot, oldSnapshot)
    }

    func testTokenPersistsThroughTokenStoreAbstraction() throws {
        let tokenStore = InMemoryTokenStore()

        try tokenStore.saveToken("stable-secret")

        XCTAssertEqual(try tokenStore.loadToken(), "stable-secret")
    }

    @MainActor
    func testColdLaunchSuccessfulSync() async {
        let tokenStore = InMemoryTokenStore(token: "secret")
        let discovery = FakeTrackerDiscovery()
        let snapshotStore = InMemorySnapshotStore(snapshot: nil)
        let syncedSnapshot = ReviewSnapshot(
            generatedAt: Date(timeIntervalSince1970: 1_788_000_000),
            cards: [ReviewItem(id: "1", title: "Two Sum", due: .today())],
            source: .real
        )
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: snapshotStore,
            notificationScheduler: RecordingNotificationScheduler(),
            configurationStore: SyncConfigurationStore(defaults: UserDefaults(suiteName: UUID().uuidString)!),
            tokenStore: tokenStore,
            snapshotClient: LANSnapshotClient(
                tokenStore: tokenStore,
                httpClient: StubHTTPClient.success(snapshot: syncedSnapshot)
            ),
            trackerDiscovery: discovery
        )

        let loadTask = Task { await viewModel.load() }
        discovery.trigger(DiscoveredTracker(name: "LeetTracker", host: "auto.local", port: 3000))
        await loadTask.value

        XCTAssertEqual(snapshotStore.snapshot, syncedSnapshot)
    }

    @MainActor
    func testForegroundWithStillReachableTrackerSyncs() async {
        let oldSnapshot = ReviewSnapshot.mock(today: DateOnly(year: 2026, month: 8, day: 28))
        let newSnapshot = ReviewSnapshot(
            generatedAt: Date(timeIntervalSince1970: 1_788_000_000),
            cards: [ReviewItem(id: "42", title: "Trapping Rain Water", due: .today())],
            source: .real
        )
        let tokenStore = InMemoryTokenStore(token: "secret")
        let snapshotStore = InMemorySnapshotStore(snapshot: oldSnapshot)
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: snapshotStore,
            notificationScheduler: RecordingNotificationScheduler(),
            configurationStore: SyncConfigurationStore(defaults: UserDefaults(suiteName: UUID().uuidString)!),
            tokenStore: tokenStore,
            snapshotClient: LANSnapshotClient(tokenStore: tokenStore, httpClient: StubHTTPClient.success(snapshot: newSnapshot)),
            trackerDiscovery: FakeTrackerDiscovery()
        )

        await viewModel.load()
        await viewModel.handleDiscoveryUpdate(DiscoveredTracker(name: "LeetTracker", host: "auto.local", port: 3000))
        await viewModel.appDidBecomeActive()

        XCTAssertEqual(viewModel.snapshot, newSnapshot)
    }

    @MainActor
    func testForegroundBeforeBonjourResolutionDoesNotPrematurelyFail() async {
        let oldSnapshot = ReviewSnapshot.mock(today: DateOnly(year: 2026, month: 8, day: 28))
        let tokenStore = InMemoryTokenStore(token: "secret")
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: InMemorySnapshotStore(snapshot: oldSnapshot),
            notificationScheduler: RecordingNotificationScheduler(),
            configurationStore: SyncConfigurationStore(defaults: UserDefaults(suiteName: UUID().uuidString)!),
            tokenStore: tokenStore,
            snapshotClient: LANSnapshotClient(tokenStore: tokenStore, httpClient: StubHTTPClient.failure(URLError(.cannotFindHost))),
            trackerDiscovery: FakeTrackerDiscovery()
        )

        let activeTask = Task { await viewModel.appDidBecomeActive() }
        try? await Task.sleep(nanoseconds: 100_000_000)

        XCTAssertEqual(viewModel.snapshot, oldSnapshot)
        XCTAssertNotEqual(viewModel.syncStatus, "Sync failed. Cached snapshot preserved.")
        await activeTask.value
    }

    @MainActor
    func testStaleDiscoveredEndpointTriggersRediscovery() async {
        let tokenStore = InMemoryTokenStore(token: "secret")
        let discovery = FakeTrackerDiscovery()
        let snapshotStore = InMemorySnapshotStore(snapshot: ReviewSnapshot.mock())
        var requestedHosts: [String] = []
        let client = StubHTTPClient { request in
            requestedHosts.append(request.url?.host ?? "")
            if request.url?.host == "stale.local" {
                throw URLError(.cannotConnectToHost)
            }
            return try await StubHTTPClient.success(
                snapshot: ReviewSnapshot(
                    generatedAt: Date(timeIntervalSince1970: 1_788_000_000),
                    cards: [ReviewItem(id: "1", title: "Two Sum", due: .today())],
                    source: .real
                )
            ).data(for: request)
        }
        let viewModel = ReminderDashboardViewModel(
            snapshotStore: snapshotStore,
            notificationScheduler: RecordingNotificationScheduler(),
            configurationStore: SyncConfigurationStore(defaults: UserDefaults(suiteName: UUID().uuidString)!),
            tokenStore: tokenStore,
            snapshotClient: LANSnapshotClient(tokenStore: tokenStore, httpClient: client),
            trackerDiscovery: discovery
        )

        viewModel.bearerToken = ""
        discovery.trigger(DiscoveredTracker(name: "LeetTracker", host: "stale.local", port: 3000))
        try? await Task.sleep(nanoseconds: 100_000_000)
        viewModel.bearerToken = "secret"
        let activeTask = Task { await viewModel.appDidBecomeActive() }
        try? await Task.sleep(nanoseconds: 100_000_000)
        discovery.trigger(DiscoveredTracker(name: "LeetTracker", host: "fresh.local", port: 3000))
        await activeTask.value

        XCTAssertEqual(requestedHosts, ["stale.local", "fresh.local"])
        XCTAssertEqual(snapshotStore.snapshot?.source, .real)
    }
}

private final class InMemorySnapshotStore: SnapshotStoring {
    var snapshot: ReviewSnapshot?

    init(snapshot: ReviewSnapshot?) {
        self.snapshot = snapshot
    }

    func loadSnapshot() throws -> ReviewSnapshot? {
        snapshot
    }

    func saveSnapshot(_ snapshot: ReviewSnapshot) throws {
        self.snapshot = snapshot
    }
}

private final class InMemoryTokenStore: TokenStoring {
    var token: String?

    init(token: String? = nil) {
        self.token = token
    }

    func saveToken(_ token: String) throws {
        self.token = token
    }

    func loadToken() throws -> String? {
        token
    }
}

private struct StubHTTPClient: SnapshotHTTPClient {
    var handler: (URLRequest) async throws -> (Data, URLResponse)

    func data(for request: URLRequest) async throws -> (Data, URLResponse) {
        try await handler(request)
    }

    static func success(snapshot: ReviewSnapshot) -> StubHTTPClient {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        let data = try! encoder.encode(snapshot)
        return .data(data, statusCode: 200)
    }

    static func status(_ statusCode: Int) -> StubHTTPClient {
        .data(Data(), statusCode: statusCode)
    }

    static func data(_ data: Data, statusCode: Int) -> StubHTTPClient {
        StubHTTPClient { request in
            let response = HTTPURLResponse(
                url: request.url!,
                statusCode: statusCode,
                httpVersion: nil,
                headerFields: nil
            )!
            return (data, response)
        }
    }

    static func failure(_ error: Error) -> StubHTTPClient {
        StubHTTPClient { _ in throw error }
    }
}

private final class RecordingNotificationScheduler: NotificationScheduling {
    private(set) var requests: [ReminderRequest] = []
    private(set) var didCancel = false

    func scheduleDailyReminder(_ request: ReminderRequest) async throws {
        requests.append(request)
    }

    func cancelDailyReminder() {
        didCancel = true
    }
}

private final class FakeTrackerDiscovery: TrackerDiscovering {
    var onUpdate: ((DiscoveredTracker?) -> Void)?
    private(set) var didStart = false

    func start() {
        didStart = true
    }

    func stop() {}

    func trigger(_ tracker: DiscoveredTracker?) {
        onUpdate?(tracker)
    }
}
