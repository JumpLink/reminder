/**
 * "Log in with the browser" for a Nextcloud server (Login Flow v2): opens the login page, waits
 * for the person to grant access there, then hands the new app password to the form.
 */

import Adw from '@girs/adw-1';
import GLib from '@girs/glib-2.0';
import Gtk from '@girs/gtk-4.0';

import { _, errorMessage } from '@reminder/core';

import { IDENTITY } from '../../../../core/identity.ts';
import { startLoginFlow, waitForLogin, type LoginCredentials } from '../../../../core/nextcloud-login.ts';

export interface BrowserLogin {
  group: Adw.PreferencesGroup;
  /** Stops a running wait, e.g. when the page closes. */
  cancel(): void;
}

/**
 * `address` reads the server field; `granted` receives the credentials, `failed` a sentence for
 * the form's error label.
 */
export function createBrowserLogin(
  address: () => string,
  granted: (credentials: LoginCredentials) => void,
  failed: (message: string) => void,
): BrowserLogin {
  const group = new Adw.PreferencesGroup({
    description: _(
      'Nextcloud: log in in your browser instead of typing a password. The app receives its own app password, which you can revoke in the Nextcloud security settings.',
    ),
  });
  const start = new Adw.ButtonRow({
    title: _('Log in with the browser'),
    startIconName: 'web-browser-symbolic',
  });
  const waiting = new Adw.ActionRow({
    title: _('Waiting for the browser…'),
    subtitle: _('Log in and grant access there.'),
    visible: false,
  });
  waiting.add_prefix(new Adw.Spinner());
  const cancelButton = new Gtk.Button({ label: _('Cancel'), valign: Gtk.Align.CENTER });
  waiting.add_suffix(cancelButton);
  group.add(start);
  group.add(waiting);

  let run = 0;
  const idle = (): void => {
    start.set_visible(true);
    waiting.set_visible(false);
  };
  const cancel = (): void => {
    run++;
    idle();
  };
  cancelButton.connect('clicked', cancel);

  start.connect('activated', () => {
    const mine = ++run;
    const stale = (): boolean => mine !== run;
    const options = { userAgent: `${IDENTITY.displayName} (${GLib.get_host_name()})` };
    start.set_visible(false);
    waiting.set_visible(true);
    void (async () => {
      try {
        const flow = await startLoginFlow(address(), options);
        if (stale()) return;
        const root = group.get_root();
        new Gtk.UriLauncher({ uri: flow.loginUrl }).launch(
          root instanceof Gtk.Window ? root : null,
          null,
          (l, res) => {
            try {
              l?.launch_finish(res);
            } catch (err) {
              if (!stale()) failed(errorMessage(err));
              cancel();
            }
          },
        );
        const credentials = await waitForLogin(flow, { ...options, cancelled: stale });
        if (stale() || !credentials) return;
        idle();
        granted(credentials);
      } catch (err) {
        if (stale()) return;
        idle();
        failed(errorMessage(err));
      }
    })();
  });

  return { group, cancel };
}
