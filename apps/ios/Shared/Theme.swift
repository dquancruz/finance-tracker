import SwiftUI

/// Rumbo palette, the same as the web: "Bosque y ocre" in light, "Índigo y
/// lima" in dark. The values are in `Colors.xcassets`.
enum Theme {
    static let background = Color("Background", bundle: .rumbo)
    static let surface = Color("Surface", bundle: .rumbo)
    static let surfaceMuted = Color("SurfaceMuted", bundle: .rumbo)
    /// Fills drawn on a widget: iOS lightens its dark background up to
    /// `surfaceMuted`, so that one disappears there.
    static let widgetFill = Color("WidgetFill", bundle: .rumbo)
    static let ink = Color("Ink", bundle: .rumbo)
    static let inkMuted = Color("InkMuted", bundle: .rumbo)
    static let brand = Color("Brand", bundle: .rumbo)
    static let onBrand = Color("OnBrand", bundle: .rumbo)
    static let highlight = Color("Highlight", bundle: .rumbo)
    static let positive = Color("Positive", bundle: .rumbo)
    static let negative = Color("Negative", bundle: .rumbo)
    static let warning = Color("Warning", bundle: .rumbo)
    static let warningMuted = Color("WarningMuted", bundle: .rumbo)
}

private final class BundleToken {}

extension Bundle {
    /// The app, the widgets or the tests: whichever has this file compiled in.
    static let rumbo = Bundle(for: BundleToken.self)
}
