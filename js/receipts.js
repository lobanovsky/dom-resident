import { api } from './api.js';
import { el, button } from './dom.js';

const formatter = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export function periodLabel(period) {
  const text = formatter.format(new Date(period + '-01T00:00:00Z')).replace(/\s*г\.$/, '');
  return text[0].toUpperCase() + text.slice(1);
}

export function receiptCounter(items) {
  return new Set(items.filter(item => item.unread).map(item => item.premises_id)).size;
}

export function receiptArchive(signal) {
  const badge = el('span', { class: 'board-count', role: 'status' });
  const panels = [];
  const onlyNew = el('input', { type: 'checkbox', onchange: applyFilter });
  const filter = el('label', { class: 'receipt-filter', hidden: true }, [onlyNew, 'Только с новыми квитанциями']);

  function applyFilter() {
    const root = filter.closest('main');
    if (!root) return;
    const cards = root.querySelectorAll('.property-card');
    const count = receiptCounter(items);
    filter.hidden = cards.length < 2 || !count;
    if (filter.hidden) onlyNew.checked = false;
    for (const card of cards) {
      card.hidden = onlyNew.checked && !card.querySelector('.receipt-new:not([hidden])');
    }
    for (const group of root.querySelectorAll('.property-building')) {
      group.hidden = !group.querySelector('.property-card:not([hidden])');
    }
  }

  let items = [], loading = false, revision = 0;

  function render() {
    const count = receiptCounter(items);
    badge.textContent = count ? String(count) : '';
    if (count) badge.setAttribute('aria-label', 'Объектов с новой квитанцией — ' + count);
    else badge.removeAttribute('aria-label');
    for (const panel of panels) panel.update(items.find(item => item.premises_id === panel.id));
    applyFilter();
  }

  async function refresh() {
    if (signal.aborted || loading || document.hidden) return;
    loading = true;
    const version = revision;
    try {
      const result = await api('/receipts');
      if (signal.aborted || version !== revision) return;
      items = result.items;
      render();
    } catch {
      for (const panel of panels) panel.error();
    } finally { loading = false; }
  }

  function panel(p) {
    const tag = el('span', { class: 'receipt-new', hidden: true }, 'Новая');
    const select = el('select', { 'aria-label': 'Месяц квитанции · ' + p.kind_name + ' № ' + p.number });
    const status = el('div', { role: 'status' }, 'Загрузка квитанций…');
    const open = button('Открыть PDF', () => getPDF(false), 'text-button');
    const save = button('Скачать PDF', () => getPDF(true), 'text-button');
    const controls = el('div', { hidden: true }, [select, el('div', { class: 'property-receipt-actions' }, [open, save])]);
    let key, busy = false;

    async function getPDF(download) {
      if (busy) return;
      const period = select.value;
      const tab = download ? null : window.open('about:blank', '_blank');
      if (!download && !tab) {
        status.textContent = 'Разрешите открытие новой вкладки или скачайте PDF.';
        return;
      }
      if (tab) {
        tab.opener = null;
        tab.document.body.textContent = 'Подготовка квитанции…';
      }
      busy = open.disabled = save.disabled = select.disabled = true;
      status.textContent = 'Подготовка квитанции…';
      try {
        const file = await api('/properties/' + p.id + '/receipt?period=' + period, { method: 'POST', pdf: true });
        const url = URL.createObjectURL(file);
        setTimeout(() => URL.revokeObjectURL(url), 120000);
        if (tab) tab.location.replace(url);
        else el('a', { href: url, download: 'Квитанция-' + period + '-' + p.kind_name + '-' + p.number + '.pdf' }).click();
        status.textContent = '';
        revision++;
        for (const item of items) {
          if (item.premises_id === p.id && item.periods[0] === period) item.unread = false;
        }
        render();
      } catch (e) {
        tab?.close();
        status.textContent = e.message;
      } finally { busy = open.disabled = save.disabled = select.disabled = false; }
    }

    panels.push({
      id: p.id,
      error() {
        if (key === undefined) status.replaceChildren('Архив недоступен. ', button('Повторить', refresh, 'text-button'));
      },
      update(item) {
        const periods = item?.periods || [];
        tag.hidden = !item?.unread;
        const next = periods.join() + ':' + Boolean(item?.unread);
        if (key === next) return;
        key = next;
        const selected = select.value;
        const latest = select.options[0]?.value;
        select.replaceChildren(...periods.map((value, i) => el('option', { value },
          periodLabel(value) + (i === 0 && item.unread ? ' · новая' : ''))));
        if (latest === periods[0] && periods.includes(selected)) select.value = selected;
        controls.hidden = !periods.length;
        if (!busy) status.textContent = periods.length ? '' : 'За последние 12 месяцев квитанций нет.';
      },
    });
    return el('div', {}, [el('p', { class: 'receipt-title' }, ['Квитанции', tag]), controls, status]);
  }

  const timer = setInterval(refresh, 300000);
  signal.addEventListener('abort', () => clearInterval(timer), { once: true });
  document.addEventListener('visibilitychange', refresh, { signal });
  return { badge, filter, panel, refresh };
}
