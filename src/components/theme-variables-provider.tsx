import { useMemo, type PropsWithChildren, type ReactElement } from 'react';
import { VariableContextProvider } from 'react-native-css';

import { ElevatedSurfaceContext, useTheme } from '@/hooks/use-theme';

/**
 * Bridges the runtime theme (which knows the user's accent color) into the CSS variables that
 * `global.css` declares statically. Variables from this context take precedence over the `:root`
 * ones, so every `bg-background` / `bg-background-element` / `bg-background-selected` class in the
 * app picks up the accent tint without each screen having to reach for `useTheme()`.
 */
export function ThemeVariablesProvider({ children }: PropsWithChildren) {
  const theme = useTheme();

  const value = useMemo(
    () => ({
      '--color-background': theme.pageBackground,
      '--color-background-element': theme.backgroundElement,
      '--color-background-selected': theme.backgroundSelected,
      // Foreground too: on web the :root values only follow prefers-color-scheme,
      // so an explicit light/dark choice in settings would otherwise leave the
      // text on the system's scheme.
      '--color-foreground': theme.text,
      '--color-foreground-secondary': theme.textSecondary,
    }),
    [theme]
  );

  return <VariableContextProvider value={value}>{children}</VariableContextProvider>;
}

/** Gives sheet and modal content iOS's elevated dark surfaces, for `useTheme` and classes alike. */
export function ElevatedSurface({ children }: PropsWithChildren) {
  return (
    <ElevatedSurfaceContext.Provider value={true}>
      <ThemeVariablesProvider>{children}</ThemeVariablesProvider>
    </ElevatedSurfaceContext.Provider>
  );
}

/**
 * A Stack's `screenLayout`: elevates the screens presented as sheets or modals. Pushed screens
 * are left alone.
 */
export function elevatedScreenLayout({
  children,
  options,
}: {
  children: ReactElement;
  options: { presentation?: string };
}): ReactElement {
  const { presentation } = options;
  const isSheet =
    presentation === 'modal' || presentation === 'pageSheet' || presentation === 'formSheet';
  return isSheet ? <ElevatedSurface>{children}</ElevatedSurface> : children;
}
