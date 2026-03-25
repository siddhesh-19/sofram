import SwiftUI

struct AuthView: View {
    enum Mode: String, CaseIterable, Identifiable {
        case login = "Login"
        case register = "Register"

        var id: String { rawValue }
    }

    @EnvironmentObject private var session: SessionStore
    @State private var mode: Mode = .login
    @State private var name = ""
    @State private var email = "diner@sofram.app"
    @State private var password = "DinerPass123!"

    var body: some View {
        NavigationStack {
            ZStack {
                LinearGradient(
                    colors: [SoframTheme.primary.opacity(0.95), Color(red: 0.18, green: 0.12, blue: 0.1)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
                .ignoresSafeArea()

                VStack(alignment: .leading, spacing: 24) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(String(localized: "auth.title", defaultValue: "Sofram"))
                            .font(.system(size: 42, weight: .bold, design: .serif))
                            .foregroundStyle(.white)
                        Text("A reservation platform for diners, staff, and admins.")
                            .foregroundStyle(.white.opacity(0.8))
                    }

                    Picker("Mode", selection: $mode) {
                        ForEach(Mode.allCases) { mode in
                            Text(mode.rawValue).tag(mode)
                        }
                    }
                    .pickerStyle(.segmented)

                    VStack(spacing: 16) {
                        if mode == .register {
                            TextField("Full name", text: $name)
                                .textContentType(.name)
                                .textFieldStyle(.roundedBorder)
                                .accessibilityLabel("Full name")
                        }

                        TextField("Email", text: $email)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .textContentType(.emailAddress)
                            .textFieldStyle(.roundedBorder)
                            .accessibilityLabel("Email")

                        SecureField("Password", text: $password)
                            .textFieldStyle(.roundedBorder)
                            .accessibilityLabel("Password")

                        Button {
                            Task {
                                if mode == .login {
                                    await session.login(email: email, password: password)
                                } else {
                                    await session.register(name: name, email: email, password: password)
                                }
                            }
                        } label: {
                            Text(mode == .login ? "Continue" : "Create account")
                                .fontWeight(.semibold)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 14)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(.white)
                        .foregroundStyle(SoframTheme.primary)
                        .accessibilityLabel(mode == .login ? "Continue" : "Create account")
                    }
                    .padding(24)
                    .background(.white)
                    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))

                    VStack(alignment: .leading, spacing: 8) {
                        Text("Seeded accounts")
                            .font(.headline)
                            .foregroundStyle(.white)
                        Text("Diner: diner@sofram.app / DinerPass123!")
                        Text("Staff: host@sofram.app / StaffPass123!")
                        Text("Admin: admin@sofram.app / AdminPass123!")
                    }
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.82))
                }
                .padding(24)
            }
        }
    }
}
