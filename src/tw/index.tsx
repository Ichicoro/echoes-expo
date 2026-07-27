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
} from 'react-native';
import { useCssElement } from 'react-native-css';

import { Fonts, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ViewProps = React.ComponentProps<typeof RNView> & { className?: string };

export const View = (props: ViewProps) => {
  return useCssElement(RNView, props, { className: 'style' });
};
View.displayName = 'CSS(View)';

// Matches any `font-*` className token that sets a font *family* (e.g. `font-basteleur-bold`,
// `font-serif`), as opposed to a font *weight/style* utility (`font-bold`, `font-italic`, etc).
const FONT_FAMILY_CLASS_RE =
  /\bfont-(?!thin\b|extralight\b|light\b|normal\b|medium\b|semibold\b|bold\b|extrabold\b|black\b|italic\b|not-italic\b)\S+/;

// Defaults text-bearing elements to Space Grotesk unless the caller already picked a font family.
const withDefaultFontFamily = (className?: string) => {
  const hasFontFamilyClass = className ? FONT_FAMILY_CLASS_RE.test(className) : false;
  return hasFontFamilyClass ? className : ['font-space-grotesk', className].filter(Boolean).join(' ');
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
    ...rest
  } = props;
  const theme = useTheme();
  const mergedClassName = withDefaultFontFamily(className);

  // Only build a new style array when there's actually something to merge — react-native-css
  // treats a changing `style` reference as new input on every render, and an unconditional
  // `[...]` here was creating one even for plain, unstyled Text, causing an infinite render loop.
  const mergedStyle = useMemo(() => {
    if (!themeColor && !type) return style;
    return [themeColor && { color: theme[themeColor] }, type && textTypeStyles[type], style];
  }, [themeColor, type, style, theme]);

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

const textTypeStyles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 48,
    fontWeight: 600,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 32,
    lineHeight: 44,
    fontWeight: 600,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    color: '#3c87f7',
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});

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
  React.ComponentProps<typeof RNTextInput> & { className?: string }
>((props, ref) => {
  const { className, ...rest } = props;
  return (useCssElement as (...args: unknown[]) => React.ReactElement)(
    RNTextInput,
    { ...rest, ref, className: withDefaultFontFamily(className) },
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
