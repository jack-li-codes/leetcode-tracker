import Foundation
import Combine

struct DiscoveredTracker: Equatable {
    static let serviceType = "_leetcode-review._tcp."
    static let serviceDomain = "local."

    var name: String
    var host: String
    var port: Int

    var baseURL: URL? {
        Self.makeBaseURL(host: host, port: port)
    }

    static func makeBaseURL(host: String, port: Int) -> URL? {
        let trimmedHost = host.trimmingCharacters(in: CharacterSet(charactersIn: "."))
        guard !trimmedHost.isEmpty, port > 0 else { return nil }

        var components = URLComponents()
        components.scheme = "http"
        components.host = trimmedHost
        components.port = port
        return components.url
    }
}

protocol TrackerDiscovering: AnyObject {
    var onUpdate: ((DiscoveredTracker?) -> Void)? { get set }
    func start()
    func stop()
}

final class BonjourDiscovery: NSObject, ObservableObject, TrackerDiscovering {
    @Published private(set) var tracker: DiscoveredTracker?

    var onUpdate: ((DiscoveredTracker?) -> Void)?

    private let browser = NetServiceBrowser()
    private var resolvingServices: [NetService] = []

    override init() {
        super.init()
        browser.delegate = self
    }

    func start() {
        browser.searchForServices(
            ofType: DiscoveredTracker.serviceType,
            inDomain: DiscoveredTracker.serviceDomain
        )
    }

    func stop() {
        browser.stop()
        resolvingServices.forEach { $0.stop() }
        resolvingServices = []
        publish(nil)
    }

    private func publish(_ tracker: DiscoveredTracker?) {
        DispatchQueue.main.async {
            self.tracker = tracker
            self.onUpdate?(tracker)
        }
    }
}

extension BonjourDiscovery: NetServiceBrowserDelegate {
    func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
        service.delegate = self
        resolvingServices.append(service)
        service.resolve(withTimeout: 5)
    }

    func netServiceBrowser(_ browser: NetServiceBrowser, didRemove service: NetService, moreComing: Bool) {
        resolvingServices.removeAll { $0 == service }
        if tracker?.name == service.name {
            publish(nil)
        }
    }

    func netServiceBrowser(_ browser: NetServiceBrowser, didNotSearch errorDict: [String: NSNumber]) {
        publish(nil)
    }
}

extension BonjourDiscovery: NetServiceDelegate {
    func netServiceDidResolveAddress(_ sender: NetService) {
        let host = sender.hostName ?? "\(sender.name).\(DiscoveredTracker.serviceDomain)"
        guard let baseURL = DiscoveredTracker.makeBaseURL(host: host, port: sender.port) else {
            return
        }

        publish(
            DiscoveredTracker(
                name: sender.name,
                host: baseURL.host ?? host,
                port: sender.port
            )
        )
    }

    func netService(_ sender: NetService, didNotResolve errorDict: [String: NSNumber]) {
        resolvingServices.removeAll { $0 == sender }
        if resolvingServices.isEmpty {
            publish(nil)
        }
    }
}
