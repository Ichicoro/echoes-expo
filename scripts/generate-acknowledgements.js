// Regenerate src/data/acknowledgements.generated.json from package.json
// "dependencies" + whatever LICENSE file ships in each package's node_modules dir.
// Run with `bun run scripts/generate-acknowledgements.js` after changing dependencies.
const fs = require('fs');
const path = require('path');

const root = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
const deps = Object.keys(root.dependencies).sort();

function findLicenseFile(pkgDir) {
  const names = fs.readdirSync(pkgDir);
  const match = names.find((n) => /^licen[cs]e/i.test(n));
  return match ? path.join(pkgDir, match) : null;
}

const entries = [];
let expoLicenseText = null;

for (const name of deps) {
  const pkgDir = path.join(__dirname, '../node_modules', name);
  const pkgJsonPath = path.join(pkgDir, 'package.json');
  if (!fs.existsSync(pkgJsonPath)) continue;
  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

  const licenseFile = findLicenseFile(pkgDir);
  const text = licenseFile ? fs.readFileSync(licenseFile, 'utf8').trim() : null;
  if (name === 'expo' && text) expoLicenseText = text;

  entries.push({
    name,
    version: pkg.version || '',
    license: pkg.license || 'UNKNOWN',
    text,
  });
}

// @expo/ui and expo-router ship no LICENSE file of their own; they're published
// from the same monorepo/license as `expo`.
for (const entry of entries) {
  if (!entry.text && (entry.name === '@expo/ui' || entry.name === 'expo-router') && expoLicenseText) {
    entry.text = expoLicenseText;
  }
}

const outPath = path.join(__dirname, '../src/data/acknowledgements.generated.json');
fs.writeFileSync(outPath, JSON.stringify(entries, null, 2) + '\n');
console.log(`Wrote ${entries.length} entries to ${path.relative(process.cwd(), outPath)}`);
