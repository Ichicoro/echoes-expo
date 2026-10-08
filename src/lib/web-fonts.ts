import { MaterialSymbolsRounded_400Regular } from '@expo-google-fonts/material-symbols-rounded';
import * as Font from 'expo-font';

// The expo-font config plugin only registers fonts with the native apps; on
// web nothing declares them, so every family the stylesheet names is loaded
// here. expo-font's web loader turns each into an @font-face.
//
// Imported only from web-specific modules so the .ttf assets stay out of the
// native bundles.
const APP_FONTS: Record<string, number> = {
  'Google Sans Flex Rounded': require('@/assets/google-sans-flex/GoogleSansFlexRounded-Variable.ttf'),
  'Basteleur-Bold': require('@/assets/basteleur/fonts/otf/Basteleur-Bold.otf'),
  'Basteleur-Moonlight': require('@/assets/basteleur/fonts/otf/Basteleur-Moonlight.otf'),
  'Martian Mono': require('@/assets/martian-mono/MartianMono-Regular.ttf'),
  // Static instance of the icon font, bundled as the offline fallback for the
  // variable one below.
  MaterialSymbolsRoundedStatic: MaterialSymbolsRounded_400Regular,
};

/** CSS family list the web SymbolView draws with: variable font first, bundled static second. */
export const MATERIAL_SYMBOLS_ROUNDED_FAMILY =
  "'Material Symbols Rounded', 'MaterialSymbolsRoundedStatic'";

// Google's variable build is the only one with the FILL axis, which the
// filled ("*.fill" SF Symbol) icons need. The static @expo-google-fonts
// package is a weight-400 instance with no axes.
const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block';

let loading: Promise<void> | null = null;

export function loadWebFonts(): Promise<void> {
  if (loading) return loading;

  if (typeof document !== 'undefined' && !document.querySelector(`link[href="${GOOGLE_FONTS_HREF}"]`)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = GOOGLE_FONTS_HREF;
    document.head.appendChild(link);
  }

  loading = Font.loadAsync(APP_FONTS).catch((err) => {
    console.warn('[web-fonts] failed to load', err);
  });
  return loading;
}
