import { describe, expect, it } from '@gjsify/unit';
import {
  createMemoryCacheStore,
  decodeCollectionBody,
  parseConfig,
  type CacheKey,
  type SecretStore,
  type SourceStatus,
} from '@reminder/core';

import { staticContext } from '../../../src/core/context.ts';
import { createGuiSync } from '../../../src/frontends/gui/sync.ts';
import { startFakeDav } from '../caldav/fake-dav-server.ts';
import { createFakeBackend } from '../fake-backend.ts';

const USER = 'user@example.org';
const PASSWORD = 'keyring-only-password';

const todo = (uid: string, summary: string) =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VTODO\r\nUID:${uid}\r\nSUMMARY:${summary}\r\nSTATUS:NEEDS-ACTION\r\nEND:VTODO\r\nEND:VCALENDAR\r\n`;

/** A keyring holding exactly one secret, counting how often it is asked. */
function keyring(value: string): SecretStore & { lookups: string[] } {
  const lookups: string[] = [];
  return {
    id: 'memory',
    lookups,
    lookup: async (ref) => {
      lookups.push(`${ref.account}:${ref.purpose}`);
      return ref.account === 'work' && ref.purpose === 'password'
        ? { status: 'found', value }
        : { status: 'missing' };
    },
    store: async () => ({ status: 'unavailable', reason: 'read-only in this test' }),
    clear: async () => ({ status: 'unavailable', reason: 'read-only in this test' }),
  };
}

/** The next settled status of the task list itself — not of the board over it, which shares the URL. */
function settled(service: { subscribe(l: (k: CacheKey, s: SourceStatus) => void): () => void }) {
  return new Promise<{ key: CacheKey; status: SourceStatus }>((resolve) => {
    const off = service.subscribe((key, status) => {
      if (key.account !== 'work' || !key.source.includes('/cal/tasks/') || status.state.kind === 'pending')
        return;
      off();
      resolve({ key, status });
    });
  });
}

/**
 * The status is published before the run is marked finished, and a refresh of a running source is
 * dropped (it is already fetching). So let the run wind down before asking again.
 */
const idle = () => new Promise((resolve) => setTimeout(resolve, 0));

const summaries = (body: string | undefined) =>
  (decodeCollectionBody(body ?? '') ?? [])
    .map((i) => /SUMMARY:(.*)\r/.exec(i.ical)?.[1] ?? '?')
    .sort()
    .join(',');

/**
 * The whole path the window takes, with nothing faked but the server and the keyring: a config that
 * names only a secret reference, the password resolved from the store, the real CalDAV backend and
 * delta reader, the sync service and its cache.
 */
export default async () => {
  await describe('gui sync against a CalDAV server, password from the keyring', async () => {
    const configFor = (url: string) =>
      parseConfig({
        accounts: [
          { id: 'work', backend: 'caldav', caldav: { url, username: USER, passwordSecret: 'work:password' } },
        ],
      });

    await it('reads fully once, then an unchanged list costs one request, then only the change', async () => {
      const dav = await startFakeDav({
        user: USER,
        password: PASSWORD,
        resources: { '/cal/tasks/a.ics': todo('a', 'Alpha'), '/cal/tasks/b.ics': todo('b', 'Beta') },
      });
      const cache = createMemoryCacheStore();
      const secrets = keyring(PASSWORD);
      const context = staticContext(createFakeBackend([]), configFor(dav.url), { cache, secrets });
      const sync = await createGuiSync(context, {});
      try {
        expect(sync.problems.length).toBe(0);
        expect(secrets.lookups.includes('work:password')).toBe(true);

        const first = settled(sync.service);
        await sync.service.start();
        const { key, status } = await first;
        expect(status.state.kind).toBe('current');
        expect(summaries((await cache.get(key))?.body)).toBe('Alpha,Beta');

        const mark = dav.requests.length;
        await idle();
        const again = settled(sync.service);
        sync.service.refresh(key);
        expect((await again).status.state.kind).toBe('current');
        expect(dav.requests.length - mark).toBe(1);
        expect(summaries((await cache.get(key))?.body)).toBe('Alpha,Beta');

        dav.tamper('/cal/tasks/b.ics', todo('b', 'Beta 2'));
        await idle();
        const changed = settled(sync.service);
        sync.service.refresh(key);
        expect((await changed).status.state.kind).toBe('current');
        expect(summaries((await cache.get(key))?.body)).toBe('Alpha,Beta 2');
        // The sync token carried the change; the unchanged item was not fetched again.
        const multiget = dav.requests.slice(mark).find((r) => r.body.includes('multiget'));
        expect(multiget?.body.includes('b.ics')).toBe(true);
        expect(multiget?.body.includes('a.ics')).toBe(false);
      } finally {
        sync.service.stop();
        await dav.close();
      }
    });

    await it('names the account a wrong keyring password breaks, without the password', async () => {
      const dav = await startFakeDav({ user: USER, password: PASSWORD, resources: {} });
      const wrong = 'stale-keyring-entry';
      const context = staticContext(createFakeBackend([]), configFor(dav.url), { secrets: keyring(wrong) });
      const sync = await createGuiSync(context, {});
      try {
        expect(sync.backend === null).toBe(true);
        expect(sync.problems.length).toBe(1);
        expect(sync.problems.some((p) => p.includes(wrong) || p.includes(PASSWORD))).toBe(false);
      } finally {
        sync.service.stop();
        await dav.close();
      }
    });
  });
};
