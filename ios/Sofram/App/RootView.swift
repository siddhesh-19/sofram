import SwiftUI

struct RootView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        ZStack {
            SoframTheme.background
                .ignoresSafeArea()

            Group {
                switch session.phase {
                case .loading:
                    ProgressView()
                        .controlSize(.large)
                case .signedOut:
                    AuthView()
                case .signedIn:
                    switch session.shell {
                    case .diner:
                        DinerShellView()
                    case .staff:
                        StaffShellView()
                    case .admin:
                        AdminShellView()
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(SoframTheme.background.ignoresSafeArea())
        .preferredColorScheme(.light)
        .dynamicTypeSize(.xSmall ... .large)
        .alert("Notice", isPresented: Binding<Bool>(
            get: { session.errorMessage != nil },
            set: { if !$0 { session.errorMessage = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(session.errorMessage ?? "")
        }
    }
}

private struct DinerShellView: View {
    var body: some View {
        TabView {
            DiscoverView()
                .tabItem {
                    Label("Discover", systemImage: "magnifyingglass")
                }

            RestaurantMapView()
                .tabItem {
                    Label("Map", systemImage: "map")
                }

            ReservationsView()
                .tabItem {
                    Label("Reservations", systemImage: "calendar")
                }

            SavedView()
                .tabItem {
                    Label("Saved", systemImage: "heart")
                }

            ProfileView()
                .tabItem {
                    Label("Profile", systemImage: "person.crop.circle")
                }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(SoframTheme.background.ignoresSafeArea())
        .tint(SoframTheme.primary)
        .toolbarBackground(SoframTheme.background, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
    }
}
