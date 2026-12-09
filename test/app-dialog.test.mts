import test from 'node:test';
import assert from 'node:assert/strict';
import {
  showVyomaAlert,
  showVyomaConfirm,
  subscribeVyomaDialog,
  type InternalDialogEvent,
} from '../src/lib/app-dialog.ts';

test('showVyomaAlert dispatches dark modal event with inferred variant and resolves on close', async (t) => {
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = {};
  const captured: InternalDialogEvent[] = [];
  const unsubscribe = subscribeVyomaDialog((ev) => {
    captured.push(ev);
    ev.resolve?.(true);
  });

  t.after(() => {
    unsubscribe();
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
  });

  await showVyomaAlert('🚨 Deletion Refused: Cannot remove admin');
  assert.equal(captured.length, 1);
  assert.equal(captured[0].mode, 'alert');
  assert.equal(captured[0].variant, 'error');
  assert.equal(captured[0].title, 'Action Needed');
  assert.equal(captured[0].message, 'Deletion Refused: Cannot remove admin');
  assert.equal(captured[0].confirmLabel, 'OK');
});

test('showVyomaConfirm dispatches confirm modal and resolves true/false cleanly', async (t) => {
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = {};
  const captured: InternalDialogEvent[] = [];
  let nextResult = true;
  const unsubscribe = subscribeVyomaDialog((ev) => {
    captured.push(ev);
    ev.resolve?.(nextResult);
  });

  t.after(() => {
    unsubscribe();
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
  });

  nextResult = true;
  const deleted = await showVyomaConfirm('Are you sure you want to delete this Shloka permanently?');
  assert.equal(deleted, true);
  assert.equal(captured[0].mode, 'confirm');
  assert.equal(captured[0].variant, 'error');
  assert.equal(captured[0].title, 'Confirm Deletion');
  assert.equal(captured[0].confirmLabel, 'Delete');
  assert.equal(captured[0].cancelLabel, 'Cancel');

  nextResult = false;
  const sent = await showVyomaConfirm({
    title: 'Send Email Campaign',
    message: 'Send newsletter to 100 users now?',
    variant: 'warning',
    confirmLabel: 'Send Now',
  });
  assert.equal(sent, false);
  assert.equal(captured[1].mode, 'confirm');
  assert.equal(captured[1].variant, 'warning');
  assert.equal(captured[1].title, 'Send Email Campaign');
  assert.equal(captured[1].confirmLabel, 'Send Now');
});
