import { describe, expect, it } from '@gjsify/unit';

import { identityFor } from '../../../src/core/identity.ts';

export default async () => {
  await describe('identity per build profile', async () => {
    await it('the default profile keeps the id and the reminder directories', async () => {
      const id = identityFor('default');
      expect(id.appId).toBe('eu.jumplink.Reminder');
      expect(id.displayName).toBe('Reminder');
      expect(id.configDirName).toBe('reminder');
      expect(id.dataDirName).toBe('reminder');
      expect(id.cacheDirName).toBe('reminder');
      expect(id.secretSchemaName).toBe('eu.jumplink.Reminder.Secret');
    });

    await it('the development profile is a second app: .Devel id, reminder-devel dirs, own secret schema', async () => {
      const id = identityFor('development');
      expect(id.appId).toBe('eu.jumplink.Reminder.Devel');
      expect(id.displayName).toBe('Reminder (Dev)');
      expect(id.configDirName).toBe('reminder-devel');
      expect(id.dataDirName).toBe('reminder-devel');
      expect(id.cacheDirName).toBe('reminder-devel');
      expect(id.secretSchemaName).toBe('eu.jumplink.Reminder.Devel.Secret');
      expect(id.gettextDomain).toBe('reminder');
    });
  });
};
