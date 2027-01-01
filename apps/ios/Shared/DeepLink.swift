import Foundation

/// `rumbo://home` and `rumbo://new?type=income`.
enum DeepLink: Equatable {
    case home
    case newMovement(MovementKind)

    init?(_ url: URL) {
        guard url.scheme == "rumbo" else { return nil }
        switch url.host() {
        case "home":
            self = .home
        case "new":
            let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
            let type = items?.first { $0.name == "type" }?.value
            self = .newMovement(type.flatMap(MovementKind.init) ?? .expense)
        default:
            return nil
        }
    }

    var url: URL {
        var parts = URLComponents()
        parts.scheme = "rumbo"
        switch self {
        case .home:
            parts.host = "home"
        case .newMovement(let kind):
            parts.host = "new"
            parts.queryItems = [URLQueryItem(name: "type", value: kind.rawValue)]
        }
        return parts.url!
    }
}
