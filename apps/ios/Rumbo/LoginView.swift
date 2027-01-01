import SwiftUI

struct LoginView: View {
    @Environment(AppModel.self) private var model
    @State private var email = ""
    @State private var password = ""

    private var ready: Bool { !email.isEmpty && !password.isEmpty && !model.isLoading }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Rumbo").font(.largeTitle.bold()).foregroundStyle(Theme.ink)
                Text("Tus finanzas, con dirección.").foregroundStyle(Theme.inkMuted)

                VStack(spacing: 12) {
                    TextField("Correo", text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    SecureField("Contraseña", text: $password)
                        .textContentType(.password)
                        .onSubmit(signIn)
                }
                .padding(.top, 16)
                .textFieldStyle(FieldStyle())

                if let message = model.errorMessage {
                    Text(message).font(.subheadline).foregroundStyle(Theme.negative)
                }

                Button(action: signIn) {
                    Text(model.isLoading ? "Entrando…" : "Entrar")
                        .font(.headline)
                        .foregroundStyle(Theme.onBrand)
                        .frame(maxWidth: .infinity, minHeight: 50)
                        .background(Theme.brand, in: RoundedRectangle(cornerRadius: 14))
                }
                .disabled(!ready)
                .opacity(ready ? 1 : 0.6)
            }
            .padding(24)
            .padding(.top, 48)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.background)
    }

    private func signIn() {
        guard ready else { return }
        Task { await model.signIn(email: email, password: password) }
    }
}

private struct FieldStyle: TextFieldStyle {
    func _body(configuration: TextField<Self._Label>) -> some View {
        configuration
            .padding(.horizontal, 14)
            .frame(minHeight: 50)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.inkMuted.opacity(0.6)))
    }
}
