import { describe, expect, it } from '@gjsify/unit';

import { rowActionsOf, swipeSidesOf } from '../../../src/frontends/gui/row-actions.ts';

export default async () => {
  await describe('task row actions', async () => {
    await it('offers nothing on a list the app may not write', async () => {
      expect(rowActionsOf({ status: 'needs-action' }, false).length).toBe(0);
      expect(rowActionsOf({ status: 'completed' }, false).length).toBe(0);
    });

    await it('offers complete and postpone on an open reminder', async () => {
      expect(rowActionsOf({ status: 'needs-action' }, true).join()).toBe('complete,postpone');
      expect(rowActionsOf({ status: 'in-process' }, true).join()).toBe('complete,postpone');
    });

    await it('offers only reopen on a finished one', async () => {
      expect(rowActionsOf({ status: 'completed' }, true).join()).toBe('reopen');
      expect(rowActionsOf({ status: 'cancelled' }, true).join()).toBe('reopen');
    });

    await it('puts the action every row has at the end and postpone at the start', async () => {
      const open = swipeSidesOf(['complete', 'postpone']);
      expect(open.end).toBe('complete');
      expect(open.start).toBe('postpone');
      const done = swipeSidesOf(['reopen']);
      expect(done.end).toBe('reopen');
      expect(done.start).toBe(null);
      const none = swipeSidesOf([]);
      expect(none.end).toBe(null);
      expect(none.start).toBe(null);
    });
  });
};
