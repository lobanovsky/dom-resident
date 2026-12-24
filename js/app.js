import { renderBoard } from './board.js?v=3';
import { navIcon } from './navIcons.js';
import { renderResidentRequests } from './residentRequests.js';
import { renderGateAccess } from './gate.js';
import { renderVehicles } from './vehicles.js';
import { api } from './api.js';
import { el, link, button, notice, field, definitions } from './dom.js';
import { renderReadings, clearReadingDrafts } from './readings.js';
import { number, date, propertyMeters, errorMessage } from './lib.js';
import { trackForm, markFormSaved } from './formState.js';
import { updateControl } from './updateControl.js';
import { renderDebts } from './debts.js';
import { renderPayments } from './payments.js';

const root = document.querySelector('#app');
let generation = 0;
let shellEvents = null;
let personId = null;

function localizeValidation() {
  const messageFor = (validity) => {
    if (validity.valueMissing) return 'Заполните это поле.';
    if (validity.typeMismatch) return 'Проверьте формат введённых данных.';
    if (validity.patternMismatch) return 'Проверьте формат поля.';
    if (validity.tooShort) return 'Введите больше символов.';
    if (validity.tooLong) return 'Слишком длинное значение.';
    if (validity.rangeUnderflow) return 'Значение меньше допустимого.';
    if (validity.rangeOverflow) return 'Значение больше допустимого.';
    if (validity.badInput) return 'Проверьте введённое значение.';
    return 'Проверьте правильность заполнения поля.';
  };
  document.addEventListener('invalid', (event) => {
    const control = event.target;
    if (!control.validity.customError) {
      control.setCustomValidity(messageFor(control.validity));
      control.dataset.localizedValidation = 'true';
    }
  }, true);
  const clear = (event) => {
    const control = event.target;
    if (control.dataset?.localizedValidation) {
      control.setCustomValidity('');
      delete control.dataset.localizedValidation;
    }
  };
  document.addEventListener('input', clear, true);
  document.addEventListener('change', clear, true);
}
localizeValidation();

function brand(route = 'home') {
  return link(el('span', {}, 'Личный кабинет ТСН "МР17дом1"'), route, { class: 'brand' });
}
function authHeading() { return el('div', { class: 'auth-heading' }, [brand(), updateControl(shellEvents.signal)]); }
function readNavGroupState() {
  try {
    const saved = JSON.parse(localStorage.getItem('dom-resident.nav-groups') || '{}');
    return { finance: saved.finance !== false, gate: saved.gate !== false };
  } catch { return { finance: true, gate: true }; }
}
function form(fields, label, save) {
  const status = el('div', { 'aria-live': 'polite' });
  const submit = el('button', { class: 'button', type: 'submit' }, label);
  const node = el('form', { class: 'form' }, [...fields.map((f) => f.node), status, submit]);
  let busy = false;
  trackForm(node);
  node.addEventListener('submit', async (event) => {
    event.preventDefault(); if (busy) return; busy = true;
    submit.disabled = true; status.replaceChildren();
    try { await save(Object.fromEntries(new FormData(node)), status); markFormSaved(node); }
    catch (e) { status.replaceChildren(notice(errorMessage(e))); }
    finally { busy = false; submit.disabled = false; }
  });
  return node;
}
function passwordFields() {
  return [field('Пароль', 'password', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }), field('Повторите пароль', 'confirm', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' })];
}
function checkPasswords(data) { if (data.password !== data.confirm) throw new Error('Пароли не совпадают.'); }
function authPage(route) {
  const [page, query] = route.split('?');
  const token = new URLSearchParams(query).get('token');
  if (page === 'set-password' && token) history.replaceState(null, '', '#set-password');
  const titles = { login: 'Вход в личный кабинет', register: 'Получить доступ', forgot: 'Восстановить пароль', 'set-password': 'Установить пароль' };
  const card = el('section', { class: 'auth-card' }, [authHeading(), ...(page === 'login' ? [] : [el('h1', {}, titles[page] || titles.login)])]);
  if (page === 'set-password') {
    if (!token) card.append(notice('Откройте ссылку из письма или запросите новую.'), link('Восстановить доступ', 'forgot'));
    else card.append(form(passwordFields(), 'Сохранить пароль', async (data) => {
      checkPasswords(data);
      await api('/auth/set-password', { method: 'POST', body: { token, password: data.password } });
      card.replaceChildren(authHeading(), el('h1', {}, 'Пароль установлен'), link('Перейти ко входу', 'login', { class: 'button' }));
    }));
  } else if (page === 'register' || page === 'forgot') {
    card.append(el('p', { class: 'muted' }, page === 'register' ? 'Укажите почту, подтверждённую в ТСЖ. На неё придёт ссылка для установки пароля.' : 'Укажите почту, с которой входите в кабинет.'), form([
      field('Электронная почта', 'email', { type: 'email', required: true, autocomplete: 'email', maxlength: 254 }),
    ], 'Получить письмо', async (data, status) => {
      const result = await api(`/auth/${page === 'register' ? 'register' : 'forgot-password'}`, { method: 'POST', body: data });
      status.replaceChildren(notice(result.message, true), el('p', { class: 'muted' }, 'Если письма нет, проверьте «Спам» или уточните контакты в ТСЖ.'));
    }), link('Вернуться ко входу', 'login'));
  } else {
    card.append(form([
      field('Электронная почта', 'email', { type: 'email', required: true, autocomplete: 'username' }),
      field('Пароль', 'password', { type: 'password', required: true, autocomplete: 'current-password' }),
    ], 'Войти', async (data) => { await api('/auth/login', { method: 'POST', body: data }); location.hash = 'home'; }), el('div', { class: 'auth-links' }, [link('Получить доступ', 'register'), link('Забыли пароль?', 'forgot')]), el('p', { class: 'muted support-contact' }, ['Поддержка: ', el('a', { href: 'mailto:dom@mr17dom1.ru' }, 'dom@mr17dom1.ru')]));
  }
  root.replaceChildren(el('main', { class: 'auth-layout' }, card));
}

function shell(page, data, hasMeters, defaultRoute, debtTone) {
  const main = el('main', { class: 'main', id: 'main-content', tabindex: '-1' });
  main.append(el('div', { class: 'desktop-actions' }, updateControl(shellEvents.signal)));
  const sidebar = el('aside', { class: 'sidebar', id: 'sidebar', 'aria-label': 'Основное меню' });
  const mobile = matchMedia('(max-width: 760px)');
  let open = false;
  const toggle = button('☰', () => setOpen(!open), 'menu-toggle');
  toggle.setAttribute('aria-label', 'Открыть меню'); toggle.setAttribute('aria-controls', 'sidebar'); toggle.setAttribute('aria-expanded', 'false');
  const close = button('×', () => setOpen(false), 'menu-close'); close.setAttribute('aria-label', 'Закрыть меню');
  const backdrop = button('', () => setOpen(false), 'menu-backdrop'); backdrop.setAttribute('aria-label', 'Закрыть меню');
  const navGroups = readNavGroupState();
  const navLink = ([route, title]) => link([navIcon(route), title], route, {
    class: `${route === 'debts' ? `nav-link nav-link-debt nav-link-debt--${debtTone}` : 'nav-link'}${page === route ? ' active' : ''}`, 'aria-current': page === route ? 'page' : null, onclick: () => setOpen(false, false),
  });
  function navGroup(key, title, iconName, items) {
    const id = `nav-group-${key}-links`;
    const label = el('span', {}, title);
    const chevron = el('span', { class: 'nav-group-chevron', 'aria-hidden': 'true' }, '⌄');
    const links = el('div', { class: 'nav-group-links', id, hidden: !navGroups[key] }, items.map(navLink));
    const heading = el('button', {
      type: 'button', class: 'nav-group-title', 'aria-expanded': String(navGroups[key]), 'aria-controls': id,
      onclick: () => {
        navGroups[key] = !navGroups[key];
        links.hidden = !navGroups[key];
        heading.setAttribute('aria-expanded', String(navGroups[key]));
        try { localStorage.setItem('dom-resident.nav-groups', JSON.stringify(navGroups)); } catch {}
      },
    }, [navIcon(iconName), label, chevron]);
    return [heading, links];
  }
  const boardLink = navLink(['board', 'Объявления']);
  const badge = el('span', { class: 'board-count', role: 'status' });
  boardLink.append(badge);
  const signal = shellEvents.signal;
  if (page !== 'board') {
    function showCount(count) {
      badge.textContent = count > 0 ? String(count) : '';
      if (count > 0) badge.setAttribute('aria-label', 'Новых объявлений — ' + count);
      else badge.removeAttribute('aria-label');
    }
    let loading = false;
    async function refreshCount() {
      if (loading || document.hidden || signal.aborted) return;
      loading = true;
      try {
        const { count } = await api('/announcements/unread');
        showCount(count);
      } catch {
        // Недоступность счётчика не должна мешать работе кабинета.
      } finally { loading = false; }
    }
    if (Number.isInteger(data.unread_announcements)) showCount(data.unread_announcements);
    else refreshCount();
    const timer = setInterval(refreshCount, 60000);
    signal.addEventListener('abort', () => clearInterval(timer), { once: true });
    document.addEventListener('visibilitychange', refreshCount, { signal });
  }
  sidebar.append(el('div', { class: 'sidebar-heading' }, [brand(defaultRoute), close]), el('nav', {}, [
    navLink(['properties', 'Недвижимость']),
    ...(hasMeters ? [navLink(['meters', 'Счётчики'])] : []),
    ...navGroup('finance', 'Финансы', 'finance', [
      ['debts', 'Задолженность'], ['payments', 'Оплаты'],
    ]),
    ...navGroup('gate', 'Двор и паркинг', 'gate', [['access', 'Заявки'], ['vehicles', 'Автомобили']]),
    boardLink,
    navLink(['requests', 'Сообщить о проблеме']),
    navLink(['profile', 'Профиль']),
  ]));
  const fullName = [data.person.last_name, data.person.first_name, data.person.middle_name].filter(Boolean).join(' ');
  sidebar.append(el('div', { class: 'sidebar-user' }, [el('span', { class: 'user-name', title: fullName }, [data.person.first_name, data.person.last_name].filter(Boolean).join(' ')), button('Выйти', async () => {
    try { await api('/auth/logout', { method: 'POST', body: {} }); clearReadingDrafts(); personId = null; location.hash = 'login'; }
    catch (e) { main.prepend(notice(errorMessage(e))); }
  }, 'text-button logout')]));
  const container = el('div', { class: 'shell' }, [sidebar, backdrop, el('header', { class: 'mobile-header' }, [toggle, el('span', { class: 'mobile-brand' }, 'Личный кабинет ТСН "МР17дом1"'), updateControl(shellEvents.signal)]), main]);
  function setOpen(value, restore = true) {
    open = value && mobile.matches;
    container.classList.toggle('menu-open', open); document.body.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    sidebar.inert = mobile.matches && !open;
    if (mobile.matches) sidebar.setAttribute('aria-hidden', String(!open)); else sidebar.removeAttribute('aria-hidden');
    if (open) { sidebar.setAttribute('role', 'dialog'); sidebar.setAttribute('aria-modal', 'true'); close.focus(); }
    else { sidebar.removeAttribute('role'); sidebar.removeAttribute('aria-modal'); if (restore && mobile.matches) toggle.focus(); }
  }
  document.addEventListener('keydown', (event) => {
    if (!open) return;
    if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
    if (event.key === 'Tab') {
      const nodes = [...sidebar.querySelectorAll('a[href], button:not([disabled])')].filter((n) => n.getClientRects().length);
      const first = nodes[0], last = nodes.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }, { signal: shellEvents.signal });
  mobile.addEventListener('change', () => setOpen(false, false), { signal: shellEvents.signal });
  root.replaceChildren(el('a', { href: '#main-content', class: 'skip', onclick: (e) => { e.preventDefault(); main.focus(); } }, 'К содержимому'), container);
  setOpen(false, false);
  return main;
}

function paperReceipt(p) {
  const status = el('small', { role: 'status' });
  const input = el('input', { type: 'checkbox', checked: p.paper_receipt, disabled: p.paper_receipt == null });
  input.addEventListener('change', async () => {
    input.disabled = true;
    status.textContent = 'Сохраняем…';
    try {
      const result = await api(`/properties/${p.id}/paper-receipt`, { method: 'PUT', body: { enabled: input.checked } });
      p.paper_receipt = result.enabled;
      status.textContent = 'Сохранено';
    } catch (error) {
      status.textContent = errorMessage(error);
    } finally {
      input.checked = p.paper_receipt;
      input.disabled = false;
    }
  });
  return el('div', { class: 'paper-choice' }, [
    el('label', {}, [input, 'Необходима бумажная квитанция']),
    el('small', {}, 'Один комплект ЖКУ и капремонта на объект для всех собственников.'), status,
  ]);
}

function propertyReceipt(p) {
  if (!['apartment', 'commercial', 'parking_space'].includes(p.kind)) return null;
  const url = `/api/v1/resident/properties/${p.id}/receipt`;
  return el('div', { class: 'property-receipt' }, [
    el('p', {}, 'Последняя квитанция'),
    el('div', { class: 'property-receipt-actions' }, [
      el('a', { href: url, target: '_blank', rel: 'noopener', 'aria-label': 'Открыть квитанцию PDF в новой вкладке' }, 'Открыть PDF'),
      el('a', { href: `${url}?download=1`, download: '' }, 'Скачать PDF'),
    ]),
    paperReceipt(p),
  ]);
}

function propertyCard(p, meters) {
  const own = propertyMeters(p, meters);
  const active = own.some((m) => m.active);
  const extra = [['Этаж', p.floor], ['Подъезд', p.entrance], ['Жилая площадь', p.living_area == null ? null : `${number(p.living_area)} м²`], ['Комнат', p.rooms], ['Кадастровый номер', p.cadastral_number]];
  return el('article', { class: 'property-card' }, [el('h2', {}, `${p.kind_name} № ${p.number}`), definitions([
    ['Площадь', p.total_area == null ? null : `${number(p.total_area)} м²`], ['Доля собственности', `${p.share_num}/${p.share_den} (${number(p.share_num / p.share_den * 100)}%)`],
  ]), extra.some(([, value]) => value != null && value !== '') ? el('details', { class: 'property-details' }, [el('summary', {}, 'Подробнее'), definitions(extra)]) : null, own.length ? link(active ? 'Счётчики и показания' : 'История счётчиков', `meters?premises=${p.id}`, { class: 'property-meters-link' }) : null, propertyReceipt(p)]);
}
function renderProperties(main, properties, meters) {
  main.append(el('h1', {}, 'Недвижимость'));
  const buildings = [...new Set(properties.map((p) => p.building_id))];
  for (const id of buildings) {
    const items = properties.filter((p) => p.building_id === id);
    main.append(el('section', { class: 'property-building' }, [el('p', { class: 'address-line' }, items[0].address), el('div', { class: 'property-grid' }, items.map((p) => propertyCard(p, meters)))]));
  }
  if (!properties.length) main.append(el('p', { class: 'empty-state' }, 'Действующие объекты не найдены. Обратитесь в ТСЖ для проверки данных.'));
}
function renderProfile(main, data) {
  const p = data.person;
  main.append(el('h1', {}, 'Профиль'), el('section', { class: 'profile-card' }, [definitions([
    ['ФИО', [p.last_name, p.first_name, p.middle_name].filter(Boolean).join(' ')], ['Дата рождения', p.birth_date ? date(p.birth_date) : null], ['Телефоны', (p.phones || []).join(', ')], ['Почта для входа', data.account.email], ['Другие адреса почты', (p.emails || []).filter((email) => email.toLowerCase() !== data.account.email.toLowerCase()).join(', ')],
  ]), el('p', { class: 'muted' }, ['Для исправления персональных данных обратитесь в ТСЖ. Поддержка: ', el('a', { href: 'mailto:dom@mr17dom1.ru' }, 'dom@mr17dom1.ru')])]), el('details', { class: 'password-details' }, [el('summary', {}, 'Изменить пароль'), form([
    field('Текущий пароль', 'current_password', { type: 'password', autocomplete: 'current-password', required: true }), ...passwordFields(),
  ], 'Изменить пароль', async (values) => {
    checkPasswords(values); await api('/auth/password', { method: 'PUT', body: { current_password: values.current_password, new_password: values.password } }); clearReadingDrafts(); location.hash = 'login';
  })]));
}
async function render() {
  const id = ++generation;
  shellEvents?.abort(); shellEvents = new AbortController(); document.body.classList.remove('menu-open');
  const route = location.hash.slice(1) || 'home'; const requested = route.split('?')[0];
  if (['login', 'register', 'forgot', 'set-password'].includes(requested)) { clearReadingDrafts(); authPage(route); return; }
  root.replaceChildren(el('p', { class: 'loading', role: 'status' }, 'Загрузка…'));
  try {
    const me = await api('/me'); if (id !== generation) return;
    if (personId !== me.person.id) { clearReadingDrafts(); personId = me.person.id; }
    const [properties, meters, windows, debts] = await Promise.all([api('/properties'), api('/meters'), api('/windows'), api('/debts')]);
    if (id !== generation) return;
    const defaultPage = 'debts';
    const page = ['debts', 'payments', 'meters', 'properties', 'profile', 'access', 'vehicles', 'board', 'requests'].includes(requested) ? requested : defaultPage;
    if (requested === 'home') history.replaceState(null, '', `#${page}`);
    const debtTone = !debts.period ? 'unknown' : Number(debts.total || 0) > 0 ? 'has-debt' : 'clear';
    const main = shell(page, me, meters.length > 0, defaultPage, debtTone);
    if (page === 'debts') renderDebts(main, debts);
    else if (page === 'payments') await renderPayments(main);
    else if (page === 'access') await renderGateAccess(main, me, shellEvents.signal);
    else if (page === 'board') await renderBoard(main, properties, me.person, shellEvents.signal);
    else if (page === 'requests') await renderResidentRequests(main, properties, me.person);
    else if (page === 'vehicles') await renderVehicles(main);
    else if (page === 'profile') renderProfile(main, me);
    else if (page === 'properties') renderProperties(main, properties, meters);
    else await renderReadings(main, properties, meters, windows, new URLSearchParams(route.split('?')[1]).get('premises'));
  } catch (e) {
    if (id !== generation) return;
    if (e.status === 401) { clearReadingDrafts(); personId = null; location.hash = 'login'; return; }
    root.replaceChildren(el('main', { class: 'auth-card' }, [authHeading(), notice(errorMessage(e)), button('Повторить', render)]));
  }
}
window.addEventListener('hashchange', render);
render();
