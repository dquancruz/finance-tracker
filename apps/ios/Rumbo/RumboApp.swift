import SwiftUI

@main
struct RumboApp: App {
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            Group {
                if model.isSignedIn { HomeView() } else { LoginView() }
            }
            .environment(model)
            .tint(Theme.brand)
            .onOpenURL { model.open($0) }
        }
    }
}
