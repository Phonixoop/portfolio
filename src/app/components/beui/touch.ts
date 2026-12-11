// Shared touch primitives for the ported beui.dev gesture surfaces.
// iOS runs its own selection/callout gestures on top of the page and claims a
// touch mid-gesture unless the surface opts out.

/**
 * Classes for a surface that *is* the control: a drum, a stage, a handle.
 * Compose with `touch-none` when the surface also owns the scroll axis.
 */
export const TOUCH_GESTURE_CLASS = "select-none [-webkit-touch-callout:none]";

/**
 * Pointer capture, best effort. WebKit throws when the pointer is already
 * gone by the time the handler runs; touch pointers carry implicit capture,
 * so losing it is never fatal.
 */
export function capturePointer(element: Element, pointerId: number) {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // Pointer is no longer active.
  }
}

/** Release a capture taken with `capturePointer`, ignoring a stale pointer. */
export function releasePointer(element: Element, pointerId: number) {
  try {
    if (element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
  } catch {
    // Capture was already dropped by the browser.
  }
}
