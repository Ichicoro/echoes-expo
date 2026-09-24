import React, { forwardRef, useMemo } from 'react';
import {
  PixelRatio,
  Platform,
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Pressable as RNPressable,
  ScrollView as RNScrollView,
  Text as RNText,
  TextInput as RNTextInput,
  View as RNView,
  StyleSheet,
  type TextStyle,
} from 'react-native';
import { useCssElement } from 'react-native-css';
import { KeyboardAwareScrollView as RNKeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Fonts, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSettingsStore } from '@/store/settings';

export type ViewProps = React.ComponentProps<typeof RNView> & { className?: string };

export const View = (props: ViewProps) => {
  return useCssElement(RNView, props, { className: 'style' });
};
View.displayName = 'CSS(View)';

// Matches any `font-*` className token that sets a font *family* (e.g. `font-basteleur-bold`,
// `font-serif`), as opposed to a font *weight/style* utility (`font-bold`, `font-italic`, etc).
const FONT_FAMILY_CLASS_RE =
  /\bfont-(?!thin\b|extralight\b|light\b|normal\b|medium\b|semibold\b|bold\b|extrabold\b|black\b|italic\b|not-italic\b)\S+/;

// Defaults text-bearing elements to Figtree unless the caller already picked a font family, or
// the user opted into the system font — then no family is set and the OS default renders.
const withDefaultFontFamily = (className: string | undefined, useSystemFont: boolean) => {
  const hasFontFamilyClass = className ? FONT_FAMILY_CLASS_RE.test(className) : false;
  if (hasFontFamilyClass || useSystemFont) return className;
  return ['font-figtree', className].filter(Boolean).join(' ');
};

export type TextType =
  | 'default'
  | 'title'
  | 'small'
  | 'smallBold'
  | 'subtitle'
  | 'link'
  | 'linkPrimary'
  | 'code';

export type TextProps = React.ComponentProps<typeof RNText> & {
  className?: string;
  type?: TextType;
  themeColor?: ThemeColor;
  minimumFontSize?: number;
};

export const Text = (props: TextProps) => {
  const {
    className,
    type,
    themeColor,
    style,
    // iOS's "smaller text" accessibility setting shrinks text below the sizes we design for.
    // `minimumFontScale` can't prevent this (it only applies with `adjustsFontSizeToFit`), so
    // instead we only allow the OS to scale text *up* (larger accessibility sizes), never down.
    allowFontScaling = PixelRatio.getFontScale() >= 1,
    minimumFontSize,
    ...rest
  } = props;
  const theme = useTheme();
  const useSystemFont = useSettingsStore((s) => s.useSystemFont);
  const mergedClassName = withDefaultFontFamily(className, useSystemFont);

  // react-native-css treats a changing `style` reference as new input on every render — the
  // original infinite-render-loop bug here was building a new style array with no memoization at
  // all, not the mere presence of an override. Wrapping in useMemo (keyed on the same props React
  // already re-renders on) keeps the reference stable, so it's safe to always fold the
  // minimumFontSize floor in here rather than only when an explicit style.fontSize undercuts it —
  // with no explicit size the underlying (native default / className-resolved) size is invisible
  // to us here anyway, so minimumFontSize wins.
  const mergedStyle = useMemo(() => {
    const base = [
      !useSystemFont && textBase,
      themeColor && { color: theme[themeColor] },
      type && (useSystemFont ? systemTextTypeStyles : textTypeStyles)[type],
      style,
    ];
    if (minimumFontSize == null) return base;
    const flatFontSize = (StyleSheet.flatten(base) as TextStyle | undefined)?.fontSize;
    const floored = typeof flatFontSize === 'number' ? Math.max(flatFontSize, minimumFontSize) : minimumFontSize;
    return [base, { fontSize: floored, fontWeight: 700 }];
  }, [themeColor, type, style, theme, minimumFontSize, useSystemFont]);

  return useCssElement(
    RNText,
    {
      ...rest,
      allowFontScaling,
      className: mergedClassName,
      style: mergedStyle,
    },
    { className: 'style' }
  );
};
Text.displayName = 'CSS(Text)';

// Figtree reads lighter and tighter than Space Grotesk did at the same nominal weight, so every
// text type carries a little tracking, and iOS — which renders Figtree from the variable font's
// named instances (300-900) — steps each weight up. Android ships static Figtree cuts, which are
// already sturdy enough at their nominal weight. None of this applies to the system font.
const LETTER_SPACING = 0.5;

type FontWeight = 400 | 500 | 600 | 700 | 800 | 900;

/**
 * iOS weight bump. Body copy (400/500) climbs two steps, where Figtree's thinness shows most;
 * heavier types climb one, so they stay distinct instead of all pinning to the 900 ceiling.
 */
const IOS_WEIGHT_STEP: Record<FontWeight, FontWeight> = {
  400: 600,
  500: 700,
  600: 700,
  700: 800,
  800: 900,
  900: 900,
};

/** Baseline tracking, applied under every Text and TextInput so untyped callers get it too. */
const textBase = { letterSpacing: LETTER_SPACING };

const createTextTypeStyles = (figtree: boolean) => {
  const textType = ({
    fontSize,
    lineHeight,
    fontWeight = 400,
  }: {
    fontSize: number;
    lineHeight: number;
    fontWeight?: FontWeight;
  }): TextStyle => ({
    fontSize,
    lineHeight,
    fontWeight: figtree && Platform.OS === 'ios' ? IOS_WEIGHT_STEP[fontWeight] : fontWeight,
  });

  return StyleSheet.create({
    small: textType({ fontSize: 14, lineHeight: 20, fontWeight: 500 }),
    smallBold: textType({ fontSize: 14, lineHeight: 20, fontWeight: 700 }),
    default: textType({ fontSize: 16, lineHeight: 24, fontWeight: 500 }),
    title: textType({ fontSize: 48, lineHeight: 52, fontWeight: 600 }),
    subtitle: textType({ fontSize: 32, lineHeight: 44, fontWeight: 600 }),
    link: textType({ fontSize: 14, lineHeight: 30 }),
    linkPrimary: { ...textType({ fontSize: 14, lineHeight: 30 }), color: '#3c87f7' },
    code: {
      fontFamily: Fonts.mono,
      fontWeight: Platform.select({ android: 700 }) ?? 500,
      fontSize: 12,
      // Opts out of textBase: the mono face is already evenly spaced by design.
      letterSpacing: 0,
    },
  });
};

const textTypeStyles = createTextTypeStyles(true);
const systemTextTypeStyles = createTextTypeStyles(false);

export const ScrollView = forwardRef<
  RNScrollView,
  React.ComponentProps<typeof RNScrollView> & {
    className?: string;
    contentContainerClassName?: string;
  }
>((props, ref) => {
  return (useCssElement as (...args: unknown[]) => React.ReactElement)(
    RNScrollView,
    { ...props, ref },
    {
      className: 'style',
      contentContainerClassName: 'contentContainerStyle',
    }
  );
});
ScrollView.displayName = 'CSS(ScrollView)';

export const KeyboardAwareScrollView = forwardRef<
  RNScrollView,
  React.ComponentProps<typeof RNKeyboardAwareScrollView> & {
    className?: string;
    contentContainerClassName?: string;
  }
>((props, ref) => {
  return (useCssElement as (...args: unknown[]) => React.ReactElement)(
    RNKeyboardAwareScrollView,
    { ...props, ref },
    {
      className: 'style',
      contentContainerClassName: 'contentContainerStyle',
    }
  );
});
KeyboardAwareScrollView.displayName = 'CSS(KeyboardAwareScrollView)';

export const Pressable = (
  props: React.ComponentProps<typeof RNPressable> & { className?: string }
) => {
  return (useCssElement as (...args: unknown[]) => React.ReactElement)(RNPressable, props, {
    className: 'style',
  });
};
Pressable.displayName = 'CSS(Pressable)';

export const TextInput = forwardRef<
  RNTextInput,
  React.ComponentProps<typeof RNTextInput> & { className?: string; minimumFontSize?: number }
>((props, ref) => {
  const {
    className,
    minimumFontSize = 19,
    style,
    cursorColor,
    selectionColor,
    // Same rule as Text: only let the OS scale text up, never down, so inputs
    // stay the same size as the labels next to them.
    allowFontScaling = PixelRatio.getFontScale() >= 1,
    ...rest
  } = props;
  const theme = useTheme();
  const useSystemFont = useSettingsStore((s) => s.useSystemFont);
  // Same fix as Text's mergedStyle above: the useMemo (not the presence or
  // absence of an override) is what keeps the style reference stable across
  // renders, so it's safe to always fold minimumFontSize in as a floor. With
  // no explicit style.fontSize, the underlying size is invisible to us here,
  // so minimumFontSize wins rather than being treated as a no-op.
  const mergedStyle = useMemo(() => {
    const base = useSystemFont ? undefined : textBase;
    if (minimumFontSize == null || Platform.OS === "android") return [base, style];
    const flatFontSize = (StyleSheet.flatten(style) as TextStyle | undefined)?.fontSize;
    const floored = typeof flatFontSize === 'number' ? Math.max(flatFontSize, minimumFontSize) : minimumFontSize;
    return [base, style, { fontSize: floored }];
  }, [style, minimumFontSize, useSystemFont]);
  return (useCssElement as (...args: unknown[]) => React.ReactElement)(
    RNTextInput,
    {
      ...rest, ref,
      allowFontScaling,
      className: withDefaultFontFamily(className, useSystemFont),
      minimumFontSize,
      cursorColor: cursorColor ?? theme.accent,
      selectionColor: selectionColor ?? theme.accent,
      style: mergedStyle,
    },
    { className: 'style' }
  );
});
TextInput.displayName = 'CSS(TextInput)';

export const KeyboardAvoidingView = (
  props: React.ComponentProps<typeof RNKeyboardAvoidingView> & { className?: string }
) => {
  return useCssElement(RNKeyboardAvoidingView, props, { className: 'style' });
};
KeyboardAvoidingView.displayName = 'CSS(KeyboardAvoidingView)';
