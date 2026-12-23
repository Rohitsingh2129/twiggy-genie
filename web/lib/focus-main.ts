/** Use when the pressed button is about to disappear, so that keyboard focus
 *  lands on the page content instead of being lost. */
export const focusMain = () => document.getElementById("main")?.focus({ preventScroll: true });
