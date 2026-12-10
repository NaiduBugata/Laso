module.exports = {
  project: {
    ios: {},
    android: {}, // disable Android platform auto linking
  },
  assets: ['./assets/fonts/'], // fonts are copied from here
  dependencies: {
    // Disable auto linking for any native dependencies that might cause issues
    // Add specific packages here if needed
  },
};
