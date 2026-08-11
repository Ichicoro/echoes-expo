import ExpoModulesCore
import Foundation

/**
 Exposes the user's preferred Term of Address (Settings → General → Language &
 Region), which iOS models as `Morphology.user.grammaticalGender`.

 The setting is read-only from an app's perspective: iOS offers no API to change
 it, so `setPreferred` is Android-only and a no-op here. Returns nil when the
 user has not chosen a form, which is the default and by far the common case —
 callers must have a neutral phrasing to fall back on.
 */
public class ExpoGrammaticalGenderModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoGrammaticalGender")

    Function("getPreferred") { () -> String? in
      // Deployment target is iOS 26, so Morphology (iOS 17+) is unconditionally
      // available; no availability check needed.
      switch Morphology.user.grammaticalGender {
      case .feminine:
        return "feminine"
      case .masculine:
        return "masculine"
      case .neuter:
        return "neutral"
      default:
        return nil
      }
    }

    // Android-only: iOS has no setter for the system Term of Address.
    Function("setPreferred") { (_: String?) -> Void in }
  }
}
