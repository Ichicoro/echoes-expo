// Only Android draws app content under a system navigation bar that needs a fade.
export const FADE_OVERHANG = 40;
export const BUTTON_NAV_MIN_INSET = 40;

export function bottomFadeGradient(_background: string) {
  return undefined;
}

export function useSuppressNavigationBarFade() {}

export function NavigationBarFade() {
  return null;
}
