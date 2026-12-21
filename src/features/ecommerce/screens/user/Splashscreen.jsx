import React from 'react';
import {Image, StyleSheet, View, useWindowDimensions} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

// Kwik Kart boot splash. Same contract as features/splash/screens/SplashScreen (the Utsav one,
// kept intact): no timer or navigation of its own — RootNavigator mounts it while `showSplash`
// holds (boot delay + landing resolution) and swaps the tree out when that clears.
//
// The logo asset is the square store icon (round badge on a green tile). Only the badge is
// shown: the image is drawn larger than a circular, clipped frame so the tile's corners fall
// outside it, and whatever sliver of the tile's green survives blends into the gradient.
const BADGE_RATIO = 0.74; // badge diameter / icon width in playstore_icon_512x512.png

export default function SuperMartSplashScreen() {
  const {width} = useWindowDimensions();
  const badge = Math.min(width * 0.62, 280);
  const icon = badge / BADGE_RATIO;
  return (
    <LinearGradient
      colors={['#641E32', '#641E32', '#641E32']}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 1}}
      style={styles.bg}>
      <View
        style={[
          styles.badge,
          {width: badge, height: badge, borderRadius: badge / 2},
        ]}>
        <Image
          source={require('../../../../assets/playstore_icon_512x512.png')}
          style={{width: icon, height: icon}}
          resizeMode="contain"
        />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  bg: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  badge: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#2B1A1F',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: {width: 0, height: 4},
  },
});
