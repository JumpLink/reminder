/** The preferences dialog: three pages over one controller. */

import Adw from '@girs/adw-1';
import type Gtk from '@girs/gtk-4.0';

import { createAccountsPage } from './accounts.ts';
import { createLocalListAdd } from './local-list-add.ts';
import { createLocalListUse } from './local-list-use.ts';
import { createAgentAccessPage } from './agent-access.ts';
import { createBoardPage } from './board.ts';
import { createBoardSourceForm } from './board-source-form.ts';
import type { PreferencesEnv } from './controller.ts';
import { createGeneralPage } from './general.ts';
import type { PageContext, PrefsPage } from './page-context.ts';

export { applyColorScheme } from './general.ts';

/** `page` is a page name (`accounts`, `board`, `agent-access`, `general`); an unknown one keeps the first. */
export function presentPreferences(
  parent: Gtk.Widget,
  env: PreferencesEnv,
  demo: boolean,
  page?: string,
): Adw.PreferencesDialog {
  const dialog = new Adw.PreferencesDialog();
  const listeners = new Set<() => void>();
  const ctx: PageContext = {
    dialog,
    env,
    demo,
    toast: (message) => dialog.add_toast(new Adw.Toast({ useMarkup: false, title: message })),
    reload: () => {
      for (const listener of Array.from(listeners)) listener();
    },
    onReload: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  const pages: PrefsPage[] = [
    createAccountsPage(ctx),
    createBoardPage(ctx),
    createAgentAccessPage(ctx),
    createGeneralPage(ctx),
  ];
  for (const entry of pages) {
    dialog.add(entry.page);
    ctx.onReload(entry.refresh);
    entry.refresh();
  }
  if (page && pages.some((entry) => entry.page.name === page)) dialog.set_visible_page_name(page);
  dialog.present(parent);
  // Dev hooks for screenshots: `REMINDER_APP_PREFS=local-list` opens the form itself,
  // `=local-list-use` the picker of existing lists, `=board-source` the form for a board source.
  if (page === 'local-list') dialog.push_subpage(createLocalListAdd(ctx));
  if (page === 'board-source') dialog.push_subpage(createBoardSourceForm(ctx, null));
  if (page === 'local-list-use') dialog.push_subpage(createLocalListUse(ctx));
  return dialog;
}
