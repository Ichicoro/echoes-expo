package expo.modules.m3refresh

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.content.Context
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.animation.DecelerateInterpolator
import androidx.appcompat.view.ContextThemeWrapper
import androidx.core.view.NestedScrollingParent3
import androidx.core.view.NestedScrollingParentHelper
import androidx.core.view.ViewCompat
import com.google.android.material.loadingindicator.LoadingIndicator
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs
import kotlin.math.min

/**
 * Pull-to-refresh that leaves the content where it is and floats Material 3
 * Expressive's [LoadingIndicator] — the morphing-shape spinner — in over the
 * top of it, the way every other Android app behaves.
 *
 * The pull is read two ways, because React Native's ScrollView only dispatches
 * nested scroll when `nestedScrollEnabled` is set: the NestedScrollingParent3
 * path handles that case, and the touch interceptor handles the default one.
 * Whichever fires, the children are never translated — only the indicator moves.
 *
 * The indicator is a plain Android child view rather than a React child, so RN's
 * layout pass knows nothing about it; it gets measured and positioned by hand in
 * [onLayout] and kept above the content with an elevation bump.
 */
class ExpoM3RefreshView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext), NestedScrollingParent3 {

  private val onShouldRefresh by EventDispatcher()

  private val density = context.resources.displayMetrics.density

  // LoadingIndicator reads Material 3 theme attributes at construction, and the
  // React activity's theme is an AppCompat one, so give it a themed context of
  // its own instead of letting it fail to resolve them.
  private val indicator = LoadingIndicator(
    ContextThemeWrapper(context, com.google.android.material.R.style.Theme_Material3_DayNight)
  ).apply {
    alpha = 0f
    scaleX = 0f
    scaleY = 0f
    // Only to keep it painted above the React children, which are added later.
    elevation = 8f * density
  }

  var triggerThreshold: Float = 80f
    set(value) { field = value; triggerThresholdPx = value * density + triggerPaddingPx }

  /** How far below the top edge the indicator rests while refreshing. */
  var indicatorOffset: Float = 16f
    set(value) { field = value; requestLayout() }

  private val triggerPaddingPx = 15f * density
  private var triggerThresholdPx = 80f * density + triggerPaddingPx

  private var isRefreshing = false
  private var totalPullDistance = 0f
  private val parentHelper = NestedScrollingParentHelper(this)
  private var settleAnimator: ValueAnimator? = null

  // Touch-based pull detection, for when nested scrolling isn't active.
  private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop
  private var initialTouchY = 0f
  private var activePointerId = MotionEvent.INVALID_POINTER_ID
  private var isBeingDragged = false
  private var isNestedScrollInProgress = false

  init {
    addView(indicator)
  }

  fun setIndicatorColor(color: Int) = indicator.setIndicatorColor(color)

  fun setContainerColor(color: Int) = indicator.setContainerColor(color)

  fun setRefreshing(refreshing: Boolean) {
    val wasRefreshing = isRefreshing
    isRefreshing = refreshing
    if (wasRefreshing && !refreshing) {
      animateAway()
    } else if (!wasRefreshing && refreshing) {
      // Refresh started from somewhere other than a pull (the header button).
      animateToHold()
    }
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    // React children are positioned by Yoga; only the indicator is ours to place.
    indicator.measure(
      MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED),
      MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
    )
    val width = indicator.measuredWidth
    val height = indicator.measuredHeight
    val x = (right - left - width) / 2
    val y = (indicatorOffset * density).toInt()
    indicator.layout(x, y, x + width, y + height)
    applyIndicatorProgress()
  }

  /**
   * Maps pull distance onto the indicator: it slides down from above the top
   * edge while scaling and fading in, and is fully present by the time the pull
   * reaches the trigger threshold.
   */
  private fun applyIndicatorProgress() {
    val progress = if (triggerThresholdPx > 0f) min(1f, totalPullDistance / triggerThresholdPx) else 0f
    indicator.alpha = progress
    indicator.scaleX = progress
    indicator.scaleY = progress
    indicator.translationY = -indicator.height * (1f - progress)
  }

  private fun animateSettleTo(target: Float, durationMs: Long) {
    settleAnimator?.cancel()
    val start = totalPullDistance
    if (start == target) {
      applyIndicatorProgress()
      return
    }
    settleAnimator = ValueAnimator.ofFloat(start, target).apply {
      duration = durationMs
      interpolator = DecelerateInterpolator()
      addUpdateListener { animation ->
        totalPullDistance = animation.animatedValue as Float
        applyIndicatorProgress()
      }
      addListener(object : AnimatorListenerAdapter() {
        override fun onAnimationEnd(animation: Animator) {
          totalPullDistance = target
          applyIndicatorProgress()
        }
      })
      start()
    }
  }

  /** Hold the indicator fully visible for the duration of the refresh. */
  private fun animateToHold() = animateSettleTo(triggerThresholdPx, 250)

  private fun animateAway() = animateSettleTo(0f, 250)

  private fun triggerRefresh() {
    animateToHold()
    onShouldRefresh(emptyMap<String, Any>())
  }

  // Touch-based pull detection

  private fun canChildScrollUp(): Boolean {
    for (i in 0 until childCount) {
      val child = getChildAt(i)
      if (child !== indicator && canViewScrollUp(child)) return true
    }
    return false
  }

  private fun canViewScrollUp(view: View): Boolean {
    if (view.canScrollVertically(-1)) return true
    if (view is android.view.ViewGroup) {
      for (i in 0 until view.childCount) {
        if (canViewScrollUp(view.getChildAt(i))) return true
      }
    }
    return false
  }

  override fun onInterceptTouchEvent(ev: MotionEvent): Boolean {
    if (isRefreshing || isNestedScrollInProgress) return false

    when (ev.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        activePointerId = ev.getPointerId(0)
        initialTouchY = ev.y
        isBeingDragged = false
      }
      MotionEvent.ACTION_MOVE -> {
        if (activePointerId == MotionEvent.INVALID_POINTER_ID) return false
        val pointerIndex = ev.findPointerIndex(activePointerId)
        if (pointerIndex < 0) return false
        val yDiff = ev.getY(pointerIndex) - initialTouchY
        if (yDiff > touchSlop && !canChildScrollUp()) {
          isBeingDragged = true
          initialTouchY += touchSlop
        }
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        isBeingDragged = false
        activePointerId = MotionEvent.INVALID_POINTER_ID
      }
    }
    return isBeingDragged
  }

  override fun onTouchEvent(ev: MotionEvent): Boolean {
    if (isRefreshing || isNestedScrollInProgress) return false

    when (ev.actionMasked) {
      MotionEvent.ACTION_MOVE -> {
        val pointerIndex = ev.findPointerIndex(activePointerId)
        if (pointerIndex < 0) return false
        val pullDistance = ev.getY(pointerIndex) - initialTouchY
        if (pullDistance > 0) {
          totalPullDistance = pullDistance
          applyIndicatorProgress()
        }
      }
      MotionEvent.ACTION_UP -> {
        if (totalPullDistance >= triggerThresholdPx) triggerRefresh() else animateAway()
        isBeingDragged = false
        activePointerId = MotionEvent.INVALID_POINTER_ID
      }
      MotionEvent.ACTION_CANCEL -> {
        animateAway()
        isBeingDragged = false
        activePointerId = MotionEvent.INVALID_POINTER_ID
      }
    }
    return true
  }

  // NestedScrollingParent3

  override fun onStartNestedScroll(child: View, target: View, axes: Int, type: Int): Boolean =
    axes and ViewCompat.SCROLL_AXIS_VERTICAL != 0

  override fun onNestedScrollAccepted(child: View, target: View, axes: Int, type: Int) {
    parentHelper.onNestedScrollAccepted(child, target, axes, type)
    isNestedScrollInProgress = true
  }

  override fun onNestedPreScroll(target: View, dx: Int, dy: Int, consumed: IntArray, type: Int) {
    if (totalPullDistance > 0 && dy > 0 && !isRefreshing) {
      settleAnimator?.cancel()
      val consumedDy = min(dy.toFloat(), totalPullDistance).toInt()
      totalPullDistance -= consumedDy
      consumed[1] = consumedDy
      applyIndicatorProgress()
    }
  }

  override fun onNestedScroll(
    target: View,
    dxConsumed: Int,
    dyConsumed: Int,
    dxUnconsumed: Int,
    dyUnconsumed: Int,
    type: Int,
    consumed: IntArray,
  ) {
    if (dyUnconsumed < 0 && !isRefreshing) {
      settleAnimator?.cancel()
      totalPullDistance += abs(dyUnconsumed).toFloat()
      consumed[1] += dyUnconsumed
      applyIndicatorProgress()
    }
  }

  override fun onNestedScroll(
    target: View,
    dxConsumed: Int,
    dyConsumed: Int,
    dxUnconsumed: Int,
    dyUnconsumed: Int,
    type: Int,
  ) {
    if (dyUnconsumed < 0 && !isRefreshing) {
      totalPullDistance += abs(dyUnconsumed).toFloat()
      applyIndicatorProgress()
    }
  }

  override fun onStopNestedScroll(target: View, type: Int) {
    parentHelper.onStopNestedScroll(target, type)
    isNestedScrollInProgress = false
    if (type != ViewCompat.TYPE_TOUCH || isRefreshing) return
    if (totalPullDistance >= triggerThresholdPx) triggerRefresh() else animateAway()
  }

  // Legacy NestedScrollingParent overloads

  override fun onStartNestedScroll(child: View, target: View, axes: Int): Boolean =
    onStartNestedScroll(child, target, axes, ViewCompat.TYPE_TOUCH)

  override fun onNestedScrollAccepted(child: View, target: View, axes: Int) =
    onNestedScrollAccepted(child, target, axes, ViewCompat.TYPE_TOUCH)

  override fun onNestedPreScroll(target: View, dx: Int, dy: Int, consumed: IntArray) =
    onNestedPreScroll(target, dx, dy, consumed, ViewCompat.TYPE_TOUCH)

  override fun onNestedScroll(
    target: View,
    dxConsumed: Int,
    dyConsumed: Int,
    dxUnconsumed: Int,
    dyUnconsumed: Int,
  ) = onNestedScroll(target, dxConsumed, dyConsumed, dxUnconsumed, dyUnconsumed, ViewCompat.TYPE_TOUCH)

  override fun onStopNestedScroll(target: View) = onStopNestedScroll(target, ViewCompat.TYPE_TOUCH)

  override fun onNestedPreFling(target: View, velocityX: Float, velocityY: Float): Boolean = false

  override fun onNestedFling(
    target: View,
    velocityX: Float,
    velocityY: Float,
    consumed: Boolean,
  ): Boolean = false

  override fun getNestedScrollAxes(): Int = parentHelper.nestedScrollAxes
}
