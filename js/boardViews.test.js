import test from 'node:test';
import assert from 'node:assert/strict';
import { trackBoardViews } from './boardViews.js';

test('Просмотр требует непрерывной видимости и не дублируется при открытии', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const doc = new EventTarget();
  let active;
  globalThis.document = doc;
  globalThis.IntersectionObserver = class {
    constructor(callback) { active = ratio => callback([{ target: card, intersectionRatio: ratio }], this); }
    observe() {}
    disconnect() {}
  };
  t.after(() => { delete globalThis.document; delete globalThis.IntersectionObserver; });
  const card = { isConnected: true, dataset: { viewId: '4' } };
  const controller = new AbortController();
  const ids = [];
  const views = trackBoardViews({ isConnected: true, querySelectorAll: () => [card] }, controller.signal, id => ids.push(id));
  views.refresh();
  active(1);
  t.mock.timers.tick(1500);
  active(0.4);
  t.mock.timers.tick(2000);
  active(1);
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  t.mock.timers.tick(3000);
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  active(0.5);
  t.mock.timers.tick(1999);
  assert.deepEqual(ids, []);
  t.mock.timers.tick(1);
  await views.record(4);
  assert.deepEqual(ids, [4]);
  card.dataset.viewId = '5';
  active(1);
  controller.abort();
  t.mock.timers.tick(2000);
  assert.deepEqual(ids, [4]);
});
