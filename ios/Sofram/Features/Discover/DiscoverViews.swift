import SwiftUI

struct DiscoverView: View {
    @EnvironmentObject private var session: SessionStore
    @State private var searchText = ""
    @State private var selectedDate = Date()
    @State private var partySize = 2

    private var requestToken: String {
        "\(searchText)-\(selectedDate.formatted(.iso8601.year().month().day()))-\(partySize)"
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    heroPanel

                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Date")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            DatePicker("", selection: $selectedDate, displayedComponents: .date)
                                .labelsHidden()
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(SoframTheme.panel)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))

                        VStack(alignment: .leading, spacing: 6) {
                            Text("Party")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            Stepper("\(partySize) guests", value: $partySize, in: 1 ... 8)
                                .labelsHidden()
                                .overlay(alignment: .leading) {
                                    Text("\(partySize) guests")
                                        .font(.subheadline.weight(.medium))
                                        .allowsHitTesting(false)
                                }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(SoframTheme.panel)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }

                    TextField("Search restaurants or neighbourhoods", text: $searchText)
                        .textFieldStyle(.roundedBorder)

                    ForEach(session.restaurants) { restaurant in
                        NavigationLink(value: restaurant) {
                            RestaurantCard(restaurant: restaurant)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .topLeading)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .background(SoframTheme.background)
            .navigationTitle(String(localized: "discover.title", defaultValue: "Discover"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(SoframTheme.background, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .navigationDestination(for: RestaurantSummary.self) { restaurant in
                RestaurantDetailView(restaurant: restaurant, initialDate: selectedDate, initialPartySize: partySize)
            }
            .task(id: requestToken) {
                try? await session.loadDinerData(query: searchText.isEmpty ? nil : searchText, date: selectedDate, partySize: partySize)
            }
            .refreshable {
                try? await session.loadDinerData(query: searchText.isEmpty ? nil : searchText, date: selectedDate, partySize: partySize)
            }
        }
    }

    private var heroPanel: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Tables tonight")
                .font(.system(size: 22, weight: .semibold, design: .rounded))
            Text("Live availability, cleaner holds, and a faster route into the right room.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .padding(18)
        .background(
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .fill(
                    LinearGradient(
                        colors: [SoframTheme.panel, Color(red: 0.98, green: 0.92, blue: 0.88)],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
        )
    }
}

private struct RestaurantCard: View {
    let restaurant: RestaurantSummary

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            AsyncImage(url: URL(string: restaurant.coverImageUrl ?? "")) { image in
                image
                    .resizable()
                    .scaledToFill()
            } placeholder: {
                Rectangle()
                    .fill(SoframTheme.panel)
                    .overlay(Image(systemName: "fork.knife").font(.largeTitle).foregroundStyle(.secondary))
            }
            .frame(height: 150)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))

            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(restaurant.name)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(SoframTheme.ink)
                    Spacer()
                    Text(restaurant.priceBand)
                        .font(.footnote.weight(.bold))
                        .foregroundStyle(SoframTheme.primary)
                }

                Text(restaurant.cuisineTags.joined(separator: " · "))
                    .font(.footnote)
                    .foregroundStyle(.secondary)

                if let average = restaurant.reviewSummary.averageRating {
                    Label("\(average, specifier: "%.1f") • \(restaurant.reviewSummary.reviewCount) reviews", systemImage: "star.fill")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                Text(restaurant.nextAvailableTimes.isEmpty ? "Check live availability" : "Next: \(restaurant.nextAvailableTimes.joined(separator: " · "))")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(SoframTheme.primary)
            }
        }
        .padding(14)
        .background(.white)
        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .shadow(color: .black.opacity(0.05), radius: 14, x: 0, y: 8)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(restaurant.name), \(restaurant.priceBand), next \(restaurant.nextAvailableTimes.joined(separator: ", "))")
    }
}

struct RestaurantDetailView: View {
    @EnvironmentObject private var session: SessionStore
    @Environment(\.dismiss) private var dismiss

    let restaurant: RestaurantSummary
    let initialDate: Date
    let initialPartySize: Int

    @State private var detail: RestaurantDetail?
    @State private var availability: [AvailabilitySlot] = []
    @State private var selectedDate: Date
    @State private var partySize: Int
    @State private var selectedSlot: AvailabilitySlot?

    init(restaurant: RestaurantSummary, initialDate: Date, initialPartySize: Int) {
        self.restaurant = restaurant
        self.initialDate = initialDate
        self.initialPartySize = initialPartySize
        _selectedDate = State(initialValue: initialDate)
        _partySize = State(initialValue: initialPartySize)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                RestaurantCard(restaurant: restaurant)

                if let detail {
                    Text(detail.description ?? "A reservation-ready dining room.")
                        .font(.body)

                    HStack {
                        Label(detail.location?.neighborhood ?? detail.location?.city ?? "Location", systemImage: "mappin")
                        Spacer()
                        Button(detail.id == restaurant.id ? "Saved" : "Save") {
                            session.toggleSaved(restaurantID: restaurant.id)
                        }
                    }
                    .font(.subheadline)

                    if let policy = detail.policy {
                        GroupBox("Booking policy") {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Cancellation window: \(policy.cancellationWindowMinutes / 60)h")
                                Text(policy.requiresDeposit ? "Deposit: \(policy.depositAmountMinor / 100) \(policy.currency)" : "No deposit required")
                            }
                            .font(.footnote)
                        }
                    }

                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            DatePicker("Date", selection: $selectedDate, displayedComponents: .date)
                            Stepper("Party \(partySize)", value: $partySize, in: 1 ... 8)
                                .labelsHidden()
                        }

                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 88), spacing: 10)], spacing: 10) {
                            ForEach(availability) { slot in
                                Button(slot.label) {
                                    selectedSlot = slot
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(slot.available ? SoframTheme.primary : .gray)
                                .disabled(!slot.available)
                            }
                        }
                    }

                    VStack(alignment: .leading, spacing: 12) {
                        Text("Verified diner reviews")
                            .font(.headline)
                        ForEach(detail.reviews.prefix(3)) { review in
                            VStack(alignment: .leading, spacing: 6) {
                                Text(review.user.displayName)
                                    .font(.subheadline.weight(.semibold))
                                Text(review.body)
                                    .font(.footnote)
                                    .foregroundStyle(.secondary)
                            }
                            .padding(.vertical, 8)
                        }
                    }
                } else {
                    ProgressView()
                }
            }
            .padding(20)
            .padding(.bottom, 110)
        }
        .navigationTitle(restaurant.name)
        .navigationBarTitleDisplayMode(.inline)
        .task(id: "\(selectedDate)-\(partySize)") {
            await load()
        }
        .sheet(item: $selectedSlot) { slot in
            ReservationComposerSheet(restaurant: restaurant, slot: slot, partySize: partySize)
        }
    }

    private func load() async {
        do {
            detail = try await session.fetchRestaurantDetail(id: restaurant.id)
            availability = try await session.fetchAvailability(restaurantID: restaurant.id, date: selectedDate, partySize: partySize).slots
        } catch {
            session.errorMessage = error.localizedDescription
        }
    }
}

private struct ReservationComposerSheet: View {
    @EnvironmentObject private var session: SessionStore
    @Environment(\.dismiss) private var dismiss

    let restaurant: RestaurantSummary
    let slot: AvailabilitySlot
    let partySize: Int

    @State private var notes = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Reservation") {
                    LabeledContent("Restaurant", value: restaurant.name)
                    LabeledContent("Time", value: slot.label)
                    LabeledContent("Party size", value: "\(partySize)")
                    if slot.depositRequired {
                        Text("This slot requires a deposit.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }

                Section("Notes") {
                    TextField("Special requests", text: $notes, axis: .vertical)
                }
            }
            .navigationTitle("Confirm")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Close") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Book") {
                        Task {
                            do {
                                _ = try await session.createReservation(
                                    restaurantID: restaurant.id,
                                    partySize: partySize,
                                    startAt: slot.startAt,
                                    notes: notes
                                )
                                dismiss()
                            } catch {
                                session.errorMessage = error.localizedDescription
                            }
                        }
                    }
                }
            }
        }
    }
}
