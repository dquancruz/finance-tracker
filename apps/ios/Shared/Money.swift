import Foundation

/// Amounts travel as integers in the minor unit of their currency, as in
/// `packages/finance-utils/src/money.ts`. Keep both tables equal.
enum Money {
    private static let exponents: [String: Int] = [
        "BIF": 0, "CLP": 0, "DJF": 0, "GNF": 0, "ISK": 0, "JPY": 0, "KMF": 0,
        "KRW": 0, "PYG": 0, "RWF": 0, "UGX": 0, "UYI": 0, "VND": 0, "VUV": 0,
        "XAF": 0, "XOF": 0, "XPF": 0,
        "BHD": 3, "IQD": 3, "JOD": 3, "KWD": 3, "LYD": 3, "OMR": 3, "TND": 3,
        "CLF": 4, "UYW": 4,
    ]

    /// The most the API takes; see `MAX_AMOUNT_MINOR` there.
    static let maxMinor = 1_000_000_000_000

    static func exponent(of currency: String) -> Int {
        exponents[currency.uppercased()] ?? 2
    }

    static func decimal(_ minor: Int, currency: String) -> Decimal {
        Decimal(sign: minor < 0 ? .minus : .plus, exponent: -exponent(of: currency),
                significand: Decimal(minor.magnitude))
    }

    /// "Q 1,234.50". `compact` drops the decimals, for small widgets.
    static func format(_ minor: Int, currency: String, compact: Bool = false) -> String {
        let code = currency.uppercased()
        let formatter = NumberFormatter()
        formatter.numberStyle = .currency
        formatter.locale = Locale(identifier: "es_GT")
        formatter.currencyCode = code
        let digits = compact ? 0 : exponent(of: code)
        formatter.minimumFractionDigits = digits
        formatter.maximumFractionDigits = digits
        formatter.roundingMode = .halfUp
        let number = decimal(minor, currency: code) as NSDecimalNumber
        return formatter.string(from: number) ?? "\(number) \(code)"
    }

    /// What someone typed, in minor units; `nil` unless it is an exact,
    /// positive amount for that currency.
    static func parse(_ text: String, currency: String, locale: Locale = .current) -> Int? {
        let point = locale.decimalSeparator ?? "."
        let group = locale.groupingSeparator ?? ","
        let parts = text.trimmingCharacters(in: .whitespaces).components(separatedBy: point)
        guard parts.count <= 2 else { return nil }
        let fraction = parts.count == 2 ? parts[1] : ""
        let digits = exponent(of: currency)
        guard fraction.count <= digits else { return nil }

        let groups = parts[0].components(separatedBy: group)
        if groups.count > 1 {
            guard (1...3).contains(groups[0].count),
                  groups.dropFirst().allSatisfy({ $0.count == 3 }) else { return nil }
        }
        let whole = groups.joined()
        let all = whole + fraction.padding(toLength: digits, withPad: "0", startingAt: 0)
        guard !(whole + fraction).isEmpty,
              all.allSatisfy({ $0.isASCII && $0.isNumber }),
              let minor = Int(all), minor > 0, minor <= maxMinor else { return nil }
        return minor
    }
}
