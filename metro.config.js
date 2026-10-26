const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const defaultConfig = getDefaultConfig(__dirname);
const { assetExts, sourceExts } = defaultConfig.resolver;

const config = {
  transformer: {
    babelTransformerPath: require.resolve("react-native-svg-transformer"),
  },
  resolver: {
    assetExts: assetExts.filter((ext) => ext !== "svg"),
    sourceExts: [...sourceExts, "svg"],
    // Native build scratch dirs (CMake .cxx, Gradle build) appear and vanish mid-build; watching
    // them crashes Metro's file watcher with ENOENT.
    blockList: [/[\\/]\.cxx[\\/].*/, /[\\/]android[\\/](.*[\\/])?build[\\/].*/],
  },
};

module.exports = mergeConfig(defaultConfig, config);
