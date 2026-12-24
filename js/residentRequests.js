import { api } from './api.js';
import { el } from './dom.js';
import { bindGatePhone, formatGatePhone } from './gateForm.js';

const statuses = { new: 'Новая', in_progress: 'В работе', done: 'Выполнена', rejected: 'Отклонена' };
const icons = { new: '●', in_progress: '◷', done: '✓', rejected: '✕' };
const channels = { phone: 'Телефон', whatsapp: 'WhatsApp', telegram: 'Telegram', max: 'MAX', any: 'Неважно' };

export async function renderResidentRequests(main, properties, person) {
  const list = el('div', {});
  const message = el('p', { role: 'status' });
  const button = el('button', { type: 'button', class: 'button', disabled: !properties.length }, 'Новая заявка');
  const propertyChecks = properties.map((p, index) => el('input', {
    type: 'checkbox', value: p.id, checked: index === 0,
  }));
  function syncProperties() {
    const selected = propertyChecks.filter((input) => input.checked);
    for (const input of propertyChecks) input.disabled = input.checked && selected.length === 1;
  }
  for (const input of propertyChecks) input.addEventListener('change', syncProperties);
  syncProperties();
  const propertyField = el('fieldset', { class: 'resident-request-properties' }, [
    el('legend', {}, 'Помещения'),
    el('p', {}, 'Выберите хотя бы одно помещение.'),
    ...properties.map((p, index) => el('label', {}, [
      propertyChecks[index], `${p.kind_name} № ${p.number} · ${p.address}`,
    ])),
  ]);
  const description = el('textarea', { required: true, maxlength: 4000, rows: 4 });
  const phone = el('input', { type: 'tel', autocomplete: 'tel', required: true, placeholder: '+7 900 000 00 00', inputmode: 'numeric', pattern: '\\+7 [0-9]{3} [0-9]{3} [0-9]{2} [0-9]{2}', value: person?.phones?.[0] || '' });
  bindGatePhone(phone);
  phone.defaultValue = phone.value;
  const handle = el('input', { maxlength: 120 });
  const handleField = el('label', { hidden: true }, ['Имя пользователя в мессенджере (необязательно)', handle]);
  const methods = el('fieldset', {}, [
    el('legend', {}, 'Предпочтительный способ связи'),
    el('div', { class: 'resident-request-methods' }, Object.entries(channels).map(([value, name]) =>
      el('label', {}, [el('input', {
        type: 'radio', name: 'channel', value, checked: value === 'phone',
        onchange: () => { handleField.hidden = value === 'phone' || value === 'any'; },
      }), name]))),
  ]);
  const from = el('input', { type: 'time' });
  const to = el('input', { type: 'time' });
  const urgent = el('input', { type: 'checkbox' });
  const submit = el('button', { type: 'submit', class: 'button' }, 'Отправить заявку');
  const cancel = el('button', { type: 'button', class: 'text-button' }, 'Отмена');
  const error = el('p', { role: 'alert' });
  const form = el('form', { class: 'resident-request-form', hidden: true }, [
    propertyField,
    el('label', {}, ['Описание', description]),
    el('label', {}, ['Телефон для связи', phone]),
    methods,
    handleField,
    el('fieldset', { class: 'resident-request-hours' }, [el('legend', {}, 'Удобное время по Москве'),
      el('label', {}, ['С', from]), el('label', {}, ['До', to])]),
    el('label', { class: 'resident-request-urgent' }, [urgent, 'Срочно']),
    error, el('div', { class: 'request-actions' }, [cancel, submit]),
  ]);
  function closeForm() {
    form.reset();
    syncProperties();
    handleField.hidden = true;
    error.textContent = '';
    form.hidden = true;
    button.hidden = false;
    button.focus();
  }
  button.addEventListener('click', () => {
    message.textContent = '';
    form.hidden = false;
    button.hidden = true;
  });
  cancel.addEventListener('click', closeForm);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const premisesIds = propertyChecks.filter((input) => input.checked).map((input) => Number(input.value));
    if (!premisesIds.length) return;
    cancel.disabled = submit.disabled = true;
    error.textContent = '';
    try {
      const { id } = await api('/requests', { method: 'POST', body: {
        premises_ids: premisesIds, description: description.value, phone: phone.value,
        channel: new FormData(form).get('channel'), handle: handle.value, available_from: from.value, available_to: to.value, urgent: urgent.checked,
      } });
      closeForm();
      message.textContent = `Заявка № ${id} отправлена.`;
      await load();
    } catch (e) {
      error.textContent = e.status === 404 ? 'Одно из выбранных помещений недоступно для подачи заявки.' : e.message;
    } finally { cancel.disabled = submit.disabled = false; }
  });
  main.append(el('div', { class: 'gate-heading' }, [el('h1', {}, 'Заявки в ТСН'), button]), message, form, list);

  async function load(offset = 0) {
    try {
      const { items, has_more: more } = await api(`/requests?offset=${offset}`);
      if (!offset) list.replaceChildren();
      for (const r of items) {
        const time = r.available_from ? ` · ${r.available_from.slice(0, 5)}–${r.available_to.slice(0, 5)} МСК` : '';
        list.append(el('article', { class: 'resident-request-card' }, [
          el('h2', {}, [
            `Заявка № ${r.id} `,
            el('span', { class: `resident-request-status is-${r.status}` }, [
              el('span', { 'aria-hidden': 'true' }, icons[r.status]), ' ', statuses[r.status],
            ]),
            r.urgent ? ' · Срочно' : '',
          ]),
          el('p', {}, `${new Date(r.created_at).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow' })}`),
          ...(r.properties ?? [r]).map((p) => el('p', {}, `${p.premises_kind} № ${p.premises_number} · ${p.address}`)),
          el('p', { class: 'resident-request-text' }, r.description),
          el('p', {}, `${/^7\d{10}$/.test(r.phone) ? formatGatePhone(r.phone) : '+' + r.phone} · ${channels[r.channel]}${r.handle ? ' · ' + r.handle : ''}${time}`),
          r.rejection_comment ? el('p', { class: 'resident-request-text' }, `Комментарий ТСН: ${r.rejection_comment}`) : null,
        ]));
      }
      if (!offset && !items.length) list.append(el('p', {}, 'У вас пока нет заявок.'));
      if (more) {
        const next = el('button', { type: 'button', class: 'btn', onclick: () => { next.remove(); load(offset + 50); } }, 'Показать ещё');
        list.append(next);
      }
    } catch (e) { list.append(el('p', { role: 'alert' }, e.message)); }
  }
  await load();
}
