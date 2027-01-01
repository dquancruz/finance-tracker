import Foundation

enum SummaryLoader {
    /// Asks the API for the summary and leaves it for the widgets.
    static func refresh(client: APIClient = .current()) async throws -> Snapshot {
        guard client.accessToken != nil else { throw APIError.sessionExpired }
        let snapshot = Snapshot(summary: try await client.summary(), fetchedAt: .now)
        SharedStore.save(snapshot)
        return snapshot
    }
}
