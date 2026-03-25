import XCTest
@testable import Sofram

final class ModelDecodingTests: XCTestCase {
    func testReservationDecodesSnakeCasePayload() throws {
        let payload = """
        {
          "reservation": {
            "id": "abc",
            "restaurant_id": "rest-1",
            "restaurant_name": "Ember Yard",
            "restaurant_address": "21 Broadwick Street",
            "user_id": "user-1",
            "party_size": 2,
            "start_at": "2026-03-28T19:00:00Z",
            "end_at": "2026-03-28T20:30:00Z",
            "status": "CONFIRMED",
            "assigned_table_ids": [],
            "cancellation_deadline_at": null,
            "deposit_amount_minor": 1500,
            "currency": "GBP",
            "created_at": "2026-03-25T19:00:00Z"
          }
        }
        """

        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        let response = try decoder.decode(ReservationDetailResponse.self, from: Data(payload.utf8))

        XCTAssertEqual(response.reservation.restaurantName, "Ember Yard")
        XCTAssertEqual(response.reservation.partySize, 2)
    }
}
