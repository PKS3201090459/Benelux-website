// ===== Калькулятор стоимости =====
// Цены и сроки — из прайс-листа Benelux (декабрь 2026). Меняйте здесь, вёрстка подстроится сама.
// Формат варианта: [код, название, срок, цена от, пояснение]

const KINDS = {
  site: {
    label: 'Сайт',
    tiers: [
      ['landing', 'Лендинг', '5–10 дней', 300000, 'Одна страница под товар или услугу'],
      ['card', 'Сайт-визитка', '1,5–2 недели', 380000, '3–5 страниц: о компании, услуги, контакты'],
      ['corp', 'Корпоративный сайт', '3–4 недели', 650000, 'До 15 страниц, удобная админ-панель'],
      ['shop', 'Интернет-магазин', '4–6 недель', 950000, 'Каталог, корзина, оплата Kaspi и картой'],
      ['service', 'Веб-сервис, личный кабинет, CRM', 'от 6 недель', 1500000, 'Сложная логика, роли пользователей, интеграции'],
    ],
    extras: ['logo', 'seo', 'ads', 'maps', 'support'],
  },
  app: {
    label: 'Приложение',
    tiers: [
      ['mvp', 'MVP, простое приложение', '3–4 недели', 600000, 'До 7 экранов, проверка идеи на рынке'],
      ['full', 'Приложение для iOS и Android', '5–8 недель', 1000000, 'Сервер, вход, онлайн-оплата, push-уведомления'],
      ['complex', 'Сложное приложение', 'от 3 месяцев', 2500000, 'Маркетплейс, доставка, чат, карты'],
    ],
    extras: ['logo', 'publish', 'support'],
    note: 'Аккаунты разработчика оплачиваются отдельно: Apple — $99 в год, Google — $25 один раз',
  },
  bot: {
    label: 'Чат-бот',
    tiers: [
      ['simple', 'Простой бот', '1–3 дня', 75000, 'Меню, ответы на частые вопросы, приём заявок'],
      ['sales', 'Бот для продаж и записи', '1–2 недели', 190000, 'Каталог, онлайн-запись, оплата, админ-панель'],
      ['ai', 'ИИ-бот', '1–2 недели', 290000, 'Отвечает клиентам по базе знаний компании'],
      ['integr', 'Бот с интеграциями', '2–3 недели', 330000, 'CRM, 1С, Google Таблицы'],
    ],
    extras: ['support'],
    note: 'Оплата ИИ-сервисов и WhatsApp Business API — отдельно, по тарифам провайдеров',
  },
  pc: {
    label: 'Программа для ПК',
    tiers: [
      ['simple', 'Простая программа', '1–2 недели', 290000, 'Одна задача: отчёты, обработка файлов, расчёты'],
      ['acc', 'Учёт и автоматизация', '3–6 недель', 800000, 'Программа с базой данных под ваши процессы'],
      ['complex', 'Сложная система', 'от 2 месяцев', 1500000, 'Несколько пользователей, сервер, интеграции'],
    ],
    extras: ['support'],
  },
};

const EXTRAS = {
  logo: ['Логотип', 60000],
  seo: ['Базовая SEO-оптимизация', 50000],
  ads: ['Настройка контекстной рекламы', 90000],
  maps: ['Карточка в 2ГИС, Google и Яндекс Картах', 20000],
  publish: ['Публикация в App Store и Google Play', 50000],
  support: ['Техподдержка после запуска', 25000, 'month'],
};

const WA = '77029473930';
const money = n => n.toLocaleString('ru-RU').replace(/\s/g, '\u00a0') + '\u00a0₸'; // неразрывные пробелы: сумма не рвётся на две строки

const root = document.getElementById('calc');
if (root) initCalc(root);

function initCalc(root) {
  const kindBox = root.querySelector('[data-group="kind"]');
  const tierBox = root.querySelector('[data-group="tier"]');
  const extraBox = root.querySelector('[data-group="extra"]');
  const sumEl = root.querySelector('.calc-sum');
  const termEl = root.querySelector('.calc-term');
  const linesEl = root.querySelector('.calc-lines');
  const noteEl = root.querySelector('.calc-note');
  const waLink = root.querySelector('.calc-wa');
  const payEl = root.querySelector('.calc-pay');
  const budgetLink = root.querySelector('.calc-budget');
  const form = root.querySelector('form');

  const params = new URLSearchParams(location.search);
  const state = { kind: KINDS[params.get('calc')] ? params.get('calc') : 'site', tier: null, extras: new Set() };
  let tracked = false;

  const row = (type, name, value, checked, title, term, price, hint) => `
    <label class="opt">
      <input type="${type}" name="${name}" value="${value}" ${checked ? 'checked' : ''}>
      <span class="opt-name">${title}${hint ? `<small>${hint}</small>` : ''}</span>
      <span class="t">${term || ''}</span>
      <span class="p">${price}</span>
    </label>`;

  function renderKinds() {
    // первый шаг — сегментный переключатель в одну строку, без цен (цены — в таблице услуг и в вариантах)
    kindBox.innerHTML = Object.entries(KINDS).map(([k, v]) =>
      `<label class="seg"><input type="radio" name="kind" value="${k}" ${k === state.kind ? 'checked' : ''}><span>${v.label}</span></label>`
    ).join('');
  }
  function renderTiers() {
    const k = KINDS[state.kind];
    if (!k.tiers.some(t => t[0] === state.tier)) state.tier = k.tiers[0][0];
    tierBox.innerHTML = k.tiers.map(([code, title, term, price, hint]) =>
      row('radio', 'tier', code, code === state.tier, title, term, 'от ' + money(price), hint)
    ).join('');
  }
  function renderExtras() {
    const k = KINDS[state.kind];
    [...state.extras].forEach(x => { if (!k.extras.includes(x)) state.extras.delete(x); });
    extraBox.innerHTML = k.extras.map(x => {
      const [title, price, per] = EXTRAS[x];
      return row('checkbox', 'extra', x, state.extras.has(x), title, per ? 'в месяц' : '', (per ? '' : '+ ') + 'от ' + money(price));
    }).join('');
  }

  function summary() {
    const k = KINDS[state.kind];
    const t = k.tiers.find(x => x[0] === state.tier);
    let once = t[3], monthly = 0;
    const lines = [[`${k.label}: ${t[1]}`, t[2], money(t[3])]];
    state.extras.forEach(x => {
      const [title, price, per] = EXTRAS[x];
      if (per) monthly += price; else once += price;
      lines.push([title, per ? 'в месяц' : '', money(price)]);
    });
    return { k, t, once, monthly, lines };
  }

  function update() {
    const s = summary();
    sumEl.textContent = 'от ' + money(s.once);
    termEl.textContent = 'Срок: ' + s.t[2] + (s.monthly ? ` · поддержка от ${money(s.monthly)} в месяц` : '');
    linesEl.innerHTML = s.lines.map(([a, b, c]) =>
      `<li class="est"><span>${a}</span><span class="t">${b}</span><span class="p">${c}</span></li>`).join('');
    const base = 'Стартовые цены по прайсу. Итоговую сумму фиксируем в договоре';
    noteEl.textContent = s.k.note ? s.k.note + '. ' + base : base;

    // как платить: половина на старте, остальное после сдачи
    const half = Math.round(s.once / 2 / 1000) * 1000;
    payEl.innerHTML =
      `<span>Старт — <b>от ${money(half)}</b>, остальное после сдачи</span>` +
      `<span>Цена фиксируется в договоре · гарантия на ошибки · можно в рассрочку</span>`;

    const text = `Здравствуйте! Расчёт с сайта:\n${s.lines.map(l => '— ' + l[0] + (l[2] ? ` (от ${l[2]}${l[1] === 'в месяц' ? ' в месяц' : ''})` : '')).join('\n')}\nОриентир: от ${money(s.once)}. Хочу точную смету.`;
    waLink.href = `https://wa.me/${WA}?text=${encodeURIComponent(text)}`;
    const btext = `Здравствуйте! Расчёт с сайта: ${s.k.label} — ${s.t[1]}, ориентир от ${money(s.once)}. Это выше моего бюджета — подберите вариант подешевле.`;
    budgetLink.href = `https://wa.me/${WA}?text=${encodeURIComponent(btext)}`;
  }

  root.addEventListener('change', e => {
    const el = e.target;
    if (el.name === 'kind') { state.kind = el.value; renderTiers(); renderExtras(); }
    else if (el.name === 'tier') state.tier = el.value;
    else if (el.name === 'extra') el.checked ? state.extras.add(el.value) : state.extras.delete(el.value);
    else return;
    update();
    if (!tracked) { tracked = true; window.track && window.track('calc_result', { kind: state.kind }); }
  });

  // калькулятор добавляет расчёт к заявке (см. main.js)
  form.extra = () => {
    const s = summary();
    return {
      service: `Калькулятор: ${s.k.label} — ${s.t[1]}`,
      message: s.lines.map(l => `${l[0]}: от ${l[2]}${l[1] === 'в месяц' ? ' в месяц' : ''}`).join('; '),
      estimate: 'от ' + money(s.once) + (s.monthly ? ` + ${money(s.monthly)} в месяц` : ''),
    };
  };

  renderKinds(); renderTiers(); renderExtras(); update();
}
