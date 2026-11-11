module.exports = {
  preset: 'react-native',
  // Redux Toolkit's immer and redux-persist ship ESM; let Babel transform them (plus the RN
  // packages the preset already transforms) so store/slice tests can run.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|immer|redux-persist)/)',
  ],
};
