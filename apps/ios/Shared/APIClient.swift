import Foundation

enum APIError: LocalizedError, Equatable {
    case notConfigured
    case sessionExpired
    case server(String)
    case unreachable

    var errorDescription: String? {
        switch self {
        case .notConfigured: "Falta la dirección del servidor en esta versión de la app."
        case .sessionExpired: "Tu sesión venció. Inicia sesión otra vez."
        case .server(let message): message
        case .unreachable: "No se pudo conectar con el servidor."
        }
    }
}

struct APIClient {
    let baseURL: URL?
    var session: URLSession = .shared
    var accessToken: String?

    static func current() -> APIClient {
        let text = Bundle.main.object(forInfoDictionaryKey: "RumboAPIURL") as? String ?? ""
        return APIClient(baseURL: text.isEmpty ? nil : URL(string: text),
                         accessToken: SharedStore.loadSession())
    }

    func signIn(email: String, password: String) async throws -> String {
        struct Credentials: Encodable { let email: String; let password: String }
        struct Response: Decodable {
            struct User: Decodable { let accessToken: String }
            let user: User
        }
        do {
            let response: Response = try await send(
                "auth/login", body: Credentials(email: email, password: password))
            return response.user.accessToken
        } catch APIError.sessionExpired {
            throw APIError.server("Correo o contraseña incorrectos.")
        }
    }

    func summary() async throws -> Summary { try await send("analytics/summary") }

    func categories() async throws -> [MovementCategory] { try await send("categories") }

    func accounts() async throws -> [Account] {
        var all: [Account] = []
        var cursor: String?
        repeat {
            let query = cursor.map { [URLQueryItem(name: "cursor", value: $0)] } ?? []
            let page: Page<Account> = try await send("accounts", query: query)
            all += page.data
            cursor = page.nextCursor
        } while cursor != nil
        return all.filter { $0.archivedAt == nil }
    }

    func create(_ movement: NewMovement) async throws {
        struct Created: Decodable { let _id: String }
        let _: Created = try await send("transactions", body: movement)
    }

    private func send<Response: Decodable>(
        _ path: String, query: [URLQueryItem] = []
    ) async throws -> Response {
        try await perform(path, query: query, body: nil)
    }

    private func send<Body: Encodable, Response: Decodable>(
        _ path: String, body: Body
    ) async throws -> Response {
        try await perform(path, query: [], body: JSONEncoder().encode(body))
    }

    /// Sends a GET, or a POST when there is a body.
    private func perform<Response: Decodable>(
        _ path: String, query: [URLQueryItem], body: Data?
    ) async throws -> Response {
        guard var url = baseURL?.appendingPathComponent(path) else { throw APIError.notConfigured }
        if !query.isEmpty { url.append(queryItems: query) }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let accessToken {
            request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            request.httpMethod = "POST"
            request.httpBody = body
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch let error as URLError where error.code == .cancelled {
            throw CancellationError()
        } catch {
            throw APIError.unreachable
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            if status == 401 { throw APIError.sessionExpired }
            throw APIError.server(Self.message(in: data) ?? "El servidor respondió con el error \(status).")
        }
        do {
            return try JSONDecoder().decode(Response.self, from: data)
        } catch {
            throw APIError.server("El servidor envió una respuesta que la app no entiende.")
        }
    }

    /// Nest sends `message` as a text or, for invalid fields, as a list.
    private static func message(in data: Data) -> String? {
        guard let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        if let list = body["message"] as? [String] { return list.first }
        return body["message"] as? String
    }
}
