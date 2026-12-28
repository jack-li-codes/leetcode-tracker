import Foundation

struct ReviewSnapshot: Codable, Equatable {
    var generatedAt: Date
    var cards: [ReviewItem]
    var source: SnapshotSource = .mock

    enum CodingKeys: String, CodingKey {
        case generatedAt
        case cards
        case items
        case source
    }

    init(generatedAt: Date, cards: [ReviewItem], source: SnapshotSource = .mock) {
        self.generatedAt = generatedAt
        self.cards = ReviewSnapshot.deduplicated(cards)
        self.source = source
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        generatedAt = try container.decode(Date.self, forKey: .generatedAt)
        let decodedCards = try container.decodeIfPresent([ReviewItem].self, forKey: .cards)
            ?? container.decode([ReviewItem].self, forKey: .items)
        cards = ReviewSnapshot.deduplicated(decodedCards)
        source = try container.decodeIfPresent(SnapshotSource.self, forKey: .source) ?? .real
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(generatedAt, forKey: .generatedAt)
        try container.encode(cards, forKey: .cards)
        try container.encode(source, forKey: .source)
    }

    func counts(on date: DateOnly, calendar: Calendar = .current) -> ScheduleCounts {
        var dueToday = 0
        var overdue = 0
        var upcoming = 0

        for item in cards {
            switch item.due.compare(to: date) {
            case .orderedAscending:
                overdue += 1
            case .orderedSame:
                dueToday += 1
            case .orderedDescending:
                upcoming += 1
            }
        }

        return ScheduleCounts(dueToday: dueToday, overdue: overdue, upcoming: upcoming)
    }

    var readyItems: [ReviewItem] {
        cards.filter { $0.due.compare(to: DateOnly.today()) != .orderedDescending }
    }

    var upcomingItems: [ReviewItem] {
        cards.filter { $0.due.compare(to: DateOnly.today()) == .orderedDescending }
    }

    private static func deduplicated(_ cards: [ReviewItem]) -> [ReviewItem] {
        var cardsByID: [String: ReviewItem] = [:]
        for card in cards {
            if let existing = cardsByID[card.id] {
                if card.due.compare(to: existing.due) == .orderedAscending {
                    cardsByID[card.id] = card
                }
            } else {
                cardsByID[card.id] = card
            }
        }
        return cardsByID.values.sorted { $0.id < $1.id }
    }
}

struct ReviewItem: Codable, Identifiable, Equatable {
    var id: String
    var title: String
    var due: DateOnly

}

enum SnapshotSource: String, Codable, Equatable {
    case mock
    case real
}

struct ScheduleCounts: Equatable {
    var dueToday: Int = 0
    var overdue: Int = 0
    var upcoming: Int = 0
}

extension ReviewSnapshot {
    static func mock(today: DateOnly = .today()) -> ReviewSnapshot {
        ReviewSnapshot(
            generatedAt: today.date() ?? Date(),
            cards: [
                ReviewItem(
                    id: "1",
                    title: "Two Sum",
                    due: today.addingDays(-1)
                ),
                ReviewItem(
                    id: "2",
                    title: "Valid Parentheses",
                    due: today
                ),
                ReviewItem(
                    id: "3",
                    title: "Group Anagrams",
                    due: today.addingDays(2)
                )
            ],
            source: .mock
        )
    }
}
