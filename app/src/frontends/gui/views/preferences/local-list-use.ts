/** Pick a task list the system already keeps on this computer, shared with other apps. */

import Adw from '@girs/adw-1';
import Gtk from '@girs/gtk-4.0';

import { _, errorMessage, type CalendarInfo } from '@reminder/core';

import { localListChoices, useLocalList } from './controller.ts';
import type { PageContext } from './page-context.ts';

export function createLocalListUse(ctx: PageContext): Adw.NavigationPage {
  const prefs = new Adw.PreferencesPage();
  const group = new Adw.PreferencesGroup({
    description: _('Lists other apps on this computer keep too, such as GNOME To Do or Errands.'),
  });
  prefs.add(group);
  const error = new Gtk.Label({ wrap: true, xalign: 0, visible: false });
  error.add_css_class('error');
  const note = new Adw.PreferencesGroup();
  note.add(error);
  prefs.add(note);

  const message = (title: string, subtitle = ''): void => {
    group.add(new Adw.ActionRow({ title, subtitle, useMarkup: false }));
  };

  const fill = (calendars: readonly CalendarInfo[]): void => {
    const choices = localListChoices(ctx.env.store.read(), calendars);
    if (choices.length === 0) {
      message(_('No task lists on this computer'), _('Create one here or in another app first.'));
      return;
    }
    for (const choice of choices) {
      const row = new Adw.ActionRow({
        title: choice.name,
        useMarkup: false,
        subtitle: choice.inUse ? _('Already shown') : '',
        activatable: !choice.inUse,
        sensitive: !choice.inUse,
      });
      if (!choice.inUse) row.add_suffix(Gtk.Image.new_from_icon_name('list-add-symbolic'));
      row.connect('activated', () => {
        row.set_sensitive(false);
        error.set_visible(false);
        void useLocalList(ctx.env, calendars, choice.uid).then((outcome) => {
          if (outcome.ok) {
            ctx.dialog.pop_subpage();
            ctx.toast(_('List added'));
            ctx.reload();
            return;
          }
          row.set_sensitive(true);
          error.set_label(outcome.message);
          error.set_visible(true);
        });
      });
      group.add(row);
    }
  };

  const lister = ctx.env.systemLists;
  if (lister === undefined) message(_('Not available here'));
  else
    void lister()
      .then(fill)
      .catch((err: unknown) => message(_('The lists on this computer cannot be read'), errorMessage(err)));

  const toolbar = new Adw.ToolbarView();
  toolbar.add_top_bar(new Adw.HeaderBar());
  toolbar.set_content(prefs);
  return new Adw.NavigationPage({ child: toolbar, title: _('Use existing list') });
}
