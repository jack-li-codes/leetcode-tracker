import Foundation

struct SyncConfiguration {
    var baseURLString: String

    var baseURL: URL? {
        let trimmed = baseURLString.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed), url.scheme != nil, url.host != nil else {
            return nil
        }
        return url
    }
}

struct SyncConfigurationStore {
    private let defaults: UserDefaults
    private let baseURLKey = "syncBaseURL"
    private let lastSuccessfulSyncKey = "lastSuccessfulSync"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    func loadBaseURLString() -> String {
        defaults.string(forKey: baseURLKey) ?? "http://localhost:3000"
    }

    func saveBaseURLString(_ value: String) {
        defaults.set(value, forKey: baseURLKey)
    }

    func loadLastSuccessfulSync() -> Date? {
        defaults.object(forKey: lastSuccessfulSyncKey) as? Date
    }

    func saveLastSuccessfulSync(_ date: Date) {
        defaults.set(date, forKey: lastSuccessfulSyncKey)
    }
}
