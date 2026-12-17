import GLib from '@girs/glib-2.0';

/**
 * Many calls, one run once the main loop is idle. A sync start answers source by source: with
 * dozens of lists every answer rebuilt the whole task list, 42 rebuilds in 1.5 s that held the
 * window for a second. Idle priority lets GTK draw and take input between the bursts.
 */
export function coalesce(run: () => void): () => void {
  let pending = 0;
  return () => {
    if (pending !== 0) return;
    pending = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      pending = 0;
      run();
      return GLib.SOURCE_REMOVE;
    });
  };
}
