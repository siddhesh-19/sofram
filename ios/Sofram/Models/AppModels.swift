import Foundation

enum UserRole: String, Codable, CaseIterable, Hashable {
    case diner = "DINER"
    case restaurantStaff = "RESTAURANT_STAFF"
    case admin = "ADMIN"
}

enum AppShell: String {
    case diner
    case staff
    case admin
}

enum ShellResolver {
    static func preferredShell(for roles: [UserRole]) -> AppShell {
        if roles.contains(.admin) {
            return .admin
        }

        if roles.contains(.restaurantStaff) {
            return .staff
        }

        return .diner
    }
}

struct RestaurantMembership: Codable, Hashable, Identifiable {
    var id: String { restaurantId + role.rawValue }
    let restaurantId: String
    let restaurantName: String
    let role: StaffRole
}

enum StaffRole: String, Codable, Hashable {
    case owner = "OWNER"
    case manager = "MANAGER"
    case host = "HOST"
    case staff = "STAFF"
}

struct AuthUser: Codable, Hashable {
    let id: String
    let email: String
    let displayName: String
    let locale: String
    let roles: [UserRole]
    let restaurantMemberships: [RestaurantMembership]
}

struct SessionResponse: Codable {
    let accessToken: String
    let refreshToken: String
    let user: AuthUser
}

struct RestaurantListResponse: Codable {
    let restaurants: [RestaurantSummary]
}

struct RestaurantSummary: Codable, Hashable, Identifiable {
    let id: String
    let slug: String
    let name: String
    let priceBand: String
    let cuisineTags: [String]
    let accessibilityTags: [String]
    let description: String?
    let coverImageUrl: String?
    let location: RestaurantLocation?
    let reviewSummary: ReviewSummary
    let nextAvailableTimes: [String]
}

struct RestaurantDetailResponse: Codable {
    let restaurant: RestaurantDetail
}

struct RestaurantDetail: Codable, Hashable, Identifiable {
    let id: String
    let slug: String
    let name: String
    let timezone: String
    let status: String
    let priceBand: String
    let cuisineTags: [String]
    let accessibilityTags: [String]
    let description: String?
    let coverImageUrl: String?
    let location: RestaurantLocation?
    let media: [RestaurantMedia]
    let policy: BookingPolicy?
    let reviewSummary: ReviewSummary
    let reviews: [Review]
}

struct RestaurantLocation: Codable, Hashable {
    let addressLine1: String
    let city: String
    let region: String
    let postalCode: String
    let countryCode: String
    let neighborhood: String?
    let latitude: Double
    let longitude: Double
}

struct RestaurantMedia: Codable, Hashable, Identifiable {
    let id: String
    let kind: String
    let url: String
    let caption: String?
}

struct ReviewSummary: Codable, Hashable {
    let averageRating: Double?
    let reviewCount: Int
}

struct Review: Codable, Hashable, Identifiable {
    let id: String
    let rating: Int
    let body: String
    let createdAt: String
    let user: ReviewUser
}

struct ReviewUser: Codable, Hashable {
    let id: String
    let displayName: String
}

struct BookingPolicy: Codable, Hashable {
    let cancellationWindowMinutes: Int
    let requiresDeposit: Bool
    let depositAmountMinor: Int
    let currency: String
    let noShowFeeMinor: Int
}

struct AvailabilityResponse: Codable {
    let date: String
    let partySize: Int
    let timezone: String
    let slots: [AvailabilitySlot]
}

struct AvailabilitySlot: Codable, Hashable, Identifiable {
    var id: String { startAt }
    let startAt: String
    let label: String
    let available: Bool
    let remainingCovers: Int
    let depositRequired: Bool
}

struct ReservationListResponse: Codable {
    let reservations: [ReservationSummary]
}

struct ReservationDetailResponse: Codable {
    let reservation: ReservationSummary
}

struct ReservationSummary: Codable, Hashable, Identifiable {
    let id: String
    let restaurantId: String
    let restaurantName: String
    let restaurantAddress: String?
    let userId: String
    let partySize: Int
    let startAt: String
    let endAt: String
    let status: String
    let assignedTableIds: [String]
    let cancellationDeadlineAt: String?
    let depositAmountMinor: Int?
    let currency: String?
    let createdAt: String
}

struct PaymentIntentSummary: Codable, Hashable {
    let provider: String
    let externalId: String?
    let status: String
}

struct CreateReservationRequest: Codable {
    let restaurantId: String
    let partySize: Int
    let startAt: String
    let specialRequests: String?
}

struct CreateReservationResponse: Codable {
    let reservation: ReservationSummary
    let paymentIntent: PaymentIntentSummary?
}

struct ShiftSnapshot: Codable {
    let date: String?
    let reservations: [ReservationSummary]
    let stats: ShiftStats
}

struct ShiftStats: Codable {
    let covers: Int
    let confirmed: Int
    let seated: Int
    let canceled: Int
    let waitlistCount: Int
}

struct WaitlistResponse: Codable {
    let waitlist: [WaitlistEntry]
}

struct WaitlistEntry: Codable, Hashable, Identifiable {
    let id: String
    let userId: String?
    let restaurantId: String
    let name: String?
    let phoneE164: String?
    let partySize: Int
    let quotedMin: Int
    let quotedMax: Int
    let status: String
    let createdAt: String
}

struct PendingRestaurantsResponse: Codable {
    let restaurants: [AdminRestaurant]
}

struct AdminRestaurant: Codable, Hashable, Identifiable {
    let id: String
    let slug: String
    let name: String
    let timezone: String
    let status: String
    let priceBand: String
    let location: RestaurantLocation?
}

struct AuditLogsResponse: Codable {
    let auditLogs: [AuditLogEntry]
}

struct AuditLogEntry: Codable, Hashable, Identifiable {
    let id: String
    let action: String
    let targetType: String
    let targetId: String
    let createdAt: String
    let actor: ReviewUser
}

struct StoredSession: Codable {
    let accessToken: String
    let refreshToken: String
    let user: AuthUser
}

extension ReservationSummary {
    var formattedStart: String {
        guard let date = ISO8601DateFormatter().date(from: startAt) else {
            return startAt
        }

        return date.formatted(date: .abbreviated, time: .shortened)
    }
}
