// Новости: изменения с датой, обсуждения и спорные случаи. Содержание лежит в data/news.json.
'use strict';
let feed;

function newsTag(n) {
  if (!n.date) return h('span', { class: 'tag partial' }, n.tag);
  const past = daysLeft(n.date) < 0, day = formatDate(n.date);
  const text = n.kind === 'until'
    ? (past ? `Срок прошёл ${day}` : `До ${day} · ${deadlineText(n.date).toLowerCase()}`)
    : (past ? `Действует с ${day}` : `С ${day} · ${deadlineText(n.date).replace('Срок', '').trim().toLowerCase()}`);
  return h('span', { class: 'tag ' + (past ? 'partial' : 'unconfirmed') }, text);
}
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
// Важное: изменение наступит в ближайшие 90 дней или наступило за последние 30. Потом новость сама уходит в общую ленту
const isHot = (n) => Boolean(n.date) && daysLeft(n.date) <= 90 && daysLeft(n.date) >= -30;
const isMine = (n) => matcher.matches(n.when, answers);
const tagsOf = (n) => [isHot(n) && 'hot', n.talk && 'talk', ...n.topics].filter(Boolean);
const tagTitle = (tag) => ({ hot: 'Важное', talk: 'Обсуждается' }[tag] || feed.topics[tag]);
function whenText(n) {
  const [y, m, d] = n.date.split('-').map(Number);
  const day = `${d} ${MONTHS[m - 1]}` + (isHot(n) ? '' : ` ${y}`);
  if (n.kind === 'from') return 'с ' + day;
  return daysLeft(n.date) < 0 ? 'срок прошёл ' + day : 'до ' + day;
}

// hide — тег, который и так виден: в заголовке блока или страницы
function newsRow(n, hide) {
  return h('li', { class: 'news' },
    h('button', { class: 'row', onclick: () => go({ name: 'newsItem', id: n.id }) }, h('span', { class: 'grow' }, n.title), icon('right', 16, 2.5)),
    h('div', { class: 'news-tags' },
      tagsOf(n).filter((tag) => tag !== hide).map((tag) => h('button', { class: 'tag ' + (isHot(n) ? 'unconfirmed' : 'partial'), 'aria-label': 'Все новости с тегом: ' + tagTitle(tag), onclick: () => go({ name: 'newsByTag', tag }) }, tagTitle(tag))),
      n.date ? h('span', { class: 'small' }, whenText(n)) : null));
}
const newsRows = (items, hide) => h('ul', { class: 'rows' }, items.map((n) => newsRow(n, hide)));
const byDate = (a, b) => a.date.localeCompare(b.date);
function hotBlock(items) {
  const next = items.find((n) => daysLeft(n.date) >= 0);
  const days = next && daysLeft(next.date);
  const about = !next ? 'Недавно вступило в силу' : days === 0 ? 'Изменения уже сегодня' : 'Ближайшие изменения через ' + plural(days, 'день', 'дня', 'дней');
  return h('section', { class: 'box wide' },
    h('div', { class: 'head' }, h('span', { class: 'icon limits' }, icon('clock')), h('span', { class: 'grow' }, h('b', {}, tagTitle('hot')), h('span', { class: 'left' }, about))),
    h('ul', {}, items.map((n) => newsRow(n, 'hot'))));
}
function news(view) {
  const mine = feed.items.filter(isMine), rest = feed.items.filter((n) => !isMine(n));
  const hot = mine.filter(isHot).sort(byDate), other = mine.filter((n) => !isHot(n));
  return [
    h('div', { class: 'tight' }, h('h1', {}, 'Новости'), h('p', { class: 'muted' }, 'Подобрали по вашим ответам')),
    hot.length ? hotBlock(hot) : null,
    other.length ? newsRows(other) : null,
    rest.length ? (view.all
      ? h('section', { class: 'stack' }, h('h2', {}, 'Остальные новости'), newsRows(rest))
      : h('button', { class: 'quiet', onclick: () => { view.all = true; render(window.scrollY); } }, `Показать остальные (${rest.length})`)) : null,
    h('p', { class: 'small' }, `Раздел работает в тестовом режиме. Сведения актуальны на ${formatDate(lib.checkedAt)}.`),
  ];
}
function newsByTag(view) {
  const found = feed.items.filter((n) => tagsOf(n).includes(view.tag));
  const mine = found.filter(isMine), rest = found.filter((n) => !isMine(n));
  return [
    backButton(),
    h('div', { class: 'tight' }, h('h1', {}, tagTitle(view.tag)), h('p', { class: 'muted' }, 'Все новости с этим тегом')),
    mine.length ? newsRows(mine, view.tag) : null,
    rest.length ? h('section', { class: 'stack' }, h('h2', {}, 'Для других случаев'), newsRows(rest, view.tag)) : null,
  ];
}
function newsTable(t) {
  return block(t.title, h('table', { class: 'compare' },
    h('thead', {}, h('tr', {}, h('td', {}), t.head.map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, t.rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.label), r.cells.map((x) => h('td', {}, x)))))));
}
function newsItem(view) {
  const n = feed.items.find((x) => x.id === view.id);
  const cards = (n.cards || []).map((id) => lib.cards.find((c) => c.id === id));
  return [
    backButton(),
    h('div', { class: 'tight' }, h('h1', { class: 'long' }, n.title), h('div', { class: 'tags' }, newsTag(n), statusTag(n.status))),
    h('p', {}, n.summary),
    n.table ? newsTable(n.table) : null,
    n.facts ? factsBlock(n.facts) : null,
    ...(n.notes || []).map((x) => block(x.title, h('p', { class: 'gap' }, x.text))),
    n.how ? block('Что делать', h('ol', { class: 'steps' }, n.how.map((t) => h('li', {}, h('span', {}, t))))) : null,
    n.example ? exampleBlock(n.example) : null,
    n.open ? block('Требует уточнения', h('ul', { class: 'list' }, n.open.map((t) => h('li', {}, t)))) : null,
    cards.length ? h('section', { class: 'stack' }, h('h2', {}, 'Правила по теме'), h('ul', { class: 'rows' }, cards.map((c) => h('li', {}, cardRow(c, false))))) : null,
    sourcesBlock(n.sources),
    checkedNote(),
  ];
}
