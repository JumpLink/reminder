import { describe, expect, it } from '@gjsify/unit';

import { kitOf, loadPriel, type PrielNamespace } from '../../../src/frontends/gui/priel.ts';

export default async () => {
  await describe('Priel seam', async () => {
    await it('is absent, not an error, when the namespace does not import', async () => {
      const result = await loadPriel({
        env: {},
        importNamespace: async () => {
          throw new Error('Typelib file for namespace Priel not found\n  at x');
        },
      });
      expect(result.kit).toBe(null);
      expect(result.note).toBe('priel: absent (Typelib file for namespace Priel not found)');
    });

    await it('stays off under REMINDER_PRIEL=0 without importing', async () => {
      let imported = false;
      const result = await loadPriel({
        env: { REMINDER_PRIEL: '0' },
        importNamespace: async () => {
          imported = true;
          return {};
        },
      });
      expect(result.kit).toBe(null);
      expect(imported).toBe(false);
    });

    await it('loads a kit when the namespace imports', async () => {
      const result = await loadPriel({ env: {}, importNamespace: async () => ({}) });
      expect(result.kit === null).toBe(false);
    });

    await it('leaves out what an older Priel lacks', async () => {
      const kit = kitOf({} as PrielNamespace);
      expect(kit.newSwipeBin).toBe(null);
      expect(kit.newRefreshView).toBe(null);
    });
  });
};
