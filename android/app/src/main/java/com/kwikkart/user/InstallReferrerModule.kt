package com.kwikkart.user

import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

// Play Install Referrer (2026-10-05): the `referrer` the Play Store link carried when this app
// was installed -- e.g. "mart_code=ABC123" from https://utsavz.com/mart/ABC123 (inviteCtrl's
// martPage). It is how a Super Mart join code survives "app not installed -> Play Store ->
// install -> first open". Resolves null when unavailable (sideloaded/debug install, no Play
// Store, any error); never rejects. Read from JS by src/lib/deepLink.js, once per install.
class InstallReferrerModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "InstallReferrer"

  @ReactMethod
  fun getReferrer(promise: Promise) {
    val client = InstallReferrerClient.newBuilder(reactApplicationContext).build()
    var settled = false
    fun settle(value: String?) {
      if (settled) return
      settled = true
      promise.resolve(value)
      try { client.endConnection() } catch (_: Exception) {}
    }
    try {
      client.startConnection(object : InstallReferrerStateListener {
        override fun onInstallReferrerSetupFinished(code: Int) {
          if (code == InstallReferrerClient.InstallReferrerResponse.OK) {
            settle(try { client.installReferrer.installReferrer } catch (_: Exception) { null })
          } else {
            settle(null)
          }
        }
        override fun onInstallReferrerServiceDisconnected() = settle(null)
      })
    } catch (_: Exception) {
      settle(null)
    }
  }
}

class InstallReferrerPackage : ReactPackage {
  override fun createNativeModules(ctx: ReactApplicationContext): List<NativeModule> =
      listOf(InstallReferrerModule(ctx))
  override fun createViewManagers(ctx: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
