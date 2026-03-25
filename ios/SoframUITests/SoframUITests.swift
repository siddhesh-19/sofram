import XCTest

final class SoframUITests: XCTestCase {
    func testLaunchesIntoAuthFlow() {
        let app = XCUIApplication()
        app.launchArguments.append("--uitesting")
        app.launchEnvironment["UITEST_MODE"] = "1"
        app.launch()

        XCTAssertTrue(app.staticTexts["Sofram"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.textFields["Email"].exists)
        XCTAssertTrue(app.secureTextFields["Password"].exists)
    }
}
