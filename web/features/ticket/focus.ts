/** Focuses the element only when nothing has focus, which is what happens when
 *  the button the user pressed has just been replaced. */
export function focusIfLost(element: HTMLElement | null | undefined): void {
  if (document.activeElement === document.body) element?.focus();
}
