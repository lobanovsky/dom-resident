import test from 'node:test';
import assert from 'node:assert/strict';
import { price } from './board.js';

test('Цена объявления учитывает тип и срок аренды', () => {
  assert.equal(price({kind:'give',price:1}), 'Бесплатно');
  assert.equal(price({kind:'sell'}), 'Договорная');
  assert.equal(price({kind:'rent',price:500,unit:'day'}), '500 ₽ / сутки');
});
