// Подбор под пользователя. Правила те же, что в data/check_library.py и в поле matching файла library.json.
function createMatcher(lib) {
  const questions = Object.fromEntries(lib.questions.map((q) => [q.id, q]));

  function matches(when, answers) {
    if (!when || !when.length) return true;
    return when.some((group) => Object.entries(group).every(([id, allowed]) => questionOk(id, allowed, answers)));
  }

  function questionOk(id, allowed, answers) {
    if (!matches(questions[id].when, answers)) return false; // вопрос не задавали
    const answer = answers[id];
    if (answer === undefined || answer === null) return true; // пропустил: ничего не прячем
    return [].concat(answer).some((value) => allowed.includes(value));
  }

  // Срочные карточки показываем только по прямому ответу, чтобы не пугать зря
  // Так же подбираем варианты переезда: нужен прямой ответ на каждый вопрос из условия
  const strict = (when, answers) => (when || []).some((group) =>
    matches([group], answers) && Object.keys(group).every((id) => answers[id] !== undefined && answers[id] !== null));
  const fits = (card, answers) => (card.urgent ? strict(card.when, answers) : matches(card.when, answers));

  const expand = (items = [], sets) => items.flatMap((item) => (item.set ? sets[item.set] : [item]));

  return {
    matches,
    fits,
    strict,
    applicable: (answers) => lib.questions.filter((q) => matches(q.when, answers)),
    cardsFor: (answers) => lib.cards.filter((c) => fits(c, answers)).sort((a, b) => a.priority - b.priority),
    docs: (card) => expand(card.docs, lib.docSets),
    prices: (card) => expand(card.prices, lib.priceSets),
  };
}
if (typeof module !== 'undefined') module.exports = { createMatcher };
