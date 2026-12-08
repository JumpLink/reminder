/**
 * Which actions a task row offers, and which of them a swipe reaches.
 *
 * One answer for the swipe sides and the grant gate: a row of a list the app may not write offers
 * nothing, so it is read-only whichever way it is touched. Pure, so both runtimes test it without a
 * display.
 */

/** The `row.*` actions the tasks view installs, by their action names. */
export type RowAction = 'complete' | 'reopen' | 'postpone';

/** Only the status decides; a finished reminder can be reopened, an open one completed or postponed. */
export function rowActionsOf(item: { readonly status: string }, writable: boolean): RowAction[] {
  if (!writable) return [];
  return item.status === 'completed' || item.status === 'cancelled' ? ['reopen'] : ['complete', 'postpone'];
}

/** A swipe side per action, or none. Priel's swipe bin holds one action per side. */
export interface SwipeSides {
  /** Revealed by moving the row towards the end (rightwards in a left-to-right locale). */
  readonly start: RowAction | null;
  /** Revealed by moving the row towards the start. */
  readonly end: RowAction | null;
}

/**
 * Complete (or reopen) at the end, postpone at the start.
 *
 * **Complete at the end** because it applies to every row, and Priel gives up the start side on a page
 * that can be navigated back from, where a swipe from the start edge goes back (swipe-bin.md: "Put the
 * action people need on every page at the end"). Postpone only applies to an open reminder.
 */
export function swipeSidesOf(actions: readonly RowAction[]): SwipeSides {
  return {
    start: actions.includes('postpone') ? 'postpone' : null,
    end: actions.includes('complete') ? 'complete' : actions.includes('reopen') ? 'reopen' : null,
  };
}
