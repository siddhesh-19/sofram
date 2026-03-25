import SwiftUI

struct ProfileView: View {
    @EnvironmentObject private var session: SessionStore
    @State private var baseURL = ""

    var body: some View {
        NavigationStack {
            Form {
                if let user = session.user {
                    Section("Account") {
                        LabeledContent("Name", value: user.displayName)
                        LabeledContent("Email", value: user.email)
                        LabeledContent("Roles", value: user.roles.map(\.rawValue).joined(separator: ", "))
                    }
                }

                Section("Backend") {
                    TextField("API base URL", text: $baseURL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()

                    Button("Save endpoint") {
                        session.updateBaseURL(baseURL)
                    }
                }

                Section {
                    Button("Sign out", role: .destructive) {
                        session.logout()
                    }
                }
            }
            .navigationTitle("Profile")
            .onAppear {
                baseURL = session.baseURLString
            }
        }
    }
}
