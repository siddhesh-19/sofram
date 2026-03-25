import Foundation
import SwiftData

@MainActor
final class CacheStore {
    let modelContainer: ModelContainer

    init(inMemory: Bool = false) {
        let schema = Schema([CachedRestaurant.self, CachedReservation.self])
        let configuration = ModelConfiguration(schema: schema, isStoredInMemoryOnly: inMemory)
        do {
            self.modelContainer = try ModelContainer(for: schema, configurations: [configuration])
        } catch {
            fatalError("Failed to create model container: \(error)")
        }
    }

    func loadRestaurants() -> [CachedRestaurant] {
        let context = ModelContext(modelContainer)
        let descriptor = FetchDescriptor<CachedRestaurant>(sortBy: [SortDescriptor(\.name)])
        return (try? context.fetch(descriptor)) ?? []
    }

    func loadReservations() -> [CachedReservation] {
        let context = ModelContext(modelContainer)
        let descriptor = FetchDescriptor<CachedReservation>(sortBy: [SortDescriptor(\.startAt)])
        return (try? context.fetch(descriptor)) ?? []
    }

    func saveRestaurants(_ restaurants: [RestaurantSummary]) {
        let context = ModelContext(modelContainer)
        let existing = loadRestaurants()
        let savedLookup = Dictionary(uniqueKeysWithValues: existing.map { ($0.id, $0.isSaved) })

        existing.forEach { context.delete($0) }

        for restaurant in restaurants {
            let cached = CachedRestaurant(
                id: restaurant.id,
                slug: restaurant.slug,
                name: restaurant.name,
                priceBand: restaurant.priceBand,
                cuisineSummary: restaurant.cuisineTags.joined(separator: " · "),
                coverImageUrl: restaurant.coverImageUrl,
                reviewAverage: restaurant.reviewSummary.averageRating ?? 0,
                reviewCount: restaurant.reviewSummary.reviewCount,
                neighborhood: restaurant.location?.neighborhood ?? "",
                city: restaurant.location?.city ?? "",
                nextAvailableSummary: restaurant.nextAvailableTimes.joined(separator: " · "),
                isSaved: savedLookup[restaurant.id] ?? false,
                updatedAt: Date()
            )
            context.insert(cached)
        }

        try? context.save()
    }

    func saveReservations(_ reservations: [ReservationSummary]) {
        let context = ModelContext(modelContainer)
        let existing = loadReservations()
        existing.forEach { context.delete($0) }

        for reservation in reservations {
            let cached = CachedReservation(
                id: reservation.id,
                restaurantName: reservation.restaurantName,
                restaurantAddress: reservation.restaurantAddress ?? "",
                status: reservation.status,
                startAt: ISO8601DateFormatter().date(from: reservation.startAt) ?? .now,
                partySize: reservation.partySize,
                updatedAt: Date()
            )
            context.insert(cached)
        }

        try? context.save()
    }

    func toggleSaved(restaurantID: String) {
        let context = ModelContext(modelContainer)
        let descriptor = FetchDescriptor<CachedRestaurant>(predicate: #Predicate { $0.id == restaurantID })

        guard let restaurant = try? context.fetch(descriptor).first else {
            return
        }

        restaurant.isSaved.toggle()
        try? context.save()
    }
}
