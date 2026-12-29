// End-to-end check of what App Review will try, on the App Review build (ios-test-deploy, staging API):
//   test1_PlaceCodOrder        login -> store home -> product -> cart/checkout -> COD order -> Order Details
//                              -> the Orders tab lists it
//   test2_LogoutAndDeleteDialog Profile: Terms / Privacy rows present, Delete account asks for confirmation
//                              (cancelled: the account is the shared review login), Logout -> login screen
//
// Run by `bundle exec fastlane ios e2e` / the "iOS E2E" GitHub workflow. Same target as the screenshot test
// (KwikKartUserUITests, added at run time by fastlane/Fastfile). Elements are found by React Native testIDs.
//
// Needs the staging seed (kwikkart_backend database/2026-12-26-test-grocery-store-seed.sql): the review
// login 9999999999 / 1234, store org 1032 with super_mart + COD, products, and a saved default address.
// Each run places one real COD order on staging.

import XCTest

@MainActor
final class KwikKartUserE2ETests: XCTestCase {
  private let app = XCUIApplication()
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  private let mobile = "9999999999"
  private let otp = "1234"

  override func setUpWithError() throws {
    continueAfterFailure = false
    app.launch()
  }

  // Alphabetical order = run order: the order test signs in, the logout test ends signed out.
  func test1_PlaceCodOrder() throws {
    signInIfNeeded()
    waitForStoreHome()

    let card = el("product-card")
    XCTAssertTrue(card.waitForExistence(timeout: 60), "No products on the store home")
    card.tap()

    let add = el("product-add")
    XCTAssertTrue(add.waitForExistence(timeout: 30), "Product detail did not open")
    add.tap()
    allowSystemAlerts()

    // Checkout (the cart). The seeded default address is picked on its own.
    let place = el("checkout-place-order")
    XCTAssertTrue(place.waitForExistence(timeout: 30), "Checkout did not open after Add to cart")
    if el("checkout-address-missing").waitForExistence(timeout: 5) {
      XCTFail("Test account has no saved address: re-run the staging seed")
    }
    XCTAssertTrue(waitUntil(timeout: 30) { place.isEnabled }, "Place Order stayed disabled (delivery / stock / COD check)")
    scrollTo(place)
    place.tap()

    let confirmBtn = el("dialog-confirm")
    XCTAssertTrue(confirmBtn.waitForExistence(timeout: 10), "Order confirmation did not appear")
    confirmBtn.tap()

    let view = el("order-placed-view")
    XCTAssertTrue(view.waitForExistence(timeout: 45), "Order was not placed (no success popup)")
    XCTAssertTrue(text("Cash on Delivery").exists, "Success popup does not say Cash on Delivery")
    settle(1) // the popup's buttons fade in
    view.tap()
    XCTAssertTrue(
      text("Order Details").waitForExistence(timeout: 20) || text("Track Order").exists,
      "Order Details did not open")

    // The order is listed on the Orders tab.
    app.terminate()
    app.launch()
    waitForStoreHome()
    el("tab-Orders").tap()
    XCTAssertTrue(text("Cash on Delivery").waitForExistence(timeout: 20) || hasOrderRow(),
                  "Orders tab shows no order")
  }

  func test2_LogoutAndDeleteDialog() throws {
    signInIfNeeded()
    waitForStoreHome()

    let profileTab = el("tab-Profile")
    XCTAssertTrue(profileTab.waitForExistence(timeout: 20), "Profile tab not found")
    profileTab.tap()

    // Legal links App Review looks for.
    for title in ["Terms & Conditions", "Privacy Policy"] {
      let row = text(title)
      scrollTo(row)
      XCTAssertTrue(row.exists, "\(title) row missing on Profile")
    }

    // Delete account: confirmation shown, then cancelled (deleting would remove the shared review login).
    let delete = el("profile-delete-account")
    scrollTo(delete)
    XCTAssertTrue(delete.exists, "Delete account button missing on Profile")
    delete.tap()
    XCTAssertTrue(el("dialog-confirm").waitForExistence(timeout: 10), "Delete account did not ask for confirmation")
    el("dialog-cancel").tap()
    XCTAssertTrue(waitUntil(timeout: 5) { !self.el("dialog-confirm").exists }, "Delete confirmation did not close")

    // Logout -> back to the login screen.
    let logout = el("profile-logout")
    scrollTo(logout)
    logout.tap()
    let ok = el("dialog-confirm")
    XCTAssertTrue(ok.waitForExistence(timeout: 10), "Logout did not ask for confirmation")
    ok.tap()
    XCTAssertTrue(el("login-phone").waitForExistence(timeout: 20), "Logout did not return to the login screen")
  }

  // MARK: - Steps

  private func signInIfNeeded() {
    let phone = el("login-phone")
    guard phone.waitForExistence(timeout: 30) else { return } // already signed in
    phone.tap()
    settle(1)
    // One key at a time: fast typeText() drops keys in the React Native input (CI kept "9999" of 10 digits).
    for ch in mobile { phone.typeText(String(ch)); settle(0.4) }
    settle(1)
    el("login-send-otp").tap()

    let code = el("login-otp")
    XCTAssertTrue(code.waitForExistence(timeout: 30), "OTP step did not appear")
    // Hidden input behind the OTP boxes: tap it by coordinate, then press number-pad keys (CI: typeText
    // had no keyboard focus after tapping the row).
    let input = app.textFields.firstMatch
    if input.waitForExistence(timeout: 5) { input.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
    else { code.tap() }
    settle(1)
    for ch in otp {
      let key = app.keys[String(ch)]
      if key.waitForExistence(timeout: 3) { key.tap() } else { app.typeText(String(ch)) }
      settle(0.4)
    }
    settle(1)
    el("login-verify").tap()
  }

  private func waitForStoreHome() {
    let ok = waitUntil(timeout: 90) {
      self.allowSystemAlerts()
      return self.el("tab-Home").exists
    }
    XCTAssertTrue(ok, "Store home did not appear")
  }

  // MARK: - Helpers

  private func el(_ id: String) -> XCUIElement {
    app.descendants(matching: .any).matching(identifier: id).firstMatch
  }

  // Any element whose accessibility label contains this text (RN merges a touchable's texts, icon glyphs
  // included, into one label).
  private func text(_ label: String) -> XCUIElement {
    app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", label)).firstMatch
  }

  private func hasOrderRow() -> Bool {
    app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'Cash on Delivery' OR label CONTAINS '#'")).count > 0
  }

  private func settle(_ seconds: TimeInterval) {
    Thread.sleep(forTimeInterval: seconds)
  }

  private func waitUntil(timeout: TimeInterval, _ condition: () -> Bool) -> Bool {
    let deadline = Date().addingTimeInterval(timeout)
    while Date() < deadline {
      if condition() { return true }
      settle(0.5)
    }
    return condition()
  }

  // Swipes the main scroll view up until the element is on screen (max 6 swipes).
  private func scrollTo(_ element: XCUIElement) {
    for _ in 0..<6 {
      if element.exists && element.isHittable { return }
      app.swipeUp()
      settle(0.5)
    }
  }

  // Location and notification prompts belong to SpringBoard, not the app.
  private func allowSystemAlerts() {
    let labels = ["Allow While Using App", "Allow", "OK", "Allow Once"]
    for _ in 0..<3 {
      let alert = springboard.alerts.firstMatch
      guard alert.waitForExistence(timeout: 1) else { return }
      guard let label = labels.first(where: { alert.buttons[$0].exists }) else { return }
      alert.buttons[label].tap()
      settle(1)
    }
  }
}
