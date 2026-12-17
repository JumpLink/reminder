import { describe, expect, it } from '@gjsify/unit';

import {
  nextcloudRoot,
  pollLoginFlow,
  startLoginFlow,
  waitForLogin,
  type LoginFlow,
} from '../../../src/core/nextcloud-login.ts';

interface Call {
  url: string;
  method: string;
  body: string;
  headers: Record<string, string>;
}

function fakeFetch(answer: (call: Call) => Response): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? init.body : '',
      headers: (init?.headers ?? {}) as Record<string, string>,
    };
    calls.push(call);
    return answer(call);
  }) as typeof fetch;
  return { fetch: fn, calls };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const FLOW: LoginFlow = {
  loginUrl: 'https://cloud.example.org/login/v2/flow/abc',
  pollEndpoint: 'https://cloud.example.org/login/v2/poll',
  token: 't0k+en',
};

async function rejection(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (err) {
    return err as Error;
  }
  throw new Error('expected a rejection');
}

export default async (): Promise<void> => {
  await describe('nextcloud login flow', async () => {
    await it('finds the server root in what the person typed', async () => {
      expect(nextcloudRoot('cloud.example.org').href).toBe('https://cloud.example.org/');
      expect(nextcloudRoot(' https://cloud.example.org/nc/ ').href).toBe('https://cloud.example.org/nc/');
      expect(nextcloudRoot('https://cloud.example.org/index.php/apps/deck/?x=1#y').href).toBe(
        'https://cloud.example.org/',
      );
      expect(nextcloudRoot('http://localhost:8080').href).toBe('http://localhost:8080/');
    });

    await it('starts with a POST to login/v2 and returns the browser and poll addresses', async () => {
      const { fetch, calls } = fakeFetch(() =>
        json({ login: FLOW.loginUrl, poll: { token: FLOW.token, endpoint: FLOW.pollEndpoint } }),
      );
      const flow = await startLoginFlow('cloud.example.org', { fetch, userAgent: 'Reminder (host)' });
      expect(calls.length).toBe(1);
      expect(calls[0]?.url).toBe('https://cloud.example.org/index.php/login/v2');
      expect(calls[0]?.method).toBe('POST');
      expect(calls[0]?.headers['User-Agent']).toBe('Reminder (host)');
      expect(flow.loginUrl).toBe(FLOW.loginUrl);
      expect(flow.pollEndpoint).toBe(FLOW.pollEndpoint);
      expect(flow.token).toBe(FLOW.token);
    });

    await it('refuses a server that is not Nextcloud', async () => {
      const notFound = fakeFetch(() => new Response('', { status: 404 }));
      const err = await rejection(startLoginFlow('cloud.example.org', { fetch: notFound.fetch }));
      expect(err.message.includes('404')).toBe(true);
      const garbage = fakeFetch(() => json({ hello: 'world' }));
      await rejection(startLoginFlow('cloud.example.org', { fetch: garbage.fetch }));
    });

    await it('refuses a poll address that downgrades another host to http', async () => {
      const { fetch } = fakeFetch(() =>
        json({ login: FLOW.loginUrl, poll: { token: 'x', endpoint: 'http://evil.example.net/poll' } }),
      );
      await rejection(startLoginFlow('cloud.example.org', { fetch }));
    });

    await it('polls with the token form-encoded: 404 is "not yet", 200 the credentials', async () => {
      let granted = false;
      const { fetch, calls } = fakeFetch(() =>
        granted
          ? json({
              server: 'https://cloud.example.org',
              loginName: 'someone@example.org',
              appPassword: 'app-pw',
            })
          : new Response('', { status: 404 }),
      );
      expect(await pollLoginFlow(FLOW, { fetch })).toBe(null);
      expect(calls[0]?.body).toBe('token=t0k%2Ben');
      granted = true;
      const credentials = await pollLoginFlow(FLOW, { fetch });
      expect(credentials?.loginName).toBe('someone@example.org');
      expect(credentials?.appPassword).toBe('app-pw');
      expect(credentials?.server).toBe('https://cloud.example.org');
    });

    await it('waits through "not yet" and dropped connections until granted', async () => {
      let round = 0;
      const fetch: typeof globalThis.fetch = (async () => {
        round++;
        if (round === 2) throw new TypeError('connection reset');
        if (round < 4) return new Response('', { status: 404 });
        return json({ server: 'https://cloud.example.org', loginName: 'u', appPassword: 'p' });
      }) as typeof globalThis.fetch;
      const credentials = await waitForLogin(FLOW, {
        fetch,
        sleep: async () => {},
        intervalMs: 1,
        timeoutMs: 100,
      });
      expect(round).toBe(4);
      expect(credentials?.appPassword).toBe('p');
    });

    await it('stops quietly when cancelled and fails when the flow expires', async () => {
      const pending = fakeFetch(() => new Response('', { status: 404 }));
      let cancel = false;
      const sleep = async (): Promise<void> => {
        cancel = true;
      };
      expect(await waitForLogin(FLOW, { fetch: pending.fetch, sleep, cancelled: () => cancel })).toBe(null);
      expect(pending.calls.length).toBe(1);
      const expired = fakeFetch(() => new Response('', { status: 404 }));
      await rejection(
        waitForLogin(FLOW, { fetch: expired.fetch, sleep: async () => {}, intervalMs: 10, timeoutMs: 30 }),
      );
      expect(expired.calls.length).toBe(3);
    });
  });
};
