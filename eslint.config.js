// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    // Catch hardcoded user-facing text before it ships untranslated. Only the
    // screens and components render copy — stores, lib and constants are free
    // to hold string literals.
    files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
    rules: {
      "react/jsx-no-literals": ["warn", {
        noStrings: true,
        allowedStrings: ["·", "–", "—", "%", "✓", "+", "v", "&nbsp;"],
        ignoreProps: true,
      }],
    },
  },
]);
