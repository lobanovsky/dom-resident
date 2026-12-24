import { trackBoardViews } from './boardViews.js';
import { bindGatePhone, formatGatePhone } from './gateForm.js';
import { api } from './api.js';
import { el, button, field, notice } from './dom.js';

const categories = { flat:'Квартиры', parking:'Машиноместа', storage:'Кладовые', things:'Вещи', other:'Прочее' };
const kinds = { sell:'Продам', let:'Сдам в аренду', give:'Отдам бесплатно', buy:'Куплю', rent:'Сниму', seek:'Ищу' };
const states = { active:'Опубликовано', withdrawn:'Снято', expired:'Истёк срок', hidden:'Скрыто администратором' };
const units = { month:'месяц', day:'сутки' };
const path = '/announcements';
const actions = (...items) => el('div', { class:'board-actions' }, items);
const date = value => new Date(value).toLocaleDateString('ru-RU', { timeZone:'Europe/Moscow' });
function select(name, options, value) {
  return el('select', { name }, Object.entries(options).map(([v,label]) =>
    el('option', { value:v, selected:String(value) === v }, label)));
}
const label = (name, control) => el('label', { class:'field' }, [name, control]);
export function boardPhone(value) {
  if (!value) return '';
  return /^(?:[78]|[+]7)?[0-9]{10}$/.test(value) ? formatGatePhone(value) : value;
}

export function price(a) {
  if (a.kind === 'give') return 'Бесплатно';
  if (!a.price) return 'Договорная';
  return Number(a.price).toLocaleString('ru-RU') + ' ₽' + (units[a.unit] ? ' / ' + units[a.unit] : '');
}

function viewCounter(count) {
  const label = 'Уникальных просмотров — ' + count;
  const icon = el('span', { 'aria-hidden': 'true' });
  icon.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  return el('span', { class: 'board-views', role: 'img', title: label, 'aria-label': label }, [icon, count]);
}

export async function renderBoard(main, properties, person, signal) {
  const homes = Object.fromEntries(properties.map(p => [p.building_id,p.address]));
  const host = el('div', { class:'board' });
  const views = trackBoardViews(host, signal, id => api(path + '/' + id + '/view', { method: 'POST' }));
  const error = el('div');
  const heading = el('div', { class:'gate-heading' }, el('h1', {}, 'Объявления'));
  main.append(heading, error, host);
  const search = el('input', { type:'search', placeholder:'Что ищете?' });
  const category = select('category', { '':'Все категории', ...categories });
  const kind = select('kind', { '':'Все типы', ...kinds });
  let mine = false, offset = 0, seq = 0;
  async function run(fn) {
    error.replaceChildren();
    try { await fn(); } catch (e) { error.replaceChildren(notice(e.message)); error.scrollIntoView(); }
  }
  const btn = (text, fn, primary=false) => button(text, async e => {
    const b = e.currentTarget;
    b.disabled = true;
    await run(fn);
    b.disabled = false;
  }, primary ? 'button' : 'board-link');
  const create = btn('Подать объявление', () => edit({}), true);
  function show(...nodes) {
    create.remove();
    host.replaceChildren(...nodes.filter(node => node != null && node !== false));
    main.closest('main')?.scrollIntoView();
    views.refresh();
  }
  function tab(own) {
    mine = own;
    offset = 0;
    search.value = category.value = kind.value = '';
    return list();
  }
  async function list(opening = false) {
    const id = ++seq;
    const params = new URLSearchParams({ q:search.value.trim(), category:category.value, kind:kind.value, mine:mine?'1':'0', offset });
    const rows = await api(path+'?'+params);
    if (id !== seq) return;
    show(actions(btn('Все объявления', () => tab(false), !mine), btn('Мои объявления', () => tab(true), mine)),
      el('form', { class:'board-filters', onsubmit:e => { e.preventDefault(); offset=0; run(list); } }, [
        label('Поиск', search), label('Категория', category), label('Тип', kind), el('button', { class:'button' }, 'Найти'),
      ]),
      ...rows.map(a => card(a,false)),
      !rows.length && el('p', {}, 'Объявлений нет'),
      actions(offset>0 && btn('Назад', () => { offset-=20; return list(); }),
        rows.length===20 && btn('Далее', () => { offset+=20; return list(); })));
    heading.append(create);
    if (opening === true && main.isConnected && rows.length) {
      await api(path + '/seen', { method: 'POST', body: { through: rows[0].published_at } });
    }
  }
  async function detail(id) {
    const ticket=++seq;
    const a=await api(path+'/'+id);
    if (ticket !== seq || signal.aborted) return;
    show(btn('← К списку',list),card(a,true));
    if (!a.mine) views.record(id);
  }
  function card(a,full) {
    const url=path+'/'+a.id;
    const command=(text,action) => btn(text, async () => {
      if (!confirm(text+'?')) return;
      await api(url+(action?'/'+action:''), { method:action?'POST':'DELETE' });
      await list();
    });
    const phone = boardPhone(a.phone);
    const contacts = actions(
      phone && el('a', { href:'tel:'+phone.replaceAll(' ', '') }, phone),
      a.telegram && el('a', { href:'https://t.me/'+a.telegram, target:'_blank', rel:'noreferrer' }, '@'+a.telegram),
    );
    return el('article',{class:'resident-request-card', 'data-view-id': !full && !a.mine ? a.id : null},[
      el('small',{},[categories[a.category],kinds[a.kind],date(a.published_at)].join(' · ')),
      el('h2',{},full?a.title:btn(a.title,()=>detail(a.id))),
      el('strong',{},price(a)),
      el('p',{class:'board-text'},full||a.description.length<=140?a.description:a.description.slice(0,140)+'…'),
      el('small',{},a.name+' · '+a.address),
      a.mine && el('p',{},[states[a.status],a.status==='active'?'до '+date(a.expires_at):null,a.hidden_reason].filter(Boolean).join(' · ')),
      contacts,
      !full && btn('Подробнее',()=>detail(a.id)),
      full && !a.mine && btn('Пожаловаться',async()=>{
        const reason=prompt('Причина жалобы (до 500 символов)');
        if (!reason) return;
        await api(url+'/report',{method:'POST',body:{reason}});
        alert('Жалоба отправлена администратору');
      }),
      full && a.mine && actions(a.status!=='hidden' && btn('Изменить',()=>edit(a)),
        a.status==='active' && command('Снять с публикации','withdraw'),
        a.status==='active' && command('Продлить на 30 дней','renew'),
        ['expired','withdrawn'].includes(a.status) && command('Опубликовать снова','publish'),command('Удалить')),
      a.mine && viewCounter(a.views),
    ]);
  }
  async function edit(a) {
    ++seq;
    const phone = field('Телефон', 'phone', {
      type:'tel', autocomplete:'tel', inputmode:'numeric', maxlength:16, value:a.phone,
      pattern:'[+]7( [0-9]{3} [0-9]{3} [0-9]{2} [0-9]{2})?',
    });
    // Ранее допускались и номера других стран. Сохраняем их при редактировании.
    if (a.phone && !boardPhone(a.phone).startsWith('+7 ')) {
      phone.control.removeAttribute('pattern');
    } else {
      bindGatePhone(phone.control);
    }
    const home=select('building_id',homes,a.building_id);
    const type=select('kind',kinds,a.kind);
    const unit=label('Период аренды',select('unit',units,a.unit));
    const amount=field('Цена, ₽ (пусто — договорная)','price',{type:'number',min:1,max:999999999999,value:a.price});
    function sync(){
      amount.node.hidden=type.value==='give';
      amount.control.disabled=amount.node.hidden;
      unit.hidden=!['rent','let'].includes(type.value);
    }
    type.onchange=sync;
    sync();
    const text=(title,key,maxlength,required=true)=>field(title,key,{maxlength,required,
      type:key==='description'?'textarea':'text',value:a[key]??(key==='name'?person.first_name:'')}).node;
    const save=el('button',{class:'button'},a.id?'Сохранить':'Опубликовать');
    const form=el('form',{class:'resident-request-form'},[
      el('h2',{},a.id?'Редактирование':'Новое объявление'),
      a.id||Object.keys(homes).length===1?el('p',{},a.address||home.options[0]?.text):label('Дом',home),
      label('Категория',select('category',categories,a.category)), label('Тип',type),
      text('Заголовок','title',100),text('Описание','description',3000),amount.node,unit,
      text('Имя для связи','name',60),phone.node,text('Telegram (@username)','telegram',33,false),
      el('p',{},'Укажите хотя бы один контакт. Имя и контакты будут доступны собственникам этого дома. Срок публикации — 30 дней.'),
      actions(save,btn('Отмена',list)),
    ]);
    form.onsubmit=e=>{
      e.preventDefault();
      const body=Object.fromEntries(new FormData(form));
      if (body.phone === '+7') body.phone = '';
      body.building_id=Number(home.value);
      body.price=body.price?Number(body.price):null;
      save.disabled=true;
      run(async()=>{
        await api(path+(a.id?'/'+a.id:''),{method:a.id?'PUT':'POST',body});
        await tab(true);
      }).finally(()=>{save.disabled=false;});
    };
    show(form);
  }
  await run(() => list(true));
}
