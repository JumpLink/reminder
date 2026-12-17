/**
 * Nextcloud Login Flow v2: the person logs in in their browser, Nextcloud mints an app password,
 * and the app collects it by polling. No password is typed into the app.
 * https://docs.nextcloud.com/server/latest/developer_manual/client_apis/LoginFlow/index.html#login-flow-v2
 */

import { _, fmt } from '@reminder/core';

export interface LoginFlow {
  /** Open this in the browser. */
  loginUrl: string;
  pollEndpoint: string;
  token: string;
}

export interface LoginCredentials {
  /** The server root as Nextcloud reports it. */
  server: string;
  loginName: string;
  appPassword: string;
}

export interface LoginFlowOptions {
  /** Nextcloud names the app password after it ("Reminder (…)" in the security settings). */
  userAgent?: string;
  /** Injected for tests; defaults to global fetch. */
  fetch?: typeof fetch;
}

/** Nextcloud drops an unclaimed flow after 20 minutes. */
export const LOGIN_FLOW_TIMEOUT_MS = 20 * 60 * 1000;
export const LOGIN_FLOW_POLL_MS = 2000;

/** The server root from what the person typed: scheme added, path and trailing slash kept as given. */
export function nextcloudRoot(address: string): URL {
  const trimmed = address.trim();
  const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new Error(_('The address must start with https://'));
  url.search = '';
  url.hash = '';
  // A pasted link into the web UI ("…/index.php/apps/deck/") still names the same server.
  url.pathname = url.pathname.replace(/\/index\.php(\/.*)?$/, '').replace(/\/+$/, '') + '/';
  return url;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** The server may answer with its own canonical host, but never downgrade to plain http. */
function trusted(root: URL, candidate: unknown): string {
  if (typeof candidate !== 'string') throw new Error(_('The server did not answer like Nextcloud.'));
  const url = new URL(candidate);
  if (url.origin !== root.origin && url.protocol !== 'https:')
    throw new Error(fmt(_('The server sent an unsafe address: {address}'), { address: url.origin }));
  return url.href;
}

export async function startLoginFlow(address: string, options: LoginFlowOptions = {}): Promise<LoginFlow> {
  const root = nextcloudRoot(address);
  const doFetch = options.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(new URL('index.php/login/v2', root).href, {
      method: 'POST',
      headers: options.userAgent ? { 'User-Agent': options.userAgent } : {},
    });
  } catch {
    throw new Error(fmt(_('Could not reach {host}.'), { host: root.host }));
  }
  if (!response.ok)
    throw new Error(
      fmt(_('{host} does not offer a browser login (HTTP {status}). Is it a Nextcloud server?'), {
        host: root.host,
        status: response.status,
      }),
    );
  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body) || !isRecord(body.poll) || typeof body.poll.token !== 'string')
    throw new Error(_('The server did not answer like Nextcloud.'));
  return {
    loginUrl: trusted(root, body.login),
    pollEndpoint: trusted(root, body.poll.endpoint),
    token: body.poll.token,
  };
}

/** One poll: the credentials once the person granted access, null while they have not yet. */
export async function pollLoginFlow(
  flow: LoginFlow,
  options: LoginFlowOptions = {},
): Promise<LoginCredentials | null> {
  const doFetch = options.fetch ?? fetch;
  const response = await doFetch(flow.pollEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `token=${encodeURIComponent(flow.token)}`,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(fmt(_('The login failed (HTTP {status}).'), { status: response.status }));
  const body: unknown = await response.json().catch(() => null);
  if (
    !isRecord(body) ||
    typeof body.server !== 'string' ||
    typeof body.loginName !== 'string' ||
    typeof body.appPassword !== 'string'
  )
    throw new Error(_('The server did not answer like Nextcloud.'));
  return { server: body.server, loginName: body.loginName, appPassword: body.appPassword };
}

export interface WaitOptions extends LoginFlowOptions {
  intervalMs?: number;
  timeoutMs?: number;
  /** Polling stops quietly (resolves null) once this returns true. */
  cancelled?: () => boolean;
  /** Injected for tests; defaults to setTimeout. */
  sleep?: (ms: number) => Promise<void>;
}

/** Polls until granted (credentials), cancelled (null), or the flow expired (error). */
export async function waitForLogin(
  flow: LoginFlow,
  options: WaitOptions = {},
): Promise<LoginCredentials | null> {
  const interval = options.intervalMs ?? LOGIN_FLOW_POLL_MS;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const rounds = Math.ceil((options.timeoutMs ?? LOGIN_FLOW_TIMEOUT_MS) / interval);
  for (let i = 0; i < rounds; i++) {
    if (options.cancelled?.()) return null;
    let result: LoginCredentials | null = null;
    try {
      result = await pollLoginFlow(flow, options);
    } catch (err) {
      // A dropped connection while the person is still in the browser is no reason to give up.
      if (err instanceof TypeError) result = null;
      else throw err;
    }
    if (result) return result;
    await sleep(interval);
  }
  throw new Error(_('The browser login timed out. Start it again.'));
}
