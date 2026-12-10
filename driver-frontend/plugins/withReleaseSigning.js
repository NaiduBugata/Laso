const { withAppBuildGradle } = require("@expo/config-plugins");

const signingEnvironment = [
  "LASSO_ANDROID_KEYSTORE_FILE",
  "LASSO_ANDROID_KEYSTORE_PASSWORD",
  "LASSO_ANDROID_KEY_ALIAS",
  "LASSO_ANDROID_KEY_PASSWORD",
];

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    if (!contents.includes("LASSO_RELEASE_SIGNING_CONFIG")) {
      const signingConfigured = `// LASSO_RELEASE_SIGNING_CONFIG
def lassoReleaseSigningConfigured = ${JSON.stringify(signingEnvironment)}.every {
    def value = System.getenv(it)
    value != null && !value.trim().isEmpty()
}

`;
      contents = contents.replace("android {", `${signingConfigured}android {`);
      contents = contents.replace(
        "    signingConfigs {",
        `    signingConfigs {
        if (lassoReleaseSigningConfigured) {
            release {
                storeFile file(System.getenv("LASSO_ANDROID_KEYSTORE_FILE"))
                storePassword System.getenv("LASSO_ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("LASSO_ANDROID_KEY_ALIAS")
                keyPassword System.getenv("LASSO_ANDROID_KEY_PASSWORD")
            }
        }`,
      );
    }

    const buildTypesStart = contents.indexOf("    buildTypes {");
    const debugStart = contents.indexOf("        debug {", buildTypesStart);
    const debugEnd = contents.indexOf("\n        }", debugStart);
    const releaseStart = contents.indexOf("        release {", buildTypesStart);
    const releaseEnd = contents.indexOf("\n        }", releaseStart);
    if (buildTypesStart < 0 || debugStart < 0 || debugEnd < 0 || releaseStart < 0 || releaseEnd < 0) {
      throw new Error("Could not configure the release signing block in android/app/build.gradle.");
    }
    const debugBlock = contents
      .slice(debugStart, debugEnd)
      .replace(
        "signingConfig lassoReleaseSigningConfigured ? signingConfigs.release : signingConfigs.debug",
        "signingConfig signingConfigs.debug",
      );
    contents = `${contents.slice(0, debugStart)}${debugBlock}${contents.slice(debugEnd)}`;

    const correctedReleaseStart = contents.indexOf("        release {", buildTypesStart);
    const correctedReleaseEnd = contents.indexOf("\n        }", correctedReleaseStart);
    const originalReleaseBlock = contents.slice(correctedReleaseStart, correctedReleaseEnd);
    const releaseBlock = originalReleaseBlock.includes(
      "signingConfig lassoReleaseSigningConfigured ? signingConfigs.release : signingConfigs.debug",
    )
      ? originalReleaseBlock
      : originalReleaseBlock.replace(
        "signingConfig signingConfigs.debug",
        "signingConfig lassoReleaseSigningConfigured ? signingConfigs.release : signingConfigs.debug",
      );
    if (
      releaseBlock === originalReleaseBlock &&
      !originalReleaseBlock.includes(
        "signingConfig lassoReleaseSigningConfigured ? signingConfigs.release : signingConfigs.debug",
      )
    ) {
      throw new Error("Could not find release signing configuration in android/app/build.gradle.");
    }
    contents = `${contents.slice(0, correctedReleaseStart)}${releaseBlock}${contents.slice(correctedReleaseEnd)}`;

    modConfig.modResults.contents = contents;
    return modConfig;
  });
}

module.exports = withReleaseSigning;
