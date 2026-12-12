import { motion, type MotionProps } from "motion/react";
import { cache, type ElementType } from "react";

/**
 * `motion.create()` returns a brand-new component object every time it is
 * called, so calling it during render remounts the subtree on each pass.
 * Caching per element type makes the wrapper stable across renders.
 *
 * https://react.dev/learn/you-might-not-need-an-effect — "Cannot create
 * components during render".
 */
export const getMotionComponent = cache(
  (as: ElementType, options?: { forwardMotionProps?: boolean }) =>
    motion.create(as, options as never) as React.ComponentType<
      MotionProps & Record<string, unknown>
    >,
);
