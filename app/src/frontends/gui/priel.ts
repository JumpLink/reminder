/**
 * `frontends/gui/priel.ts` — the one seam to Priel, the touch-widget library (swipe actions on a row,
 * pull to refresh).
 *
 * **Optional at runtime, never at build time.** Priel is a native library with a typelib; where it is
 * not installed `gi://Priel` does not resolve and the app must behave exactly as it did before: the
 * rows keep the swipe of `TaskRow` and the refresh stays in the menu and on Ctrl+R. So the import is
 * dynamic and lives only here; the rest of the app sees a `PrielKit` or `null`. The specifier is a
 * literal, `gi://Priel?version=0&optional`, so gjsify's checks see it and do not list Priel as a hard
 * runtime dependency.
 *
 * **Structural types, on purpose.** The kit lists only the members the app calls, so `gjsify tsc`
 * passes with or without Priel's generated types.
 *
 * `REMINDER_PRIEL=0` (or `false`) skips the kit even where it is installed; the import itself is
 * resolved with the module graph and is not skipped.
 *
 * Lotsman carries the same seam; a shared package is a candidate once a third app wants it.
 */

import type Gio from '@girs/gio-2.0';
import type GLib from '@girs/glib-2.0';
import type Gtk from '@girs/gtk-4.0';

/** The colour of a swipe strip: Priel's `SwipeRole`, by name. */
export type PrielSwipeRole = 'accent' | 'destructive' | 'success' | 'warning';

/** One side of a swipe: what it says, shows, and which `GAction` it activates with which target. */
export interface PrielSwipeSpec {
  /** The announcement. */
  readonly title: string;
  readonly iconName: string;
  /** A detailed-less action name, such as `row.complete`, found up the widget tree from the bin. */
  readonly actionName: string;
  readonly target: GLib.Variant;
  readonly role: PrielSwipeRole;
}

/** The two sides of a swipe bin; a side without a spec does not open, and its touch scrolls. */
export interface PrielSwipeSides {
  readonly start: PrielSwipeSpec | null;
  readonly end: PrielSwipeSpec | null;
}

/** A pull-to-refresh wrapper around a scroll view, or around a page that holds one. */
export interface PrielRefreshView extends Gtk.Widget {
  child: Gtk.Widget | null;
  refreshing: boolean;
  /** Typed as the library's own `connect` cannot be: Priel's signal is not in the GTK signal map. */
  onRefreshRequested(handler: () => void): number;
}

export interface PrielKit {
  /** A row's swipe actions, one per side; `null` in a Priel without a swipe bin. */
  readonly newSwipeBin: ((child: Gtk.Widget, sides: PrielSwipeSides) => Gtk.Widget) | null;
  /** Pull to refresh; `null` in a Priel without one. */
  readonly newRefreshView: ((child: Gtk.Widget) => PrielRefreshView) | null;
}

/** The namespace as `import('gi://Priel')` returns it, reduced to what `kitOf` needs. */
export interface PrielNamespace {
  RefreshView?: new (properties?: Record<string, unknown>) => PrielRefreshView;
  SwipeBin?: new (properties?: Record<string, unknown>) => Gtk.Widget;
  SwipeAction?: new (properties?: Record<string, unknown>) => object;
  SwipeRole?: Readonly<Record<'ACCENT' | 'DESTRUCTIVE' | 'SUCCESS' | 'WARNING', number>>;
}

/** `PrielSwipeRole`'s values in C order, for a namespace whose enum GJS did not expose. */
const SWIPE_ROLES: readonly PrielSwipeRole[] = ['accent', 'destructive', 'success', 'warning'];

function swipeBinOf(namespace: PrielNamespace): PrielKit['newSwipeBin'] {
  const { SwipeBin, SwipeAction, SwipeRole } = namespace;
  if (!SwipeBin || !SwipeAction) return null;
  const roleOf = (role: PrielSwipeRole): number =>
    SwipeRole?.[role.toUpperCase() as keyof typeof SwipeRole] ?? SWIPE_ROLES.indexOf(role);
  const actionOf = (spec: PrielSwipeSpec | null): object | null =>
    spec &&
    new SwipeAction({
      title: spec.title,
      iconName: spec.iconName,
      actionName: spec.actionName,
      actionTarget: spec.target,
      role: roleOf(spec.role),
    });
  return (child, sides) =>
    new SwipeBin({ child, startAction: actionOf(sides.start), endAction: actionOf(sides.end) });
}

function refreshViewOf(namespace: PrielNamespace): PrielKit['newRefreshView'] {
  const { RefreshView } = namespace;
  if (!RefreshView) return null;
  return (child) => {
    const view = new RefreshView({ child, vexpand: true });
    view.onRefreshRequested = (handler) =>
      (view as unknown as { connect(signal: string, handler: () => void): number }).connect(
        'refresh-requested',
        handler,
      );
    return view;
  };
}

export function kitOf(namespace: PrielNamespace): PrielKit {
  return { newSwipeBin: swipeBinOf(namespace), newRefreshView: refreshViewOf(namespace) };
}

/** What `loadPriel` needs from the outside; the defaults are the real thing, tests pass fakes. */
export interface PrielDeps {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly importNamespace: () => Promise<PrielNamespace>;
}

export interface PrielResult {
  readonly kit: PrielKit | null;
  /** One line for the log: present, or why not. */
  readonly note: string;
}

function realDeps(): PrielDeps {
  return {
    env: process.env,
    importNamespace: async () => {
      const namespace = (await import('gi://Priel?version=0&optional')).default;
      if (!namespace) throw new Error('Typelib file for namespace Priel not found');
      return namespace as PrielNamespace;
    },
  };
}

/**
 * Try Priel once. Never throws: a library that is absent, half installed or the wrong architecture is
 * `kit: null` with the reason, because the app is complete without it.
 */
export async function loadPriel(deps: PrielDeps = realDeps()): Promise<PrielResult> {
  const switchValue = deps.env.REMINDER_PRIEL?.trim().toLowerCase();
  if (switchValue === '0' || switchValue === 'false')
    return { kit: null, note: 'priel: off (REMINDER_PRIEL)' };
  try {
    return { kit: kitOf(await deps.importNamespace()), note: 'priel: present' };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { kit: null, note: `priel: absent (${reason.split('\n')[0]})` };
  }
}

let current: PrielKit | null = null;

/** Set once at start-up, before the first window; the views read it with {@link prielKit}. */
export function usePriel(kit: PrielKit | null): void {
  current = kit;
}

/** The loaded kit, or `null` when the app runs without Priel. */
export function prielKit(): PrielKit | null {
  return current;
}

export type { Gio };
