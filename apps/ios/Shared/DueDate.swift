import SwiftUI

/// How close a payment is. Counted from the day shown, not from when the
/// summary was fetched, so a widget stays right after midnight.
struct DueDate: Equatable {
    let days: Int

    init(_ due: CalendarDay, today: CalendarDay) { days = due.days(from: today) }

    /// "3d", for the square tile.
    var tile: String { days < 0 ? "!" : days == 0 ? "Hoy" : "\(days)d" }

    var label: String {
        switch days {
        case ..<0: "Vencido"
        case 0: "Vence hoy"
        case 1: "Vence mañana"
        default: "En \(days) días"
        }
    }

    var color: Color { days < 0 ? Theme.negative : days <= 3 ? Theme.warning : Theme.inkMuted }
    var background: Color { days <= 3 ? Theme.warningMuted : Theme.surfaceMuted }
}
