package expo.modules.m3refresh

import android.graphics.Color
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ExpoM3RefreshModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ExpoM3Refresh")

    View(ExpoM3RefreshView::class) {
      Prop("refreshing") { view: ExpoM3RefreshView, refreshing: Boolean ->
        view.setRefreshing(refreshing)
      }

      Prop("triggerThreshold") { view: ExpoM3RefreshView, threshold: Double ->
        view.triggerThreshold = threshold.toFloat()
      }

      Prop("indicatorOffset") { view: ExpoM3RefreshView, offset: Double ->
        view.indicatorOffset = offset.toFloat()
      }

      Prop("indicatorColor") { view: ExpoM3RefreshView, color: Color ->
        view.setIndicatorColor(color.toArgb())
      }

      Prop("containerColor") { view: ExpoM3RefreshView, color: Color ->
        view.setContainerColor(color.toArgb())
      }

      Events("onShouldRefresh")
    }
  }
}
