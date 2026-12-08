/**
 * When a pull to refresh is done.
 *
 * The sync service starts a fetch and publishes its outcome; it has no "finished" event of its own.
 * A fetch is finished for a source once it succeeded again (`lastSuccessAt` moved) or left the
 * `current`/`pending` states for a failure, so the spinner closes on the app's word, not on a timer.
 * Pure, so both runtimes test it without a display.
 */

/** What the model's `syncStatus()` entries carry, reduced to what this decision reads. */
export interface SourceLike {
  readonly name: string;
  readonly context?: string | null;
  readonly status: {
    readonly state: { readonly kind: string };
    readonly lastSuccessAt: string | null;
  } | null;
}

export type RefreshMarks = ReadonlyMap<string, string | null>;

const keyOf = (source: SourceLike): string => `${source.name}\u0000${source.context ?? ''}`;

/** The last success per source, taken when the pull starts. */
export function marksOf(sources: readonly SourceLike[]): RefreshMarks {
  return new Map(sources.map((s) => [keyOf(s), s.status?.lastSuccessAt ?? null]));
}

/** True once every source has either a newer success, a failure, or is not synced at all. */
export function refreshSettled(before: RefreshMarks, sources: readonly SourceLike[]): boolean {
  return sources.every((source) => {
    const status = source.status;
    if (status === null) return true;
    if (status.state.kind !== 'current' && status.state.kind !== 'pending') return true;
    return before.has(keyOf(source)) && status.lastSuccessAt !== before.get(keyOf(source));
  });
}
