const { addBadge } = require('app-icon-badge');

const DST_ADAPTIVE_APP_ICON = '.expo/app-icon-badge/foregroundImage.png';

// Android-only fork of app-icon-badge's plugin: that package also patches
// config.ios.icon unconditionally, which breaks our Icon Composer bundle
// (a directory, not a raster file) on dev builds.
const withAndroidIconBadge = (config, { badges }) => {
  const foregroundImage = config.android?.adaptiveIcon?.foregroundImage;
  if (foregroundImage) {
    addBadge({
      icon: foregroundImage,
      dstPath: DST_ADAPTIVE_APP_ICON,
      badges,
      isAdaptiveIcon: true,
    }).catch(() => {});
    config.android.adaptiveIcon.foregroundImage = DST_ADAPTIVE_APP_ICON;
  }
  return config;
};

module.exports = withAndroidIconBadge;
