import XCTest
@testable import Sofram

final class ShellResolverTests: XCTestCase {
    func testAdminRoleWins() {
        XCTAssertEqual(ShellResolver.preferredShell(for: [.diner, .admin]), .admin)
    }

    func testStaffRoleFallsBackBeforeDiner() {
        XCTAssertEqual(ShellResolver.preferredShell(for: [.diner, .restaurantStaff]), .staff)
    }
}
