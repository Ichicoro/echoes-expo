const { withGradleProperties } = require('@expo/config-plugins');

// EAS local builds have OOM'd with a Metaspace error compiling library resources
// (react-native-screens etc.) under the default -XX:MaxMetaspaceSize=512m.
const withAndroidGradleMemory = (config) =>
  withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter(
      (item) => !(item.type === 'property' && item.key === 'org.gradle.jvmargs')
    );
    config.modResults.push({
      type: 'property',
      key: 'org.gradle.jvmargs',
      value: '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
    });
    return config;
  });

module.exports = withAndroidGradleMemory;
