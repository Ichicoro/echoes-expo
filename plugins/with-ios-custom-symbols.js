const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

// Custom SF Symbols. Every assets/symbols/<name>.svg (an SF Symbols template, as exported by the
// SF Symbols app) becomes <name>.symbolset in the app's asset catalog. iOS loads it by asset name
// only (UIImage(named:) / Image(_:)), never through `systemName`, so call sites use:
//   - <Icon name={Icon.select({ ios: Icon.custom('<name>'), android: … })} />
//   - <Stack.Toolbar.Icon xcasset="<name>" /> inside a Stack.Toolbar.Button
//
// The catalog is a folder reference in the Xcode project, so no pbxproj edits are needed.

const SOURCE_DIR = 'assets/symbols';
// Marks the symbolsets this plugin wrote, so ones whose SVG was deleted can be removed again
// without touching anything added by hand in Xcode.
const AUTHOR = 'with-ios-custom-symbols';

function syncCustomSymbols(projectRoot, catalogDir) {
  const sourceDir = path.join(projectRoot, SOURCE_DIR);
  const svgs = fs.existsSync(sourceDir)
    ? fs.readdirSync(sourceDir).filter((f) => f.endsWith('.svg'))
    : [];
  const names = new Set(svgs.map((f) => f.slice(0, -'.svg'.length)));

  for (const entry of fs.existsSync(catalogDir) ? fs.readdirSync(catalogDir) : []) {
    if (!entry.endsWith('.symbolset') || names.has(entry.slice(0, -'.symbolset'.length))) continue;
    const contents = path.join(catalogDir, entry, 'Contents.json');
    try {
      if (JSON.parse(fs.readFileSync(contents, 'utf8')).info?.author === AUTHOR) {
        fs.rmSync(path.join(catalogDir, entry), { recursive: true, force: true });
      }
    } catch {
      // Not ours, or unreadable: leave it.
    }
  }

  for (const name of names) {
    const dir = path.join(catalogDir, `${name}.symbolset`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(sourceDir, `${name}.svg`), path.join(dir, `${name}.svg`));
    fs.writeFileSync(
      path.join(dir, 'Contents.json'),
      JSON.stringify(
        {
          info: { author: AUTHOR, version: 1 },
          symbols: [{ filename: `${name}.svg`, idiom: 'universal' }],
        },
        null,
        2
      ) + '\n'
    );
  }
  return [...names];
}

const withIosCustomSymbols = (config) =>
  withDangerousMod(config, [
    'ios',
    (config) => {
      const { projectRoot, platformProjectRoot, projectName } = config.modRequest;
      syncCustomSymbols(projectRoot, path.join(platformProjectRoot, projectName, 'Images.xcassets'));
      return config;
    },
  ]);

module.exports = withIosCustomSymbols;
module.exports.syncCustomSymbols = syncCustomSymbols;
