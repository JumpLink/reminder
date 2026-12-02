# gjsify changes waiting for a release

Reminder does not wait for a gjsify release to keep working. A fix to an incubated package
(`@gjsify/adwaita-extended`, `@gjsify/pim`, …) is merged into gjsify `main`, and the work here goes
on against a local gjsify checkout:

```sh
gjsify link <gjsify-checkout> --packages @gjsify/adwaita-extended --packages @gjsify/calendar-layout
gjsify workspace reminder-cli build
```

The link is recorded in the git-ignored `.gjsify-link.json`; `gjsify unlink` undoes it. Build the
linked packages in the checkout first (`gjsify workspace @gjsify/<name> build`).

CI installs the pinned versions from npm, not the link. So a Reminder change that only works with an
unreleased gjsify fix waits on its branch until the release and the version bump here; a change
that works with both may merge at once.

When a release comes, bump the pins, regenerate the Flatpak sources, `gjsify unlink`, and empty the
list below.

## Merged in gjsify, not released

| gjsify PR | Package | What Reminder gets |
|---|---|---|
| [#2766](https://github.com/gjsify/gjsify/pull/2766) | `@gjsify/adwaita-extended` | A click on a board card opens its detail. The column forwarded the card widget instead of its id, so nothing opened. |
| [#2767](https://github.com/gjsify/gjsify/pull/2767) | `@gjsify/pim` | `CalendarInfo.local` marks EDS lists kept on this computer, so *Use existing list* offers them. Until then that page lists nothing; on the bump drop `SystemCalendar` in `preferences/controller.ts`. |
| [#2768](https://github.com/gjsify/gjsify/pull/2768) | `@gjsify/adwaita-extended` | Impossible dates (31 February) and `NaN` no longer reach the calendar views: `parseIsoDate` refuses them, `visibleRange` and `clampColumn` treat `NaN` as absent. |
| [#2769](https://github.com/gjsify/gjsify/pull/2769), [#2771](https://github.com/gjsify/gjsify/pull/2771), [#2773](https://github.com/gjsify/gjsify/pull/2773), [#2774](https://github.com/gjsify/gjsify/pull/2774) | `@gjsify/adwaita-extended` | Board card, board column, composer bar and time grid are built from Blueprint templates. No visible change; the package's widgets can now also be used inside a template. |
