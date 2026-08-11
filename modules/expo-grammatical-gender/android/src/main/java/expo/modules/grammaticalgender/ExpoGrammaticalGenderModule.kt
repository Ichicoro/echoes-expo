package expo.modules.grammaticalgender

import android.app.GrammaticalInflectionManager
import android.content.res.Configuration
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Wraps Android 14's GrammaticalInflectionManager (API 34).
 *
 * Unlike iOS, Android has no system-wide Term of Address: the value is scoped to
 * this app and the app itself writes it, so both a getter and a setter are
 * meaningful here. Returns null below API 34 or when nothing has been chosen —
 * callers must have a neutral phrasing to fall back on.
 */
class ExpoGrammaticalGenderModule : Module() {
  private val manager: GrammaticalInflectionManager?
    get() {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return null
      return appContext.reactContext?.getSystemService(GrammaticalInflectionManager::class.java)
    }

  override fun definition() = ModuleDefinition {
    Name("ExpoGrammaticalGender")

    Function("getPreferred") {
      when (manager?.applicationGrammaticalGender) {
        Configuration.GRAMMATICAL_GENDER_FEMININE -> "feminine"
        Configuration.GRAMMATICAL_GENDER_MASCULINE -> "masculine"
        Configuration.GRAMMATICAL_GENDER_NEUTRAL -> "neutral"
        else -> null
      }
    }

    Function("setPreferred") { gender: String? ->
      val value = when (gender) {
        "feminine" -> Configuration.GRAMMATICAL_GENDER_FEMININE
        "masculine" -> Configuration.GRAMMATICAL_GENDER_MASCULINE
        "neutral" -> Configuration.GRAMMATICAL_GENDER_NEUTRAL
        else -> Configuration.GRAMMATICAL_GENDER_NOT_SPECIFIED
      }
      manager?.setRequestedApplicationGrammaticalGender(value)
    }
  }
}
