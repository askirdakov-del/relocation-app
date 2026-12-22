'use strict';
const tg = window.Telegram && window.Telegram.WebApp;
const inTelegram = Boolean(tg && tg.platform && tg.platform !== 'unknown');
const app = document.getElementById('app');
const tabsBar = document.getElementById('tabs');

const ICONS = {
  residence: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
  limits: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  down: '<path d="M6 9l6 6 6-6"/>', right: '<path d="M9 6l6 6-6 6"/>', left: '<path d="M15 6l-6 6 6 6"/>', check: '<path d="M5 12l5 5 9-10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  library: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  scanner: '<path d="M4 8V5a1 1 0 0 1 1-1h3"/><path d="M16 4h3a1 1 0 0 1 1 1v3"/><path d="M20 16v3a1 1 0 0 1-1 1h-3"/><path d="M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 10h8M8 14h5"/>',
  dates: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  news: '<path d="M4 5h13v14a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v10a2 2 0 0 1-2 2"/><path d="M8 9h5M8 13h5M8 17h3"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
};
const TABS = [
  { id: 'library', title: 'Документы' },
  { id: 'scanner', title: 'Сканер', soon: 'Сфотографируете письмо или документ на грузинском, а приложение объяснит, что в нём и что делать.' },
  { id: 'dates', title: 'Сроки', soon: 'Здесь будут ваши сроки: когда подавать на ВНЖ, продлевать разрешение на работу и выезжать. С напоминаниями.' },
  { id: 'news', title: 'Новости' },
  { id: 'profile', title: 'Профиль' },
];

// ---------- Память: только на этом устройстве ----------
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem('relocation.' + key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('relocation.' + key, JSON.stringify(value)); } catch { /* хранилище недоступно: работаем без памяти */ }
  },
  clear() {
    try { ['answers', 'route', 'steps', 'docs', 'cardDocs'].forEach((key) => localStorage.removeItem('relocation.' + key)); } catch { /* нечего чистить */ }
  },
};

let lib, matcher, answers, query = '';
let stack = [{ name: 'home' }];

// ---------- Помощники ----------
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'onclick' || key === 'oninput' || key === 'onchange') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return el;
}
function icon(name, size = 24, width = 1.8) {
  const box = document.createElement('template');
  box.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return box.content.firstChild;
}
function plural(n, one, few, many) {
  const d = n % 10, dd = n % 100;
  if (d === 1 && dd !== 11) return `${n} ${one}`;
  return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? `${n} ${few}` : `${n} ${many}`;
}
const cardsWord = (n) => plural(n, 'карточка', 'карточки', 'карточек');
// Неразрывный пробел: «150 000 $» и «10 дней» не должны рваться на две строки
const keepNumbers = (text) => text.replace(/(\d) (?=\d{3}(?!\d)|₾|\$|дн|лет|год|мес)/g, '$1\u00A0');
const formatDate = (iso) => iso.split('-').reverse().join('.');
function daysLeft(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}
function deadlineText(iso) {
  const days = daysLeft(iso);
  if (days < 0) return 'Срок прошёл';
  return days === 0 ? 'Срок сегодня' : 'Осталось ' + plural(days, 'день', 'дня', 'дней');
}
function extLink(url, className, ...children) {
  return h('a', { class: className, href: url, target: '_blank', rel: 'noopener', onclick: (e) => { if (inTelegram) { e.preventDefault(); tg.openLink(url); } } }, ...children);
}
const statusTag = (status) => h('span', { class: 'tag ' + status }, lib.statuses[status].label);

// ---------- Переходы ----------
const current = () => stack[stack.length - 1];
function go(view) { current().scroll = window.scrollY; stack.push(view); render(); }
function back() {
  if (stack.length < 2) return;
  stack.pop();
  render(current().scroll || 0);
}
function openTab(id) { query = ''; stack = [{ name: { library: 'home', profile: 'profile', news: 'news' }[id] || 'soon', tab: id }]; render(); }
const backButton = () => inTelegram ? null : h('button', { class: 'back', onclick: back }, icon('left', 20, 2.2), 'Назад');

function render(scroll = 0) {
  const view = current();
  const screens = { home, section, card, profile, soon, quiz, countries, choose, rules, steps, part, step, doc, news, newsItem, newsByTag };
  app.className = view.name === 'quiz' ? 'quiz' : '';
  app.replaceChildren(...screens[view.name](view).filter(Boolean));
  renderTabs(view);
  if (inTelegram) tg.BackButton[stack.length > 1 ? 'show' : 'hide']();
  window.scrollTo(0, scroll);
  const title = app.querySelector('h1');
  if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
}
function renderTabs(view) {
  tabsBar.hidden = view.name === 'quiz';
  const active = stack[0].tab || 'library';
  tabsBar.replaceChildren(...TABS.map((tab) => h('button', { 'aria-current': tab.id === active ? 'page' : null, onclick: () => openTab(tab.id) }, icon(tab.id), tab.title)));
}

// ---------- Опрос ----------
const nextQuestion = () => matcher.applicable(answers).find((q) => !(q.id in answers));
function saveAnswer(id, value) {
  answers[id] = value;
  // Убираем ответы на вопросы, которые больше не подходят
  let removed = true;
  while (removed) {
    const allowed = matcher.applicable(answers).map((q) => q.id);
    const stale = Object.keys(answers).filter((key) => !allowed.includes(key));
    stale.forEach((key) => delete answers[key]);
    removed = stale.length > 0;
  }
  store.set('answers', answers);
}
function advance(view) {
  const next = nextQuestion();
  if (next) {
    stack.push({ name: 'quiz', id: next.id, edit: view.edit });
  } else {
    // Есть из чего выбирать, а выбора ещё нет или он больше не подходит: показываем варианты
    if (allRoutes().length && !chosenRoute()) stack = [{ name: 'home' }, { name: 'choose' }];
    else stack = view.edit ? [{ name: 'profile', tab: 'profile' }] : [{ name: 'home' }];
  }
  render();
}
function quiz(view) {
  const q = lib.questions.find((item) => item.id === view.id);
  const many = q.type === 'many';
  let picked = [].concat(answers[q.id] ?? []);
  const list = matcher.applicable(answers);
  // Сначала гражданство и страна, потом отдельный счёт вопросов про эту страну
  const local = list.filter((item) => item.scope !== 'start');
  const step = q.scope === 'start' ? 'Начало' : `${lib.country.name}: вопрос ${local.indexOf(q) + 1}`;
  const next = h('button', { class: 'primary', onclick: () => { saveAnswer(q.id, many ? picked : picked[0]); advance(view); } }, 'Продолжить');
  const options = h('div', { class: 'options' + (many ? ' many' : ''), role: many ? 'group' : 'radiogroup', 'aria-label': q.title },
    q.options.map((o) => h('button', {
      class: 'option', role: many ? 'checkbox' : 'radio', 'data-id': o.id, disabled: o.disabled,
      onclick: () => {
        if (!many) picked = [o.id];
        else if (picked.includes(o.id)) picked = picked.filter((id) => id !== o.id);
        else picked = o.id === 'nothing' ? ['nothing'] : [...picked.filter((id) => id !== 'nothing'), o.id];
        update();
      },
    }, h('span', { class: 'grow' }, o.label, o.note ? h('span', { class: 'small', style: 'display: block' }, o.note) : null), o.disabled ? null : h('span', { class: 'mark' }, icon('check', 14, 3)))));
  function update() {
    for (const el of options.children) el.setAttribute('aria-checked', picked.includes(el.dataset.id));
    next.disabled = picked.length === 0;
  }
  update();
  return [
    h('div', { class: 'quiz-top' },
      stack.length > 1 && !inTelegram ? backButton() : null, h('span', { class: 'small' }, view.edit ? 'Изменение ответа' : step),
      q.id === 'destination' ? h('span') : h('button', { class: 'link', onclick: () => { saveAnswer(q.id, q.skipAs ?? null); advance(view); } }, 'Пропустить')),
    h('div', { class: 'intro' },
      q.scope === 'start' && !view.edit ? h('span', { class: 'icon plain' }, icon(q.id === 'destination' ? 'pin' : 'globe', 36, 1.6)) : null,
      h('h1', {}, q.title), h('p', { class: 'muted' }, q.why)),
    options,
    many ? h('p', { class: 'small' }, 'Можно выбрать несколько вариантов.') : null,
    q.help ? h('details', { class: 'box help' }, h('summary', {}, q.help.title), h('ul', { class: 'list' }, q.help.lines.map((t) => h('li', {}, t)))) : null,
    h('div', { class: 'bottom' }, next),
  ];
}

// ---------- Документы: главный экран и правила ----------
function audience() {
  const q = lib.questions.find((item) => item.id === 'citizenship');
  const option = q.options.find((o) => o.id === answers.citizenship);
  return 'Правила для ' + ((option && option.audience) || 'иностранцев');
}
function cardRow(c, withSummary = true) {
  return h('button', { class: 'row', onclick: () => go({ name: 'card', id: c.id }) },
    h('span', { class: 'grow' }, c.title,
      withSummary ? h('span', { class: 'small' }, c.summary) : null,
      withSummary && c.status !== 'confirmed' ? statusTag(c.status) : null),
    icon('right', 16, 2.5));
}
const cardList = (cards) => h('ul', { class: 'rows' }, cards.map((c) => h('li', {}, cardRow(c))));
function home() {
  const mine = matcher.cardsFor(answers);
  const results = h('div', { class: 'stack' });
  const fill = () => results.replaceChildren(...(query.trim() ? searchResults() : homeBody(mine)));
  const input = h('input', { type: 'search', placeholder: 'Поиск', 'aria-label': 'Поиск по документам и правилам', oninput: () => { query = input.value; fill(); } });
  input.value = query;
  fill();
  return [
    h('div', { class: 'tight' }, h('h1', {}, 'Документы'), h('p', { class: 'muted' }, audience())),
    h('div', { class: 'search' },
      h('label', { class: 'field' }, icon('search', 18, 2), input),
      h('button', { class: 'country', 'aria-label': 'Страна переезда: ' + lib.country.name, onclick: () => go({ name: 'countries' }) }, icon('pin', 18, 2), lib.country.name, icon('down', 14, 2.5))),
    results,
  ];
}
function urgentCards(mine) {
  return mine.filter((c) => c.urgent).map((c) => h('button', { class: 'urgent', onclick: () => go({ name: 'card', id: c.id }) },
    icon('clock'), h('span', { class: 'grow' }, h('b', {}, c.title), c.deadline ? h('span', { class: 'left' }, deadlineText(c.deadline)) : null), icon('right', 16, 2.5)));
}
function homeBody(mine) {
  const route = chosenRoute();
  if (route) return [...urgentCards(mine), ...planHome(route)];
  const lead = allRoutes().length
    ? h('button', { class: 'box answer', onclick: () => go({ name: 'choose' }) }, h('span', { class: 'icon plain' }, icon('check')), h('span', { class: 'grow' }, h('b', {}, 'Выберите вариант переезда'), h('span', { class: 'small' }, 'Сравним сроки, цены и документы и составим план')), icon('right', 16, 2.5))
    : h('p', { class: 'note' }, pick(plans.empty));
  return [...urgentCards(mine), lead, tiles(mine)];
}
function rules() {
  return [backButton(), h('div', { class: 'tight' }, h('h1', {}, 'Все правила'), h('p', { class: 'muted' }, audience())), tiles(matcher.cardsFor(answers))];
}
function tiles(mine) {
  return h('div', { class: 'tiles' }, lib.sections.map((s) => {
    const cards = mine.filter((c) => c.section === s.id);
    const open = () => go({ name: 'section', id: s.id });
    const sign = h('span', { class: 'icon ' + s.id }, icon(s.id));
    if (s.size !== 'large') {
      return h('button', { class: 'box tile', onclick: open }, sign, h('span', { class: 'tight' }, h('b', {}, s.title), h('span', { class: 'small' }, s.about)));
    }
    return h('section', { class: 'box wide' },
      h('button', { class: 'head', onclick: open }, sign, h('span', { class: 'grow' }, h('b', {}, s.title), h('span', { class: 'small' }, s.about)), h('span', { class: 'small' }, cardsWord(cards.length))),
      cards.slice(0, 3).map((c) => cardRow(c, false)),
      h('button', { class: 'row', onclick: open }, h('span', { class: 'grow', style: 'color: var(--accent)' }, 'Все карточки'), icon('right', 16, 2.5)));
  }));
}
function searchResults() {
  const words = query.toLowerCase().replaceAll('\u00A0', ' ').replaceAll('ё', 'е').split(/\s+/).filter(Boolean);
  const mine = matcher.cardsFor(answers);
  const plain = (text) => text.toLowerCase().replaceAll('ё', 'е').replaceAll('\u00A0', ' ');
  const text = (c) => plain([c.title, c.summary, ...(c.list || []), ...(c.facts || []).map((f) => f.label + ' ' + f.value), ...matcher.docs(c).map((d) => d.text)].join(' '));
  const inTitle = (c) => words.every((w) => plain(c.title).includes(w));
  const found = [...mine, ...lib.cards.filter((c) => !mine.includes(c))].filter((c) => words.every((w) => text(c).includes(w)))
    .sort((a, b) => inTitle(b) - inTitle(a)); // сначала совпадения в названии
  // Расшифровки документов из планов
  const docs = Object.entries(plans.docs).filter(([, d]) => words.every((w) => plain(d.title + ' ' + d.what).includes(w)))
    .sort(([, a], [, b]) => words.every((w) => plain(b.title).includes(w)) - words.every((w) => plain(a.title).includes(w)));
  if (!found.length && !docs.length) return [h('p', { class: 'muted', role: 'status' }, 'Ничего не найдено. Попробуйте другое слово, например «виза» или «штраф».')];
  return [
    h('p', { class: 'small', role: 'status' }, `Найдено: ${found.length + docs.length}`),
    docs.length ? h('h2', {}, 'Документы') : null,
    docs.length ? h('ul', { class: 'rows' }, docs.map(([id, d]) => h('li', {}, h('button', { class: 'row', onclick: () => go({ name: 'doc', id }) }, h('span', { class: 'grow' }, d.title, h('span', { class: 'small' }, d.where)), icon('right', 16, 2.5))))) : null,
    found.length ? h('h2', {}, 'Правила') : null,
    found.length ? cardList(found) : null,
  ].filter(Boolean);
}
function section(view) {
  const s = lib.sections.find((item) => item.id === view.id);
  const mine = matcher.cardsFor(answers).filter((c) => c.section === s.id);
  const rest = lib.cards.filter((c) => c.section === s.id && !mine.includes(c));
  const groups = s.groups ? s.groups.map((g) => [g.title, mine.filter((c) => c.group === g.id)]) : [[null, mine]];
  return [
    backButton(),
    h('div', { class: 'tight' }, h('h1', {}, s.title), h('p', { class: 'muted' }, mine.length ? 'Подобрали по вашим ответам' : 'По вашим ответам здесь ничего не нужно')),
    ...groups.filter(([, cards]) => cards.length).flatMap(([title, cards]) => [title ? h('h2', {}, title) : null, cardList(cards)]),
    rest.length ? (view.all
      ? h('div', { class: 'stack' }, h('h2', {}, 'Остальные правила'), cardList(rest))
      : h('button', { class: 'quiet', onclick: () => { view.all = true; render(window.scrollY); } }, `Показать остальные (${rest.length})`)) : null,
  ];
}

// ---------- Карточка ----------
function block(title, ...children) { return h('section', { class: 'box' }, h('h2', {}, title), ...children); }
function card(view) {
  const c = lib.cards.find((item) => item.id === view.id);
  const mine = matcher.fits(c, answers);
  // В чужой карточке показываем все варианты: ответы пользователя к ней не относятся
  const fit = (items) => (items || []).filter((item) => !mine || matcher.matches(item.when, answers));
  const facts = fit(c.facts), notices = fit(c.notices), prices = fit(matcher.prices(c)), docs = fit(matcher.docs(c));
  return [
    backButton(),
    h('div', { class: 'tight' }, h('h1', {}, c.title), h('div', {}, statusTag(c.status))),
    h('p', {}, c.summary),
    mine ? null : h('p', { class: 'note' }, 'По вашим ответам эта карточка вам не подходит. Показываем все варианты.'),
    c.deadline ? h('div', { class: 'urgent' }, icon('clock'), h('span', { class: 'grow' }, h('b', {}, 'До ' + formatDate(c.deadline)), h('span', { class: 'left' }, deadlineText(c.deadline)))) : null,
    ...notices.map((n) => h('p', { class: 'note' }, n.text)),
    facts.length ? h('dl', { class: 'rows facts' }, facts.map((f) => h('div', {}, h('dt', {}, f.label), h('dd', {}, f.value), f.status ? h('dd', {}, statusTag(f.status)) : null))) : null,
    c.steps && c.steps.length ? block('Что делать', h('ol', { class: 'steps' }, c.steps.map((s) => h('li', {}, h('span', {}, s))))) : null,
    c.list && c.list.length ? block('Подробнее', h('ul', { class: 'list' }, c.list.map((s) => h('li', {}, s)))) : null,
    prices.length ? block('Сколько стоит', h('ul', { class: 'prices' }, prices.map((p) => h('li', {}, h('b', {}, p.amount), h('span', {}, p.term))))) : null,
    docs.length ? docsBlock(c, docs) : null,
    c.open ? block('Требует уточнения', h('ul', { class: 'list' }, c.open.map((s) => h('li', {}, s)))) : null,
    sourcesBlock(c.sources),
    checkedNote(),
  ];
}
function docsBlock(c, docs) {
  const all = store.get('cardDocs', {});
  const ready = new Set(all[c.id] || []);
  const counter = h('p', { class: 'small', role: 'status' });
  const count = () => { counter.textContent = `Собрано ${docs.filter((d) => ready.has(d.text)).length} из ${docs.length}`; };
  count();
  return block('Документы', counter, h('ul', { class: 'docs' }, docs.map((d) => {
    const box = h('input', { type: 'checkbox', onchange: () => {
      ready[box.checked ? 'add' : 'delete'](d.text);
      all[c.id] = [...ready];
      store.set('cardDocs', all);
      count();
    } });
    box.checked = ready.has(d.text);
    if (d.doc) {
      box.setAttribute('aria-label', 'Готово: ' + d.text);
      return h('li', { class: 'doc' }, box, docButton(d.doc, d.text, d.note || 'Что это и где взять'));
    }
    return h('li', {}, h('label', { class: 'doc' }, box, h('span', { class: 'grow' }, h('span', { class: 'text' }, d.text),
      d.note ? h('span', { class: 'small', style: 'display: block' }, d.note) : null, d.status ? h('span', { style: 'display: block' }, statusTag(d.status)) : null)));
  })));
}

// ---------- Остальные экраны ----------
function countries() {
  return [
    backButton(),
    h('div', { class: 'tight' }, h('h1', {}, 'Страна переезда'), h('p', { class: 'muted' }, 'Начали с Грузии. Другие страны добавим позже.')),
    h('div', { class: 'options', role: 'radiogroup', 'aria-label': 'Страна переезда' },
      h('button', { class: 'option', role: 'radio', 'aria-checked': 'true', onclick: back }, h('span', { class: 'grow' }, lib.country.name), h('span', { class: 'mark' }, icon('check', 14, 3)))),
  ];
}
function profile() {
  const label = (q) => {
    const value = [].concat(answers[q.id] ?? []);
    return value.length ? value.map((id) => q.options.find((o) => o.id === id).label).join(', ') : 'Нет ответа';
  };
  let sure = false;
  const wipe = h('button', { class: 'quiet', onclick: () => {
    if (!sure) { sure = true; wipe.textContent = 'Точно удалить ответы и отметки?'; return; }
    store.clear(); answers = {}; start();
  } }, 'Удалить мои ответы');
  return [
    h('div', { class: 'tight' }, h('h1', {}, 'Профиль'), h('p', { class: 'muted' }, 'По этим ответам мы подбираем варианты и правила. Нажмите, чтобы изменить.')),
    h('ul', { class: 'rows' }, matcher.applicable(answers).map((q) => h('li', {},
      h('button', { class: 'row', onclick: () => go({ name: 'quiz', id: q.id, edit: true }) }, h('span', { class: 'grow' }, h('span', { class: 'small', style: 'margin: 0' }, q.title), label(q)), icon('right', 16, 2.5))))),
    h('p', { class: 'small' }, 'Ответы и отметки хранятся только на этом устройстве и никуда не передаются.'),
    wipe,
  ];
}
function soon(view) {
  const tab = TABS.find((t) => t.id === view.tab);
  return [h('div', { class: 'intro', style: 'padding-top: 20vh' }, h('span', { class: 'icon plain' }, icon(tab.id, 36, 1.6)), h('h1', {}, tab.title), h('p', { class: 'muted' }, tab.soon), h('p', { class: 'small' }, 'Раздел ещё в работе'))];
}

// ---------- Запуск ----------
function applyTheme() {
  const dark = inTelegram ? tg.colorScheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (inTelegram && tg.isVersionAtLeast('6.1')) {
    tg.setHeaderColor(dark ? '#1E2C3A' : '#FFFFFF');
    tg.setBackgroundColor(dark ? '#17212B' : '#F1F2F6');
  }
}
function start() {
  const next = nextQuestion();
  stack = [next ? { name: 'quiz', id: next.id } : { name: 'home' }];
  render();
}
function main() {
  applyTheme();
  if (inTelegram) {
    tg.ready();
    tg.expand();
    tg.onEvent('themeChanged', applyTheme);
    tg.BackButton.onClick(back);
  } else {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  }
  load();
}
async function load() {
  app.replaceChildren(h('p', { class: 'muted', role: 'status' }, 'Загружаем документы…'));
  try {
    [lib, plans, feed] = await Promise.all(['library', 'plans', 'news'].map(async (name) => {
      const response = await fetch(`data/${name}.json`, { cache: 'no-cache' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return JSON.parse(keepNumbers(await response.text()));
    }));
  } catch (error) {
    console.error(error);
    app.replaceChildren(h('h1', {}, 'Не удалось загрузить документы'), h('p', { class: 'muted' }, 'Проверьте интернет и попробуйте ещё раз.'), h('button', { class: 'primary', onclick: load }, 'Попробовать снова'));
    return;
  }
  matcher = createMatcher(lib);
  // Срок прошёл: меняем призыв успеть на то, что делать теперь
  for (const c of lib.cards) if (c.after && daysLeft(c.deadline) < 0) Object.assign(c, c.after);
  feed.items.sort((a, b) => b.added.localeCompare(a.added)); // свежие сверху, в каждом блоке и по тегу
  for (const n of feed.items) if (n.after && daysLeft(n.date) < 0) Object.assign(n, n.after);
  // Оставляем только ответы, которые есть в текущей версии вопросов
  const saved = store.get('answers', {});
  answers = {};
  for (const q of lib.questions) {
    if (!(q.id in saved)) continue;
    const known = [].concat(saved[q.id] ?? []).filter((id) => q.options.some((o) => o.id === id));
    if (saved[q.id] === null) answers[q.id] = null;
    else if (known.length) answers[q.id] = q.type === 'many' ? known : known[0];
  }
  start();
}
main();
