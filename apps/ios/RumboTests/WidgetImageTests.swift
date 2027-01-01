import SwiftUI
import WidgetKit
import XCTest

/// Draws every Home Screen widget. With `WIDGET_IMAGES_DIR` set it saves them,
/// which is how CI leaves pictures of each change.
@MainActor
final class WidgetImageTests: XCTestCase {
    private let sizes: [WidgetFamily: CGSize] = [
        .systemSmall: CGSize(width: 158, height: 158),
        .systemMedium: CGSize(width: 338, height: 158),
        .systemLarge: CGSize(width: 338, height: 354),
    ]

    func testDrawsEveryWidget() throws {
        let now = ISO8601DateFormatter().date(from: "2026-12-28T18:00:00Z")!
        let content = WidgetContent(today: CalendarDay(now), snapshot: .sample(now: now))
        let expired = WidgetContent(today: CalendarDay(now), snapshot: .sample(now: now), session: .expired)
        let empty = WidgetContent(today: CalendarDay(now), snapshot: nil, session: .signedOut)

        for scheme in [ColorScheme.light, .dark] {
            for family in [WidgetFamily.systemSmall, .systemMedium] {
                try draw(MonthWidgetView(content: content, family: family), "month", family, scheme)
                try draw(NewMovementWidgetView(family: family), "new", family, scheme)
            }
            for family in [WidgetFamily.systemSmall, .systemMedium, .systemLarge] {
                try draw(UpcomingWidgetView(content: content, family: family), "upcoming", family, scheme)
            }
            try draw(MonthWidgetView(content: expired, family: .systemSmall), "expired", .systemSmall, scheme)
            try draw(MonthWidgetView(content: empty, family: .systemSmall), "empty", .systemSmall, scheme)
        }
    }

    private func draw(_ view: some View, _ name: String, _ family: WidgetFamily, _ scheme: ColorScheme) throws {
        let size = try XCTUnwrap(sizes[family])
        let renderer = ImageRenderer(content: view
            .padding(16)
            .frame(width: size.width, height: size.height)
            .background(Theme.surface)
            .clipShape(RoundedRectangle(cornerRadius: 22))
            .environment(\.colorScheme, scheme))
        renderer.scale = 3
        let image = try XCTUnwrap(renderer.uiImage)
        XCTAssertEqual(image.size, size)
        guard let folder = ProcessInfo.processInfo.environment["WIDGET_IMAGES_DIR"] else { return }
        let file = "\(name)-\(family)-\(scheme == .dark ? "dark" : "light").png"
        try XCTUnwrap(image.pngData()).write(to: URL(fileURLWithPath: folder).appendingPathComponent(file))
    }
}
