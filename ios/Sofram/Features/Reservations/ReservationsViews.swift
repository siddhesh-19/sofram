import SwiftUI

struct ReservationsView: View {
    @EnvironmentObject private var session: SessionStore

    private var upcoming: [ReservationSummary] {
        session.reservations.filter {
            (ISO8601DateFormatter().date(from: $0.startAt) ?? .distantPast) >= .now
        }
    }

    private var past: [ReservationSummary] {
        session.reservations.filter {
            (ISO8601DateFormatter().date(from: $0.startAt) ?? .distantFuture) < .now
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section("Upcoming") {
                    ForEach(upcoming) { reservation in
                        NavigationLink {
                            ReservationDetailView(reservation: reservation)
                        } label: {
                            ReservationRow(reservation: reservation)
                        }
                    }
                }

                Section("Past") {
                    ForEach(past) { reservation in
                        ReservationRow(reservation: reservation)
                    }
                }
            }
            .navigationTitle(String(localized: "reservations.title", defaultValue: "Reservations"))
            .refreshable {
                try? await session.loadDinerData()
            }
        }
    }
}

struct ReservationRow: View {
    let reservation: ReservationSummary

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(reservation.restaurantName)
                .font(.headline)
            Text(reservation.formattedStart)
                .font(.subheadline)
            Label("\(reservation.partySize) guests", systemImage: "person.2")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .padding(.vertical, 6)
    }
}

private struct ReservationDetailView: View {
    @EnvironmentObject private var session: SessionStore
    let reservation: ReservationSummary

    var body: some View {
        Form {
            Section("Details") {
                LabeledContent("Restaurant", value: reservation.restaurantName)
                LabeledContent("Time", value: reservation.formattedStart)
                LabeledContent("Status", value: reservation.status)
                LabeledContent("Party", value: "\(reservation.partySize)")
            }

            if let amount = reservation.depositAmountMinor, let currency = reservation.currency {
                Section("Deposit") {
                    Text("\(amount / 100) \(currency)")
                }
            }

            Section {
                Button("Cancel reservation", role: .destructive) {
                    Task {
                        await session.cancelReservation(reservation)
                    }
                }
                .disabled(reservation.status == "CANCELED")
            }
        }
        .navigationTitle("Reservation")
    }
}
