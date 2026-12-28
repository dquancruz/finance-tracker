import Foundation

extension Snapshot {
    /// Made-up data for the widget gallery and the tests.
    static func sample(now: Date = .now) -> Snapshot {
        func day(_ offset: Int) -> CalendarDay {
            CalendarDay(Calendar.current.date(byAdding: .day, value: offset, to: now) ?? now)
        }
        func payment(_ name: String, _ minor: Int, _ offset: Int, _ type: Summary.Payment.Kind) -> Summary.Payment {
            Summary.Payment(sourceId: name, description: name, amountMinor: minor, currency: "GTQ",
                            originalAmountMinor: minor, originalCurrency: "GTQ", dueDate: day(offset), type: type)
        }
        return Snapshot(
            summary: Summary(
                currency: "GTQ",
                netWorth: .init(totalMinor: 4_832_075, accountsMinor: 7_190_000, debtsMinor: 2_357_925, unconvertedCount: 0),
                month: .init(start: day(0), incomeMinor: 980_000, expenseMinor: 641_000, unconvertedCount: 0),
                upcomingPayments: [
                    payment("Laptop #8", 65_000, 3, .installment),
                    payment("Préstamo personal #15", 124_000, 9, .installment),
                    payment("Internet", 29_900, 15, .recurring),
                ]),
            fetchedAt: now)
    }
}
