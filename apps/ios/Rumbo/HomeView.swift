import SwiftUI

struct HomeView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let message = model.errorMessage {
                        Text(message).font(.subheadline).foregroundStyle(Theme.negative)
                    }
                    if let summary = model.snapshot?.summary {
                        content(summary)
                    } else if model.isLoading {
                        ProgressView().frame(maxWidth: .infinity).padding(.top, 80)
                    }
                }
                .padding(20)
            }
            .background(Theme.background)
            .navigationTitle("Inicio")
            .refreshable { await model.refresh() }
            .task { await model.refresh() }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Salir", action: model.signOut)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { model.newMovement = .expense } label: {
                        Label("Nuevo movimiento", systemImage: "plus.circle.fill").font(.title2)
                    }
                }
            }
        }
        .sheet(item: $model.newMovement) { kind in
            // a new identity when a widget changes the type with the form open
            NewMovementView(kind: kind).id(kind)
        }
    }

    @ViewBuilder private func content(_ summary: Summary) -> some View {
        let worth = summary.netWorth
        Card {
            Text("Patrimonio neto").font(.subheadline).foregroundStyle(Theme.inkMuted)
            Text(Money.format(worth.totalMinor, currency: summary.currency))
                .font(.system(size: 36, weight: .bold)).monospacedDigit()
                .foregroundStyle(worth.totalMinor < 0 ? Theme.negative : Theme.ink)
                .lineLimit(1).minimumScaleFactor(0.6)
            Text("Cuentas \(Money.format(worth.accountsMinor, currency: summary.currency)) · Deudas \(Money.format(worth.debtsMinor, currency: summary.currency))")
                .font(.footnote).foregroundStyle(Theme.inkMuted)
            missing(worth.unconvertedCount)
        }

        HStack(spacing: 12) {
            monthCard("Ingresos", summary.month.incomeMinor, Theme.positive, summary)
            monthCard("Gastos", summary.month.expenseMinor, Theme.negative, summary)
        }
        missing(summary.month.unconvertedCount)

        Text("Próximos pagos").font(.headline).foregroundStyle(Theme.ink).padding(.top, 6)
        Card {
            if summary.upcomingPayments.isEmpty {
                Text("Nada que pagar en los próximos 30 días.").foregroundStyle(Theme.inkMuted)
            }
            ForEach(Array(summary.upcomingPayments.enumerated()), id: \.offset) { index, payment in
                if index > 0 { Divider() }
                PaymentLine(payment: payment)
            }
        }
    }

    private func monthCard(_ label: String, _ minor: Int, _ color: Color, _ summary: Summary) -> some View {
        Card {
            Text("\(label) · \(summary.month.start.monthName)")
                .font(.footnote).foregroundStyle(Theme.inkMuted)
            Text(Money.format(minor, currency: summary.currency))
                .font(.title3.weight(.semibold)).monospacedDigit()
                .foregroundStyle(color)
                .lineLimit(1).minimumScaleFactor(0.6)
        }
    }

    @ViewBuilder private func missing(_ count: Int) -> some View {
        if count > 0 {
            Text("Faltan \(count) sin tipo de cambio").font(.footnote).foregroundStyle(Theme.warning)
        }
    }
}

private struct PaymentLine: View {
    let payment: Summary.Payment

    var body: some View {
        let due = DueDate(payment.dueDate, today: CalendarDay(.now))
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(payment.description).font(.subheadline.weight(.medium)).foregroundStyle(Theme.ink)
                Text("\(due.label) · \(payment.dueDate.short)").font(.caption).foregroundStyle(due.color)
            }
            Spacer()
            Text(payment.amount()).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(Theme.ink)
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
    }
}

private struct Card<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 6) { content }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18))
    }
}
