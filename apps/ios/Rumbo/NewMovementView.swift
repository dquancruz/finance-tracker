import SwiftUI

struct NewMovementView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    @State var kind: MovementKind
    @State private var amount = ""
    @State private var date = Date.now
    @State private var notes = ""
    @State private var accountId: String?
    @State private var categoryId: String?
    @State private var accounts: [Account] = []
    @State private var categories: [MovementCategory] = []
    @State private var isLoading = true
    @State private var isSaving = false
    @State private var errorMessage: String?
    @FocusState private var amountFocused: Bool

    private var account: Account? { accounts.first { $0.id == accountId } }
    private var amountMinor: Int? {
        account.flatMap { Money.parse(amount, currency: $0.currency) }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Tipo", selection: $kind) {
                        ForEach(MovementKind.allCases) { Text($0.label).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    HStack {
                        Text(account?.currency ?? "").foregroundStyle(Theme.inkMuted)
                        TextField("0.00", text: $amount)
                            .keyboardType(.decimalPad)
                            .font(.system(size: 40, weight: .bold))
                            .monospacedDigit()
                            .foregroundStyle(kind == .expense ? Theme.negative : Theme.positive)
                            .focused($amountFocused)
                            .accessibilityLabel("Monto")
                    }
                    if !amount.isEmpty, account != nil, amountMinor == nil {
                        Text("Escribe un monto válido, mayor que cero.")
                            .font(.footnote).foregroundStyle(Theme.negative)
                    }
                }
                Section {
                    Picker("Cuenta", selection: $accountId) {
                        ForEach(accounts) { Text($0.name).tag(Optional($0.id)) }
                    }
                    Picker("Categoría", selection: $categoryId) {
                        Text("Sin categoría").tag(String?.none)
                        ForEach(categories.filter { ($0.kind ?? .expense) == kind }) {
                            Text("\($0.icon) \($0.name)").tag(Optional($0.id))
                        }
                    }
                    DatePicker("Fecha", selection: $date, displayedComponents: .date)
                    TextField("Nota (opcional)", text: $notes)
                }
                if !isLoading, accounts.isEmpty, errorMessage == nil {
                    Text("Primero crea una cuenta en la web de Rumbo.").foregroundStyle(Theme.warning)
                }
                if let errorMessage {
                    Text(errorMessage).foregroundStyle(Theme.negative)
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.background)
            .navigationTitle("Nuevo movimiento")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(isSaving ? "Guardando…" : "Guardar") { Task { await save() } }
                        .disabled(amountMinor == nil || isSaving)
                }
            }
            .onChange(of: kind) { categoryId = nil }
            .task { await load() }
            .onAppear { amountFocused = true }
            .interactiveDismissDisabled(isSaving)
        }
    }

    private func load() async {
        defer { isLoading = false }
        do {
            let client = APIClient.current()
            async let accounts = client.accounts()
            async let categories = client.categories()
            (self.accounts, self.categories) = try await (accounts, categories)
            accountId = accountId ?? self.accounts.first?.id
        } catch is CancellationError {
            // the form was closed
        } catch {
            show(error)
        }
    }

    private func save() async {
        guard let account, let amountMinor, !isSaving else { return }
        isSaving = true
        errorMessage = nil
        defer { isSaving = false }
        let note = notes.trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            try await APIClient.current().create(NewMovement(
                type: kind, accountId: account.id, amountMinor: amountMinor,
                date: CalendarDay(date), categoryId: categoryId, notes: note.isEmpty ? nil : note))
            dismiss()
            await model.refresh()
        } catch {
            show(error)
        }
    }

    private func show(_ error: Error) {
        errorMessage = error.localizedDescription
        if error as? APIError == .sessionExpired { model.handle(error) }
    }
}
