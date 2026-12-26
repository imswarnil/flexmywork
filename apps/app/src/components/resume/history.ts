// The tabs keep one place in the browser's history for each page, whatever stands after the `?`. A step of a
// new resume, or an open resume, should be a place of its own, so that the browser's Back goes one back.
/** Call just before going to another `?…` of the page one is on. */
export function newPlace() {
  const { history, location } = globalThis as Partial<Window & typeof globalThis>;
  if (history?.pushState && location) history.pushState({ ...(history.state as object | null), id: `resume-${Date.now()}` }, '', location.href);
}
