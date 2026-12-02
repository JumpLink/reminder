# Privacy

This page describes what the Reminder app does with your data. It is a desktop app with a command line and an MCP server, not an online service. The app is open source, so key statements link to the source file they are based on and can be checked rather than taken on trust.

The provider's details are in the [legal notice](../legal-notice/). Contact for privacy questions: Pascal Garber, JumpLink, pascal@jumplink.eu.

## 1. The developer receives no data

The developer runs no server for this app. The source contains no analytics, crash reporting, telemetry or update check. Wherever the app talks to a third party, it is a service you set up yourself, with your own account. What that service does with the data is governed by its own terms and privacy policy, not by this page.

## 2. Your data stays where it already is

Reminder shows events, tasks and cards from calendars and boards you already use and writes changes back to them. It keeps no account of its own and copies nothing to a server of its own.

On your computer it stores:

- the configuration (which accounts, calendars and boards, and what an AI assistant may change) in `~/.config/reminder` ([config.ts](https://github.com/JumpLink/reminder/blob/main/app/src/core/config.ts));
- a copy of what it last read, so the app works offline, in `~/.cache/reminder` ([cache-fs](https://github.com/JumpLink/reminder/blob/main/packages/cache-fs/src/index.ts)); deleting it loses nothing;
- task lists you create on this computer, as `.ics` files in `~/.local/share/reminder/vdir` ([vdir](https://github.com/JumpLink/reminder/blob/main/packages/vdir/src/index.ts)).

## 3. Passwords and tokens are kept in the keyring

Passwords and API tokens for your accounts are stored in the Secret Service (GNOME Keyring), not in the configuration file ([secrets-libsecret](https://github.com/JumpLink/reminder/blob/main/packages/secrets-libsecret/src/store.gjs.ts)).

## 4. Connections the app makes

The app opens network connections only to the services you add as accounts: CalDAV servers such as Nextcloud, Nextcloud Deck, OpenProject and Zenkit ([Deck](https://github.com/JumpLink/reminder/blob/main/packages/deck/src/deck-source.ts), [OpenProject](https://github.com/JumpLink/reminder/blob/main/packages/openproject/src/openproject-source.ts), [Zenkit](https://github.com/JumpLink/reminder/blob/main/packages/zenkit/src/source.ts)). Calendars of your GNOME session are read through Evolution Data Server on your computer, which talks to the accounts you set up in GNOME.

## 5. The MCP server: an AI client you connect yourself

The app includes an MCP server through which an AI assistant of your choice can read your calendars, tasks and boards. The app does not set up this connection on its own: you register the server in your AI client. It talks to that client directly on your computer (stdio) and opens no network port ([server.ts](https://github.com/JumpLink/reminder/blob/main/app/src/frontends/mcp/server.ts)).

Once connected, what the assistant reads goes to that AI client and from there to its provider, under that provider's terms. The assistant can only read. A change needs a grant in the configuration for one capability and one exact calendar or board; without it the write tools are not even offered.

## 6. Your rights

The developer holds no personal data about you, so there is nothing to look up or delete on that side. Your data lives on your device and at the services you connected; use their own channels for requests. Questions about this page: pascal@jumplink.eu.

## 7. Changes

This page changes in the same commit as the behaviour it describes.
