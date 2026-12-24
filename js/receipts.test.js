import test from 'node:test';
import assert from 'node:assert/strict';
import { periodLabel, receiptCounter } from './receipts.js';

test('Месяц квитанции содержит год', () => {
  assert.equal(periodLabel('2026-12'), 'Декабрь 2026');
  assert.equal(periodLabel('2027-01'), 'Январь 2027');
});

test('Счётчик учитывает каждый объект с новой квитанцией один раз', () => {
  const home = { premises_id: 1, unread: true };
  const parking = { premises_id: 2, unread: true };
  assert.equal(receiptCounter([home, home, parking]), 2);
  home.unread = false;
  assert.equal(receiptCounter([home, parking]), 1);
  assert.equal(receiptCounter([]), 0);
});
