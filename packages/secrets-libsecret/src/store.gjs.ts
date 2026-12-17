/**
 * The SecretStore driver over the Secret Service (libsecret), with a fixed schema: attributes
 * `account` and `purpose`. Every failure to reach the service — no typelib, no session bus, a
 * locked or absent keyring — is an `unavailable` outcome with a reason; nothing throws, and a
 * secret value never reaches a message.
 */

import type Gio from 'gi://Gio?version=2.0';
import type Secret from 'gi://Secret?version=1';

import { _, errorMessage, fmt, formatSecretRef, type SecretLookup, type SecretRef, type SecretStore, type SecretWrite } from '@reminder/core';

import { secret } from './libs.gjs.ts';
import type { OptionalNamespace } from './optional.ts';

export interface LibsecretOptions {
  /** The schema name, `IDENTITY.secretSchemaName`. */
  schemaName: string;
  /** Shown to the person next to the stored secret in their keyring UI. */
  label?: string;
  /** Override the namespace loader; tests pass one that always fails. */
  namespace?: OptionalNamespace<typeof Secret>;
}

export function createLibsecretStore(options: LibsecretOptions): SecretStore {
  const namespace = options.namespace ?? secret;

  const unavailable = (err: unknown) => ({
    status: 'unavailable' as const,
    reason: fmt(_('secret service not available: {message}'), { message: errorMessage(err) }),
  });

  const schemaOf = (S: typeof Secret) =>
    S.Schema.new(options.schemaName, S.SchemaFlags.NONE, {
      account: S.SchemaAttributeType.STRING,
      purpose: S.SchemaAttributeType.STRING,
    });
  const attributes = (ref: SecretRef) => ({ account: ref.account, purpose: ref.purpose });

  // The async calls with an explicit callback: the `_sync` ones held the main loop for up to
  // 300 ms per secret while the keyring answered, and the window froze at every start.
  const call = <T>(start: (done: (_src: unknown, res: Gio.AsyncResult) => void) => void, finish: (res: Gio.AsyncResult) => T) =>
    new Promise<T>((resolve, reject) => {
      start((_src, res) => {
        try {
          resolve(finish(res));
        } catch (err) {
          reject(err);
        }
      });
    });

  return {
    id: 'libsecret',
    async lookup(ref): Promise<SecretLookup> {
      try {
        const S = await namespace.get();
        const value = await call(
          (done) => S.password_lookup(schemaOf(S), attributes(ref), null, done),
          (res) => S.password_lookup_finish(res),
        );
        return value ? { status: 'found', value } : { status: 'missing' };
      } catch (err) {
        return unavailable(err);
      }
    },
    async store(ref, value): Promise<SecretWrite> {
      try {
        const S = await namespace.get();
        const label = options.label ?? formatSecretRef(ref);
        await call(
          (done) => S.password_store(schemaOf(S), attributes(ref), S.COLLECTION_DEFAULT, label, value, null, done),
          (res) => S.password_store_finish(res),
        );
        return { status: 'ok' };
      } catch (err) {
        return unavailable(err);
      }
    },
    async clear(ref): Promise<SecretWrite> {
      try {
        const S = await namespace.get();
        await call(
          (done) => S.password_clear(schemaOf(S), attributes(ref), null, done),
          (res) => S.password_clear_finish(res),
        );
        return { status: 'ok' };
      } catch (err) {
        return unavailable(err);
      }
    },
  };
}
