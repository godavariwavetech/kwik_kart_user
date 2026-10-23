const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  resolver: {
    // Native build output (CMake temp dirs come and go during a Gradle build and crash the
    // file watcher on Windows) -- never JS sources.
    blockList: [/[\/]android[\/](build|\.cxx|\.gradle)[\/].*/, /[\/]android[\/]app[\/]build[\/].*/],
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
