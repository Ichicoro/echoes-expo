/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

/**
 * Seed for the accent when the user hasn't picked one. The accent roles themselves (`accent`,
 * `onAccent`, ...) are derived from the seed per scheme — see `accentPalette`.
 */
export const DEFAULT_ACCENT = '#553F5D';

const NeutralColors = {
  light: {
    text: '#000000',
    background: '#F2F2F7',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#f5f5f5',
    // The dark ladder needs a real gap between the page and the cards on it: the previous
    // #161616/#1c1c1c pair sat 6/255 apart (1.06:1), so a card read as "the background, but
    // black" rather than as an elevated surface. These land near iOS's own dark grouped-list
    // step (#000000/#1C1C1E, 1.23:1), with the page kept off pure black.
    background: '#0d0d0d',
    backgroundElement: '#242424',
    // Lifted alongside the element so the card -> selected step keeps its old size (1.22:1).
    backgroundSelected: '#333333',
    textSecondary: '#B0B4BA',
  },
} as const;

type SurfaceColors = Record<'background' | 'backgroundElement' | 'backgroundSelected', string>;

/**
 * UIKit's grouped-list colors: systemGroupedBackground, secondarySystemGroupedBackground, and
 * tertiarySystemGroupedBackground for "selected" (systemGray5 in light mode, where the tertiary
 * color is the same as the page). Spelled out as hex rather than `PlatformColor` because these
 * also feed CSS variables and native views that only take color strings.
 */
const IOS_SURFACES: Record<'light' | 'dark' | 'darkElevated', SurfaceColors> = {
  light: { background: '#F2F2F7', backgroundElement: '#FFFFFF', backgroundSelected: '#E5E5EA' },
  dark: { background: '#000000', backgroundElement: '#1C1C1E', backgroundSelected: '#2C2C2E' },
  // What the same colors resolve to inside sheets and modals. Light mode has no such variant.
  darkElevated: { background: '#1C1C1E', backgroundElement: '#2C2C2E', backgroundSelected: '#3A3A3C' },
};

const isIOS = Platform.OS === 'ios';

export const Colors = {
  light: { ...NeutralColors.light, ...(isIOS ? IOS_SURFACES.light : null) },
  dark: { ...NeutralColors.dark, ...(isIOS ? IOS_SURFACES.dark : null) },
};

/** `Colors` for content presented above the page, in a sheet or modal. Only differs on iOS. */
export const ElevatedColors: typeof Colors = {
  light: Colors.light,
  dark: { ...Colors.dark, ...(isIOS ? IOS_SURFACES.darkElevated : null) },
};

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const spacing = (value: number) => value * Spacing.one;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
