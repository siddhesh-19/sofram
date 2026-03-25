import Foundation
import SwiftData

@Model
final class CachedRestaurant {
    @Attribute(.unique) var id: String
    var slug: String
    var name: String
    var priceBand: String
    var cuisineSummary: String
    var coverImageUrl: String?
    var reviewAverage: Double
    var reviewCount: Int
    var neighborhood: String
    var city: String
    var nextAvailableSummary: String
    var isSaved: Bool
    var updatedAt: Date

    init(
        id: String,
        slug: String,
        name: String,
        priceBand: String,
        cuisineSummary: String,
        coverImageUrl: String?,
        reviewAverage: Double,
        reviewCount: Int,
        neighborhood: String,
        city: String,
        nextAvailableSummary: String,
        isSaved: Bool,
        updatedAt: Date
    ) {
        self.id = id
        self.slug = slug
        self.name = name
        self.priceBand = priceBand
        self.cuisineSummary = cuisineSummary
        self.coverImageUrl = coverImageUrl
        self.reviewAverage = reviewAverage
        self.reviewCount = reviewCount
        self.neighborhood = neighborhood
        self.city = city
        self.nextAvailableSummary = nextAvailableSummary
        self.isSaved = isSaved
        self.updatedAt = updatedAt
    }
}
