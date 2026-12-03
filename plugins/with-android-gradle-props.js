const { withGradleProperties } = require('@expo/config-plugins');

// gradle.properties overrides for CI. These exist because the GitHub-hosted
// runner (ubuntu-latest: 2 vCPU / 7.8 GiB RAM) is not big enough for a stock
// Android release build of this app. Everything here is a memory budget:
// total JVM footprint has to stay under ~6 GiB or the kernel OOM-killer takes
// the build out mid-task, with no error and no logs.
const PROPERTIES = {
  // EAS local builds have OOM'd with a Metaspace error compiling library resources
  // (react-native-screens etc.) under the default -XX:MaxMetaspaceSize=512m - hence
  // the raised Metaspace. The heap is deliberately NOT raised to match: -Xmx4096m
  // plus 1g Metaspace plus a separate Kotlin daemon overcommitted the 7.8 GiB
  // runner and got the daemon killed during :app:mergeExtDexRelease (R8 dexing).
  'org.gradle.jvmargs': '-Xmx3072m -XX:MaxMetaspaceSize=1024m',

  // Compile Kotlin inside the Gradle daemon instead of spawning a second JVM.
  // On a 7.8 GiB runner the standalone Kotlin daemon's own heap is the
  // difference between fitting and being OOM-killed.
  'kotlin.compiler.execution.strategy': 'in-process',

  // 2 vCPU runner. Uncapped workers spawn parallel compile/dex processes that
  // each claim memory the box doesn't have.
  'org.gradle.workers.max': '2',
  'org.gradle.parallel': 'false',

  // Only build the ABIs real devices use. The default is
  // armeabi-v7a,arm64-v8a,x86,x86_64 - the two x86 variants are emulator-only,
  // and building all four compiles the native code (worklets etc.) four times over.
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
