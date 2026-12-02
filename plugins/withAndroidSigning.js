const { withAppBuildGradle } = require('@expo/config-plugins');

/**
 * Config plugin: configure release signing in android/app/build.gradle so it
 * survives `expo prebuild` / `expo prebuild --clean`.
 *
 * The release keystore path and passwords are read from Gradle properties
 * (recommended: the global `~/.gradle/gradle.properties`, which prebuild does
 * not touch and which is never committed):
 *
 *   EASYTALK_RELEASE_STORE_FILE=/abs/path/easytalk-release.keystore
 *   EASYTALK_RELEASE_KEY_ALIAS=easytalk-key
 *   EASYTALK_RELEASE_STORE_PASSWORD=...
 *   EASYTALK_RELEASE_KEY_PASSWORD=...
 *
 * If EASYTALK_RELEASE_STORE_FILE is not defined, the release build keeps using
 * the debug signing config (previous behaviour), so `prebuild` never breaks for
 * contributors without the keystore.
 */

const RELEASE_SIGNING_BLOCK = `
    signingConfigs {
        release {
            if (project.hasProperty('EASYTALK_RELEASE_STORE_FILE')) {
                storeFile file(EASYTALK_RELEASE_STORE_FILE)
                storePassword EASYTALK_RELEASE_STORE_PASSWORD
                keyAlias EASYTALK_RELEASE_KEY_ALIAS
                keyPassword EASYTALK_RELEASE_KEY_PASSWORD
            }
        }
    }
`;

module.exports = function withAndroidSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withAndroidSigning supports only Groovy build.gradle');
    }

    let contents = cfg.modResults.contents;

    // 1) Point the release buildType at a release signingConfig.
    //    Do this BEFORE injecting the signingConfigs block, so the lazy regex
    //    cannot accidentally match the newly inserted block.
    contents = contents.replace(
      /(release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
      '$1signingConfig signingConfigs.release',
    );

    // 2) Inject the release signingConfig before buildTypes (idempotent).
    if (!contents.includes('EASYTALK_RELEASE_STORE_FILE')) {
      contents = contents.replace(
        /\n(\s*)buildTypes\s*\{/,
        `\n${RELEASE_SIGNING_BLOCK}\n$1buildTypes {`,
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
};
