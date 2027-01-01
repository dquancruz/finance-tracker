import Foundation

// The part of the API contract this app reads. See packages/shared/src/types.

struct Summary: Codable, Equatable {
    struct NetWorth: Codable, Equatable {
        let totalMinor: Int
        let accountsMinor: Int
        let debtsMinor: Int
        let unconvertedCount: Int
    }

    struct Month: Codable, Equatable {
        let start: CalendarDay
        let incomeMinor: Int
        let expenseMinor: Int
        /// Movements left out for lack of an exchange rate.
        let unconvertedCount: Int
    }

    struct Payment: Codable, Equatable {
        enum Kind: String, Codable { case recurring, installment }
        let sourceId: String
        let description: String
        /// `nil` when it cannot be converted to `currency`.
        let amountMinor: Int?
        let currency: String
        let originalAmountMinor: Int
        let originalCurrency: String
        let dueDate: CalendarDay
        let type: Kind

        func amount(compact: Bool = false) -> String {
            if let amountMinor {
                return Money.format(amountMinor, currency: currency, compact: compact)
            }
            return Money.format(originalAmountMinor, currency: originalCurrency, compact: compact)
        }
    }

    let currency: String
    let netWorth: NetWorth
    let month: Month
    let upcomingPayments: [Payment]
}

/// The last summary received and when, shared with the widgets.
struct Snapshot: Codable, Equatable {
    let summary: Summary
    let fetchedAt: Date
}

struct Account: Decodable, Identifiable, Hashable {
    let _id: String
    let name: String
    let currency: String
    let archivedAt: String?
    var id: String { _id }
}

struct MovementCategory: Decodable, Identifiable, Hashable {
    let _id: String
    let name: String
    let icon: String
    /// Missing on old documents: expense.
    let kind: MovementKind?
    var id: String { _id }
}

/// Transfers are recorded on the web for now.
enum MovementKind: String, Codable, CaseIterable, Identifiable {
    case expense, income
    var id: String { rawValue }
    var label: String { self == .expense ? "Gasto" : "Ingreso" }
}

struct NewMovement: Encodable, Equatable {
    let type: MovementKind
    let accountId: String
    let amountMinor: Int
    let date: CalendarDay
    let categoryId: String?
    let notes: String?
}

struct Page<Item: Decodable>: Decodable {
    let data: [Item]
    let nextCursor: String?
}
