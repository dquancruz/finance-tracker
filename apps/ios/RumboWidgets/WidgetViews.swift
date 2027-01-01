import SwiftUI
import WidgetKit

// Only views here, with no timeline: the tests render them to images.

/// What a widget has to show.
struct WidgetContent {
    enum Session { case active, expired, signedOut }
    let today: CalendarDay
    let snapshot: Snapshot?
    var session: Session = .active

    var summary: Summary? { snapshot?.summary }
}

/// Shown until there is a first summary.
struct EmptyWidgetView: View {
    let session: WidgetContent.Session

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Image(systemName: "chart.line.uptrend.xyaxis")
                .font(.title3.weight(.semibold))
                .foregroundStyle(Theme.brand)
            Text(session == .active ? "Sin datos todavía" : "Inicia sesión en Rumbo")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.ink)
            Text("Abre la app para ver tus finanzas aquí.")
                .font(.caption)
                .foregroundStyle(Theme.inkMuted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

/// Title of a widget, with a notice when what it shows is old.
private struct WidgetHeader: View {
    let title: String
    let content: WidgetContent

    var body: some View {
        HStack(spacing: 4) {
            Text(title)
                .font(.caption.weight(.semibold))
                .foregroundStyle(Theme.inkMuted)
            Spacer(minLength: 0)
            if content.session != .active, let fetched = content.snapshot?.fetchedAt {
                Label(CalendarDay(fetched).short, systemImage: "exclamationmark.arrow.circlepath")
                    .font(.caption2)
                    .foregroundStyle(Theme.warning)
                    .accessibilityLabel("Datos del \(CalendarDay(fetched).short). Abre Rumbo para actualizar.")
            }
        }
        .lineLimit(1)
    }
}

private struct Amount: View {
    let text: String
    var color = Theme.ink
    var font = Font.title3

    var body: some View {
        Text(text)
            .font(font.weight(.semibold))
            .monospacedDigit()
            .foregroundStyle(color)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            // hidden on a locked screen when the person asks iOS for it
            .privacySensitive()
    }
}

// MARK: Income and expenses

struct MonthWidgetView: View {
    let content: WidgetContent
    let family: WidgetFamily

    var body: some View {
        if let summary = content.summary {
            switch family {
            case .accessoryRectangular: lockScreen(summary)
            case .systemMedium: medium(summary)
            default: small(summary)
            }
        } else if family == .accessoryRectangular {
            Text("Abre Rumbo para ver tu mes").font(.caption)
        } else {
            EmptyWidgetView(session: content.session)
        }
    }

    private func money(_ minor: Int, _ summary: Summary) -> String {
        Money.format(minor, currency: summary.currency, compact: true)
    }

    private func title(_ summary: Summary) -> String { summary.month.start.monthName.capitalized }

    private func column(_ label: String, _ minor: Int, _ color: Color, _ summary: Summary,
                        font: Font = .title3) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(label).font(.caption2).foregroundStyle(Theme.inkMuted)
            Amount(text: money(minor, summary), color: color, font: font)
        }
        .accessibilityElement(children: .combine)
    }

    private func small(_ summary: Summary) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            WidgetHeader(title: title(summary), content: content)
            Spacer(minLength: 0)
            column("Ingresos", summary.month.incomeMinor, Theme.positive, summary)
            column("Gastos", summary.month.expenseMinor, Theme.negative, summary)
            SpentBar(month: summary.month)
        }
    }

    private func medium(_ summary: Summary) -> some View {
        let month = summary.month
        return VStack(alignment: .leading, spacing: 8) {
            WidgetHeader(title: title(summary), content: content)
            Spacer(minLength: 0)
            HStack(alignment: .top, spacing: 12) {
                column("Ingresos", month.incomeMinor, Theme.positive, summary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                column("Gastos", month.expenseMinor, Theme.negative, summary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                column("Te queda", month.incomeMinor - month.expenseMinor, Theme.ink, summary)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            // the figures sit halfway between the title and the bar
            Spacer(minLength: 0)
            SpentBar(month: month)
            if month.unconvertedCount > 0 {
                Text("Faltan \(month.unconvertedCount) sin tipo de cambio")
                    .font(.caption2).foregroundStyle(Theme.warning)
            }
        }
    }

    private func lockScreen(_ summary: Summary) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title(summary)).font(.caption.weight(.semibold))
            Text("↑ \(money(summary.month.incomeMinor, summary))").privacySensitive()
                .accessibilityLabel("Ingresos \(money(summary.month.incomeMinor, summary))")
            Text("↓ \(money(summary.month.expenseMinor, summary))").privacySensitive()
                .accessibilityLabel("Gastos \(money(summary.month.expenseMinor, summary))")
        }
        .font(.caption)
        .monospacedDigit()
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// How much of the month's income is already spent.
struct SpentBar: View {
    let month: Summary.Month

    static func fraction(income: Int, expense: Int) -> Double {
        if income <= 0 { return expense > 0 ? 1 : 0 }
        return min(max(Double(expense) / Double(income), 0), 1)
    }

    var body: some View {
        let spent = Self.fraction(income: month.incomeMinor, expense: month.expenseMinor)
        GeometryReader { geometry in
            Capsule().fill(Theme.widgetFill)
                .overlay(alignment: .leading) {
                    Capsule()
                        .fill(month.expenseMinor > month.incomeMinor ? Theme.negative : Theme.highlight)
                        .frame(width: geometry.size.width * spent)
                }
        }
        .frame(height: 6)
        .privacySensitive()
        .accessibilityElement()
        .accessibilityLabel("Gastado \(Int((spent * 100).rounded())) por ciento de tus ingresos")
    }
}

// MARK: Upcoming payments

struct UpcomingWidgetView: View {
    let content: WidgetContent
    let family: WidgetFamily

    private var payments: [Summary.Payment] {
        (content.summary?.upcomingPayments ?? []).sorted { $0.dueDate < $1.dueDate }
    }

    var body: some View {
        if content.summary == nil {
            if family.isAccessory {
                Text("Abre Rumbo para ver tus pagos").font(.caption)
            } else {
                EmptyWidgetView(session: content.session)
            }
        } else {
            switch family {
            case .accessoryInline: inline
            case .accessoryRectangular: lockScreen
            case .systemSmall: small
            case .systemLarge: list(limit: 6)
            default: list(limit: 2)
            }
        }
    }

    private func due(_ payment: Summary.Payment) -> DueDate {
        DueDate(payment.dueDate, today: content.today)
    }

    @ViewBuilder private var inline: some View {
        if let next = payments.first {
            Text("\(next.description) · \(due(next).label)")
        } else {
            Text("Sin pagos próximos")
        }
    }

    @ViewBuilder private var lockScreen: some View {
        if let next = payments.first {
            VStack(alignment: .leading, spacing: 1) {
                Text(due(next).label).font(.caption.weight(.semibold))
                Text(next.description).font(.caption).lineLimit(1)
                Text(next.amount()).font(.caption).monospacedDigit().privacySensitive()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Text("Sin pagos próximos").font(.caption)
        }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 4) {
            WidgetHeader(title: "Próximo pago", content: content)
            Spacer(minLength: 0)
            if let next = payments.first {
                Text(due(next).label)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(due(next).color)
                Text(next.description)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(2)
                Amount(text: next.amount(), font: .title3)
                if payments.count > 1 {
                    Text(payments.count == 2 ? "y 1 más" : "y \(payments.count - 1) más")
                        .font(.caption2).foregroundStyle(Theme.inkMuted)
                }
            } else {
                nothing
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func list(limit: Int) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            WidgetHeader(title: "Próximos pagos", content: content)
            if payments.isEmpty {
                Spacer(minLength: 0)
                nothing
            }
            ForEach(Array(payments.prefix(limit).enumerated()), id: \.offset) { _, payment in
                PaymentRow(payment: payment, due: due(payment))
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var nothing: some View {
        Text("Nada que pagar en los próximos 30 días.")
            .font(.subheadline)
            .foregroundStyle(Theme.ink)
    }
}

struct PaymentRow: View {
    let payment: Summary.Payment
    let due: DueDate

    var body: some View {
        HStack(spacing: 10) {
            Text(due.tile)
                .font(.caption.weight(.semibold))
                .monospacedDigit()
                .foregroundStyle(due.color)
                .frame(width: 36, height: 36)
                .background(due.background, in: RoundedRectangle(cornerRadius: 10))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
                Text(payment.description)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(Theme.ink)
                Text("\(payment.type == .installment ? "Cuota" : "Recurrente") · \(due.label)")
                    .font(.caption)
                    .foregroundStyle(Theme.inkMuted)
            }
            .lineLimit(1)
            Spacer(minLength: 4)
            Text(payment.amount())
                .font(.subheadline.weight(.semibold))
                .monospacedDigit()
                .foregroundStyle(Theme.ink)
                .privacySensitive()
                .layoutPriority(1)
        }
        .accessibilityElement(children: .combine)
    }
}

extension WidgetFamily {
    var isAccessory: Bool {
        switch self {
        case .accessoryInline, .accessoryCircular, .accessoryRectangular: true
        default: false
        }
    }
}

// MARK: New movement

struct NewMovementWidgetView: View {
    let family: WidgetFamily

    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: "plus").font(.title2.weight(.semibold))
            }
            .accessibilityLabel("Registrar un gasto")
        case .systemMedium:
            VStack(alignment: .leading, spacing: 10) {
                Text("Registrar").font(.caption.weight(.semibold)).foregroundStyle(Theme.inkMuted)
                HStack(spacing: 10) {
                    button(.expense, icon: "arrow.down", color: Theme.negative)
                    button(.income, icon: "arrow.up", color: Theme.positive)
                }
            }
        default:
            VStack(alignment: .leading, spacing: 0) {
                Image(systemName: "plus")
                    .font(.title.weight(.semibold))
                    .foregroundStyle(Theme.onBrand)
                    .frame(width: 56, height: 56)
                    .background(Theme.brand, in: Circle())
                Spacer(minLength: 8)
                Text("Nuevo gasto").font(.headline).foregroundStyle(Theme.ink)
                Text("Registrar en Rumbo").font(.caption).foregroundStyle(Theme.inkMuted)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
        }
    }

    private func button(_ kind: MovementKind, icon: String, color: Color) -> some View {
        Link(destination: DeepLink.newMovement(kind).url) {
            VStack(alignment: .leading, spacing: 6) {
                Image(systemName: icon).font(.title3.weight(.bold)).foregroundStyle(color)
                Text(kind.label).font(.headline).foregroundStyle(Theme.ink)
            }
            .padding(12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .background(Theme.widgetFill, in: RoundedRectangle(cornerRadius: 14))
        }
        .accessibilityLabel("Registrar \(kind.label.lowercased())")
    }
}
