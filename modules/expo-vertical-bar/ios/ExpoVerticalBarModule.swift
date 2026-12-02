import ExpoModulesCore
import UIKit

/**
 Exposes `UITraitCollection.verticalBarEdge` (iOS 27.1): the edge where the system places its
 vertical bar — the side bar on iPhone Duo that hosts the status bar, the back button and any
 plain bar button items. `nil` wherever the system never uses one.

 The trait has to be read on the main thread, and sync functions run on the JS thread, so it's
 split in two: `readEdge` reads the key window's trait on the main queue and caches it, and the
 sync `getEdge` returns the last cached value, so a component mounting later can lay out right on
 its first render. Nothing is observed natively: everything that changes the trait (folding,
 rotation) also resizes the window, and the JS side calls `readEdge` on every dimension change.
 */
public class ExpoVerticalBarModule: Module {
  private let lock = NSLock()
  private var cachedEdge: String?

  public func definition() -> ModuleDefinition {
    Name("ExpoVerticalBar")

    OnCreate {
      DispatchQueue.main.async { [weak self] in
        _ = self?.readAndCache()
      }
    }

    Function("getEdge") { () -> String? in
      self.lock.lock()
      defer { self.lock.unlock() }
      return self.cachedEdge
    }

    AsyncFunction("readEdge") { () -> String? in
      self.readAndCache()
    }
    .runOnQueue(.main)
  }

  private func readAndCache() -> String? {
    let edge = Self.currentEdge()
    lock.lock()
    cachedEdge = edge
    lock.unlock()
    return edge
  }

  private static func currentEdge() -> String? {
    // The API only exists in the iOS 27.1+ SDK; an older Xcode builds this as "no bar".
    #if compiler(>=6.4.2)
    if #available(iOS 27.1, *) {
      let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
      let windows = scenes.flatMap(\.windows)
      guard let window = windows.first(where: \.isKeyWindow) ?? windows.first else { return nil }
      switch window.traitCollection.verticalBarEdge {
      case .leading: return "leading"
      case .trailing: return "trailing"
      default: return nil
      }
    }
    #endif
    return nil
  }
}
