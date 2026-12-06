/**
 * Who this app is, in one place. Everything that names the app to the outside — the binary, the
 * gettext domain, the directories, the MCP server — reads it from here, so a later rename is this
 * file plus a script instead of a grep.
 *
 * Deliberately NOT here: `X-REMINDER-SOURCE`, the `reminder-` UID prefix (stored data and dedupe
 * hang on them) and the MCP tool names `reminders_*` (the domain term for VTODO).
 */

declare const __GJSIFY_PROFILE__: string | undefined;
declare const __GJSIFY_APP_VERSION__: string | undefined;

export type BuildProfile = 'default' | 'development';

/**
 * The profile this build was made for (`gjsify build --profile development`). A mirror of
 * `@gjsify/adwaita-app`'s `profile.ts` on purpose: that barrel imports `gi://`, which core must not.
 */
export const buildProfile: BuildProfile =
  typeof __GJSIFY_PROFILE__ !== 'undefined' && __GJSIFY_PROFILE__ === 'development'
    ? 'development'
    : 'default';

/** The version the CLI derived (git describe under development), if this is a CLI build. */
export const builtVersion: string | undefined =
  typeof __GJSIFY_APP_VERSION__ === 'undefined' ? undefined : __GJSIFY_APP_VERSION__;

/** The identity for one profile: a development build is a second app with its own id, dirs and secrets. */
export function identityFor(profile: BuildProfile) {
  const dev = profile === 'development';
  const dir = dev ? 'reminder-devel' : 'reminder';
  return {
    /** Shown to people (window title, about dialog, `--version` chrome). */
    displayName: dev ? 'Reminder (Dev)' : 'Reminder',
    appId: dev ? 'eu.jumplink.Reminder.Devel' : 'eu.jumplink.Reminder',
    binaryName: 'reminder',
    gettextDomain: 'reminder',
    /** Directory under `$XDG_CONFIG_HOME`. */
    configDirName: dir,
    /** Directory under `$XDG_DATA_HOME`: the person's own files (local lists). */
    dataDirName: dir,
    /** Directory under `$XDG_CACHE_HOME`. */
    cacheDirName: dir,
    secretSchemaName: dev ? 'eu.jumplink.Reminder.Devel.Secret' : 'eu.jumplink.Reminder.Secret',
    mcpServerName: 'reminder',
    /** PRODID of the VCALENDAR a CalDAV write wraps a new component in. */
    prodId: '-//reminder//CalDAV//EN',
  } as const;
}

export const IDENTITY = identityFor(buildProfile);
