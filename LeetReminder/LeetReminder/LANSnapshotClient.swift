import Foundation

protocol SnapshotHTTPClient {
    func data(for request: URLRequest) async throws -> (Data, URLResponse)
}

// Keep the demo token on the simulator unless the developer explicitly opts in.
struct DemoTransport: SnapshotHTTPClient {
    static func permits(_ url: URL, trustedLAN: Bool) -> Bool {
        guard url.user == nil, url.password == nil, let host = url.host,
              let scheme = url.scheme, ["http", "https"].contains(scheme) else { return false }
        return trustedLAN || (["localhost", "127.0.0.1"].contains(host) && url.port == 3000)
    }

    func data(for request: URLRequest) async throws -> (Data, URLResponse) {
        let optIn = ProcessInfo.processInfo.environment["LEET_TRUSTED_LAN"] == "1"
        guard let url = request.url, Self.permits(url, trustedLAN: optIn) else {
            throw URLError(.unsupportedURL)
        }
        return try await URLSession.shared.data(for: request)
    }
}

struct LANSnapshotClient {
    enum ClientError: Error {
        case missingToken
        case invalidBaseURL
        case unauthorized
        case invalidResponse(Int?)
    }

    var tokenStore: TokenStoring = KeychainTokenStore()
    var httpClient: SnapshotHTTPClient = DemoTransport()

    func fetchSnapshot(from baseURL: URL) async throws -> ReviewSnapshot {
        guard let token = try tokenStore.loadToken() else {
            throw ClientError.missingToken
        }

        let snapshotURL = baseURL.appending(path: "api/mobile/snapshot")
        var request = URLRequest(url: snapshotURL)
        request.httpMethod = "GET"
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")

        let (data, response) = try await httpClient.data(for: request)
        let statusCode = (response as? HTTPURLResponse)?.statusCode
        guard statusCode == 200 else {
            if statusCode == 401 { throw ClientError.unauthorized }
            throw ClientError.invalidResponse(statusCode)
        }

        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        var snapshot = try decoder.decode(ReviewSnapshot.self, from: data)
        snapshot.source = .real
        return snapshot
    }
}
