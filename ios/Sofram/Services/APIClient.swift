import Foundation

enum APIError: LocalizedError {
    case invalidURL
    case server(String)
    case decoding
    case unauthorized

    var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "The API base URL is invalid."
        case .server(let message):
            return message
        case .decoding:
            return "The server response could not be decoded."
        case .unauthorized:
            return "Your session is no longer valid."
        }
    }
}

final class APIClient: @unchecked Sendable {
    private let session: URLSession
    private let decoder: JSONDecoder
    private let encoder: JSONEncoder
    private let defaults: UserDefaults

    init(session: URLSession = .shared, defaults: UserDefaults = .standard) {
        self.session = session
        self.defaults = defaults

        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        self.decoder = decoder

        let encoder = JSONEncoder()
        encoder.keyEncodingStrategy = .convertToSnakeCase
        self.encoder = encoder
    }

    var baseURLString: String {
        defaults.string(forKey: "api.baseURL") ?? "http://localhost:4000"
    }

    func updateBaseURL(_ value: String) {
        defaults.set(value, forKey: "api.baseURL")
    }

    func login(email: String, password: String) async throws -> SessionResponse {
        try await send(path: "/v1/auth/login", method: "POST", body: ["email": email, "password": password])
    }

    func register(name: String, email: String, password: String) async throws -> SessionResponse {
        try await send(
            path: "/v1/auth/register",
            method: "POST",
            body: ["displayName": name, "email": email, "password": password, "locale": "en-GB"]
        )
    }

    func fetchRestaurants(query: String?, date: String, partySize: Int) async throws -> RestaurantListResponse {
        var items = [URLQueryItem(name: "date", value: date), URLQueryItem(name: "party_size", value: String(partySize))]
        if let query, !query.isEmpty {
            items.append(URLQueryItem(name: "query", value: query))
        }

        return try await send(path: "/v1/restaurants", method: "GET", queryItems: items)
    }

    func fetchRestaurantDetail(id: String) async throws -> RestaurantDetail {
        let response: RestaurantDetailResponse = try await send(path: "/v1/restaurants/\(id)", method: "GET")
        return response.restaurant
    }

    func fetchAvailability(restaurantID: String, date: String, partySize: Int) async throws -> AvailabilityResponse {
        try await send(
            path: "/v1/restaurants/\(restaurantID)/availability",
            method: "GET",
            queryItems: [URLQueryItem(name: "date", value: date), URLQueryItem(name: "party_size", value: String(partySize))]
        )
    }

    func fetchReservations(token: String) async throws -> [ReservationSummary] {
        let response: ReservationListResponse = try await send(path: "/v1/reservations", method: "GET", token: token)
        return response.reservations
    }

    func createReservation(token: String, request: CreateReservationRequest) async throws -> CreateReservationResponse {
        try await send(
            path: "/v1/reservations",
            method: "POST",
            body: request,
            token: token,
            headers: ["Idempotency-Key": UUID().uuidString]
        )
    }

    func cancelReservation(token: String, reservationID: String) async throws -> ReservationDetailResponse {
        try await send(path: "/v1/reservations/\(reservationID)/cancel", method: "POST", token: token)
    }

    func fetchShift(token: String) async throws -> ShiftSnapshot {
        try await send(path: "/v1/restaurant_portal/shifts/today", method: "GET", token: token)
    }

    func fetchPortalReservations(token: String) async throws -> [ReservationSummary] {
        let response: ReservationListResponse = try await send(path: "/v1/restaurant_portal/reservations", method: "GET", token: token)
        return response.reservations
    }

    func fetchWaitlist(token: String) async throws -> [WaitlistEntry] {
        let response: WaitlistResponse = try await send(path: "/v1/restaurant_portal/waitlist", method: "GET", token: token)
        return response.waitlist
    }

    func fetchPendingRestaurants(token: String) async throws -> [AdminRestaurant] {
        let response: PendingRestaurantsResponse = try await send(
            path: "/v1/admin/restaurants",
            method: "GET",
            queryItems: [URLQueryItem(name: "status", value: "pending")],
            token: token
        )
        return response.restaurants
    }

    func approveRestaurant(token: String, restaurantID: String) async throws {
        let _: PendingRestaurantWrapper = try await send(
            path: "/v1/admin/restaurants/\(restaurantID)/approve",
            method: "POST",
            token: token
        )
    }

    func fetchAdminReservations(token: String) async throws -> [ReservationSummary] {
        let response: ReservationListResponse = try await send(path: "/v1/admin/reservations", method: "GET", token: token)
        return response.reservations
    }

    func fetchAuditLogs(token: String) async throws -> [AuditLogEntry] {
        let response: AuditLogsResponse = try await send(path: "/v1/admin/audit_logs", method: "GET", token: token)
        return response.auditLogs
    }

    private func send<Response: Decodable>(
        path: String,
        method: String,
        queryItems: [URLQueryItem] = [],
        body: Encodable? = nil,
        token: String? = nil,
        headers: [String: String] = [:]
    ) async throws -> Response {
        guard var components = URLComponents(string: baseURLString) else {
            throw APIError.invalidURL
        }

        components.path = path
        components.queryItems = queryItems.isEmpty ? nil : queryItems

        guard let url = components.url else {
            throw APIError.invalidURL
        }

        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")

        if let token {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }

        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }

        if let body {
            request.httpBody = try encoder.encode(AnyEncodable(body))
        }

        let (data, response) = try await session.data(for: request)
        guard let response = response as? HTTPURLResponse else {
            throw APIError.server("The server response was invalid.")
        }

        guard (200 ... 299).contains(response.statusCode) else {
            if response.statusCode == 401 {
                throw APIError.unauthorized
            }

            if let payload = try? decoder.decode(ServerError.self, from: data) {
                throw APIError.server(payload.error)
            }

            throw APIError.server("Request failed with status \(response.statusCode).")
        }

        guard !data.isEmpty else {
            return EmptyResponse() as! Response
        }

        do {
            return try decoder.decode(Response.self, from: data)
        } catch {
            throw APIError.decoding
        }
    }
}

private struct ServerError: Decodable {
    let error: String
}

private struct EmptyResponse: Decodable {}

private struct PendingRestaurantWrapper: Decodable {
    let restaurant: AdminRestaurant
}

private struct AnyEncodable: Encodable {
    private let encodeHandler: (Encoder) throws -> Void

    init(_ wrapped: Encodable) {
        self.encodeHandler = wrapped.encode
    }

    func encode(to encoder: Encoder) throws {
        try encodeHandler(encoder)
    }
}
