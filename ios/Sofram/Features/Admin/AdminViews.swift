import SwiftUI

struct AdminShellView: View {
    var body: some View {
        TabView {
            AdminDashboardView()
                .tabItem { Label("Dashboard", systemImage: "chart.bar") }
            AdminRestaurantsView()
                .tabItem { Label("Restaurants", systemImage: "building.2") }
            AdminReservationsView()
                .tabItem { Label("Reservations", systemImage: "calendar.badge.clock") }
            AdminSupportView()
                .tabItem { Label("Support", systemImage: "lifepreserver") }
            AdminAuditView()
                .tabItem { Label("Audit", systemImage: "text.badge.checkmark") }
        }
        .tint(SoframTheme.primary)
    }
}

private struct AdminDashboardView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                adminMetric(title: "Pending restaurants", value: "\(session.pendingRestaurants.count)")
                adminMetric(title: "Recent reservations", value: "\(session.adminReservations.count)")
                adminMetric(title: "Audit events", value: "\(session.auditLogs.count)")
                Spacer()
            }
            .padding()
            .navigationTitle("Dashboard")
            .task {
                try? await session.loadAdminData()
            }
        }
    }

    private func adminMetric(title: String, value: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.caption)
                .foregroundStyle(.secondary)
            Text(value)
                .font(.system(size: 34, weight: .bold, design: .rounded))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18)
        .background(SoframTheme.panel)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

private struct AdminRestaurantsView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            List(session.pendingRestaurants) { restaurant in
                VStack(alignment: .leading, spacing: 8) {
                    Text(restaurant.name)
                        .font(.headline)
                    Text(restaurant.location?.city ?? "")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    Button("Approve") {
                        Task {
                            await session.approve(restaurant)
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(SoframTheme.primary)
                }
                .padding(.vertical, 6)
            }
            .navigationTitle("Restaurants")
            .task {
                try? await session.loadAdminData()
            }
        }
    }
}

private struct AdminReservationsView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            List(session.adminReservations) { reservation in
                ReservationRow(reservation: reservation)
            }
            .navigationTitle("Reservations")
            .task {
                try? await session.loadAdminData()
            }
        }
    }
}

private struct AdminSupportView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            List(session.adminReservations.prefix(10)) { reservation in
                VStack(alignment: .leading, spacing: 6) {
                    Text(reservation.restaurantName)
                        .font(.headline)
                    Text("Status: \(reservation.status)")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Support")
            .task {
                try? await session.loadAdminData()
            }
        }
    }
}

private struct AdminAuditView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            List(session.auditLogs) { entry in
                VStack(alignment: .leading, spacing: 6) {
                    Text(entry.action)
                        .font(.headline)
                    Text("\(entry.actor.displayName) · \(entry.createdAt)")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Audit")
            .task {
                try? await session.loadAdminData()
            }
        }
    }
}
