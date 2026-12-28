import Foundation

protocol SnapshotStoring {
    func loadSnapshot() throws -> ReviewSnapshot?
    func saveSnapshot(_ snapshot: ReviewSnapshot) throws
}

struct SnapshotStore: SnapshotStoring {
    private let fileURL: URL
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()

    init(fileManager: FileManager = .default) {
        let baseURL = fileManager.urls(for: .cachesDirectory, in: .userDomainMask).first
            ?? fileManager.temporaryDirectory
        fileURL = baseURL.appendingPathComponent("leet-reminder-snapshot.json")
        encoder.dateEncodingStrategy = .iso8601
        decoder.dateDecodingStrategy = .iso8601
    }

    init(fileURL: URL) {
        self.fileURL = fileURL
        encoder.dateEncodingStrategy = .iso8601
        decoder.dateDecodingStrategy = .iso8601
    }

    func loadSnapshot() throws -> ReviewSnapshot? {
        guard FileManager.default.fileExists(atPath: fileURL.path) else {
            return nil
        }
        let data = try Data(contentsOf: fileURL)
        return try decoder.decode(ReviewSnapshot.self, from: data)
    }

    func saveSnapshot(_ snapshot: ReviewSnapshot) throws {
        let data = try encoder.encode(snapshot)
        try FileManager.default.createDirectory(
            at: fileURL.deletingLastPathComponent(),
            withIntermediateDirectories: true
        )
        try data.write(to: fileURL, options: [.atomic])
    }
}

struct PreviewSnapshotStore: SnapshotStoring {
    func loadSnapshot() throws -> ReviewSnapshot? {
        ReviewSnapshot.mock()
    }

    func saveSnapshot(_ snapshot: ReviewSnapshot) throws {}
}
