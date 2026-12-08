import { describe, expect, it } from '@gjsify/unit';

import { marksOf, refreshSettled, type SourceLike } from '../../../src/frontends/gui/pull-refresh.ts';

const source = (kind: string, lastSuccessAt: string | null, name = 'Work'): SourceLike => ({
  name,
  status: { state: { kind }, lastSuccessAt },
});

export default async () => {
  await describe('pull to refresh settling', async () => {
    await it('waits while a source has no newer success', async () => {
      const before = marksOf([source('current', 'a')]);
      expect(refreshSettled(before, [source('current', 'a')])).toBe(false);
    });

    await it('settles once the success moved', async () => {
      const before = marksOf([source('current', 'a')]);
      expect(refreshSettled(before, [source('current', 'b')])).toBe(true);
    });

    await it('settles on a failure', async () => {
      const before = marksOf([source('current', 'a')]);
      expect(refreshSettled(before, [source('offline', 'a')])).toBe(true);
    });

    await it('settles for a source that is not synced', async () => {
      const before = marksOf([{ name: 'Local', status: null }]);
      expect(refreshSettled(before, [{ name: 'Local', status: null }])).toBe(true);
    });

    await it('waits for every source', async () => {
      const before = marksOf([source('current', 'a', 'A'), source('current', 'a', 'B')]);
      expect(refreshSettled(before, [source('current', 'b', 'A'), source('current', 'a', 'B')])).toBe(false);
    });
  });
};
