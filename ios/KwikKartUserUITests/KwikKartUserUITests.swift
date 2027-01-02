// App Store screenshots (fastlane snapshot). Run by `bundle exec fastlane ios screenshots` on a Mac /
// the iOS Screenshots GitHub workflow -- not part of the normal build. The target is added to the Xcode
// project by fastlane/Fastfile (ensure_ui_test_target) at run time; SnapshotHelper.swift is copied in
// from the installed fastlane gem, so it always matches the fastlane version.
//
// Flow: static App Review login (9999999999 / 1234, staging API) -> store home -> product -> cart ->
// Wishlist, Orders and Profile tabs. Elements are found by the testIDs set in the React Native screens
// (testID = accessibilityIdentifier on iOS).

import XCTest

// @MainActor: SnapshotHelper's functions and XCUIApplication/XCUIElement are main-actor isolated.
@MainActor
final class KwikKartUserUITests: XCTestCase {
  private let app = XCUIApplication()
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  private let mobile = "9999999999"
  private let otp = "1234"

  override func setUpWithError() throws {
    continueAfterFailure = false
    setupSnapshot(app)
    app.launch()
  }

  func testScreenshots() throws {
    signInIfNeeded()
    // Past login, a screen that fails must not cost the others (each CI run is ~1 hour): record the
    // failure and carry on to the next screenshot.
    continueAfterFailure = true
    waitForStoreHome()

    // 1. Store home. Run 52516275083: the home shows category tiles (CategoryGrid), not product cards.
    XCTAssertTrue(el("category-tile").waitForExistence(timeout: 60), "No categories on the store home")
    settle(4) // tile images
    snapshot("01_Home", timeWaitingForIdle: 0)

    // 2. Category -> product list -> product detail. Try the first few tiles in case one is empty.
    let tiles = app.descendants(matching: .any).matching(identifier: "category-tile")
    var opened = false
    for i in 0..<min(4, max(tiles.count, 1)) {
      if i > 0 { app.terminate(); app.launch(); waitForStoreHome() }
      let tile = tiles.element(boundBy: i)
      guard tile.waitForExistence(timeout: 30) else { continue }
      tile.tap()
      if el("product-card").waitForExistence(timeout: 30) { opened = true; break }
    }
    XCTAssertTrue(opened, "No category with products")
    settle(4) // product images
    snapshot("01b_Category", timeWaitingForIdle: 0)
    el("product-card").tap()
    XCTAssertTrue(el("product-add").waitForExistence(timeout: 30), "Product detail did not open")
    settle(3)
    snapshot("02_Product", timeWaitingForIdle: 0)

    // Wishlist it (only when not already, so a second device's run does not un-wishlist it).
    if el("product-wishlist").exists { el("product-wishlist").tap(); settle(2) }

    // 3. Cart: Add to cart opens it.
    el("product-add").tap()
    allowSystemAlerts()
    settle(4)
    snapshot("03_Cart", timeWaitingForIdle: 0)

    // Back to the tabs: a relaunch keeps the session and lands on the store home.
    app.terminate()
    app.launch()
    waitForStoreHome()

    // 4-6. Tabs.
    for (tab, name) in [("tab-Wishlist", "04_Wishlist"), ("tab-Orders", "05_Orders"), ("tab-Profile", "06_Profile")] {
      let button = el(tab)
      XCTAssertTrue(button.waitForExistence(timeout: 20), "\(tab) not found")
      button.tap()
      settle(4)
      snapshot(name, timeWaitingForIdle: 0)
    }
  }

  // MARK: - Steps

  private func signInIfNeeded() {
    let phone = el("login-phone")
    // Already signed in on this simulator (an earlier run): the store home comes up instead.
    guard phone.waitForExistence(timeout: 30) else { return }
    // 0. Login screen (only on a simulator that is not signed in yet -- always the case on CI).
    settle(2)
    snapshot("00_Login", timeWaitingForIdle: 0)
    phone.tap()
    settle(1)
    typeSlowly(mobile, into: phone)

    // Run 52461731816 (CI): the OTP step never appeared after one tap, though the API answered from the
    // runner's network. Try twice, then save a screenshot and the element tree before failing.
    let code = el("login-otp")
    for attempt in 1...2 {
      print("[login] attempt \(attempt): phone field value = \(String(describing: phone.value))")
      let send = el("login-send-otp")
      guard send.exists else { break } // left the phone step (e.g. an error screen): report below
      if attempt > 1 { // a key may have been dropped: clear the field and type the number again
        phone.tap()
        phone.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 14))
        settle(1)
        typeSlowly(mobile, into: phone)
      }
      if !send.isHittable { app.swipeDown(); settle(1) } // keyboard covering the button
      send.tap()
      if code.waitForExistence(timeout: 25) { break }
    }
    if !code.exists {
      snapshot("zz_debug_login", timeWaitingForIdle: 0)
      print("[login] element tree:\n\(app.debugDescription)")
      let shot = XCTAttachment(screenshot: app.screenshot())
      shot.name = "login-failed"
      shot.lifetime = .keepAlways
      add(shot)
    }
    XCTAssertTrue(code.exists, "OTP step did not appear")
    enterCode(otp, row: code)
    el("login-verify").tap()
  }

  private func waitForStoreHome() {
    let deadline = Date().addingTimeInterval(90)
    while Date() < deadline {
      allowSystemAlerts()
      if el("tab-Home").exists && !el("location-allow").exists { return }
      // The app's own "Allow location" gate, when the permission was not granted up front.
      if el("location-allow").exists { el("location-allow").tap(); settle(2); allowSystemAlerts() }
      settle(1)
    }
    XCTFail("Store home did not appear")
  }

  // MARK: - Helpers

  // The OTP boxes are drawn over one invisible TextInput (CodeInput). Run 52480796022: tapping the row and
  // app.typeText() failed with "Neither element nor any descendant has keyboard focus". Tap the hidden
  // field itself by coordinate (it is not "hittable" at opacity 0), then press the number-pad keys.
  private func enterCode(_ digits: String, row: XCUIElement) {
    let input = app.textFields.firstMatch // the only text field on the OTP step
    if input.waitForExistence(timeout: 5) {
      input.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    } else {
      row.tap()
    }
    settle(1)
    for ch in digits {
      let key = app.keys[String(ch)]
      if key.waitForExistence(timeout: 3) { key.tap() }
      else if input.exists { input.typeText(String(ch)) }
      else { app.typeText(String(ch)) }
      settle(0.4)
    }
    settle(1)
  }

  // typeText() sends keys faster than the React Native controlled input keeps up with: run 52470767919
  // typed 10 digits and the field kept only "9999". One key at a time, then check what the field shows
  // (the field's accessibility value still said all 10 digits, so it cannot be used to check).
  private func typeSlowly(_ text: String, into field: XCUIElement? = nil) {
    for ch in text {
      if let field { field.typeText(String(ch)) } else { app.typeText(String(ch)) }
      settle(0.4)
    }
    settle(1)
  }

  private func el(_ id: String) -> XCUIElement {
    app.descendants(matching: .any).matching(identifier: id).firstMatch
  }

  private func settle(_ seconds: TimeInterval) {
    Thread.sleep(forTimeInterval: seconds)
  }

  // Location and notification prompts are system alerts (owned by SpringBoard, not the app).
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
