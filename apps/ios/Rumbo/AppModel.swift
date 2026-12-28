import Foundation
import Observation
import WidgetKit

@MainActor @Observable
final class AppModel {
    private(set) var isSignedIn = SharedStore.loadSession() != nil
    private(set) var snapshot = SharedStore.loadSnapshot()
    private(set) var isLoading = false
    var errorMessage: String?
    /// The form being shown. A widget may ask for it before signing in: it
    /// opens afterwards.
    var newMovement: MovementKind?

    func open(_ url: URL) {
        guard let link = DeepLink(url) else { return }
        switch link {
        case .home: newMovement = nil
        case .newMovement(let kind): newMovement = kind
        }
    }

    func signIn(email: String, password: String) async {
        errorMessage = nil
        isLoading = true
        defer { isLoading = false }
        do {
            let access = try await APIClient.current().signIn(email: email, password: password)
            // the summary on this phone may belong to someone else
            clearSnapshot()
            guard SharedStore.saveSession(access) else {
                errorMessage = "No se pudo guardar la sesión en este iPhone."
                return
            }
            isSignedIn = true
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func signOut() {
        SharedStore.deleteSession()
        clearSnapshot()
        errorMessage = nil
        newMovement = nil
        isSignedIn = false
        WidgetCenter.shared.reloadAllTimelines()
    }

    func refresh() async {
        isLoading = true
        defer { isLoading = false }
        do {
            snapshot = try await SummaryLoader.refresh()
            errorMessage = nil
            WidgetCenter.shared.reloadAllTimelines()
        } catch is CancellationError {
            // the screen went away
        } catch {
            handle(error)
        }
    }

    /// An expired session goes back to the login; the widgets keep the last data.
    func handle(_ error: Error) {
        errorMessage = error.localizedDescription
        if error as? APIError == .sessionExpired {
            SharedStore.deleteSession()
            isSignedIn = false
        }
    }

    private func clearSnapshot() {
        SharedStore.deleteSnapshot()
        snapshot = nil
    }
}
