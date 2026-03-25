import Foundation
import SwiftData

@Model
final class CachedReservation {
    @Attribute(.unique) var id: String
    var restaurantName: String
    var restaurantAddress: String
    var status: String
    var startAt: Date
    var partySize: Int
    var updatedAt: Date

    init(id: String, restaurantName: String, restaurantAddress: String, status: String, startAt: Date, partySize: Int, updatedAt: Date) {
        self.id = id
        self.restaurantName = restaurantName
        self.restaurantAddress = restaurantAddress
        self.status = status
        self.startAt = startAt
        self.partySize = partySize
        self.updatedAt = updatedAt
    }
}
