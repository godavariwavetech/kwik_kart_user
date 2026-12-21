# Kwik Kart User — iOS setup and master parity

Branch `ios-deploy`. JS/feature code is identical to `master` (`git diff master ios-deploy -- src` is
empty apart from the iOS fixes listed below), so every master screen/flow ships on iOS. What
differed was the **native iOS project**, which was the bare React Native template.

Status words: **Implemented** (done in repo) · **Credentials** (needs a value from you) ·
**Mac test** (cannot be run on Windows; nothing here has been run on an iOS device/simulator) ·
**Reference** (visual comparison pending, no iOS reference design in the repo).

## Native changes
| Area | Change | Status |
|---|---|---|
| Permissions | Camera, microphone, photo library (+add), location-when-in-use strings (location one was empty) | Implemented · Mac test |
| Icons | Ionicons/MaterialCommunityIcons/MaterialIcons/Feather added to `UIAppFonts` (without them every icon is "?") | Implemented · Mac test |
| Push (Firebase/FCM) | `AppDelegate` configures Firebase only if `GoogleService-Info.plist` exists; `remote-notification` background mode; `aps-environment` entitlement; `use_modular_headers!` in Podfile | Implemented · **Credentials** · Mac test |
| Notifee sound | `order_buzzer.wav` copied into the iOS bundle (push.js sends `order_buzzer.wav`) | Implemented · Mac test |
| Deep links | `utsav://` URL scheme, Universal Links entitlement (`applinks:utsavz.com`), `RCTLinkingManager` forwarding in `AppDelegate` | Implemented · **Credentials** (AASA file + Team ID) · Mac test |
| Razorpay / UPI | `LSApplicationQueriesSchemes` for UPI apps; bundle id registered as URL scheme | Implemented · Mac test (real payment) |
| Maps | iOS uses Apple Maps (`provider` undefined); Android keeps Google. No iOS key needed | Implemented · Mac test |
| OTP | `textContentType="oneTimeCode"` so iOS offers the SMS code (Android keeps `react-native-otp-verify`) | Implemented · Mac test |
| Location gate | "Open settings" link now also shown on iOS when location is off | Implemented · Mac test |
| Update prompt | iOS opens the App Store (`APP_STORE_ID` in `src/config/config.js`) instead of `market://` | Implemented · **Credentials** (App Store id) |
| Display name | `CFBundleDisplayName` "Kwik Kart" (was "KwikKartUser") | Implemented |

## Android-only code (`Platform.OS` audit) — decisions
| Code | iOS handling |
|---|---|
| `PermissionsAndroid` camera/mic/location in Search, JoinUtsav, TryOn, CreateYourStore, product forms | Guarded by `Platform.OS === 'android'`; on iOS the image-picker / camera-kit / nitro-sound / geolocation libraries prompt themselves using the new usage strings |
| `ToastAndroid` fallback (Overlays) | Only a fallback when the toast host is unmounted; in-app toast is used |
| Android MediaStore save (AiImageActions) | iOS already uses the share sheet ("Save Image") |
| `react-native-otp-verify`, install-referrer deferred deep link (`deepLink.js`) | Android-only by nature (no iOS equivalent). Invite links still work through the scheme / Universal Links; a link tapped *before install* is not replayed on first launch |
| Date pickers, KeyboardAvoidingView | Already have iOS branches |

## Credentials / configuration you must provide
1. **`ios/KwikKartUser/GoogleService-Info.plist`** — add an iOS app with bundle id `com.kwikkart.user`
   to the Firebase project (Android is `utsav-project-007`), download the plist, drag into Xcode
   (target KwikKartUser, "Copy items"). Upload an **APNs auth key (.p8)** under Firebase → Cloud Messaging.
2. **Apple Team** — set Signing & Capabilities → Team. Enable Push Notifications and Associated
   Domains for `com.kwikkart.user` (entitlements file already references them).
3. **Universal Links** — serve `https://utsavz.com/.well-known/apple-app-site-association` listing
   `<TeamID>.com.kwikkart.user` for path `/mart/*` (also `www.`). Custom scheme works without it.
4. **`APP_STORE_ID`** in `src/config/config.js` once the app exists in App Store Connect.
5. **Razorpay** — nothing extra in the app; confirm the Razorpay account has iOS/UPI intent enabled.
6. **`baseURL`** in `src/config/config.js` currently points at `http://127.0.0.1:2407` (local dev).
   A device build needs the production/staging URL.
7. Optional: Google Maps on iOS needs a key restricted to the bundle id plus `GMSServices.provideAPIKey`
   and the `react-native-maps` Google pod; not needed with Apple Maps.

## Steps on a Mac
```sh
cd kwik_kart_user
npm install
bundle install
cd ios && bundle exec pod install && cd ..
open ios/KwikKartUser.xcworkspace      # set Team, add GoogleService-Info.plist
npx react-native run-ios               # simulator smoke test, then a real device
```
Things most likely to need a tweak on first build: `pod install` module-map errors (Podfile
`use_modular_headers!`), and the `RCTLinkingManager` calls in `AppDelegate.swift` (if `import React`
doesn't expose them, add `#import <React/RCTLinkingManager.h>` to a bridging header).

Test on device: login + OTP autofill, location prompt, store browse, buy checkout with Razorpay
(card + UPI app return), rental checkout/AutoPay, orders/rental orders (return, cancel, extend, upgrade),
push (foreground, background, killed, tap routing, order buzzer sound), QR scan, voice search,
camera/photo pick, maps address picker, Meet link opening (video calls), invite deep links, share/PDF.
