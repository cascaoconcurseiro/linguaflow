// Service Worker do Web App (Vercel) — estudo offline
// Estratégias: app shell pré-cacheado; network-first para código;
// navegação network-first com fallback pro shell; Supabase NUNCA é cacheado.
const CACHE_NAME = 'linguaflow-v3.0.70';

// URLs como o Vercel serve de verdade (via rewrites de vercel.json)
const APP_SHELL = [
  '/',
  '/js/core/app.js?v=3.0.70',
  '/css/globals.css?v=editorial-115',
  '/css/editorial.css?v=119',
  '/css/course-system.css?v=1.0.0',
  '/css/course-player.css?v=1.0.0',
  '/css/editorial-study.css?v=1',
  '/css/editorial-sections.css?v=1',
  '/css/editorial-home.css?v=1',
  '/css/admin.css',
  '/icons/coast-570.svg',
  '/manifest.webmanifest',
  '/icons/icon192.png',
  '/icons/icon512.png',
  '/icons/icon128.png'
];

// Pedido do dono (18/07): o banner "Atualizar" manda esta mensagem; o
// worker novo assume na hora e o controllerchange do app recarrega a página.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // addAll atômico falharia tudo se 1 URL der 404; cacheia um a um
      .then((cache) => Promise.allSettled(APP_SHELL.map((u) => cache.add(u))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.map((n) => (n !== CACHE_NAME ? caches.delete(n) : undefined)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Dados dinâmicos e escrita: sempre rede, nunca cache
  if (req.method !== 'GET') return;
  if (url.hostname.includes('supabase.co')) return;
  if (url.origin !== self.location.origin) return; // TTS/Google etc: deixa passar

  // Navegação (rotas do SPA): rede primeiro, fallback pro shell cacheado
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Código precisa ser coerente com o schema/RPC do deploy atual. Servir JS
  // antigo enquanto o HTML é novo causou INSERT direto em review_log (403)
  // mesmo depois da RPC atômica estar publicada. Online: rede primeiro;
  // offline: a última versão confirmada continua disponível.
  if (req.destination === 'script' || req.destination === 'style'
      || url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
    const normalizedPath = url.pathname.replace(
      /^\/(study|courses|course-practice|library|progress|stories|settings|fluency-check|reader|stats|leagues|admin)(?=\/(css|js|icons)\/)/,
      '',
    );
    const cacheKey = normalizedPath !== url.pathname ? `${normalizedPath}${url.search}` : req;
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(cacheKey, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(cacheKey)))
    );
    return;
  }

  // Imagens/manifest: stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetched = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetched;
    })
  );
});

// ── WEB PUSH (lembrete diário — opt-in nas Configurações) ────────────────────
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* payload não-JSON */ }
  const title = data.title || 'LinguaFlow';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Você tem revisões esperando.',
    tag: data.tag || 'linguaflow-reminder',
    icon: '/icons/icon192.png',
    badge: '/icons/icon128.png',
    data: { url: data.url || '/study' },
  }));
});

function safeNotificationTarget(rawTarget, origin) {
  let target = '/study';
  try {
    const requestedTarget = new URL(rawTarget || target, origin);
    if (requestedTarget.origin === origin) {
      target = `${requestedTarget.pathname}${requestedTarget.search}${requestedTarget.hash}`;
    }
  } catch { /* payload de push malformado usa o destino seguro */ }
  return target;
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = safeNotificationTarget(event.notification.data?.url, self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) client.navigate(target).catch(() => {});
          return;
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
