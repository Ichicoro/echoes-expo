package expo.modules.systemaccent

import android.content.Context
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Exposes Android 12's Material You palette (API 31).
 *
 * The wallpaper seed color itself is never handed to apps — the system keeps it and publishes
 * the tonal palettes it derived from it as framework color resources. `system_accent1_*` is the
 * primary ramp, and Material 3's dynamic color scheme maps tone 600 to `primary` in light themes
 * and tone 200 in dark ones (dark surfaces need the lighter tone to stay legible), which is what
 * this returns. Both are read at once so JS can switch between them without another round trip.
 *
 * Returns null below API 31, and on devices whose OEM skin doesn't ship dynamic color the ramp
 * is a static blue fallback rather than an error — indistinguishable from a blue wallpaper here.
 *
 * `surfaces` carries the system's own surface tones for each scheme, so the app's page / card /
 * selected ladder matches what Material You apps paint instead of being guessed from the accent.
 * API 34 publishes the M3 surface roles directly (which also follow the system's scheme variant,
 * e.g. Expressive); 31–33 only have the raw neutral ramp, sampled at the closest tones.
 */
class ExpoSystemAccentModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ExpoSystemAccent")

    Function("getPalette") {
      val context = appContext.reactContext ?: return@Function null
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return@Function null

      mapOf(
        "light" to context.colorHex(android.R.color.system_accent1_600),
        "dark" to context.colorHex(android.R.color.system_accent1_200),
        "surfaces" to context.surfaces(),
      )
    }
  }
}

/** Framework colors are opaque, so the alpha byte is dropped rather than encoded. */
private fun Context.colorHex(resId: Int): String =
  String.format("#%06X", 0xFFFFFF and resources.getColor(resId, theme))

private fun Context.surfaces(): Map<String, Map<String, String>> =
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
    mapOf(
      "light" to surfaceLadder(
        android.R.color.system_surface_container_light,
        android.R.color.system_surface_container_lowest_light,
        android.R.color.system_surface_container_highest_light,
      ),
      "dark" to surfaceLadder(
        android.R.color.system_surface_dark,
        android.R.color.system_surface_container_high_dark,
        android.R.color.system_surface_container_highest_dark,
      ),
    )
  } else {
    mapOf(
      "light" to surfaceLadder(
        android.R.color.system_neutral1_50,
        android.R.color.system_neutral1_10,
        android.R.color.system_neutral1_100,
      ),
      "dark" to surfaceLadder(
        android.R.color.system_neutral1_900,
        android.R.color.system_neutral1_800,
        android.R.color.system_neutral1_700,
      ),
    )
  }

private fun Context.surfaceLadder(background: Int, element: Int, selected: Int) = mapOf(
  "background" to colorHex(background),
  "backgroundElement" to colorHex(element),
  "backgroundSelected" to colorHex(selected),
)
