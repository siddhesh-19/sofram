import Foundation
import SwiftUI

@MainActor
final class SessionStore: ObservableObject {
    enum Phase {
        case loading
        case signedOut
        case signedIn
    }

    @Published private(set) var phase: Phase = .loading
    @Published private(set) var user: AuthUser?
    @Published private(set) var restaurants: [RestaurantSummary] = []
    @Published private(set) var reservations: [ReservationSummary] = []
    @Published private(set) var shiftSnapshot: ShiftSnapshot?
    @Published private(set) var staffReservations: [ReservationSummary] = []
    @Published private(set) var waitlist: [WaitlistEntry] = []
    @Published private(set) var pendingRestaurants: [AdminRestaurant] = []
    @Published private(set) var adminReservations: [ReservationSummary] = []
    @Published private(set) var auditLogs: [AuditLogEntry] = []
    @Published var errorMessage: String?

    let apiClient: APIClient
    let cacheStore: CacheStore
    private let keychain = KeychainStore()

    private var storedSession: StoredSession?

    init(
        apiClient: APIClient = APIClient(),
        cacheStore: CacheStore = CacheStore(),
        uiTesting: Bool = ProcessInfo.processInfo.arguments.contains("--uitesting")
            || ProcessInfo.processInfo.environment["UITEST_MODE"] == "1"
    ) {
        self.apiClient = apiClient
        self.cacheStore = cacheStore

        if uiTesting {
            seedUITestData()
        } else {
            bootstrapFromCache()
            restoreStoredSession()
        }
    }

    var shell: AppShell {
        ShellResolver.preferredShell(for: user?.roles ?? [.diner])
    }

    var baseURLString: String {
        apiClient.baseURLString
    }

    var savedRestaurants: [CachedRestaurant] {
        cacheStore.loadRestaurants().filter(\.isSaved)
    }

    func login(email: String, password: String) async {
        do {
            let session = try await apiClient.login(email: email, password: password)
            storeSession(session)
            try await refreshForCurrentRole()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func register(name: String, email: String, password: String) async {
        do {
            let session = try await apiClient.register(name: name, email: email, password: password)
            storeSession(session)
            try await refreshForCurrentRole()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func logout() {
        storedSession = nil
        user = nil
        restaurants = []
        reservations = []
        shiftSnapshot = nil
        staffReservations = []
        waitlist = []
        pendingRestaurants = []
        adminReservations = []
        auditLogs = []
        keychain.remove("session")
        phase = .signedOut
    }

    func updateBaseURL(_ value: String) {
        apiClient.updateBaseURL(value)
    }

    func refreshForCurrentRole() async throws {
        phase = .signedIn
        switch shell {
        case .diner:
            try await loadDinerData()
        case .staff:
            try await loadStaffData()
        case .admin:
            try await loadAdminData()
        }
    }

    func loadDinerData(query: String? = nil, date: Date = .now, partySize: Int = 2) async throws {
        guard let token = storedSession?.accessToken else {
            phase = .signedOut
            return
        }

        let dateString = date.formatted(.iso8601.year().month().day())
        async let restaurantsResponse = apiClient.fetchRestaurants(query: query, date: dateString, partySize: partySize)
        async let reservationsResponse = apiClient.fetchReservations(token: token)

        let restaurantsValue = try await restaurantsResponse.restaurants
        let reservationsValue = try await reservationsResponse
        restaurants = restaurantsValue
        reservations = reservationsValue
        cacheStore.saveRestaurants(restaurantsValue)
        cacheStore.saveReservations(reservationsValue)
    }

    func loadStaffData() async throws {
        guard let token = storedSession?.accessToken else {
            return
        }

        async let shift = apiClient.fetchShift(token: token)
        async let reservations = apiClient.fetchPortalReservations(token: token)
        async let waitlist = apiClient.fetchWaitlist(token: token)

        shiftSnapshot = try await shift
        staffReservations = try await reservations
        self.waitlist = try await waitlist
    }

    func loadAdminData() async throws {
        guard let token = storedSession?.accessToken else {
            return
        }

        async let pending = apiClient.fetchPendingRestaurants(token: token)
        async let reservations = apiClient.fetchAdminReservations(token: token)
        async let logs = apiClient.fetchAuditLogs(token: token)

        pendingRestaurants = try await pending
        adminReservations = try await reservations
        auditLogs = try await logs
    }

    func fetchRestaurantDetail(id: String) async throws -> RestaurantDetail {
        try await apiClient.fetchRestaurantDetail(id: id)
    }

    func fetchAvailability(restaurantID: String, date: Date, partySize: Int) async throws -> AvailabilityResponse {
        try await apiClient.fetchAvailability(
            restaurantID: restaurantID,
            date: date.formatted(.iso8601.year().month().day()),
            partySize: partySize
        )
    }

    func createReservation(restaurantID: String, partySize: Int, startAt: String, notes: String) async throws -> ReservationSummary {
        guard let token = storedSession?.accessToken else {
            throw APIError.unauthorized
        }

        let response = try await apiClient.createReservation(
            token: token,
            request: CreateReservationRequest(
                restaurantId: restaurantID,
                partySize: partySize,
                startAt: startAt,
                specialRequests: notes.isEmpty ? nil : notes
            )
        )
        reservations.insert(response.reservation, at: 0)
        cacheStore.saveReservations(reservations)
        return response.reservation
    }

    func cancelReservation(_ reservation: ReservationSummary) async {
        guard let token = storedSession?.accessToken else {
            return
        }

        do {
            let response = try await apiClient.cancelReservation(token: token, reservationID: reservation.id)
            if let index = reservations.firstIndex(where: { $0.id == response.reservation.id }) {
                reservations[index] = response.reservation
            }
            cacheStore.saveReservations(reservations)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func approve(_ restaurant: AdminRestaurant) async {
        guard let token = storedSession?.accessToken else {
            return
        }

        do {
            try await apiClient.approveRestaurant(token: token, restaurantID: restaurant.id)
            try await loadAdminData()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func toggleSaved(restaurantID: String) {
        cacheStore.toggleSaved(restaurantID: restaurantID)
        objectWillChange.send()
    }

    private func bootstrapFromCache() {
        restaurants = cacheStore.loadRestaurants().map {
            RestaurantSummary(
                id: $0.id,
                slug: $0.slug,
                name: $0.name,
                priceBand: $0.priceBand,
                cuisineTags: $0.cuisineSummary.components(separatedBy: " · ").filter { !$0.isEmpty },
                accessibilityTags: [],
                description: nil,
                coverImageUrl: $0.coverImageUrl,
                location: RestaurantLocation(
                    addressLine1: "",
                    city: $0.city,
                    region: "",
                    postalCode: "",
                    countryCode: "",
                    neighborhood: $0.neighborhood.isEmpty ? nil : $0.neighborhood,
                    latitude: 51.509865,
                    longitude: -0.118092
                ),
                reviewSummary: ReviewSummary(averageRating: $0.reviewAverage, reviewCount: $0.reviewCount),
                nextAvailableTimes: $0.nextAvailableSummary.isEmpty ? [] : $0.nextAvailableSummary.components(separatedBy: " · ")
            )
        }

        reservations = cacheStore.loadReservations().map {
            ReservationSummary(
                id: $0.id,
                restaurantId: $0.id,
                restaurantName: $0.restaurantName,
                restaurantAddress: $0.restaurantAddress,
                userId: "",
                partySize: $0.partySize,
                startAt: ISO8601DateFormatter().string(from: $0.startAt),
                endAt: ISO8601DateFormatter().string(from: $0.startAt.addingTimeInterval(90 * 60)),
                status: $0.status,
                assignedTableIds: [],
                cancellationDeadlineAt: nil,
                depositAmountMinor: nil,
                currency: nil,
                createdAt: ISO8601DateFormatter().string(from: $0.updatedAt)
            )
        }
    }

    private func restoreStoredSession() {
        guard let data = keychain.get(for: "session"),
              let session = try? JSONDecoder().decode(StoredSession.self, from: data)
        else {
            phase = .signedOut
            return
        }

        storedSession = session
        user = session.user
        phase = .signedIn

        Task {
            try? await refreshForCurrentRole()
        }
    }

    private func storeSession(_ session: SessionResponse) {
        let stored = StoredSession(accessToken: session.accessToken, refreshToken: session.refreshToken, user: session.user)
        storedSession = stored
        user = session.user
        if let data = try? JSONEncoder().encode(stored) {
            keychain.set(data, for: "session")
        }
        phase = .signedIn
    }

    private func seedUITestData() {
        let membership = RestaurantMembership(restaurantId: UUID().uuidString, restaurantName: "Ember Yard", role: .manager)
        user = AuthUser(id: UUID().uuidString, email: "ui@sofram.app", displayName: "UI Test", locale: "en-GB", roles: [.diner], restaurantMemberships: [membership])
        restaurants = [
            RestaurantSummary(
                id: UUID().uuidString,
                slug: "ember-yard",
                name: "Ember Yard",
                priceBand: "$$$",
                cuisineTags: ["Mediterranean", "Small Plates"],
                accessibilityTags: ["Outdoor seating"],
                description: "A polished Soho dining room for UI tests.",
                coverImageUrl: nil,
                location: RestaurantLocation(addressLine1: "21 Broadwick Street", city: "London", region: "London", postalCode: "W1F 0DF", countryCode: "GB", neighborhood: "Soho", latitude: 51.5138, longitude: -0.1351),
                reviewSummary: ReviewSummary(averageRating: 4.8, reviewCount: 124),
                nextAvailableTimes: ["18:30", "19:00", "20:00"]
            )
        ]
        reservations = [
            ReservationSummary(
                id: UUID().uuidString,
                restaurantId: UUID().uuidString,
                restaurantName: "Ember Yard",
                restaurantAddress: "21 Broadwick Street",
                userId: UUID().uuidString,
                partySize: 2,
                startAt: ISO8601DateFormatter().string(from: .now.addingTimeInterval(3600)),
                endAt: ISO8601DateFormatter().string(from: .now.addingTimeInterval(7200)),
                status: "CONFIRMED",
                assignedTableIds: [],
                cancellationDeadlineAt: nil,
                depositAmountMinor: 1500,
                currency: "GBP",
                createdAt: ISO8601DateFormatter().string(from: .now)
            )
        ]
        phase = .signedIn
    }
}
