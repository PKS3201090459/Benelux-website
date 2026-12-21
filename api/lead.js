// Серверная функция Vercel: принимает заявку с сайта и создаёт карточку в Trello
// на доске «Benelux — Продажи (CRM)», в списке «1. Новая заявка» — по шаблону карточки лида с этой доски.
//
// Ключ и токен Trello НЕ хранятся в коде. Их задают в Vercel:
//   Project → Settings → Environment Variables
//     TRELLO_KEY      = API-ключ (trello.com/power-ups/admin → ваш Power-Up → API key)
//     TRELLO_TOKEN    = токен, выданный по ссылке «Токен» рядом с ключом
//     TRELLO_LIST_ID  = (необязательно) другой список для заявок
//     TRELLO_LABEL_ID = (необязательно) другая метка источника
//     ALLOWED_ORIGINS = (необязательно) свой домен, если появится, через запятую:
//                       https://benelux.kz,https://www.benelux.kz
// После добавления переменных сделайте Redeploy.

// Доска «Benelux — Продажи (CRM)» (ID не секретные):
// список «1. Новая заявка» и метка «Источник: Сайт / форма»
const DEFAULT_LIST_ID = '6b22e5a9ad09e50bd53cd056';
const DEFAULT_LABEL_ID = '6b22e5cfe5bd6fd976806643';

// Сайты, с которых принимаем заявки. Адрес самого деплоя добавляется автоматически.
const DEFAULT_ORIGINS = ['https://benelux-it.vercel.app'];

// Срок на карточке: ответить в течение 1 рабочего часа (на сайте обещаем «в течение часа в рабочее время»).
// Рабочее время — 09:00–19:00 по Актобе (UTC+5), как в правилах доски.
const ANSWER_WITHIN_MIN = 60;
const WORK_START = 9, WORK_END = 19, TZ_OFFSET_H = 5;

// Срок = сейчас + ANSWER_WITHIN_MIN рабочих минут. Заявка ночью → срок утром следующего дня.
function dueInWorkingTime(now = new Date()) {
  const H = 3600e3;
  const local = new Date(now.getTime() + TZ_OFFSET_H * H); // «местное» время в полях UTC
  const dayStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  let t = local.getTime();
  let left = ANSWER_WITHIN_MIN * 60e3;
  for (let day = dayStart; left > 0; day += 24 * H) {
    const open = day + WORK_START * H, close = day + WORK_END * H;
    if (t < open) t = open;
    if (t >= close) continue;
    const step = Math.min(left, close - t);
    t += step; left -= step;
  }
  return new Date(t - TZ_OFFSET_H * H);
}

// Человек тратит на форму больше пары секунд; бот отправляет мгновенно
const MIN_FILL_MS = 2500;

// Ограничения на размер полей и всего запроса
const LIMITS = { name: 80, phone: 30, service: 160, message: 1000, estimate: 120, source: 40 };
const MAX_BODY = 6000; // символов

const SOURCES = {
  contact: 'форма «Бесплатный разбор»',
  calc: 'калькулятор',
  'page-sites': 'страница «Сайты»',
  'page-apps': 'страница «Приложения»',
  'page-chatbots': 'страница «Чат-боты»',
  'page-aktobe': 'страница «Актобе»',
  'page-kostanay': 'страница «Костанай»',
};

// Ограничение частоты: не больше 5 заявок с одного IP за 10 минут.
// Работает в пределах одного «тёплого» экземпляра функции — это защита от простого спама.
// От настоящей атаки защищает правило в Vercel Firewall (см. README).
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear(); // не даём таблице расти бесконечно
  return list.length > 5;
}

// Убираем управляющие символы, нормализуем переносы и обрезаем длину
const plain = (s, max) => String(s ?? '')
  .replace(/\r\n?/g, '\n')
  .replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
  .replace(/\n{3,}/g, '\n\n')
  .trim()
  .slice(0, max);

// Для описания карточки дополнительно экранируем разметку Trello (ссылки, жирный, заголовки…)
const md = (s, max) => plain(s, max).replace(/[\\`*_{}\[\]()#+!<>|~]/g, c => '\\' + c);

// Для названия карточки — одна строка без символов разметки (ссылки, жирный и т. п. невозможны)
const oneLine = (s, max) => plain(s, max).replace(/[\\`*_{}\[\]()#+!<>|~]/g, '').replace(/\s+/g, ' ').trim();

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const allowed = new Set([
    ...DEFAULT_ORIGINS,
    ...String(process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
    host ? `https://${host}` : '',
  ]);
  // локальная разработка
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) && process.env.VERCEL_ENV !== 'production') return true;
  return allowed.has(origin);
}

const send = (res, code, json) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(code).json(json);
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { ok: false, error: 'method' });
  }

  // 1. Заявки принимаем только с нашего сайта
  if (!allowedOrigin(req)) return send(res, 403, { ok: false, error: 'origin' });

  // 2. Только JSON
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    return send(res, 415, { ok: false, error: 'type' });
  }

  // При вставке в Vercel к значению легко прилипают пробел, перенос строки или кавычки — убираем их
  const env = name => String(process.env[name] || '').trim().replace(/^["']|["']$/g, '');
  const key = env('TRELLO_KEY');
  const token = env('TRELLO_TOKEN');
  const idList = env('TRELLO_LIST_ID') || DEFAULT_LIST_ID;
  const idLabel = env('TRELLO_LABEL_ID') || DEFAULT_LABEL_ID;
  if (!key || !token) {
    console.error('Не заданы TRELLO_KEY / TRELLO_TOKEN');
    return send(res, 500, { ok: false, error: 'config' });
  }
  // Ключ и токен Trello состоят только из латинских букв и цифр. Сами значения в лог не пишем.
  if (!/^[A-Za-z0-9]+$/.test(key) || !/^[A-Za-z0-9]+$/.test(token)) {
    console.error(`TRELLO_KEY или TRELLO_TOKEN содержит лишние символы (длина ключа ${key.length}, токена ${token.length}). Проверьте значения в Vercel.`);
    return send(res, 500, { ok: false, error: 'config' });
  }

  // 3. Разбор и размер запроса
  let body = req.body;
  if (typeof body === 'string') {
    if (body.length > MAX_BODY) return send(res, 413, { ok: false, error: 'size' });
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { ok: false, error: 'invalid' });
  if (JSON.stringify(body).length > MAX_BODY) return send(res, 413, { ok: false, error: 'size' });

  const { name, phone, service, message, estimate, source, website, elapsed } = body;

  // 4. Ловушки для ботов: скрытое поле и слишком быстрая отправка.
  //    Отвечаем «ок», чтобы бот не понял, что его отсеяли.
  if (website) return send(res, 200, { ok: true });
  if (typeof elapsed === 'number' && elapsed < MIN_FILL_MS) return send(res, 200, { ok: true });

  // 5. Проверка полей
  const digits = String(phone ?? '').replace(/\D/g, '');
  const cleanName = oneLine(name, LIMITS.name);
  if (!cleanName || digits.length !== 11 || !/^[78]/.test(digits)) {
    return send(res, 400, { ok: false, error: 'invalid' });
  }

  // 6. Частота
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (tooMany(ip)) return send(res, 429, { ok: false, error: 'rate' });

  const d = '7' + digits.slice(1);
  const phonePretty = `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}`;
  const fmt = dt => dt.toLocaleString('ru-RU', { timeZone: 'Asia/Aqtobe', dateStyle: 'short', timeStyle: 'short' });
  const due = dueInWorkingTime();
  const when = fmt(new Date());
  const from = SOURCES[source] || 'сайт';
  const serviceLine = oneLine(service, LIMITS.service);

  // Название карточки по шаблону доски: «<Компания / имя> — <что хотят>»
  const cardName = `${cleanName} — ${serviceLine || 'заявка с сайта'}`;

  // Описание по шаблону карточки лида с доски «Benelux — Продажи (CRM)».
  // Что сайт не знает (компания, ЛПР, срок) — остаётся для заполнения после звонка.
  const desc = [
    `**Источник:** Сайт / форма — ${from}`,
    `**Контакт:** ${md(name, LIMITS.name)}, тел./WhatsApp: ${phonePretty} — https://wa.me/${d}`,
    `**Компания и сфера:** `,
    `**Задача клиента (своими словами):** ${md(message, LIMITS.message) || '—'}`,
    `**Тип услуги:** ${md(service, LIMITS.service) || '—'}`,
    `**Бюджет:** не назван${estimate ? ` / ориентир из калькулятора: ${md(estimate, LIMITS.estimate)}` : ''}`,
    `**Желаемый срок:** `,
    `**ЛПР (кто принимает решение):** `,
    `**Следующий шаг:** связаться с клиентом и провести бесплатный разбор задачи`,
    `**Дата повторного контакта:** ${fmt(due)} — срок (due) карточки`,
    `**Ответственный:** назначить участником карточки`,
    '',
    '---',
    `Заявка с сайта: ${when} (Актобе)`,
  ].join('\n');

  try {
    // Ключ и токен — в заголовке, а не в адресе: адреса запросов могут попадать в логи
    const r = await fetch('https://api.trello.com/1/cards', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `OAuth oauth_consumer_key="${key}", oauth_token="${token}"`,
      },
      body: JSON.stringify({
        idList,
        idLabels: [idLabel],
        name: cardName,
        desc,
        pos: 'top',
        due: due.toISOString(),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      // текст ответа Trello обрезаем: в логах не должно быть ничего лишнего
      console.error('Trello ответил', r.status, (await r.text()).slice(0, 200));
      return send(res, 502, { ok: false, error: 'trello' });
    }
    return send(res, 200, { ok: true });
  } catch (err) {
    // только тип ошибки и сетевой код — без текста, где мог бы оказаться заголовок с токеном
    console.error('Ошибка отправки в Trello', err?.name || 'error', err?.cause?.code || '');
    return send(res, 502, { ok: false, error: 'network' });
  }
}
