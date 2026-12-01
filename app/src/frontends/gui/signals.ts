import type GObject from '@girs/gobject-2.0';

/**
 * Custom signals are missing from the generated signatures; this names that gap once, typed.
 * GObject hands the emitter in first: the callback's first parameter is typed as that, so a handler
 * that reads `(id: string)` where it gets `(self, id)` no longer compiles — the board's two handlers
 * did, and a click on a card opened nothing while a drop threw.
 */
export function onSignal<A extends unknown[]>(
  object: GObject.Object,
  name: string,
  callback: (self: GObject.Object, ...args: A) => void,
): number {
  return (object as unknown as { connect(name: string, cb: (...args: never[]) => void): number }).connect(
    name,
    callback as unknown as (...args: never[]) => void,
  );
}
