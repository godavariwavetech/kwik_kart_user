import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    configureFirebaseIfAvailable()

    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    window = UIWindow(frame: UIScreen.main.bounds)

    factory.startReactNative(
      withModuleName: "KwikKartUser",
      in: window,
      launchOptions: launchOptions
    )

    return true
  }

  // Firebase (push notifications, @react-native-firebase/messaging).
  //
  // Configured only when GoogleService-Info.plist is in the app bundle, so the app still starts
  // (push off, exactly like Android without google-services.json -- see index.js / lib/push.js)
  // until the real file is added. FIRApp is looked up by name rather than imported: a Swift
  // `import FirebaseCore` needs modular headers for the Firebase pods, and this project links
  // pods as static libraries. Same call as `FirebaseApp.configure()`.
  private func configureFirebaseIfAvailable() {
    guard Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil,
          let firApp = NSClassFromString("FIRApp") as AnyObject?,
          firApp.responds(to: NSSelectorFromString("configure"))
    else {
      NSLog("[Firebase] GoogleService-Info.plist not found; push notifications are disabled.")
      return
    }
    _ = firApp.perform(NSSelectorFromString("configure"))
  }

  // Deep links: custom scheme (utsav://mart/CODE, ...) and Universal Links
  // (https://utsavz.com/mart/CODE). Handed to React Native's Linking, which lib/deepLink.js reads.
  func application(
    _ app: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    return RCTLinkingManager.application(app, open: url, options: options)
  }

  func application(
    _ application: UIApplication,
    continue userActivity: NSUserActivity,
    restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
  ) -> Bool {
    return RCTLinkingManager.application(
      application,
      continue: userActivity,
      restorationHandler: restorationHandler
    )
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    self.bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
