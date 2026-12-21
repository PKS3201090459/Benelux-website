// ===== Подсчёт заявок =====
// Google Analytics 4 — ID взят со старого сайта.
// Яндекс Метрика — создайте счётчик на metrika.yandex.ru (с Вебвизором)
// и впишите его номер в YM_ID. Пока YM_ID = null, Метрика не подключается.
//
// Цели, которые считаются автоматически (заведите такие же в Метрике как «JavaScript-событие»):
//   lead_submit      — отправлена заявка (форма внизу или калькулятор), параметр source
//   calc_result      — человек получил расчёт в калькуляторе
//   whatsapp_click   — нажал на WhatsApp
//   phone_click      — нажал на номер телефона
const GA_ID = 'G-LQ0NDC5FB7';
const YM_ID = null; // например 98765432

(function () {
  // Google Analytics
  if (GA_ID) {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', GA_ID);
  }

  // Яндекс Метрика
  if (YM_ID) {
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      k = e.createElement(t); a = e.getElementsByTagName(t)[0];
      k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');
    ym(YM_ID, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: true });
  }

  // Общая функция: track('lead_submit', { source: 'calc' })
  window.track = function (goal, params) {
    try { if (window.gtag) gtag('event', goal, params || {}); } catch (e) {}
    try { if (YM_ID && window.ym) ym(YM_ID, 'reachGoal', goal, params || {}); } catch (e) {}
  };

  // Клики по WhatsApp и телефону — на любой странице
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    const where = a.dataset.where || a.closest('[id]')?.id || 'page';
    if (href.startsWith('https://wa.me')) track('whatsapp_click', { where });
    else if (href.startsWith('tel:')) track('phone_click', { where });
  });
})();
