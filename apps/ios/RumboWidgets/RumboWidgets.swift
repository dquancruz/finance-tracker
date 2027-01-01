import SwiftUI
import WidgetKit

@main
struct RumboWidgetBundle: WidgetBundle {
    var body: some Widget {
        MonthWidget()
        UpcomingWidget()
        NewMovementWidget()
    }
}

struct SummaryEntry: TimelineEntry {
    let date: Date
    let content: WidgetContent
}

struct SummaryProvider: TimelineProvider {
    func placeholder(in context: Context) -> SummaryEntry {
        SummaryEntry(date: .now, content: WidgetContent(today: CalendarDay(.now), snapshot: .sample()))
    }

    func getSnapshot(in context: Context, completion: @escaping (SummaryEntry) -> Void) {
        // the widget gallery shows made-up data until there is some
        let snapshot = SharedStore.loadSnapshot() ?? (context.isPreview ? .sample() : nil)
        completion(SummaryEntry(date: .now, content: WidgetContent(today: CalendarDay(.now), snapshot: snapshot)))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SummaryEntry>) -> Void) {
        Task {
            var session = WidgetContent.Session.active
            do {
                _ = try await SummaryLoader.refresh()
            } catch APIError.sessionExpired {
                session = SharedStore.loadSession() == nil ? .signedOut : .expired
            } catch {
                // no network: the last summary is still good
            }
            let snapshot = SharedStore.loadSnapshot()
            let now = Date.now
            func entry(_ date: Date) -> SummaryEntry {
                SummaryEntry(date: date, content: WidgetContent(
                    today: CalendarDay(date), snapshot: snapshot, session: session))
            }
            // one more at midnight, when "3 days" becomes "2 days"
            let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86_400))
            completion(Timeline(entries: [entry(now), entry(midnight)],
                                policy: .after(now.addingTimeInterval(3_600))))
        }
    }
}

private extension View {
    func rumboWidget(_ link: DeepLink) -> some View {
        containerBackground(for: .widget) { Theme.surface }.widgetURL(link.url)
    }
}

private struct FamilyReader<Content: View>: View {
    @Environment(\.widgetFamily) private var family
    @ViewBuilder let content: (WidgetFamily) -> Content
    var body: some View { content(family) }
}

struct MonthWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "month", provider: SummaryProvider()) { entry in
            FamilyReader { MonthWidgetView(content: entry.content, family: $0) }.rumboWidget(.home)
        }
        .configurationDisplayName("Tu mes")
        .description("Ingresos y gastos del mes.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

struct UpcomingWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "upcoming", provider: SummaryProvider()) { entry in
            FamilyReader { UpcomingWidgetView(content: entry.content, family: $0) }.rumboWidget(.home)
        }
        .configurationDisplayName("Próximos pagos")
        .description("Cuotas y pagos recurrentes que vienen.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
    }
}

struct NewMovementWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "new-movement", provider: StaticProvider()) { _ in
            FamilyReader { NewMovementWidgetView(family: $0) }.rumboWidget(.newMovement(.expense))
        }
        .configurationDisplayName("Registrar movimiento")
        .description("Abre Rumbo listo para anotar un gasto o un ingreso.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
    }
}

private struct StaticProvider: TimelineProvider {
    struct Entry: TimelineEntry { let date: Date }
    func placeholder(in context: Context) -> Entry { Entry(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        completion(Timeline(entries: [Entry(date: .now)], policy: .never))
    }
}
