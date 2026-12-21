// Варианты переезда и личный план. Содержание лежит в data/plans.json.
'use strict';
let plans;

const allRoutes = () => plans.routes.filter((r) => matcher.strict(r.when, answers));
// Советуем один вариант: первый подходящий по порядку в plans.json
const isAdvised = (r) => allRoutes().find((x) => x.recommend && matcher.strict(x.recommend, answers))?.id === r.id;
const chosenRoute = () => allRoutes().find((r) => r.id === store.get('route', null));
// Шаг в варианте — id или { id, when }, если он нужен не всем
const planSteps = (route) => route.steps
  .map((x) => (x.id ? x : { id: x }))
  .filter((x) => matcher.matches(x.when, answers))
  .map((x) => ({ ...plans.steps[x.id], id: x.id }))
  .filter((s) => matcher.matches(s.when, answers));
// Ответ раздела — объект или имя набора из answerSets, где берём первый подходящий
const answerOf = (route, id) => {
  const a = route.answers[id];
  return typeof a === 'string' ? fitted(plans.answerSets[a])[0] : a;
};
// Строка или { text, when }: часть текстов зависит от ответов
const fitted = (items) => (items || []).filter((x) => matcher.strict(x.when, answers) || !x.when);
const textOf = (x) => x.text || x;
const stepsWord = (n) => plural(n, 'шаг', 'шага', 'шагов');

// Отметки: шаги и документы плана общие для всех вариантов
const marks = (key) => new Set(store.get(key, []));
function mark(key, id, on) {
  const set = marks(key);
  set[on ? 'add' : 'delete'](id);
  store.set(key, [...set]);
}

function factsBlock(facts) {
  return h('dl', { class: 'rows facts' }, fitted(facts).map((f) => h('div', {}, h('dt', {}, f.label), h('dd', {}, f.value))));
}
function sourcesBlock(sources) {
  return block('Источники', h('ul', { class: 'sources' }, fitted(sources).map((ref) => {
    const s = lib.sources[ref.id];
    return h('li', {}, extLink(s.url, 'source', s.title, h('span', { class: 'small', style: 'display: block' }, [ref.ref, s.official ? 'официальный' : 'неофициальный'].filter(Boolean).join(' · '))));
  })));
}
const checkedNote = () => h('p', { class: 'small' }, `Проверено ${formatDate(lib.checkedAt)}. ${lib.disclaimer}`);

// ---------- Выбор варианта ----------
function choose() {
  const routes = allRoutes().sort((a, b) => isAdvised(b) - isAdvised(a));
  const active = chosenRoute();
  // Основания, для которых готового плана нет: показываем карточки с правилами
  const covered = new Set(routes.flatMap((r) => r.covers || []));
  const other = matcher.cardsFor(answers).filter((c) => ['permit', 'visa'].includes(c.group) && !covered.has(c.id) && (c.when || []).some((g) => g.reasons && matcher.strict([g], answers)));
  return [
    backButton(),
    h('div', { class: 'tight' }, h('h1', {}, 'Ваши варианты'), h('p', { class: 'muted' }, 'Сравните и выберите один. Поменять можно в любой момент.')),
    ...routes.map((r) => routeBox(r, r === active)),
    other.length ? h('div', { class: 'stack' }, h('h2', {}, 'Ещё могут подойти'), h('p', { class: 'small' }, 'Готового плана для них пока нет, но правила уже описаны.'), cardList(other)) : null,
  ];
}
function routeBox(r, active) {
  const advised = isAdvised(r);
  return h('section', { class: 'box route' + (advised ? ' advised' : ''), 'data-route': r.id },
    advised ? h('span', { class: 'tag confirmed' }, 'Наиболее подходящий вариант') : null,
    h('h2', {}, r.title),
    h('p', { class: 'muted' }, r.tagline),
    advised ? h('p', { class: 'note' }, textOf(fitted([].concat(r.reason))[0])) : null,
    h('dl', { class: 'mini' }, r.facts.map((f) => h('div', {}, h('dt', {}, f.label), h('dd', {}, f.value)))),
    h('p', {}, h('b', {}, 'Подходит, если '), r.fits + '.'),
    h('ul', { class: 'signs plus', 'aria-label': 'Плюсы' }, fitted(r.pros).map((t) => h('li', {}, textOf(t)))),
    h('ul', { class: 'signs minus', 'aria-label': 'Минусы' }, fitted(r.cons).map((t) => h('li', {}, textOf(t)))),
    h('button', { class: advised || active ? 'primary' : 'primary soft', onclick: () => { store.set('route', r.id); stack = [{ name: 'home' }]; render(); } }, active ? 'Оставить этот вариант' : 'Выбрать'));
}

// ---------- План на главном экране ----------
function planHome(route) {
  const steps = planSteps(route), done = marks('steps');
  const next = steps.find((s) => !done.has(s.id));
  const ready = steps.filter((s) => done.has(s.id)).length;
  return [
    h('section', { class: 'box wide' },
      h('div', { class: 'head' }, h('span', { class: 'grow' }, h('span', { class: 'small' }, 'Мой план'), h('b', {}, route.title)), h('button', { class: 'link', onclick: () => go({ name: 'choose' }) }, 'Сменить')),
      h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Готово шагов', 'aria-valuemin': 0, 'aria-valuemax': steps.length, 'aria-valuenow': ready }, h('span', { style: `width: ${100 * ready / steps.length}%` })),
      next
        ? h('button', { class: 'row', onclick: () => go({ name: 'step', id: next.id }) }, h('span', { class: 'grow' }, h('span', { class: 'small', style: 'margin: 0' }, ready ? 'Следующий шаг' : 'Начните с этого'), next.title), icon('right', 16, 2.5))
        : h('p', { class: 'row' }, 'Все шаги пройдены'),
      h('button', { class: 'row', onclick: () => go({ name: 'steps' }) }, h('span', { class: 'grow', style: 'color: var(--accent)' }, 'Все шаги по порядку'), h('span', { class: 'small', style: 'margin: 0' }, `${ready} из ${steps.length}`), icon('right', 16, 2.5))),
    ...plans.sections.map((s) => {
      const a = answerOf(route, s.id), count = steps.filter((x) => x.section === s.id).length;
      return h('button', { class: 'box answer', onclick: () => go({ name: 'part', id: s.id }) },
        h('span', { class: 'icon ' + s.id }, icon(s.id)),
        h('span', { class: 'grow' }, h('span', { class: 'small' }, s.title), h('b', {}, a.title), h('span', { class: 'small' }, count ? stepsWord(count) : 'Что важно помнить')),
        icon('right', 16, 2.5));
    }),
    h('button', { class: 'quiet', onclick: () => go({ name: 'rules' }) }, 'Все правила'),
  ];
}
function stepRow(s, done) {
  return h('li', {}, h('button', { class: 'row', onclick: () => go({ name: 'step', id: s.id }) },
    h('span', { class: 'dot' + (done.has(s.id) ? ' on' : '') }, done.has(s.id) ? icon('check', 14, 3) : null),
    h('span', { class: 'grow' }, s.title, h('span', { class: 'small' }, done.has(s.id) ? 'Готово' : s.summary)), icon('right', 16, 2.5)));
}
function steps() {
  const route = chosenRoute(), done = marks('steps');
  return [backButton(), h('div', { class: 'tight' }, h('h1', {}, 'Шаги по порядку'), h('p', { class: 'muted' }, route.title)),
    h('ul', { class: 'rows' }, planSteps(route).map((s) => stepRow(s, done)))];
}
function part(view) {
  const route = chosenRoute(), s = plans.sections.find((x) => x.id === view.id), a = answerOf(route, s.id);
  const own = planSteps(route).filter((x) => x.section === s.id), done = marks('steps');
  const later = view.id === 'limits' ? (route.next || []).map((id) => allRoutes().find((r) => r.id === id)).filter(Boolean) : [];
  return [
    backButton(),
    h('div', { class: 'tight' }, h('p', { class: 'muted' }, s.title), h('h1', {}, a.title)),
    a.text ? h('p', {}, a.text) : null,
    a.items ? h('section', { class: 'box' }, h('ul', { class: 'list', style: 'margin-top: 0' }, fitted(a.items).map((t) => h('li', {}, textOf(t))))) : null,
    route.timeline && view.id !== 'work' ? block('Как не упустить время', h('dl', { class: 'timeline' }, fitted(route.timeline).map((t) => h('div', {}, h('dt', {}, t.time), h('dd', {}, t.text))))) : null,
    own.length ? h('div', { class: 'stack' }, h('h2', {}, 'Что сделать'), h('ul', { class: 'rows' }, own.map((x) => stepRow(x, done)))) : null,
    later.length ? h('div', { class: 'stack' }, h('h2', {}, route.nextTitle), h('ul', { class: 'rows' }, later.map((r) => h('li', {}, h('button', { class: 'row', onclick: () => go({ name: 'choose' }) }, h('span', { class: 'grow' }, r.title, h('span', { class: 'small' }, r.tagline)), icon('right', 16, 2.5)))))) : null,
  ];
}

// ---------- Шаг ----------
function step(view) {
  const s = plans.steps[view.id], isDone = marks('steps').has(view.id);
  return [
    backButton(),
    h('div', { class: 'tight' }, h('h1', {}, s.title), h('div', {}, statusTag(s.status))),
    h('p', {}, s.summary),
    factsBlock(s.facts),
    ...fitted(s.notes).map((n) => block(n.title, h('p', { class: 'gap' }, n.text))),
    s.example && fitted([s.example]).length ? exampleBlock(s.example) : null,
    block('Что делать', h('ol', { class: 'steps' }, fitted(s.how).map((t) => h('li', {}, h('span', {}, textOf(t)))))),
    fitted(s.docs).length ? stepDocs(fitted(s.docs).map((x) => x.id || x)) : null,
    s.open ? block('Что пока неясно', h('ul', { class: 'list' }, fitted(s.open).map((t) => h('li', {}, textOf(t))))) : null,
    sourcesBlock(s.sources),
    checkedNote(),
    h('button', { class: 'primary' + (isDone ? ' soft' : ''), onclick: () => { mark('steps', view.id, !isDone); if (isDone) render(window.scrollY); else back(); } }, isDone ? 'Вернуть в список дел' : 'Шаг готов'),
  ];
}
function stepDocs(ids) {
  const counter = h('p', { class: 'small', role: 'status' });
  const count = () => { const ready = marks('docs'); counter.textContent = `Собрано ${ids.filter((id) => ready.has(id)).length} из ${ids.length}. Нажмите на документ, чтобы узнать, что это и где взять.`; };
  count();
  return block('Документы', counter, h('ul', { class: 'docs' }, ids.map((id) => {
    const d = plans.docs[id];
    const box = h('input', { type: 'checkbox', 'aria-label': 'Готово: ' + d.title, onchange: () => { mark('docs', id, box.checked); count(); } });
    box.checked = marks('docs').has(id);
    return h('li', { class: 'doc' }, box, docButton(id, d.title, d.where));
  })));
}
function docButton(id, title, note) {
  return h('button', { class: 'open grow', onclick: () => go({ name: 'doc', id }) },
    h('span', { class: 'grow' }, h('span', { class: 'text' }, title), note ? h('span', { class: 'small', style: 'display: block' }, note) : null), icon('right', 16, 2.5));
}

// ---------- Документ ----------
function doc(view) {
  const d = plans.docs[view.id];
  return [
    backButton(),
    h('div', { class: 'tight' }, h('h1', {}, d.title), h('div', {}, statusTag(d.status))),
    block('Что это', h('p', { class: 'gap' }, d.what)),
    block('Где взять', h('p', { class: 'gap' }, d.where), d.link ? extLink(d.link.url, 'primary button', d.link.title) : null),
    d.how ? block('Подробнее', h('ul', { class: 'list' }, d.how.map((t) => h('li', {}, t)))) : null,
    d.example ? exampleBlock(d.example) : null,
    d.tips ? block('Обратите внимание', h('ul', { class: 'list' }, d.tips.map((t) => h('li', {}, t)))) : null,
    sourcesBlock(d.sources),
    checkedNote(),
  ];
}
function exampleBlock(e) {
  const copy = e.copy ? h('button', { class: 'quiet', onclick: async () => {
    try { await navigator.clipboard.writeText(e.lines.join('\n')); copy.textContent = 'Скопировано'; } catch { copy.textContent = 'Не получилось. Выделите текст вручную'; }
  } }, 'Скопировать образец') : null;
  return block(e.title, e.note ? h('p', { class: 'small' }, e.note) : null, h('div', { class: 'sample' }, e.lines.map((t) => h('p', {}, t))), copy);
}
