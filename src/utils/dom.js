/**
 * Returns true when an element's content vertically overflows its visible box.
 */
export function isElementOverflowing(el) {
  return Boolean(el && el.scrollHeight > el.clientHeight + 1);
}
