# Packaging

- `app/data/` — metainfo, desktop file and icons. Translations sit inline (`xml:lang`, `Name[de]`).
  Validate: `appstreamcli validate --pedantic --no-net app/data/eu.jumplink.Reminder.metainfo.xml`
  and `desktop-file-validate app/data/eu.jumplink.Reminder.desktop`. The pedantic
  `cid-contains-uppercase-letter` note is expected: the app ID is fixed.
- `gjsify site build --out _site` — the website at https://jumplink.eu/reminder/, from the metainfo and
  `gjsify.site` in `package.json`; `.github/workflows/deploy-site.yml` publishes it to `gh-pages`.
- `app/dev/screenshots.sh` — listing screenshots from the demo data into `docs/screenshots/`.
- `gjsify workspace reminder-cli build:dev` / `start:dev` / `ship:dev` — development profile: id `eu.jumplink.Reminder.Devel`, own dirs (`reminder-devel`) and secret schema, "(Dev)" name, git-describe version.
  TODO: Board is still a placeholder, so it has no motif yet.
- `app/dev/install-user.sh [<ref>]` — until a package is published: builds `origin/main` (or
  `<ref>`) in its own worktree and installs `~/.local/bin/reminder` plus the desktop entry and
  icons. Native, so EDS works. Run it again to update.
- `eu.jumplink.Reminder.json` — Flatpak manifest on the GNOME 50 runtime. Evolution Data Server is
  NOT bundled in this version, so the GNOME-calendar backend degrades to CalDAV only inside the
  sandbox. `gjsify-sources.json` is the offline npm cache; regenerate it after any lockfile change:
  `gjsify flatpak sources --focus reminder-cli --out gjsify-sources.json`.
