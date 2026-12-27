// dashboard/js/core/app.js — Núcleo do dashboard: roteador com renderização protegida contra tela antiga, sessão, tema, atualização da PWA e avisos.
import { renderHome } from '../ui/homeView.js';
import { bindViewStateAction, renderViewState } from '../ui/viewState.js';
import { db } from '../../../utils/db.js';
import { configureObservability, observe, observeError, startSpan } from '../../../utils/observability.js';
import { courseHashFor, parseRouteHash } from './routeHash.js';

const renderFluencyCheck = (...args) => import('../ui/fluencyCheckView.js').then((m) => m.renderFluencyCheck(...args));

const renderLibrary = (...args) => import('../ui/libraryView.js').then((m) => m.renderLibrary(...args));
const renderStudy = (...args) => import(`../ui/studyView.js?v=${CLIENT_BUILD}`).then((m) => m.renderStudy(...args));
const renderSettings = (...args) => import('../ui/settingsView.js').then((m) => m.renderSettings(...args));
const renderLeagues = (...args) => import('../ui/leaguesView.js').then((m) => m.renderLeagues(...args));
const renderStories = (...args) => import('../ui/storiesView.js').then((m) => m.renderStories(...args));
const renderReader = (...args) => import('../ui/readerView.js').then((m) => m.renderReader(...args));
const renderLogin = (...args) => import('../ui/loginView.js').then((m) => m.renderLogin(...args));
const renderStats = (...args) => import('../ui/statsView.js').then((m) => m.renderStats(...args));
const renderLearn = (...args) => import('../ui/learnView.js').then((m) => m.renderLearn(...args));
const renderProgress = (...args) => import('../ui/progressView.js').then((m) => m.renderProgress(...args));
const renderAdmin = (...args) => import('../ui/adminView.js').then((m) => m.renderAdmin(...args));
const renderCourses = (...args) => import('../ui/coursesView.js').then((m) => m.renderCourses(...args));
const renderCoursePractice = (...args) => import('../ui/coursePracticeView.js').then((m) => m.renderCoursePractice(...args));

const CLIENT_BUILD = '3.0.70';
configureObservability({
  serviceName: 'linguaflow-pwa',
  serviceVersion: CLIENT_BUILD,
  environment: typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'development' : 'production',
});
if (typeof window !== 'undefined' && !window.__lfObservabilityBound) {
  window.__lfObservabilityBound = true;
  window.__lfTelemetryBuffer = [];
  window.addEventListener('lf_observability', (ev) => {
    const detail = ev?.detail;
    if (!detail) return;
    window.__lfTelemetryBuffer.push(detail);
    if (window.__lfTelemetryBuffer.length > 100) window.__lfTelemetryBuffer.shift();
  });
}
// Rotas cujo render recebe os parâmetros de navegação (lição, modo, aba).
const ROUTES_WITH_PARAMS = new Set(['study', 'courses', 'course-practice', 'library', 'stories']);
// Rotas restauradas ao recarregar (hash da URL). O player volta para Cursos:
// a sessão parcial já foi salva ao sair e a lição precisa de parâmetros.
const RESTORABLE_ROUTES = new Set(['home', 'courses', 'library', 'progress', 'stories', 'settings', 'fluency-check']);
const DIRECT_PATH_ROUTES = new Set([...RESTORABLE_ROUTES, 'study', 'reader', 'stats', 'leagues', 'admin']);
const hashRouteFor = (route) => (route === 'course-practice' ? 'courses' : route);

// Purga caches de versões anteriores do PWA para impedir que clientes fiquem presos em assets defasados
if ('caches' in window) {
  caches.keys().then((names) => {
    const stale = names.filter((n) => n.startsWith('linguaflow-') && n !== `linguaflow-v${CLIENT_BUILD}`);
    if (stale.length > 0) Promise.all(stale.map((n) => caches.delete(n))).catch(() => {});
  }).catch(() => {});
}

// Uma versão antiga do PWA podia misturar HTML/app novo com db.js antigo.
// Antes de inicializar qualquer tela, elimina esse estado e recarrega uma vez.
if (db.reviewWriteMode !== 'rpc-atomic-v1' && 'caches' in window) {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith('linguaflow-')).map((name) => caches.delete(name)));
  window.location.replace(`${window.location.pathname}?lf_build=${CLIENT_BUILD}${window.location.hash}`);
  await new Promise(() => {});
}

// Register Service Worker for PWA (if not running as a Chrome Extension)
if ('serviceWorker' in navigator && (typeof location === 'undefined' || location.protocol !== 'chrome-extension:')) {
  let refreshingForWorker = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshingForWorker || !navigator.serviceWorker.controller) return;
    refreshingForWorker = true;
    window.location.reload();
  });
  // Pedido do dono (18/07): todos na MESMA versão. Quando um service worker
  // novo termina de instalar, um banner oferece "Atualizar" — o clique manda
  // SKIP_WAITING pro worker e o controllerchange acima recarrega a página.
  const promptUpdate = (worker) => {
    if (!worker || document.getElementById('lf-update-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'lf-update-banner';
    banner.setAttribute('role', 'status');
    banner.style.cssText = 'position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:100000;display:flex;gap:12px;align-items:center;padding:12px 16px;border-radius:14px;background:var(--color-surface,#fff);border:2px solid var(--color-primary,#58cc02);box-shadow:0 8px 30px rgba(0,0,0,.25);font:700 14px var(--font-main,sans-serif);color:var(--color-text,#333);max-width:92vw;';
    banner.innerHTML = `
      <span>Nova versão do LinguaFlow disponível</span>
      <button type="button" id="lf-update-now" style="min-height:44px;padding:8px 18px;border:0;border-radius:10px;background:var(--color-primary,#58cc02);color:#fff;font:800 14px inherit;cursor:pointer;">Atualizar</button>
      <button type="button" id="lf-update-later" aria-label="Depois" style="min-width:44px;min-height:44px;border:0;background:none;color:var(--color-text-light,#777);font-size:18px;cursor:pointer;">✕</button>`;
    document.body.appendChild(banner);
    document.getElementById('lf-update-now').addEventListener('click', () => {
      document.getElementById('lf-update-now').textContent = 'Atualizando…';
      worker.postMessage('SKIP_WAITING');
    });
    document.getElementById('lf-update-later').addEventListener('click', () => banner.remove());
  };

  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`sw.js?v=${CLIENT_BUILD}`, { updateViaCache: 'none' })
      .then(reg => {
        reg.update().catch(() => {});
        console.log('[SW] Registrado com sucesso:', reg.scope);
        // Worker novo já esperando (aba ficou aberta durante um deploy):
        // oferece o banner "Atualizar" sem interromper o estudo com reload forçado.
        if (reg.waiting && navigator.serviceWorker.controller) {
          promptUpdate(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const incoming = reg.installing;
          incoming?.addEventListener('statechange', () => {
            if (incoming.state === 'installed' && navigator.serviceWorker.controller) {
              promptUpdate(incoming);
            }
          });
        });
        // Checagem periódica: pega o deploy mesmo com a aba aberta há horas
        setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
      })
      .catch(err => console.error('[SW] Falha no registro:', err));
  });
}

class App {
  constructor() {
    this.root = document.getElementById('app-root');
    this.navBtns = document.querySelectorAll('.nav-btn');
    this.mobileNavBtns = document.querySelectorAll('.mobile-nav-btn[data-route], .mobile-more-menu [data-route]');
    this.profileMenuToggle = document.getElementById('profile-menu-toggle');
    this.profileMenu = document.getElementById('profile-menu');
    this.currentRoute = 'home';
    this.viewContainers = {}; // Armazena as telas já carregadas (DOM Caching)
    // Cada navegação e cada tentativa de render recebem uma época monotônica.
    // Views atuais não precisam conhecer o contrato: elas recebem proxies que
    // deixam de aceitar commits/efeitos assim que outra renderização assume.
    this.navigationEpoch = 0;
    this.renderEpoch = 0;
    this.activeRender = null;
    this.authResolved = false;
    this.isAuthenticated = false;
    this.db = db; // Expomos o db unificado (Supabase) para todas as views
    this._reportedErrors = new Set();
    
    this.themeToggleBtn = document.getElementById('theme-toggle-btn');
    this.focusHeader = document.getElementById('study-focus-header');
    this.focusMenu = document.getElementById('study-focus-menu');
    this.focusMenuToggle = document.getElementById('study-focus-menu-toggle');
    
    document.body.classList.add('lf-auth-pending');
    this.init();
  }

  reportUnexpectedError(source, error) {
    const baseName = error?.name || 'Error';
    const shortMsg = String(error?.message || '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/[^a-zA-Z0-9_.:/ -]/g, '')
      .trim()
      .slice(0, 60);
    const name = shortMsg ? `${baseName}:${shortMsg}` : baseName;
    const key = `${source}:${name}:${this.currentRoute}`;
    if (this._reportedErrors.has(key)) return;
    this._reportedErrors.add(key);
    this.db.reportClientError(source, name, this.currentRoute, CLIENT_BUILD);
    observeError(error, { source, route: this.currentRoute, appVersion: CLIENT_BUILD });
  }

  async init() {
    this.clientBuild = CLIENT_BUILD;
    window.addEventListener('error', event => this.reportUnexpectedError('window.error', event.error));
    window.addEventListener('unhandledrejection', event => this.reportUnexpectedError('window.rejection', event.reason));
    // Falha de LEITURA não pode virar "lista vazia" silenciosa (auditoria):
    // avisa o usuário uma vez a cada 30s, sem spam.
    window.addEventListener('lf_read_error', () => {
      const now = Date.now();
      if (this._lastReadErrorToast && now - this._lastReadErrorToast < 30000) return;
      this._lastReadErrorToast = now;
      this.showToast?.('Falha de conexão ao carregar dados — a tela pode estar incompleta.', 'error');
    });
    // Hash editado ou link #rota na mesma página: troca de tela sem recarregar.
    window.addEventListener('hashchange', () => {
      const { route: hashRoute, params } = parseRouteHash(window.location.hash);
      if (!RESTORABLE_ROUTES.has(hashRoute)) return;
      if (hashRoute !== hashRouteFor(this.currentRoute)) this.navigate(hashRoute, params);
      else if (this.currentRoute === 'courses' && window.location.hash.slice(1) !== courseHashFor(this.routeParams)) this.navigate('courses', params);
    });
    // Setup Navigation Listeners
    this.navBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const route = e.currentTarget.dataset.route;
        if(route) this.navigate(route, route === 'stories' ? { history: true } : {});
      });
    });
    this.mobileNavBtns.forEach(btn => btn.addEventListener('click', (event) => {
      const route = event.currentTarget.dataset.route;
      if (route) this.navigate(route, route === 'stories' ? { history: true } : {});
    }));
    this.profileMenuToggle?.addEventListener('click', (event) => {
      event.stopPropagation();
      const open = this.profileMenu?.hidden !== false;
      this.setProfileMenuOpen(open);
    });
    document.addEventListener('click', event => {
      if (!event.target.closest('.profile-menu-wrap')) this.setProfileMenuOpen(false);
    });
    this.profileMenu?.addEventListener('click', event => {
      const route = event.target.closest('[data-route]')?.dataset.route;
      if (route) {
        this.setProfileMenuOpen(false);
        this.navigate(route);
      }
    });
    this.profileMenu?.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        this.setProfileMenuOpen(false, true);
        return;
      }
      this.handleMenuKeydown(event, this.profileMenu);
    });
    this.setupFocusShell();
    // BFCache/restauração de aba pode preservar classes do <body>. Antes de
    // qualquer await de autenticação, normalize o shell para a rota inicial.
    this.syncShellForRoute(this.currentRoute);

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => this.logout());
    }

    // --- Theme Logic ---
    const savedTheme = localStorage.getItem('lf_theme') || 'light';
    this.setTheme(savedTheme);

    document.getElementById('topbar-search-btn')?.addEventListener('click', () => {
      this.navigate('library');
      setTimeout(() => document.getElementById('library-search')?.focus(), 0);
    });

    // Tema e configurações continuam disponíveis no menu do perfil, sem
    // competir visualmente com as quatro áreas principais do produto.
    if (this.themeToggleBtn) {
      this.themeToggleBtn.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        this.setTheme(currentTheme === 'light' ? 'dark' : 'light');
        this.setProfileMenuOpen(false);
      });
    }

    // Check auth
    let isAuthenticated = false;
    try {
      isAuthenticated = await db.checkSession();
    } catch (err) {
      console.warn('[App] Erro ao verificar sessão, assumindo deslogado:', err);
    }
    this.authResolved = true;
    this.isAuthenticated = isAuthenticated;

    // Auto-logout no caso do token expirar (401)
    window.addEventListener('lf_auth_expired', () => {
      this._clearClientSessionState();
      this.setAuthenticated(false);
      this.navigate('login');
    });

    // Feedback explícito de rede no PWA
    window.addEventListener('offline', () => {
      this.showToast?.('Você está sem conexão. Algumas ações aguardam internet.', 'error');
    });
    window.addEventListener('online', () => {
      this.showToast?.('Conexão restaurada.', 'success');
    });

    // Escuta mensagens do service worker (palavra salva no player / sessão expirada)
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg.type === 'AUTH_EXPIRED') {
          this._clearClientSessionState();
          this.setAuthenticated(false);
          this.navigate('login');
        } else if (this.isAuthenticated && (msg.type === 'REFRESH_DASHBOARD' || msg.type === 'WORD_SAVED')) {
          this.updateGlobalStats().catch(() => {});
          // Se a view ativa for home ou library, força re-render
          if (this.currentRoute === 'home' || this.currentRoute === 'library') {
            const container = this.viewContainers[this.currentRoute];
            if (container) this.renderRouteView(this.currentRoute, container);
          }
        }
      });
    }

    if (!isAuthenticated) {
      this.navigate('login');
    } else {
      this.onAuthenticated();
      // Rota inicial: hash tem precedência; fallback para pathname (ex: Web Push /study)
      const { route: hashRoute, params: hashParams } = parseRouteHash(window.location.hash);
      const pathRoute = (window.location.pathname || '').replace(/^\/+|\/+$/g, '').split('/')[0];
      if (RESTORABLE_ROUTES.has(hashRoute)) this.navigate(hashRoute, hashParams);
      else if (RESTORABLE_ROUTES.has(pathRoute) || DIRECT_PATH_ROUTES.has(pathRoute)) this.navigate(pathRoute);
      else this.navigate('home');
    }

    // Só revele o shell depois que navigate() instalou a primeira tela.
    // A classe também nasce no HTML, evitando o flash anterior ao carregamento
    // deste módulo em conexões ou computadores mais lentos.
    requestAnimationFrame(() => {
      document.body.classList.remove('lf-auth-pending');
    });
  }

  async updateGlobalStats() {
    try {
      const dueCards = await db.getCardsDue(50, false);
      const count = Array.isArray(dueCards) ? dueCards.length : 0;
      this.updateFocusStatus(count);
    } catch {
      // Falha de rede ou modo offline mantém o estado atual de forma resiliente
    }
  }

  setupFocusShell() {
    document.getElementById('study-focus-exit')?.addEventListener('click', () => {
      this.navigate('home');
    });
    this.focusMenuToggle?.addEventListener('click', (event) => {
      event.stopPropagation();
      const willOpen = this.focusMenu?.hidden !== false;
      this.setFocusMenuOpen(willOpen);
    });
    this.focusMenu?.addEventListener('click', (event) => {
      const route = event.target.closest('[data-focus-route]')?.dataset.focusRoute;
      if (!route) return;
      this.setFocusMenuOpen(false);
      this.navigate(route);
    });
    document.addEventListener('click', (event) => {
      if (!this.focusMenu?.hidden && !event.target.closest('.study-focus-menu-wrap')) {
        this.setFocusMenuOpen(false);
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !this.focusMenu?.hidden) {
        this.setFocusMenuOpen(false, true);
      }
    });
    this.focusMenu?.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') this.handleMenuKeydown(event, this.focusMenu);
    });
  }

  handleMenuKeydown(event, menu) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = [...menu.querySelectorAll('[role="menuitem"]:not([hidden])')];
    if (!items.length) return;
    event.preventDefault();
    const current = Math.max(0, items.indexOf(document.activeElement));
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
        : event.key === 'ArrowDown' ? (current + 1) % items.length
          : (current - 1 + items.length) % items.length;
    items[next].focus();
  }

  setFocusMenuOpen(open, restoreFocus = false) {
    if (!this.focusMenu || !this.focusMenuToggle) return;
    this.focusMenu.hidden = !open;
    this.focusMenuToggle.setAttribute('aria-expanded', String(open));
    if (open) this.focusMenu.querySelector('[role="menuitem"]')?.focus();
    else if (restoreFocus) this.focusMenuToggle.focus();
  }

  // A entrada "Administração" só existe para quem a RLS reconhece como admin (admin_users);
  // para os demais usuários o item continua oculto e o servidor recusa qualquer RPC admin.
  async revealAdminEntry() {
    const item = document.getElementById('profile-admin-item');
    if (!item) return;
    const isAdmin = await db.isAdmin().catch(() => false);
    if (!isAdmin) return;
    item.hidden = false;
    db.adminAlertSummary().then((summary) => {
      const pending = (summary?.reports_new || 0) + (summary?.pin_locked ? 1 : 0) + (summary?.errors_1h > 10 ? 1 : 0);
      if (!summary?.admin || !pending) return;
      item.textContent = `Administração (${pending})`;
      item.setAttribute('aria-label', `Administração, ${pending} pendência(s): ${summary.reports_new} relato(s) novo(s)${summary.pin_locked ? ', painel bloqueado' : ''}${summary.errors_1h > 10 ? ', muitos erros na última hora' : ''}`);
    }).catch(() => {});
    if (!item.dataset.adminBound) {
      item.dataset.adminBound = '1';
      item.addEventListener('click', () => {
        this.setProfileMenuOpen(false);
        if (db._getAdminSessionToken()) this.navigate('admin');
        else this.navigate('settings', { adminPin: true });
      });
    }
  }

  setProfileMenuOpen(open, restoreFocus = false) {
    if (!this.profileMenu || !this.profileMenuToggle) return;
    this.profileMenu.hidden = !open;
    this.profileMenuToggle.setAttribute('aria-expanded', String(open));
    if (open) this.profileMenu.querySelector('[role="menuitem"]')?.focus();
    else if (restoreFocus) this.profileMenuToggle.focus();
  }

  updateFocusStatus(progress = null) {
    const status = document.getElementById('study-focus-status');
    const track = document.getElementById('study-focus-track');
    if (!status || !track) return;

    if (progress && typeof progress === 'object') {
      this._focusProgressBound = true;
      const total = Math.max(0, Number(progress.total) || 0);
      const remaining = Math.max(0, Number(progress.remaining) || 0);
      const completed = Math.max(0, Number.isFinite(Number(progress.completed))
        ? Number(progress.completed)
        : total - remaining);
      const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
      status.textContent = total > 0
        ? `${Math.min(completed, total)} de ${total} concluídos`
        : 'Um card por vez';
      track.style.setProperty('--study-progress', `${percent}%`);
      track.setAttribute('aria-valuenow', String(percent));
      track.setAttribute('aria-valuetext', total > 0
        ? `${Math.min(completed, total)} de ${total} cards concluídos; ${remaining} restantes`
        : 'Sessão iniciada');
      return;
    }

    // Uma atualização global de pendências não deve sobrescrever o progresso
    // fino que a view de estudo já passou a publicar card a card.
    if (this.currentRoute === 'study' && this._focusProgressBound) return;
    const count = Number.isFinite(Number(progress)) ? Number(progress) : 0;
    status.textContent = count > 0
      ? `${count} ${count === 1 ? 'revisão pendente' : 'revisões pendentes'}`
      : 'Um card por vez';
    track.style.setProperty('--study-progress', '0%');
    track.setAttribute('aria-valuenow', '0');
    track.setAttribute('aria-valuetext', count > 0 ? `${count} revisões pendentes` : 'Sessão iniciada');
  }

  syncShellForRoute(route) {
    const focus = route === 'study' || route === 'course-practice';
    document.body.classList.toggle('lf-auth-route', route === 'login');
    document.body.classList.toggle('lf-focus-mode', focus);
    // O player de cursos tem cabeçalho próprio; o do Estudo só aparece no Estudo.
    if (this.focusHeader) this.focusHeader.hidden = route !== 'study';
    if (!focus) this.setFocusMenuOpen(false);
    this.setProfileMenuOpen(false);
    if (focus) {
      this._focusProgressBound = false;
      this.updateFocusStatus(null);
    } else {
      this._focusProgressBound = false;
    }
    // Cada experiência começa no topo do seu próprio scroll. Isso também
    // impede que a posição longa da sessão contamine Home/Config ao sair.
    if (this.root) this.root.scrollTop = 0;
  }

  // Navegação interna de Cursos: empilha a seção no histórico (voltar/recarregar restauram).
  syncCourseHash(params) {
    this.routeParams = params;
    const target = `#${courseHashFor(params)}`;
    if (window.location.hash !== target) {
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${target}`);
    }
  }

  navigate(route, params = {}) {
    // A rota de jogos e a antiga rota Aprender foram aposentadas. Bookmarks antigos continuam seguros,
    // mas redirecionam diretamente para Histórias.
    if (route === 'game' || route === 'learn') {
      route = 'stories';
      params = {};
    }
    // Toda rota de produto exige uma sessão confirmada. Esta guarda central
    // evita que atalhos, navegação móvel ou eventos tardios abram views
    // autenticadas depois de logout/expiração.
    if (this.authResolved && !this.isAuthenticated && route !== 'login') {
      route = 'login';
      params = {};
    }
    // Onda 9 (auditoria de bugs) + Resiliência: views que abrem recursos (ex.: AudioContext
    // do Jogo, timers de debounce) liberam antes de trocar de rota.
    this._runCleanups();
    this.navigationEpoch += 1;
    this.currentRoute = route;
    const hashRoute = hashRouteFor(route);
    // Cursos guarda a seção no hash; a prática mantém o hash de onde veio.
    const targetHash = route === 'courses' ? courseHashFor(params) : hashRoute;
    if (RESTORABLE_ROUTES.has(hashRoute) && route !== 'course-practice' && window.location.hash !== `#${targetHash}`) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${targetHash}`);
    }
    observe('navigation.start', { route, navigationEpoch: this.navigationEpoch });
    this.routeParams = params || {};
    this.syncShellForRoute(route);
    const routeTitles = {
      home: 'Hoje', courses: 'Cursos', 'course-practice': 'Prática',
      library: 'O Cofre', progress: 'Progresso',
      study: 'Sessão de estudo', stories: 'Histórias', reader: 'Leitor',
      stats: 'Estatísticas', leagues: 'Ligas', settings: 'Configurações', login: 'Entrar',
      'fluency-check': 'Check de comunicação',
    };
    document.title = `${routeTitles[route] || 'LinguaFlow'} · LinguaFlow`;

    // Update active state on buttons
    const learnRoutes = new Set(['learn', 'stories', 'reader']);
    const progressRoutes = new Set(['progress', 'fluency-check', 'stats', 'leagues']);
    this.navBtns.forEach(btn => {
      const active = btn.dataset.route === route
        || (btn.dataset.navGroup === 'learn' && learnRoutes.has(route))
        || (btn.dataset.navGroup === 'progress' && progressRoutes.has(route));
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    this.mobileNavBtns.forEach(btn => {
      const active = btn.dataset.route === route
        || (btn.dataset.navGroup === 'learn' && learnRoutes.has(route))
        || (btn.dataset.navGroup === 'progress' && progressRoutes.has(route));
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    // Ocultar todas as telas (views) carregadas
    for (let key in this.viewContainers) {
      this.viewContainers[key].style.display = 'none';
    }

    // Verifica se a tela (view) já existe no cache
    let targetContainer = this.viewContainers[route];

    if (!targetContainer) {
      // Primeira vez abrindo esta tela: cria um container vazio e mostra o loading
      targetContainer = document.createElement('div');
      targetContainer.style.width = '100%';
      targetContainer.style.height = '100%';
      targetContainer.style.display = 'block';
      
      targetContainer.innerHTML = `
        <div class="lf-route-skeleton" role="status" aria-live="polite" aria-busy="true" aria-label="Carregando ${routeTitles[route] || 'tela'}">
          <div class="lf-skeleton-block lf-skeleton-block--title"></div>
          <div class="lf-skeleton-block lf-skeleton-block--line"></div>
          <div class="lf-skeleton-block lf-skeleton-block--line lf-skeleton-block--short"></div>
          <span class="sr-only">Carregando ${routeTitles[route] || 'tela'}…</span>
        </div>
      `;
      
      this.root.appendChild(targetContainer);
      this.viewContainers[route] = targetContainer;
    } else {
      // Tela já existe no cache: mostra instantaneamente com os dados antigos
      targetContainer.style.display = 'block';
    }
    targetContainer.tabIndex = -1;
    targetContainer.focus({ preventScroll: true });

    // Chama o render para desenhar (se for a primeira vez) ou atualizar "por baixo dos panos"
    this.renderRouteView(route, targetContainer, this.routeParams);
  }

  // Views com recursos que precisam ser liberados ao sair (ex.: AudioContext
  // do Jogo) registram uma função aqui; navigate() a chama automaticamente
  // antes de trocar de rota.
  onLeaveView(fn) {
    this.registerCleanup(fn);
  }

  // Registra callbacks de limpeza que serão executados na próxima navegação
  // ou descarte de ciclo de vida da view.
  registerCleanup(fn) {
    if (typeof fn !== 'function') return;
    if (!this._cleanups) this._cleanups = new Set();
    this._cleanups.add(fn);
  }

  _runCleanups() {
    if (this._cleanups) {
      for (const fn of this._cleanups) {
        try { fn(); } catch (e) { console.warn('[App] Erro na limpeza da view anterior:', e); }
      }
      this._cleanups.clear();
    }
  }

  renderRouteView(route, container, params = {}) {
    const renderers = {
      login: renderLogin,
      home: renderHome,
      library: renderLibrary,
      study: renderStudy,
      settings: renderSettings,
      leagues: renderLeagues,
      stories: renderStories,
      reader: renderReader,
      stats: renderStats,
      learn: renderLearn,
      progress: renderProgress,
      courses: renderCourses,
      'course-practice': renderCoursePractice,
      'fluency-check': renderFluencyCheck,
      admin: renderAdmin,
    };
    const renderer = renderers[route] || renderHome;
    const span = startSpan(`route.${route}`, { route });
    container.classList.add('lf-route-container', 'lf-route-loading');
    container.setAttribute('aria-busy', 'true');
    this.activeRender?.controller.abort('render-superseded');
    const controller = new AbortController();
    const context = Object.freeze({
      navigationEpoch: this.navigationEpoch,
      renderEpoch: ++this.renderEpoch,
      route,
      container,
      controller,
      signal: controller.signal,
    });
    this.activeRender = context;

    const guardedContainer = this.createGuardedContainer(container, context);
    const guardedApp = this.createGuardedApp(context);
    try {
      const result = ROUTES_WITH_PARAMS.has(route)
        ? renderer(guardedContainer, guardedApp, params)
        : renderer(guardedContainer, guardedApp);
      // Várias views são async, mas historicamente renderRouteView não as
      // aguardava. Mantemos isso e absorvemos rejeições obsoletas; uma falha da
      // view atual continua visível no console e na telemetria do cliente.
      Promise.resolve(result).catch((error) => {
        if (!this.isRenderCurrent(context)) return;
        console.error(`[App] Falha ao renderizar ${route}:`, error);
        this.reportUnexpectedError(`render.${route}`, error);
        this.renderRouteFailure(context);
      }).finally(() => {
        if (!this.isRenderCurrent(context)) return;
        container.classList.remove('lf-route-loading');
        container.classList.add('lf-route-enter');
        container.removeAttribute('aria-busy');
        span.end('ok');
        observe('navigation.ready', { route });
      });
    } catch (error) {
      if (!this.isRenderCurrent(context)) return;
      console.error(`[App] Falha ao renderizar ${route}:`, error);
      this.reportUnexpectedError(`render.${route}`, error);
      this.renderRouteFailure(context);
      span.end('error', { error: error?.name || 'Error' });
    }
  }

  renderRouteFailure(context) {
    if (!this.isRenderCurrent(context)) return;
    context.container.removeAttribute('aria-busy');
    context.container.innerHTML = renderViewState({
      kind: 'error',
      title: 'Não foi possível abrir esta tela',
      message: 'Seus dados continuam seguros. Verifique a conexão e tente novamente.',
      actionLabel: 'Tentar novamente',
      actionId: 'btn-route-retry',
    });
    bindViewStateAction(context.container, 'btn-route-retry', () => {
      if (this.isRenderCurrent(context)) {
        this.renderRouteView(context.route, context.container, this.routeParams || {});
      }
    });
  }

  isRenderCurrent(context) {
    return !!context
      && this.activeRender === context
      && this.navigationEpoch === context.navigationEpoch
      && this.currentRoute === context.route
      && this.viewContainers[context.route] === context.container;
  }

  createGuardedContainer(container, context) {
    const app = this;
    const rejectStaleCommit = () => {
      throw new DOMException('Renderização substituída por uma mais recente.', 'AbortError');
    };
    const mutationMethods = new Set([
      'append', 'appendChild', 'prepend', 'replaceChildren', 'replaceWith',
      'insertAdjacentElement', 'insertAdjacentHTML', 'insertAdjacentText',
      'setAttribute', 'removeAttribute', 'toggleAttribute',
    ]);

    return new Proxy(container, {
      get(target, property) {
        const value = Reflect.get(target, property, target);
        if (typeof value !== 'function') return value;
        if (mutationMethods.has(property)) {
          return (...args) => {
            if (!app.isRenderCurrent(context)) return rejectStaleCommit();
            return Reflect.apply(value, target, args);
          };
        }
        return value.bind(target);
      },
      set(target, property, value) {
        if (!app.isRenderCurrent(context)) return rejectStaleCommit();
        return Reflect.set(target, property, value, target);
      },
    });
  }

  createGuardedApp(context) {
    const app = this;
    const effectMethods = new Set(['navigate', 'logout', 'showToast', 'onLeaveView', 'registerCleanup', 'updateFocusStatus', 'setAuthenticated']);
    return new Proxy(this, {
      get(target, property) {
        // Contrato opt-in para views novas: permite cancelar fetches/trabalho
        // pesado e conferir validade sem alterar as assinaturas existentes.
        if (property === 'renderSignal') return context.signal;
        if (property === 'isCurrentRender') return () => app.isRenderCurrent(context);
        const value = Reflect.get(target, property, target);
        if (typeof value !== 'function') return value;
        if (effectMethods.has(property)) {
          return (...args) => app.isRenderCurrent(context)
            ? Reflect.apply(value, target, args)
            : undefined;
        }
        return value.bind(target);
      },
    });
  }

  onAuthenticated() {
    this.updateGlobalStats().catch(e => console.warn('[App] Erro ao atualizar stats:', e));
    db.ensureUserStats().catch(() => {});
    import('../ui/systemNotice.js').then((m) => m.showSystemNotice(db)).catch(() => {});
    // Sincroniza preferências de TTS do Supabase para localStorage (lidas por tts.js/studyView/readerView)
    db.getSettings(['lf_tts_lang', 'lf_tts_speed']).then((s) => {
      try {
        if (s?.lf_tts_lang) localStorage.setItem('lf_tts_lang', s.lf_tts_lang);
        if (s?.lf_tts_speed) localStorage.setItem('lf_tts_speed', s.lf_tts_speed);
      } catch { /* silent */ }
    }).catch(() => {});
    this.revealAdminEntry();
  }

  _clearClientSessionState() {
    Object.values(this.viewContainers || {}).forEach((el) => el?.remove?.());
    this.viewContainers = {};
    const adminItem = document.getElementById('profile-admin-item');
    if (adminItem) {
      adminItem.hidden = true;
      adminItem.textContent = 'Administração';
      adminItem.removeAttribute('aria-label');
    }
    try {
      localStorage.removeItem('lf_saved_stories');
      localStorage.removeItem('lf_reader_texts');
      sessionStorage.removeItem('lf_admin_token');
    } catch { /* storage indisponível */ }
  }

  async logout() {
    try {
      await db.logout();
    } finally {
      this._clearClientSessionState();
      this.setAuthenticated(false);
      this.navigate('login');
    }
  }

  setAuthenticated(value) {
    this.authResolved = true;
    this.isAuthenticated = value === true;
    document.body.classList.remove('lf-auth-pending');
  }

  // Preferência: 'light', 'dark' ou 'system' (segue o sistema operacional).
  setTheme(theme) {
    const preference = ['light', 'dark', 'system'].includes(theme) ? theme : 'light';
    this.themePreference = preference;
    if (!this._systemThemeQuery && window.matchMedia) {
      this._systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
      this._systemThemeQuery.addEventListener?.('change', () => {
        if (this.themePreference === 'system') this.setTheme('system');
      });
    }
    const dark = preference === 'dark' || (preference === 'system' && Boolean(this._systemThemeQuery?.matches));
    if (dark) {
      document.documentElement.setAttribute('data-theme', 'dark');
      if (this.themeToggleBtn) this.themeToggleBtn.textContent = 'Usar tema claro';
    } else {
      document.documentElement.removeAttribute('data-theme');
      if (this.themeToggleBtn) this.themeToggleBtn.textContent = 'Usar tema escuro';
    }
    localStorage.setItem('lf_theme', preference);
  }

  // Global Toast function
  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    container.setAttribute('aria-label', 'Notificações');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    toast.setAttribute('aria-atomic', 'true');
    
    // basic styling for now
    toast.style.backgroundColor = type === 'error' ? '#ff4b4b' : '#333';
    toast.style.color = '#fff';
    toast.style.padding = '12px 24px';
    toast.style.borderRadius = '8px';
    toast.style.fontWeight = '700';
    toast.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
    
    container.appendChild(toast);
    
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }
}

// Bootstrap app (module scripts are deferred, DOM is ready)
window.app = new App();
