/**
 * The tasks view: open reminders in sections (overdue, today, upcoming, later, no date) and the
 * finished ones folded away. A row opens its detail in an `AdaptivePane` (inspector, dialog or
 * bottom sheet by size class). Completing, reopening and postponing go through the model, which
 * writes only where a grant exists — without one the row is read-only.
 */

import Adw from '@girs/adw-1';
import Gio from '@girs/gio-2.0';
import GLib from '@girs/glib-2.0';
import Gdk from '@girs/gdk-4.0';
import Gtk from '@girs/gtk-4.0';
import { AdaptivePane, TaskRow } from '@gjsify/adwaita-extended';

import { _, fmt, type AgendaOccurrence, type ReminderItem, type ReminderStatus } from '@reminder/core';

import { coalesce } from '../coalesce.ts';
import type { SizeClass } from '../constants.ts';
import type { TasksModel, WriteOutcome } from '../model.ts';
import { prielKit, type PrielSwipeSpec } from '../priel.ts';
import { marksOf, refreshSettled, type RefreshMarks } from '../pull-refresh.ts';
import { rowActionsOf, swipeSidesOf, type RowAction } from '../row-actions.ts';
import { onSignal } from '../signals.ts';
import {
  buildVisibleAgenda,
  colourFor,
  describeSyncProblems,
  dueDate,
  occurrenceTime,
  sectionTitle,
  toRowData,
} from '../view-model.ts';

/** A pull that never hears back from the sync service closes after this long. */
const PULL_TIMEOUT_S = 20;

const swipeLook: Record<RowAction, Pick<PrielSwipeSpec, 'iconName' | 'role'> & { title: () => string }> = {
  complete: { title: () => _('Complete'), iconName: 'object-select-symbolic', role: 'success' },
  reopen: { title: () => _('Reopen'), iconName: 'edit-undo-symbolic', role: 'accent' },
  postpone: { title: () => _('Postpone'), iconName: 'x-office-calendar-symbolic', role: 'warning' },
};

/**
 * `flush-rows` (Priel's swipe bins need it) strips every row's padding; the event rows are plain
 * action rows in the same list and are not wrapped, so they get Adwaita's own padding back.
 */
const EVENT_ROW_CSS = 'list.flush-rows > row.event-row { padding: 2px; }';
let eventRowStyled = false;
function styleEventRows(): void {
  const display = Gdk.Display.get_default();
  if (eventRowStyled || display === null) return;
  eventRowStyled = true;
  const provider = new Gtk.CssProvider();
  provider.load_from_string(EVENT_ROW_CSS);
  Gtk.StyleContext.add_provider_for_display(display, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
}

const escapeMarkup = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface TasksView {
  widget: Gtk.Widget;
  setSizeClass(sizeClass: SizeClass): void;
  setModel(model: TasksModel, hidden: ReadonlySet<string>): void;
  setHidden(hidden: ReadonlySet<string>): void;
  /** Replaces the list with a message, e.g. a configuration error. */
  setError(message: string): void;
}

const STATUS_NAME: Record<ReminderStatus, () => string> = {
  'needs-action': () => _('Open'),
  'in-process': () => _('In progress'),
  completed: () => _('Completed'),
  cancelled: () => _('Cancelled'),
  unknown: () => _('Unknown'),
};

function detailRow(title: string, value: string): Adw.ActionRow {
  const row = new Adw.ActionRow({ title, subtitle: value, useMarkup: false, subtitleSelectable: true });
  row.add_css_class('property');
  return row;
}

function buildDetail(item: ReminderItem, listName: string): Gtk.Widget {
  const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 12 });
  for (const side of ['start', 'end', 'top', 'bottom'] as const) box[`set_margin_${side}`](18);
  const title = new Gtk.Label({
    label: item.summary ?? _('Untitled'),
    wrap: true,
    xalign: 0,
    selectable: true,
  });
  title.add_css_class('title-2');
  box.append(title);
  if (item.description)
    box.append(new Gtk.Label({ label: item.description, wrap: true, xalign: 0, selectable: true }));
  const rows = new Gtk.ListBox({ selectionMode: Gtk.SelectionMode.NONE });
  rows.add_css_class('boxed-list');
  rows.append(detailRow(_('List'), listName));
  const due = dueDate(item);
  if (due) {
    const text =
      item.dueAllDay || /^\d{4}-\d{2}-\d{2}$/.test(item.due ?? '')
        ? due.toLocaleDateString(undefined, { dateStyle: 'medium' })
        : due.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    rows.append(detailRow(_('Due'), text));
  }
  rows.append(detailRow(_('Status'), STATUS_NAME[item.status]()));
  box.append(rows);
  return new Gtk.ScrolledWindow({ hscrollbarPolicy: Gtk.PolicyType.NEVER, vexpand: true, child: box });
}

export function createTasksView(toast: (message: string) => void): TasksView {
  let model: TasksModel | null = null;
  let hidden: ReadonlySet<string> = new Set();

  // A 401 has one way out, so the banner offers it; the other states only wait for the next try.
  const banner = new Adw.Banner({ revealed: false, actionName: 'win.preferences' });
  const sections = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 18 });
  for (const side of ['start', 'end', 'top', 'bottom'] as const) sections[`set_margin_${side}`](12);
  const clamp = new Adw.Clamp({ maximumSize: 720, child: sections });
  const scroller = new Gtk.ScrolledWindow({
    hscrollbarPolicy: Gtk.PolicyType.NEVER,
    vexpand: true,
    child: clamp,
  });
  const status = new Adw.StatusPage({
    title: _('Tasks'),
    description: _('Your reminders will appear here.'),
    iconName: 'object-select-symbolic',
    vexpand: true,
  });
  const stack = new Gtk.Stack();
  stack.add_named(status, 'status');
  stack.add_named(scroller, 'list');

  // Pull to refresh where Priel is installed; Ctrl+R and the overview's button remain either way.
  const refreshView = prielKit()?.newRefreshView?.(stack) ?? null;
  let pull: { marks: RefreshMarks; timer: number } | null = null;
  const endPull = (): void => {
    if (pull === null || refreshView === null) return;
    GLib.source_remove(pull.timer);
    pull = null;
    refreshView.refreshing = false;
  };
  const main = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
  main.append(banner);
  main.append(refreshView ?? stack);

  const pane = new AdaptivePane();
  pane.setMain(main);

  const clear = (): void => {
    let child = sections.get_first_child();
    while (child) {
      const next = child.get_next_sibling();
      sections.remove(child);
      child = next;
    }
  };

  const report = (outcome: WriteOutcome): void => {
    if (outcome.kind === 'conflict') toast(_('This task was changed elsewhere. Reloading it.'));
    else if (outcome.kind === 'denied') toast(_('Changing this list is not allowed.'));
    else if (outcome.kind === 'failed')
      toast(fmt(_('Could not save: {message}'), { message: outcome.message }));
    if (outcome.kind !== 'ok') render();
  };

  const showDetail = (item: ReminderItem): void => {
    const list = model?.calendar(item.calendarUid);
    pane.present(buildDetail(item, list?.name ?? item.calendarUid), item.summary ?? _('Untitled'));
  };

  // The swipe bins activate these, with the reminder's `calendar\n uid` as target: the same handlers
  // as the row's buttons and menu, and the model's grant gate behind both.
  const keyOf = (item: ReminderItem): string => `${item.calendarUid}\n${item.uid}`;
  const shown = new Map<string, ReminderItem>();
  const actions = new Gio.SimpleActionGroup();
  const runOn = (name: RowAction, run: (item: ReminderItem) => Promise<WriteOutcome> | undefined): void => {
    const action = new Gio.SimpleAction({ name, parameterType: GLib.VariantType.new('s') });
    action.connect('activate', (_a, target) => {
      const item = target ? shown.get(target.get_string()[0]) : undefined;
      if (item) void run(item)?.then(report);
    });
    actions.add_action(action);
  };
  runOn('complete', (item) => model?.setDone(item, true));
  runOn('reopen', (item) => model?.setDone(item, false));
  runOn('postpone', (item) => model?.postpone(item));
  sections.insert_action_group('row', actions);

  /** TaskRow's own touch drag would claim the swipe at 12 px, before Priel's at 16: take it off. */
  // fixed upstream in gjsify: SwipeRow gets a way to turn its drag off; remove this loop on the bump
  const dropOwnSwipe = (row: Gtk.Widget): void => {
    const list = row.observe_controllers();
    for (let i = list.get_n_items() - 1; i >= 0; i--) {
      const controller = list.get_item(i) as Gtk.EventController;
      if (controller instanceof Gtk.GestureDrag) row.remove_controller(controller);
    }
  };

  const buildRow = (item: ReminderItem, now: Date): Gtk.Widget => {
    const calendar = model?.calendar(item.calendarUid) ?? null;
    const row = new TaskRow();
    row.setTask(toRowData(item, { name: calendar?.name ?? '', colour: colourFor(item.calendarUid) }), now);
    row.writable = model?.writable(item.calendarUid) ?? false;
    onSignal(row, 'toggled', (_self: unknown, done: boolean) => {
      void model?.setDone(item, done).then(report);
    });
    onSignal(row, 'postpone', () => {
      void model?.postpone(item).then(report);
    });
    onSignal(row, 'activated', () => showDetail(item));

    const newSwipeBin = prielKit()?.newSwipeBin;
    if (!newSwipeBin) return row;
    shown.set(keyOf(item), item);
    const sides = swipeSidesOf(rowActionsOf(item, row.writable));
    if (!sides.start && !sides.end) return row;
    dropOwnSwipe(row);
    const spec = (action: RowAction | null): PrielSwipeSpec | null =>
      action && {
        title: swipeLook[action].title(),
        iconName: swipeLook[action].iconName,
        role: swipeLook[action].role,
        actionName: `row.${action}`,
        target: GLib.Variant.new_string(keyOf(item)),
      };
    return newSwipeBin(row, { start: spec(sides.start), end: spec(sides.end) });
  };

  const buildEventRow = (o: AgendaOccurrence): Adw.ActionRow => {
    const calendar = model?.calendar(o.calendarUid);
    const row = new Adw.ActionRow({
      title: escapeMarkup(o.summary ?? _('(no title)')),
      subtitle: escapeMarkup([occurrenceTime(o), calendar?.name].filter(Boolean).join(' · ')),
      activatable: false,
    });
    row.add_css_class('event-row');
    row.add_prefix(new Gtk.Image({ iconName: 'x-office-calendar-symbolic' }));
    return row;
  };

  const buildSection = (
    title: string,
    items: readonly ReminderItem[],
    now: Date,
    events: readonly AgendaOccurrence[] = [],
  ): Gtk.Widget => {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6 });
    const heading = new Gtk.Label({ label: title, xalign: 0 });
    heading.add_css_class('heading');
    heading.set_margin_start(12);
    const list = new Gtk.ListBox({ selectionMode: Gtk.SelectionMode.NONE });
    list.add_css_class('boxed-list');
    if (prielKit()?.newSwipeBin) {
      list.add_css_class('flush-rows');
      styleEventRows();
    }
    for (const o of events) list.append(buildEventRow(o));
    for (const item of items) list.append(buildRow(item, now));
    box.append(heading);
    box.append(list);
    return box;
  };

  // What the rows were last built from. A sync answers list by list, most of them "unchanged",
  // and each answer used to rebuild every row: 12–16 rebuilds of 80 ms every two minutes, and a
  // window that hung in bursts. The minute is in it because a row's due label reads the clock.
  let drawn: string | null = null;
  let unsubscribe: (() => void) | null = null;
  const renderSoon = coalesce(() => render(false));

  function render(force = true): void {
    if (model === null) return;
    const now = new Date();
    const sources = model.syncStatus();
    const problems = describeSyncProblems(sources);
    banner.set_title(problems ?? '');
    banner.set_button_label(
      sources.some((s) => s.status?.state.kind === 'auth-rejected') ? _('Sign in again') : null,
    );
    banner.set_revealed(problems !== null);

    const agenda = buildVisibleAgenda(model.reminders(), hidden, now, model.occurrences());
    const key = JSON.stringify([
      Math.floor(now.getTime() / 60_000),
      agenda,
      model.calendars().map((c) => [c.uid, c.name]),
    ]);
    if (!force && key === drawn) {
      if (pull !== null && refreshSettled(pull.marks, sources)) endPull();
      return;
    }
    drawn = key;
    clear();
    shown.clear();
    for (const section of agenda.sections) {
      sections.append(
        buildSection(
          sectionTitle(section.id),
          section.items,
          now,
          section.id === 'today' ? agenda.events : [],
        ),
      );
    }
    if (agenda.completed.length > 0) {
      const expander = new Gtk.Expander({
        label: fmt(_('Completed ({count})'), { count: agenda.completed.length }),
        expanded: false,
      });
      expander.set_child(buildSection('', agenda.completed, now));
      sections.append(expander);
    }
    const any = agenda.sections.length > 0 || agenda.completed.length > 0;
    if (!any) {
      status.set_title(_('Tasks'));
      status.set_description(
        model.reminders().length > 0 ? _('Every list is hidden.') : _('Your reminders will appear here.'),
      );
    }
    stack.set_visible_child_name(any ? 'list' : 'status');
    if (pull !== null && refreshSettled(pull.marks, sources)) endPull();
  }

  refreshView?.onRefreshRequested(() => {
    if (model === null) return endPull();
    pull = {
      marks: marksOf(model.syncStatus()),
      timer: GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, PULL_TIMEOUT_S, () => {
        pull = null;
        if (refreshView) refreshView.refreshing = false;
        return GLib.SOURCE_REMOVE;
      }),
    };
    refreshView.refreshing = true;
    model.refresh();
    if (refreshSettled(pull.marks, model.syncStatus())) endPull();
  });

  return {
    widget: pane,
    setSizeClass: (sizeClass) => pane.setSizeClass(sizeClass),
    setModel(next, nextHidden) {
      unsubscribe?.();
      model = next;
      hidden = nextHidden;
      unsubscribe = next.subscribe(renderSoon);
      render();
    },
    setHidden(next) {
      hidden = next;
      render();
    },
    setError(message) {
      status.set_title(_('Cannot load tasks'));
      status.set_description(message);
      status.set_icon_name('dialog-warning-symbolic');
      stack.set_visible_child_name('status');
    },
  };
}
