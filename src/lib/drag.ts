import { Platform } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';

// A phone or tablet browser: the main pointer is a finger, not a mouse.
const touchWeb =
  Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/**
 * A pan gesture for dragging whole rows (no grip icon). With a mouse it starts once the pointer has moved a few
 * pixels, so plain clicks still open things; with a finger (native apps and phone browsers) it starts after a
 * short hold, so swiping still scrolls.
 */
export function rowDrag() {
  const pan = Gesture.Pan().runOnJS(true);
  return Platform.OS === 'web' && !touchWeb ? pan.minDistance(6) : pan.activateAfterLongPress(300);
}

/**
 * Pass as `touchAction` on each row's GestureDetector. By default the gesture library blocks all browser touch
 * handling on the row, which stops a phone browser scrolling the list; this keeps scrolling allowed.
 */
export const rowTouchAction = touchWeb ? ('manipulation' as const) : undefined;

// Releasing a dragged row counts as a click on it in the browser; this lets rows ignore that one click.
let draggedAt = 0;

/** Call when a row drag ends. */
export const markDragged = () => {
  draggedAt = Date.now();
};

/** True right after a drag ended, when a press is really the end of that drag. */
export const justDragged = () => Date.now() - draggedAt < 400;
