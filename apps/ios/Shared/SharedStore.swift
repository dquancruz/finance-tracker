import Foundation
import Security

/// What the app and its widgets share through the App Group: the last summary
/// in a file and the session in the keychain.
enum SharedStore {
    private static var group: String {
        Bundle.main.object(forInfoDictionaryKey: "RumboAppGroup") as? String ?? ""
    }

    // MARK: Snapshot

    private static var snapshotURL: URL? {
        FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent("snapshot.json")
    }

    static func loadSnapshot() -> Snapshot? {
        guard let url = snapshotURL, let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Snapshot.self, from: data)
    }

    static func save(_ snapshot: Snapshot) {
        guard let url = snapshotURL, let data = try? JSONEncoder().encode(snapshot) else { return }
        // readable by the widgets with the phone locked, but not before the
        // first unlock after a restart
        try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    static func deleteSnapshot() {
        if let url = snapshotURL { try? FileManager.default.removeItem(at: url) }
    }

    // MARK: Session

    private static var sessionQuery: [CFString: Any] {
        [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: "rumbo.session",
            kSecAttrAccount: "access",
            kSecAttrAccessGroup: group,
        ]
    }

    static func loadSession() -> String? {
        var query = sessionQuery
        query[kSecReturnData] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    @discardableResult
    static func saveSession(_ value: String) -> Bool {
        deleteSession()
        var query = sessionQuery
        query[kSecValueData] = Data(value.utf8)
        // never leaves this device, not even in a backup
        query[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(query as CFDictionary, nil) == errSecSuccess
    }

    static func deleteSession() {
        SecItemDelete(sessionQuery as CFDictionary)
    }
}
