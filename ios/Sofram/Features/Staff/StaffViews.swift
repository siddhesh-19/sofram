import SwiftUI

struct StaffShellView: View {
    var body: some View {
        TabView {
            StaffShiftView()
                .tabItem { Label("Shift", systemImage: "clock.arrow.circlepath") }
            StaffReservationsView()
                .tabItem { Label("Reservations", systemImage: "list.bullet.clipboard") }
            StaffWaitlistView()
                .tabItem { Label("Waitlist", systemImage: "text.badge.clock") }
            StaffGuestsView()
                .tabItem { Label("Guests", systemImage: "person.3") }
            StaffSettingsView()
                .tabItem { Label("Settings", systemImage: "gearshape") }
        }
        .tint(SoframTheme.primary)
    }
}

private struct StaffShiftView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if let snapshot = session.shiftSnapshot {
                        HStack(spacing: 12) {
                            metric("Covers", value: "\(snapshot.stats.covers)")
                            metric("Confirmed", value: "\(snapshot.stats.confirmed)")
                            metric("Waitlist", value: "\(snapshot.stats.waitlistCount)")
                        }

                        ForEach(snapshot.reservations) { reservation in
                            ReservationRow(reservation: reservation)
                        }
                    } else {
                        ProgressView()
                    }
                }
                .padding()
            }
            .navigationTitle("Shift")
            .task {
                try? await session.loadStaffData()
            }
        }
    }

    private func metric(_ title: String, value: String) -> some View {
        VStack(alignment: .leading) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.title3.bold())
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .background(SoframTheme.panel)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

private struct StaffReservationsView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            List(session.staffReservations) { reservation in
                ReservationRow(reservation: reservation)
            }
            .navigationTitle("Reservations")
            .task {
                try? await session.loadStaffData()
            }
        }
    }
}

private struct StaffWaitlistView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            List(session.waitlist) { entry in
                VStack(alignment: .leading, spacing: 4) {
                    Text(entry.name ?? "Walk-in")
                        .font(.headline)
                    Text("\(entry.partySize) guests · \(entry.quotedMin)-\(entry.quotedMax) min")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Waitlist")
            .task {
                try? await session.loadStaffData()
            }
        }
    }
}

private struct StaffGuestsView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            List(session.staffReservations) { reservation in
                VStack(alignment: .leading, spacing: 6) {
                    Text(reservation.restaurantName)
                        .font(.headline)
                    Text("Guest reference: \(reservation.userId.prefix(8))")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Guests")
            .task {
                try? await session.loadStaffData()
            }
        }
    }
}

private struct StaffSettingsView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            Form {
                Section("Memberships") {
                    ForEach(session.user?.restaurantMemberships ?? []) { membership in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(membership.restaurantName)
                            Text(membership.role.rawValue)
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        }
                    }
                }

                Section("Endpoint") {
                    Text(session.baseURLString)
                        .font(.footnote)
                }
            }
            .navigationTitle("Settings")
        }
    }
}
