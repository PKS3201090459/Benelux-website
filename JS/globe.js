// 3D-глобус для раздела «Работаем по всему Казахстану».
// Основан на библиотеке cobe (MIT, файл JS/vendor/cobe.js), без React и сборки.
import createGlobe from './vendor/cobe.js';

// ===== Данные =====
const OFFICES = [
  { name: 'Актобе', lat: 50.28, lng: 57.17, side: 'left' },
  { name: 'Костанай', lat: 53.21, lng: 63.63 },
];
// Города, с которыми работаем онлайн (точки на глобусе)
const CITIES = [
  { name: 'Астана', lat: 51.17, lng: 71.43 },
  { name: 'Алматы', lat: 43.24, lng: 76.89 },
  { name: 'Шымкент', lat: 42.32, lng: 69.59 },
  { name: 'Атырау', lat: 47.11, lng: 51.92 },
  { name: 'Караганда', lat: 49.81, lng: 73.09 },
  { name: 'Павлодар', lat: 52.29, lng: 76.97 },
  { name: 'Усть-Каменогорск', lat: 49.95, lng: 82.61 },
  { name: 'Уральск', lat: 51.23, lng: 51.37 },
];
// Дуги: из какого офиса в какой город
const ROUTES = [
  [0, 1], [0, 'Атырау'], [0, 'Уральск'], [0, 'Шымкент'],
  [1, 'Астана'], [1, 'Павлодар'], [1, 'Караганда'], [1, 'Алматы'], [1, 'Усть-Каменогорск'],
];

// Фирменные цвета (0..1)
const LIME = [0.584, 0.706, 0.082];   // #95B415
const ORANGE = [0.839, 0.569, 0.075]; // #D69113

// ===== Геометрия (та же, что считает cobe на видеокарте) =====
const R = 0.8;                 // cobe рисует сферу на 0.8 от половины холста
const ALT = 0.04;              // подписи чуть над поверхностью
const CENTER_LNG = 66.5;       // Казахстан — к зрителю
const THETA = 0.8;             // наклон: центр страны (~48° с.ш.) по центру
const SCALE = 1.9;             // приближение к Казахстану, края шара растворяются

const facingPhi = lng => (3 * Math.PI) / 2 - (lng * Math.PI) / 180;
const BASE_PHI = facingPhi(CENTER_LNG);
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = t => t * t * (3 - 2 * t);

function toCartesian(lat, lng) {
  const la = (lat * Math.PI) / 180;
  const lo = (lng * Math.PI) / 180 - Math.PI;
  const c = Math.cos(la);
  return [-c * Math.cos(lo), Math.sin(la), c * Math.sin(lo)];
}
function project([x, y, z], phi, theta) {
  const cp = Math.cos(phi), sp = Math.sin(phi), ct = Math.cos(theta), st = Math.sin(theta);
  const r = R * SCALE * (1 + ALT);
  const sx = (cp * x + sp * z) * r;
  const sy = (sp * st * x + ct * y - cp * st * z) * r;
  return { x: (sx + 1) / 2, y: (1 - sy) / 2, depth: -sp * ct * x + st * y + cp * ct * z };
}

// ===== Запуск =====
const box = document.getElementById('kzGlobe');
if (box) init(box);

function init(box) {
  const host = box.querySelector('.kz-canvas');
  const pinsLayer = box.querySelector('.kz-pins');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // подписи городов
  // подписываем только офисы; остальные города — точки и дуги на самом глобусе
  const all = OFFICES.map(c => ({ ...c, office: true })).map(c => {
    const el = document.createElement('span');
    el.className = 'kz-pin' + (c.office ? ' office' : '') + (c.side === 'left' ? ' left' : '');
    el.innerHTML = `<b>${c.name}</b>`;
    pinsLayer.appendChild(el);
    return { ...c, v: toCartesian(c.lat, c.lng), el };
  });

  const byName = name => (typeof name === 'number' ? OFFICES[name] : CITIES.find(c => c.name === name));
  const arcs = ROUTES.map(([a, b]) => {
    const from = byName(a), to = byName(b);
    return { from: [from.lat, from.lng], to: [to.lat, to.lng] };
  });

  const canvas = document.createElement('canvas');
  host.appendChild(canvas);

  const state = { size: 0, phi: BASE_PHI, offset: 0, velocity: 0, dragging: false, lastX: 0, onScreen: false };
  let globe = null, raf = 0, last = 0;

  function build() {
    const size = Math.round(box.clientWidth);
    if (!size || size === state.size) return;
    state.size = size;
    if (globe) {
      globe.update({ width: size, height: size });
    } else {
      try {
        globe = createGlobe(canvas, {
          devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          width: size, height: size,
          phi: state.phi, theta: THETA, scale: SCALE,
          dark: 1, diffuse: 1.2,
          mapSamples: size < 420 ? 14000 : 20000,
          mapBrightness: 4,
          baseColor: [0.2, 0.2, 0.19],
          markerColor: LIME,
          glowColor: [0.1, 0.1, 0.095],
          markers: [
            ...OFFICES.map(c => ({ location: [c.lat, c.lng], size: 0.03 })),
            ...CITIES.map(c => ({ location: [c.lat, c.lng], size: 0.014, color: [0.75, 0.74, 0.7] })),
          ],
          markerElevation: 0.01,
          arcs, arcColor: ORANGE, arcWidth: 0.5, arcHeight: 0.08,
        });
        // cobe без WebGL отдаёт «пустой» глобус — проверяем контекст
        if (!(canvas.getContext('webgl2') || canvas.getContext('webgl'))) throw new Error('no webgl');
      } catch {
        globe = null;
        box.classList.add('no-gl');
      }
    }
    place();
    kick();
  }

  function place() {
    const d = state.size;
    for (const c of all) {
      const p = project(c.v, state.phi, THETA);
      const vis = smooth(clamp01((p.depth - 0.05) / 0.25));
      c.el.style.opacity = vis.toFixed(2);
      c.el.style.transform = `translate3d(${(p.x * d).toFixed(1)}px,${(p.y * d).toFixed(1)}px,0)`;
    }
  }

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;

    // перетаскивание с плавным возвратом к Казахстану
    if (!state.dragging) {
      if (Math.abs(state.velocity) > 1e-4) {
        state.offset += state.velocity * dt * 60;
        state.velocity *= Math.pow(0.9, dt * 60);
      } else {
        state.velocity = 0;
        state.offset *= reduced ? 0 : Math.pow(0.04, dt); // мягко возвращаемся
      }
    }
    state.phi = BASE_PHI + state.offset;

    globe?.update({ phi: state.phi, theta: THETA });
    place();

    if (state.onScreen && !document.hidden && (state.dragging || Math.abs(state.velocity) > 1e-4 || Math.abs(state.offset) > 1e-3)) {
      raf = requestAnimationFrame(frame);
    } else last = 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  // перетаскивание мышью/пальцем по горизонтали
  box.addEventListener('pointerdown', e => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    state.dragging = true; state.lastX = e.clientX; state.velocity = 0;
    box.setPointerCapture(e.pointerId);
    box.classList.add('grabbing');
    kick();
  });
  box.addEventListener('pointermove', e => {
    if (!state.dragging) return;
    const delta = ((e.clientX - state.lastX) / Math.max(state.size, 1)) * Math.PI / SCALE;
    state.lastX = e.clientX;
    state.offset = Math.max(-0.9, Math.min(0.9, state.offset + delta));
    state.velocity = delta;
  });
  const release = () => { state.dragging = false; box.classList.remove('grabbing'); kick(); };
  box.addEventListener('pointerup', release);
  box.addEventListener('pointercancel', release);

  // работаем только когда глобус на экране
  new IntersectionObserver(([entry]) => {
    state.onScreen = entry.isIntersecting;
    kick();
  }).observe(box);
  document.addEventListener('visibilitychange', kick);
  new ResizeObserver(build).observe(box);
  build();

  // cobe подгружает карту чуть позже — дорисовываем пару кадров
  [150, 600, 1500].forEach(ms => setTimeout(kick, ms));
}
