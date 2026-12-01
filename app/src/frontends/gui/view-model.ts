/**
 * What the views show, decided without Gtk so it runs under Node tests: the overview's sections,
 * the task rows, the one-line sync status. The widgets only paint what this returns.
 */

import {
  _,
  buildAgenda,
  fmt,
  type Agenda,
  type AgendaOccurrence,
  type AgendaSectionId,
  type CalendarInfo,
  type ReminderItem,
  type SourceStatus,
  type SyncState,
} from '@reminder/core';
import type { SourceSection, TaskRowData } from '@gjsify/adwaita-extended';

import type { SizeClass } from './constants.ts';

const PALETTE = ['#3584e4', '#33d17a', '#f6d32d', '#ff7800', '#e01b24', '#9141ac', '#986a44', '#2190a4'];

/** A stable colour per source: the backends report none, and the same list must not change colour. */
export function colourFor(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export type OverviewContainer = 'bottom-sheet' | 'overlay' | 'docked';

/** Compact opens the list in a bottom sheet, medium as an overlay sidebar, wide docks it. */
export function overviewContainerFor(sizeClass: SizeClass): OverviewContainer {
  switch (sizeClass) {
    case 'compact':
      return 'bottom-sheet';
    case 'medium':
      return 'overlay';
    case 'wide':
      return 'docked';
  }
}

/** Calendars, task lists and (once a backend serves them) boards; empty sections are left out. */
export function buildSourceSections(
  calendars: readonly CalendarInfo[],
  hidden: ReadonlySet<string>,
): SourceSection[] {
  const item = (c: CalendarInfo) => ({
    id: c.uid,
    name: c.name,
    colour: colourFor(c.uid),
    visible: !hidden.has(c.uid),
    ...(c.account ? { account: c.account } : {}),
  });
  const sections: SourceSection[] = [
    { title: _('Calendars'), sources: calendars.filter((c) => c.kind === 'event').map(item) },
    { title: _('Task lists'), sources: calendars.filter((c) => c.kind === 'reminder').map(item) },
  ];
  return sections.filter((s) => s.sources.length > 0);
}

export function visibleReminders(
  items: readonly ReminderItem[],
  hidden: ReadonlySet<string>,
): ReminderItem[] {
  return items.filter((i) => !hidden.has(i.calendarUid));
}

export function buildVisibleAgenda(
  items: readonly ReminderItem[],
  hidden: ReadonlySet<string>,
  now: Date,
  occurrences: readonly AgendaOccurrence[] = [],
): Agenda {
  return buildAgenda(
    visibleReminders(items, hidden),
    now,
    occurrences.filter((o) => !hidden.has(o.calendarUid)),
  );
}

const hhmm = (d: Date): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** The time line of an event row: all day, a clock, or — when the zone did not resolve — a flag. */
export function occurrenceTime(o: AgendaOccurrence): string {
  if (o.allDay) return _('All day');
  const clock = o.floating ? o.start.slice(11, 16) : hhmm(new Date(o.start));
  return o.zoneUnresolved
    ? fmt(_('{time} (time zone {zone} unknown)'), { time: clock, zone: o.tzid ?? '' })
    : clock;
}

export function sectionTitle(id: AgendaSectionId): string {
  switch (id) {
    case 'overdue':
      return _('Overdue');
    case 'today':
      return _('Today');
    case 'upcoming':
      return _('Upcoming');
    case 'later':
      return _('Later');
    case 'none':
      return _('No date');
  }
}

/** The due string as a local `Date` for the row's chip; a bare date is that day, not UTC midnight. */
export function dueDate(item: ReminderItem): Date | null {
  if (item.due === null) return null;
  const bare = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.due);
  const date = bare ? new Date(Number(bare[1]), Number(bare[2]) - 1, Number(bare[3])) : new Date(item.due);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toRowData(item: ReminderItem, list: { name: string; colour: string }): TaskRowData {
  return {
    title: item.summary ?? _('Untitled'),
    listName: list.name,
    colour: list.colour,
    done: item.status === 'completed' || item.status === 'cancelled',
    due: dueDate(item),
    priority: item.priority,
  };
}

/** What a sync state is called in a banner; null while a source is current or still trying. */
export function stateLabel(state: SyncState): string | null {
  switch (state.kind) {
    case 'auth-rejected':
      return _('sign-in rejected');
    case 'no-access':
      return _('no access');
    case 'rate-limited':
      return fmt(_('rate limited until {time}'), { time: hhmm(new Date(state.retryAt)) });
    case 'unreadable':
      return _('cannot be read');
    case 'stale':
      return _('could not be updated');
    case 'pending':
    case 'current':
      return null;
  }
}

/** One line for a banner, or null while every source is current or still loading. */
export function describeSyncProblems(
  sources: readonly { name: string; status: SourceStatus | null }[],
): string | null {
  const parts: string[] = [];
  for (const { name, status } of sources) {
    const label = status ? stateLabel(status.state) : null;
    if (label !== null) parts.push(`${name}: ${label}`);
  }
  return parts.length === 0 ? null : fmt(_('Not up to date — {sources}'), { sources: parts.join(', ') });
}

/** One source in the overview's sync list. */
export interface SyncRow {
  name: string;
  /** What state the source is in and how old its data is. */
  text: string;
  /** Not current: the row gets the warning icon. */
  problem: boolean;
  /** 401: only signing in again helps, so the window offers that. */
  signIn: boolean;
}

/** A clock time for today, a date and time for any other day. */
export function syncTime(iso: string, now: Date): string {
  const d = new Date(iso);
  const sameDay =
    d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return hhmm(d);
  return fmt(_('{date}, {time}'), {
    date: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
    time: hhmm(d),
  });
}

/** The subtitle of a source's row: when it was last updated, or why it is not up to date. */
export function describeSourceStatus(
  status: SourceStatus | null,
  now: Date,
): { text: string; problem: boolean } {
  const since = status?.lastSuccessAt ? syncTime(status.lastSuccessAt, now) : null;
  const label = status ? stateLabel(status.state) : null;
  if (label !== null) {
    const reason =
      status?.state.kind === 'no-access' && status.state.reason ? `${label} (${status.state.reason})` : label;
    return {
      text: since
        ? fmt(_('Not up to date: {reason} · data from {time}'), { reason, time: since })
        : fmt(_('Not loaded: {reason}'), { reason }),
      problem: true,
    };
  }
  if (status?.state.kind === 'current' && since)
    return { text: fmt(_('Updated {time}'), { time: since }), problem: false };
  return {
    text: since ? fmt(_('Updating · data from {time}'), { time: since }) : _('Loading…'),
    problem: false,
  };
}

export interface SyncSourceInfo {
  name: string;
  /** Account or board source, so two lists called "Tasks" can be told apart. */
  context?: string | null;
  status: SourceStatus | null;
}

/**
 * The overview's sync list: one row per source that is not up to date, then one row for all the
 * others — a row per healthy source would only repeat the source list above it.
 */
export function buildSyncRows(sources: readonly SyncSourceInfo[], now: Date): SyncRow[] {
  const rows: SyncRow[] = [];
  const healthy: (SourceStatus | null)[] = [];
  for (const { name, context, status } of sources) {
    const described = describeSourceStatus(status, now);
    if (!described.problem) {
      healthy.push(status);
      continue;
    }
    rows.push({
      name,
      text: context ? `${context} · ${described.text}` : described.text,
      problem: true,
      signIn: status?.state.kind === 'auth-rejected',
    });
  }
  if (healthy.length === 0) return rows;
  const settled = healthy.every((status) => status?.state.kind === 'current');
  const times = healthy.map((status) => status?.lastSuccessAt ?? null);
  // The oldest data decides what "updated" means for the group; one source never loaded means none.
  const oldest = times.includes(null) ? null : [...(times as string[])].sort()[0];
  const summary: SourceStatus = {
    state: settled ? { kind: 'current' } : { kind: 'pending' },
    lastSuccessAt: oldest,
  };
  rows.push({
    name: rows.length > 0 ? _('Other sources') : _('All sources'),
    text: describeSourceStatus(summary, now).text,
    problem: false,
    signIn: false,
  });
  return rows;
}
