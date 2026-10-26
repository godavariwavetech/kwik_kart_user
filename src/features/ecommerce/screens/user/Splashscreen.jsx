import React from 'react';
import {Image, StyleSheet} from 'react-native';

// Super Mart boot splash. Same contract as features/splash/screens/SplashScreen (the Utsav one,
// kept intact): no timer or navigation of its own — RootNavigator mounts it while `showSplash`
// holds (boot delay + landing resolution) and swaps the tree out when that clears.
export default function SuperMartSplashScreen() {
  return (
    <Image
      source={require('../../../../assets/supermartsplash.png')}
      style={styles.bg}
      resizeMode="cover"
    />
  );
}

const styles = StyleSheet.create({
  bg: {flex: 1, width: '100%', height: '100%', backgroundColor: '#FFFFFF'},
});
