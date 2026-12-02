import { api } from './api.js';
import { el } from './dom.js';

const statuses = { new: 'Новая', in_progress: 'В работе', done: 'Выполнена', rejected: 'Отклонена' };
const channels = { phone: 'Телефон', whatsapp: 'WhatsApp', telegram: 'Telegram', max: 'MAX' };

export async function renderResidentRequests(main, properties, person) {
  const list = el('div', {});
  const message = el('p', { role: 'status' });
  const button = el('button', { type: 'button', class: 'btn', disabled: !properties.length }, 'Новая заявка');
  const property = el('select', { required: true }, [
    ...(properties.length === 1 ? [] : [el('option', { value: '' }, 'Выберите помещение')]),
    ...properties.map((p) => el('option', { value: p.id }, `${p.kind_name} № ${p.number} · ${p.address}`)),
  ]);
  const description = el('textarea', { required: true, maxlength: 4000, rows: 4 });
  const phone = el('input', { type: 'tel', autocomplete: 'tel', required: true, value: person?.phones?.[0] || '' });
  const channel = el('select', {}, Object.entries(channels).map(([value, name]) => el('option', { value }, name)));
  const handle = el('input', { maxlength: 120 });
  const handleField = el('label', { hidden: true }, ['Имя пользователя в мессенджере (необязательно)', handle]);
  channel.addEventListener('change', () => { handleField.hidden = channel.value === 'phone'; });
  const from = el('input', { type: 'time' });
  const to = el('input', { type: 'time' });
  const urgent = el('input', { type: 'checkbox' });
  const submit = el('button', { type: 'submit', class: 'btn' }, 'Отправить заявку');
  const error = el('p', { role: 'alert' });
  const form = el('form', { class: 'resident-request-form', hidden: true }, [
    el('label', {}, ['Помещение', property]),
    el('label', {}, ['Описание', description]),
    el('label', {}, ['Телефон для связи', phone]),
    el('label', {}, ['Предпочтительный способ связи', channel]),
    handleField,
    el('fieldset', {}, [el('legend', {}, 'Удобное время по Москве (необязательно)'),
      el('label', {}, ['С', from]), el('label', {}, ['До', to])]),
    el('label', { class: 'resident-request-urgent' }, [urgent, 'Срочно']),
    el('p', {}, 'При протечке или другой аварии сразу звоните в аварийную службу.'),
    error, submit,
  ]);
  button.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) description.focus(); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    error.textContent = '';
    try {
      const { id } = await api('/requests', { method: 'POST', body: {
        premises_id: Number(property.value), description: description.value, phone: phone.value,
        channel: channel.value, handle: handle.value, available_from: from.value, available_to: to.value, urgent: urgent.checked,
      } });
      form.reset();
      handleField.hidden = true;
      form.hidden = true;
      message.textContent = `Заявка № ${id} отправлена.`;
      await load();
    } catch (e) {
      error.textContent = e.status === 404 ? 'Помещение недоступно для подачи заявки.' : e.message;
    } finally { submit.disabled = false; }
  });
  main.append(el('h1', {}, 'Заявки в ТСН'), button, message, form, list);

  async function load(offset = 0) {
    try {
      const { items, has_more: more } = await api(`/requests?offset=${offset}`);
      if (!offset) list.replaceChildren();
      for (const r of items) {
        const time = r.available_from ? ` · ${r.available_from.slice(0, 5)}–${r.available_to.slice(0, 5)} МСК` : '';
        list.append(el('article', { class: 'resident-request-card' }, [
          el('h2', {}, `Заявка № ${r.id} · ${statuses[r.status]}${r.urgent ? ' · Срочно' : ''}`),
          el('p', {}, `${new Date(r.created_at).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow' })} · ${r.premises_kind} № ${r.premises_number} · ${r.address}`),
          el('p', { class: 'resident-request-text' }, r.description),
          el('p', {}, `+${r.phone} · ${channels[r.channel]}${r.handle ? ' · ' + r.handle : ''}${time}`),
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
