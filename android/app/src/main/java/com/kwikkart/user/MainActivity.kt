package com.kwikkart.user

import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "KwikKartUser"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  // react-native-screens' ScreenStackFragment refuses to be restored from a saved instance
  // state (its own screen stack is always rebuilt from JS on cold start) — if Android kills this
  // Activity in the background (memory pressure while another Activity, e.g. Razorpay's
  // CheckoutActivity, is in the foreground during a payment) and then tries to restore it, that
  // throws IllegalStateException("Screen fragments should never be restored") and crashes the
  // whole app right as the user returns from payment.
  // https://github.com/software-mansion/react-native-screens/issues/17#issuecomment-424704067
  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(Bundle())
  }
}
