const { withGradleProperties } = require('@expo/config-plugins');

// gradle.properties overrides for CI. Both settings exist because the
// GitHub-hosted runner (ubuntu-latest: 4 vCPU / 16 GB RAM / ~14 GB free disk)
// is not big enough for a stock Android release build of this app.
const PROPERTIES = {
  // EAS local builds have OOM'd with a Metaspace error compiling library resources
  // (react-native-screens etc.) under the default -XX:MaxMetaspaceSize=512m.
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1024m',

  // Only build the ABIs real devices use. The default is
  // armeabi-v7a,arm64-v8a,x86,x86_64 - the two x86 variants are emulator-only,
  // and building all four compiles skia + worklets native code four times over.
  // That is the heaviest part of the build and it was killing the runner
  // outright (job died mid-CMake with no error and no uploaded logs, which is
  // what a hard OOM/disk kill looks like from GitHub's side). Play splits the
  // app bundle per-ABI anyway, so dropping x86 costs nothing but emulator support.
  reactNativeArchitectures: 'armeabi-v7a,arm64-v8a',
};

const withAndroidGradleProps = (config) =>
  withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter(
      (item) => !(item.type === 'property' && item.key in PROPERTIES)
    );
    for (const [key, value] of Object.entries(PROPERTIES)) {
      config.modResults.push({ type: 'property', key, value });
    }
    return config;
  });

module.exports = withAndroidGradleProps;
