# Datenschutz

Diese Seite beschreibt, was die App Reminder mit deinen Daten macht. Sie ist eine Desktop-App mit Kommandozeile und MCP-Server, kein Online-Dienst. Die App ist Open Source, deshalb verlinken wichtige Aussagen auf die Quelldatei, auf der sie beruhen, und lassen sich nachprüfen, statt geglaubt werden zu müssen.

Die Angaben zum Anbieter stehen im [Impressum](../legal-notice/). Kontakt bei Datenschutzfragen: Pascal Garber, JumpLink, pascal@jumplink.eu.

## 1. Der Entwickler erhält keine Daten

Der Entwickler betreibt für diese App keinen Server. Der Quelltext enthält keine Analyse, keine Absturzberichte, keine Telemetrie und keine Update-Prüfung. Wo die App mit Dritten spricht, ist es ein Dienst, den du selbst eingerichtet hast, mit deinem eigenen Konto. Was dieser Dienst mit den Daten macht, regeln seine eigenen Bedingungen und seine Datenschutzerklärung, nicht diese Seite.

## 2. Deine Daten bleiben, wo sie schon sind

Reminder zeigt Termine, Aufgaben und Karten aus Kalendern und Boards, die du schon nutzt, und schreibt Änderungen dorthin zurück. Die App hat kein eigenes Konto und kopiert nichts auf einen eigenen Server.

Auf deinem Computer speichert sie:

- die Konfiguration (welche Konten, Kalender und Boards, und was ein KI-Assistent ändern darf) in `~/.config/reminder` ([config.ts](https://github.com/JumpLink/reminder/blob/main/app/src/core/config.ts));
- eine Kopie dessen, was sie zuletzt gelesen hat, damit die App offline funktioniert, in `~/.cache/reminder` ([cache-fs](https://github.com/JumpLink/reminder/blob/main/packages/cache-fs/src/index.ts)); wer sie löscht, verliert nichts;
- Aufgabenlisten, die du auf diesem Computer anlegst, als `.ics`-Dateien in `~/.local/share/reminder/vdir` ([vdir](https://github.com/JumpLink/reminder/blob/main/packages/vdir/src/index.ts)).

## 3. Passwörter und Tokens liegen im Schlüsselbund

Passwörter und API-Tokens deiner Konten liegen im Secret Service (GNOME-Schlüsselbund), nicht in der Konfigurationsdatei ([secrets-libsecret](https://github.com/JumpLink/reminder/blob/main/packages/secrets-libsecret/src/store.gjs.ts)).

## 4. Verbindungen, die die App aufbaut

Die App verbindet sich nur mit den Diensten, die du als Konto hinzufügst: CalDAV-Server wie Nextcloud, Nextcloud Deck, OpenProject und Zenkit ([Deck](https://github.com/JumpLink/reminder/blob/main/packages/deck/src/deck-source.ts), [OpenProject](https://github.com/JumpLink/reminder/blob/main/packages/openproject/src/openproject-source.ts), [Zenkit](https://github.com/JumpLink/reminder/blob/main/packages/zenkit/src/source.ts)). Die Kalender deiner GNOME-Sitzung liest sie über den Evolution Data Server auf deinem Computer, der mit den Konten spricht, die du in GNOME eingerichtet hast.

## 5. Der MCP-Server: ein KI-Client, den du selbst verbindest

Die App enthält einen MCP-Server, über den ein KI-Assistent deiner Wahl deine Kalender, Aufgaben und Boards lesen kann. Die App richtet diese Verbindung nicht von selbst ein: Du trägst den Server in deinem KI-Client ein. Er spricht mit diesem Client direkt auf deinem Computer (stdio) und öffnet keinen Netzwerk-Port ([server.ts](https://github.com/JumpLink/reminder/blob/main/app/src/frontends/mcp/server.ts)).

Sobald er verbunden ist, geht, was der Assistent liest, an diesen KI-Client und von dort an dessen Anbieter, zu dessen Bedingungen. Der Assistent kann nur lesen. Eine Änderung braucht in der Konfiguration eine Freigabe für eine Fähigkeit und genau einen Kalender oder ein Board; ohne sie werden die Schreibwerkzeuge gar nicht angeboten.

## 6. Deine Rechte

Der Entwickler hat keine personenbezogenen Daten über dich, auf seiner Seite gibt es also nichts nachzuschlagen oder zu löschen. Deine Daten liegen auf deinem Gerät und bei den Diensten, die du verbunden hast; wende dich mit Anfragen an deren eigene Kanäle. Fragen zu dieser Seite: pascal@jumplink.eu.

## 7. Änderungen

Diese Seite ändert sich im selben Commit wie das Verhalten, das sie beschreibt.
