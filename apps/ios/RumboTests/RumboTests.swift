import XCTest

final class MoneyTests: XCTestCase {
    private let us = Locale(identifier: "en_US")
    private let spain = Locale(identifier: "es_ES")

    func testParsesExactAmounts() {
        XCTAssertEqual(Money.parse("350", currency: "GTQ", locale: us), 35_000)
        XCTAssertEqual(Money.parse("1,234.5", currency: "GTQ", locale: us), 123_450)
        XCTAssertEqual(Money.parse(".5", currency: "GTQ", locale: us), 50)
        XCTAssertEqual(Money.parse("12,75", currency: "EUR", locale: spain), 1_275)
        XCTAssertEqual(Money.parse("1500", currency: "JPY", locale: us), 1_500)
        XCTAssertEqual(Money.parse("1.234", currency: "KWD", locale: us), 1_234)
    }

    func testRejectsWhatIsNotAnExactPositiveAmount() {
        for text in ["", ".", "0", "-5", "abc", "1.234", "1.2.3", "1,23", "1,2345", "٣", "99999999999999999999"] {
            XCTAssertNil(Money.parse(text, currency: "GTQ", locale: us), text)
        }
        XCTAssertNil(Money.parse("1.5", currency: "JPY", locale: us))
    }

    func testFormatsWithTheDecimalsOfTheCurrency() {
        XCTAssertTrue(Money.format(123_450, currency: "GTQ").hasSuffix("1,234.50"))
        XCTAssertTrue(Money.format(123_450, currency: "GTQ").hasPrefix("Q"))
        XCTAssertTrue(Money.format(123_450, currency: "GTQ", compact: true).hasSuffix("1,235"))
        XCTAssertTrue(Money.format(1_500, currency: "JPY").hasSuffix("1,500"))
        XCTAssertTrue(Money.format(-500, currency: "GTQ").contains("-"))
    }
}

final class CalendarDayTests: XCTestCase {
    func testKeepsTheDayTheApiSends() throws {
        let day = try JSONDecoder().decode([CalendarDay].self, from: Data(#"["2026-12-31T00:00:00.000Z"]"#.utf8))[0]
        XCTAssertEqual(day.iso, "2026-12-31")
        XCTAssertEqual(day.short, "31 dic")
        XCTAssertEqual(day.monthName, "diciembre")
    }

    func testTodayIsThePersonsOwn() {
        var guatemala = Calendar(identifier: .gregorian)
        guatemala.timeZone = TimeZone(identifier: "America/Guatemala")!
        // 03:00 UTC on the 1st is still the evening of the 31st there
        let instant = ISO8601DateFormatter().date(from: "2027-01-01T03:00:00Z")!
        XCTAssertEqual(CalendarDay(instant, calendar: guatemala).iso, "2026-12-31")
    }

    func testCountsDaysUntilDue() {
        let today = CalendarDay("2026-12-30")!
        func label(_ day: String) -> String { DueDate(CalendarDay(day)!, today: today).label }
        XCTAssertEqual(label("2026-12-29"), "Vencido")
        XCTAssertEqual(label("2026-12-30"), "Vence hoy")
        XCTAssertEqual(label("2026-12-31"), "Vence mañana")
        XCTAssertEqual(label("2027-01-02"), "En 3 días")
    }
}

final class ContractTests: XCTestCase {
    func testDecodesTheSummary() throws {
        let json = """
        {"currency":"GTQ","rates":{"source":"x","asOf":null,"status":"live","used":[]},
         "netWorth":{"currency":"GTQ","totalMinor":100,"accountsMinor":150,"debtsMinor":50,"unconvertedCount":0},
         "month":{"start":"2026-12-01","end":"2026-12-28","previousStart":"2026-11-01","previousEnd":"2026-11-28",
          "incomeMinor":980000,"expenseMinor":641000,"previousIncomeMinor":0,"previousExpenseMinor":0,
          "expenseChange":null,"incomeChange":null,"unconvertedCount":1,"previousUnconvertedCount":0},
         "categoryBreakdown":[],"budgetStatus":[],"monthlyTrends":[],
         "upcomingPayments":[{"sourceId":"d","description":"Curso","amountMinor":null,"currency":"GTQ",
          "originalAmountMinor":2500,"originalCurrency":"USD","dueDate":"2026-12-31T00:00:00.000Z",
          "daysUntilDue":3,"type":"installment"}]}
        """
        let summary = try JSONDecoder().decode(Summary.self, from: Data(json.utf8))
        XCTAssertEqual(summary.month.start.iso, "2026-12-01")
        XCTAssertEqual(summary.upcomingPayments[0].dueDate.iso, "2026-12-31")
        // without a rate it shows the original amount, never zero
        XCTAssertTrue(summary.upcomingPayments[0].amount().contains("25.00"))
        XCTAssertEqual(try JSONDecoder().decode(Summary.self, from: JSONEncoder().encode(summary)), summary)
    }

    func testSendsOnlyWhatTheApiAccepts() throws {
        let movement = NewMovement(type: .expense, accountId: "a", amountMinor: 35_000,
                                   date: CalendarDay("2026-12-28")!, categoryId: nil, notes: nil)
        let body = try JSONSerialization.jsonObject(with: JSONEncoder().encode(movement)) as? [String: AnyHashable]
        XCTAssertEqual(body, ["type": "expense", "accountId": "a", "amountMinor": 35_000, "date": "2026-12-28"])
    }

    func testDeepLinks() {
        XCTAssertEqual(DeepLink(URL(string: "rumbo://new?type=income")!), .newMovement(.income))
        XCTAssertEqual(DeepLink(URL(string: "rumbo://new")!), .newMovement(.expense))
        XCTAssertEqual(DeepLink(DeepLink.home.url), .home)
        XCTAssertNil(DeepLink(URL(string: "rumbo://other")!))
        XCTAssertNil(DeepLink(URL(string: "https://new")!))
    }

    func testSpentBar() {
        XCTAssertEqual(SpentBar.fraction(income: 200, expense: 50), 0.25)
        XCTAssertEqual(SpentBar.fraction(income: 100, expense: 300), 1)
        XCTAssertEqual(SpentBar.fraction(income: 0, expense: 10), 1)
        XCTAssertEqual(SpentBar.fraction(income: 0, expense: 0), 0)
    }
}

final class APIClientTests: XCTestCase {
    private func client(_ status: Int, _ body: String) -> APIClient {
        StubProtocol.answer = (status, Data(body.utf8))
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [StubProtocol.self]
        return APIClient(baseURL: URL(string: "https://api.test"), session: URLSession(configuration: configuration),
                         accessToken: "abc")
    }

    private func failure(_ client: APIClient) async -> APIError? {
        do { _ = try await client.categories(); return nil } catch { return error as? APIError }
    }

    func testSendsTheSession() async throws {
        let categories = try await client(200, "[]").categories()
        XCTAssertTrue(categories.isEmpty)
        XCTAssertEqual(StubProtocol.last?.url?.absoluteString, "https://api.test/categories")
        XCTAssertEqual(StubProtocol.last?.value(forHTTPHeaderField: "Authorization"), "Bearer abc")
    }

    func testExplainsFailures() async {
        var error = await failure(client(401, "{}"))
        XCTAssertEqual(error, .sessionExpired)
        error = await failure(client(400, #"{"message":["date must be a date"]}"#))
        XCTAssertEqual(error, .server("date must be a date"))
        error = await failure(client(200, "<html>"))
        XCTAssertEqual(error, .server("El servidor envió una respuesta que la app no entiende."))
        error = await failure(APIClient(baseURL: nil))
        XCTAssertEqual(error, .notConfigured)
    }

    func testAWrongPasswordIsNotAnExpiredSession() async {
        do {
            _ = try await client(401, "{}").signIn(email: "a@b.c", password: "x")
            XCTFail("should fail")
        } catch {
            XCTAssertEqual(error as? APIError, .server("Correo o contraseña incorrectos."))
        }
    }
}

private final class StubProtocol: URLProtocol {
    static var answer = (200, Data())
    static var last: URLRequest?
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        Self.last = request
        let response = HTTPURLResponse(url: request.url!, statusCode: Self.answer.0, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Self.answer.1)
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
