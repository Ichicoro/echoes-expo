// Native: expo-symbols as-is (SF Symbols on iOS, Material Symbols on Android).
// Web gets SymbolView.web.tsx, which draws the `android` name from the
// Material Symbols Rounded font — expo-symbols' own web path only looks at a
// `web` key, which almost no call site sets.
export { SymbolView, type SymbolViewProps } from 'expo-symbols';
