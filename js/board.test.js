import test from 'node:test';
import assert from 'node:assert/strict';
import { boardPhone, price } from './board.js';

test('Цена объявления учитывает тип и срок аренды', () => {
  assert.equal(price({kind:'give',price:1}), 'Бесплатно');
  assert.equal(price({kind:'sell'}), 'Договорная');
  assert.equal(price({kind:'rent',price:500,unit:'day'}), '500 ₽ / сутки');
});

test('Телефоны в ленте объявлений используют формат заявки на доступ', () => {
  for (const phone of ['+79001234567', '79001234567', '89001234567', '9001234567']) {
    assert.equal(boardPhone(phone), '+7 900 123 45 67');
  }
  assert.equal(boardPhone(''), '');
  assert.equal(boardPhone('+441234567890'), '+441234567890');
});
