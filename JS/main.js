// ===== Настройки =====
// Адрес, куда формы отправляют заявку (функция Vercel api/lead.js).
// Ключ и токен Trello сюда не пишем никогда — они только в настройках Vercel.
const LEAD_ENDPOINT = '/api/lead';
const WA_NUMBER = '77029473930';
const track = (goal, params) => window.track && window.track(goal, params);

// ===== Мобильное меню =====
const burger = document.getElementById('burger');
const mnav = document.getElementById('mnav');
if (burger && mnav) {
  const setMenu = open => {
    mnav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    burger.textContent = open ? 'Закрыть' : 'Меню';
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.addEventListener('click', () => setMenu(!mnav.classList.contains('open')));
  mnav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  matchMedia('(min-width: 1041px)').addEventListener('change', e => { if (e.matches) setMenu(false); });
}

// ===== Фильтр проектов =====
const works = document.querySelector('.works');
const filterBtns = document.querySelectorAll('.filters button');
if (works) {
  // «Показать все проекты»: на компьютере сначала видно 3 проекта (на телефоне — лента, кнопка скрыта стилями)
  var moreBtn = document.querySelector('.works-more');
  if (moreBtn) moreBtn.addEventListener('click', () => {
    works.dataset.expanded = '1';
    works.classList.remove('collapsed');
    moreBtn.hidden = true;
  });
  filterBtns.forEach(btn => {
    const f = btn.dataset.f;
    const count = f === 'all' ? works.children.length : works.querySelectorAll(`[data-cat~="${f}"]`).length;
    btn.insertAdjacentHTML('beforeend', `<span>${count}</span>`);
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.setAttribute('aria-pressed', b === btn));
      works.querySelectorAll('.work').forEach(w => {
        w.hidden = !(f === 'all' || w.dataset.cat.split(' ').includes(f));
      });
      // при фильтре показываем все подходящие проекты; на «Все» — снова первые три
      works.classList.toggle('collapsed', f === 'all' && !works.dataset.expanded);
      if (moreBtn) moreBtn.hidden = f !== 'all' || !!works.dataset.expanded;
    });
  });
}

// ===== Плавающие кнопки прячутся, когда на экране форма =====
const floaters = document.querySelectorAll('.wa, .mbar');
const contact = document.getElementById('contact');
if (contact && floaters.length) {
  new IntersectionObserver(([e]) => floaters.forEach(f => f.classList.toggle('hide', e.isIntersecting)))
    .observe(contact);
}

// ===== Год в подвале =====
const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

// ===== Маска телефона +7 (___) ___-__-__ =====
function maskPhone(input) {
  input.addEventListener('input', () => {
    let d = input.value.replace(/\D/g, '');
    if (!d) { input.value = ''; return; }
    if (d.startsWith('8')) d = '7' + d.slice(1);
    if (!d.startsWith('7')) d = '7' + d;
    d = d.slice(0, 11);
    const p = [d.slice(1, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)];
    let out = '+7';
    if (p[0]) out += ' (' + p[0];
    if (p[0].length === 3) out += ')';
    if (p[1]) out += ' ' + p[1];
    if (p[2]) out += '-' + p[2];
    if (p[3]) out += '-' + p[3];
    input.value = out;
  });
}

// ===== Отправка заявки (общая для всех форм) =====
// Любая форма с атрибутом data-lead отправляется сюда.
// data-source — откуда заявка (contact, calc, page-sites …), попадает в карточку Trello и в аналитику.
window.sendLead = async function (data) {
  const res = await fetch(LEAD_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(res.status);
};

document.querySelectorAll('form[data-lead]').forEach(form => {
  const statusEl = form.querySelector('.status');
  const phone = form.elements.phone;
  if (phone) maskPhone(phone);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (data.website) return; // ловушка для ботов
    data.source = form.dataset.source || 'site';
    data.elapsed = Math.round(performance.now()); // сколько мс прошло с открытия страницы — защита от ботов
    if (form.extra) Object.assign(data, form.extra()); // калькулятор добавляет расчёт

    const fail = (msg, field) => {
      statusEl.className = 'status err';
      statusEl.textContent = msg;
      field.focus();
    };
    statusEl.className = 'status';
    if (!String(data.name || '').trim()) return fail('Как к вам обращаться?', form.elements.name);
    if (String(data.phone || '').replace(/\D/g, '').length !== 11) return fail('Проверьте номер телефона', phone);

    const btn = form.querySelector('button[type=submit]');
    const label = btn.firstElementChild;
    const was = label.textContent;
    btn.disabled = true;
    label.textContent = 'Отправляем…';
    try {
      await window.sendLead(data);
      form.reset();
      statusEl.className = 'status ok';
      statusEl.textContent = 'Заявка у нас. Перезвоним в течение часа в рабочее время';
      track('lead_submit', { source: data.source });
    } catch {
      statusEl.className = 'status err';
      statusEl.innerHTML = `Не получилось отправить. Позвоните <a href="tel:+${WA_NUMBER}">+7 702 947 39 30</a> или напишите в <a href="https://wa.me/${WA_NUMBER}">WhatsApp</a>`;
    } finally {
      btn.disabled = false;
      label.textContent = was;
    }
  });
});

// ===== Счётчики цифр в блоке «О нас» =====
// В HTML уже записаны итоговые значения — без JS и для поисковиков всё видно.
(function () {
  const nums = document.querySelectorAll('[data-count]');
  if (!nums.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const DURATION = 2200;
  const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  function run(el) {
    const target = Number(el.dataset.count);
    const suffix = el.dataset.suffix || '';
    const start = performance.now();
    const tick = now => {
      const t = Math.min(1, (now - start) / DURATION);
      el.textContent = Math.round(target * easeInOut(t)).toLocaleString('ru-RU') + suffix;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  nums.forEach(el => { el.textContent = '0' + (el.dataset.suffix || ''); });
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      obs.unobserve(e.target);
      e.target.querySelectorAll('[data-count]').forEach(run);
    });
  }, { threshold: 0.4 });
  document.querySelectorAll('.nums').forEach(block => obs.observe(block));
})();
