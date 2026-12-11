import { api } from './api.js';
import { el, button, notice } from './dom.js';
import { date, errorMessage } from './lib.js';
import { seasonOf, seasonIcon } from './seasons.js';

const purposeLabels = { utilities: 'ЖКУ', capital_repair: 'Капитальный ремонт' };
const formatMoney = (value) => `${Number(value || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽`;

export async function renderPayments(main) {
  main.append(el('h1', {}, 'Оплаты'), el('p', { class: 'muted payment-note' }, 'Поступления по лицевым счетам ваших действующих объектов. Показаны оплаты, привязанные к счёту в ТСН.'));
  const host = el('div', { 'aria-live': 'polite' });
  main.append(host);
  await load();

  async function load() {
    host.replaceChildren(el('p', { class: 'loading', role: 'status' }, 'Загрузка оплат…'));
    try {
      const { items } = await api('/payments');
      if (!items.length) {
        host.replaceChildren(el('p', { class: 'empty-state' }, 'Лицевые счета по действующим объектам не найдены.'));
        return;
      }
      const properties = new Map();
      for (const account of items) {
        const key = account.premises_id;
        if (!properties.has(key)) properties.set(key, { ...account, accounts: [] });
        properties.get(key).accounts.push(account);
      }
      host.replaceChildren(...[...properties.values()].map(renderProperty));
    } catch (error) {
      host.replaceChildren(notice(errorMessage(error)), button('Повторить', load, 'text-button'));
    }
  }
}

function renderProperty(property) {
  const title = `${property.premises_kind} № ${property.premises_number}`;
  const purposeOrder = { utilities: 0, capital_repair: 1 };
  const accounts = [...property.accounts].sort((a, b) =>
    (purposeOrder[a.account_purpose] ?? 2) - (purposeOrder[b.account_purpose] ?? 2));
  return el('section', { class: 'payment-property' }, [
    el('h2', {}, title),
    el('p', { class: 'address-line' }, property.address),
    el('div', { class: 'payment-accounts' }, accounts.map(renderAccount)),
  ]);
}

function renderAccount(account) {
  const payments = account.payments || [];
  const total = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const label = purposeLabels[account.account_purpose] || account.account_purpose;
  const status = account.account_status === 'closed' ? ' · закрыт' : '';
  const rows = payments.map((payment) => {
    const season = seasonOf(payment.payment_date);
    return el('li', { class: `payment-row${season ? ` season-${season}` : ''}` }, [
      el('div', { class: 'payment-row-main' }, [
        el('time', { class: 'season-date', datetime: payment.payment_date }, [
          seasonIcon(season),
          `${date(payment.payment_date)}${payment.payment_time ? ` · ${String(payment.payment_time).slice(0, 5)}` : ''}`,
        ]),
        el('strong', {}, formatMoney(payment.amount)),
      ]),
      payment.payer_name ? el('div', { class: 'payment-row-detail' }, `Оплатил: ${payment.payer_name}`) : null,
      payment.purpose ? el('div', { class: 'payment-row-detail' }, payment.purpose) : null,
    ]);
  });
  const history = payments.length
    ? el('details', { class: 'payment-history' }, [
      el('summary', {}, `${account.payments_total > payments.length ? `Последние ${payments.length} из ${account.payments_total} оплат` : `Оплат: ${payments.length}`} · на сумму ${formatMoney(total)}`),
      el('ul', { class: 'payment-list' }, rows),
    ])
    : el('p', { class: 'payment-summary' }, 'Оплат по этому лицевому счёту пока нет.');
  return el('article', { class: 'payment-account' }, [
    el('h3', {}, `${label} · лицевой счёт № ${account.account_number}${status}`),
    history,
  ]);
}
