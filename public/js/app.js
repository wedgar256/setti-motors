/* Ssetti Motors — application boot, state, hash router, theme and global actions */

import { api } from './api.js';
import { openAuthModal } from './auth.js';
import { DEFAULT_FILTERS, renderHome } from './home.js';
import { renderCarDetail, renderUpdates } from './car.js';
import { accountPage, cartPage, checkoutPage, wishlistPage } from './account.js';
import {
  adminCarFormPage,
  adminCarsPage,
  adminDashboard,
  adminInquiriesPage,
  adminOrdersPage,
  adminUpdatesPage,
} from './admin.js';
import { errorBlock, loadingBlock } from './components.js';
import { esc, icon, initials, toast } from './utils.js';
import { greetingFor } from './greeting.js';

const THEME_KEY = 'ssetti-theme-pref';
const GREETING_KEY = 'ssetti-greeting-kind';
const GREETING_STORAGE_TTL = { new: 24 * 60 * 60 * 1000, login: 6 * 60 * 60 * 1000 };

const HOME_SECTION_ROUTES = {
  cars: 'cars',
  finance: 'finance',
  import: 'import',
  sell: 'sell',
  contact: 'contact',
  why: 'why',
  reviews: 'reviews',
};

const NAV_FOR_ROUTE = {
  home: 'home',
  cars: 'cars',
  finance: 'finance',
  import: 'import',
  sell: 'sell',
  contact: 'contact',
  updates: 'updates',
  car: 'cars',
};

const state = {
  user: null,
  favorites: new Set(),
  cart: [],
  cars: [],
  recentUpdates: [],
  config: {},
  stockCount: 0,
  filters: { ...DEFAULT_FILTERS },
  financePrice: 68500000,
  route: { name: 'home' },
  greetingKind: null,
};

let booted = false;
let renderSeq = 0;

/* ------------------------------------------------------------------ */
/* Routing                                                             */
/* ------------------------------------------------------------------ */

function parseRoute() {
  let raw = location.hash.replace(/^#/, '');
  if (!raw || raw === '/') raw = '/home';
  if (!raw.startsWith('/')) raw = `/${raw}`;
  const pathPart = raw.split('?')[0];
  let segs;
  try {
    segs = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return { name: 'notfound' };
  }
  const [head, ...rest] = segs;
  if (!head || head === 'home') return { name: 'home' };
  if (HOME_SECTION_ROUTES[head]) return { name: head, section: HOME_SECTION_ROUTES[head] };
  if (head === 'updates') return { name: 'updates' };
  if (head === 'car') {
    const id = Number(rest[0]);
    if (Number.isInteger(id) && id > 0) return { name: 'car', id };
    return { name: 'notfound' };
  }
  if (['wishlist', 'cart', 'checkout', 'account'].includes(head)) return { name: head };
  if (head === 'admin') {
    if (rest.length === 0) return { name: 'admin' };
    if (rest[0] === 'cars') {
      if (rest.length === 1) return { name: 'admin-cars' };
      if (rest.length === 2 && rest[1] === 'new') return { name: 'admin-car-new' };
      if (rest.length === 3 && rest[2] === 'edit') {
        const id = Number(rest[1]);
        if (Number.isInteger(id) && id > 0) return { name: 'admin-car-edit', id };
      }
    }
    if (rest.length === 1 && ['updates', 'inquiries', 'orders'].includes(rest[0])) {
      return { name: `admin-${rest[0]}` };
    }
    return { name: 'notfound' };
  }
  return { name: 'notfound' };
}

function updateNav(route) {
  const active = NAV_FOR_ROUTE[route.name] || '';
  document.querySelectorAll('#nav > a[data-nav]').forEach((link) => {
    const on = link.dataset.nav === active;
    link.classList.toggle('active', on);
    if (on) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function renderNotFound(root) {
  root.innerHTML = `
    <section class="subpage-section">
      <div class="container narrow">
        <div class="card signin-panel">
          <div class="big-icon">${icon('search')}</div>
          <h2>Page not found</h2>
          <p>The page you're looking for doesn't exist or may have moved. Try the showroom instead.</p>
          <a class="btn btn-gold" href="#/home">Back to home</a>
          <a class="btn btn-outline" href="#/cars">Browse cars for sale</a>
        </div>
      </div>
    </section>`;
}

/* ------------------------------------------------------------------ */
/* Session + header                                                    */
/* ------------------------------------------------------------------ */

async function syncSession() {
  const [boot, carsRes] = await Promise.all([api.get('/api/bootstrap'), api.get('/api/cars')]);
  state.user = boot.user || null;
  state.favorites = new Set(boot.favorites || []);
  state.cart = boot.cart || [];
  state.config = boot.config || {};
  state.recentUpdates = boot.recentUpdates || [];
  state.cars = carsRes.cars || [];
  state.stockCount = boot.stockCount ?? state.cars.length;
  updateHeader();
  return state;
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function updateHeader() {
  const favCount = state.favorites.size;
  const cartCount = state.cart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  setText('favCount', String(favCount));
  setText('cartCount', String(cartCount));
  setText('mobileFavCount', String(favCount));
  setText('mobileCartCount', String(cartCount));

  const authArea = document.getElementById('authArea');
  if (authArea) {
    if (state.user) {
      const admin = state.user.role === 'admin';
      authArea.innerHTML = `
        <a class="user-chip" href="${admin ? '#/admin' : '#/account'}" title="Open your ${admin ? 'admin dashboard' : 'account'}">
          <span class="avatar">${esc(initials(state.user.name))}</span>
          <span class="user-chip-name">${esc(state.user.name)}</span>
        </a>
        <button class="icon-btn" type="button" data-action="logout" title="Sign out" aria-label="Sign out">${icon('logout')}</button>`;
    } else {
      authArea.innerHTML = '<button class="btn btn-outline btn-sm" type="button" data-action="open-auth">Sign in</button>';
    }
  }

  const mobileAccount = document.getElementById('mobileAccountLink');
  if (mobileAccount) {
    if (!state.user) {
      mobileAccount.textContent = 'Sign in / Register';
      mobileAccount.setAttribute('href', '#/account');
    } else if (state.user.role === 'admin') {
      mobileAccount.textContent = 'Admin dashboard';
      mobileAccount.setAttribute('href', '#/admin');
    } else {
      mobileAccount.textContent = 'My account';
      mobileAccount.setAttribute('href', '#/account');
    }
  }
  const mobileAdmin = document.getElementById('mobileAdminLink');
  if (mobileAdmin) mobileAdmin.hidden = state.user?.role !== 'admin';
  const mobileAuth = document.getElementById('mobileAuthBtn');
  if (mobileAuth) mobileAuth.hidden = Boolean(state.user);
  const mobileLogout = document.getElementById('mobileLogoutBtn');
  if (mobileLogout) mobileLogout.hidden = !state.user;

  const favBtn = document.getElementById('favBtn');
  if (favBtn) favBtn.title = `Saved cars (${favCount})`;
  const cartBtn = document.getElementById('cartBtn');
  if (cartBtn) cartBtn.title = `Cart (${cartCount})`;
}

/* ------------------------------------------------------------------ */
/* Greeting memory (new account vs. fresh login vs. welcome back)      */
/* ------------------------------------------------------------------ */

function rememberGreetingKind(user, kind) {
  const resolved = kind === 'login' ? 'login' : 'new';
  state.greetingKind = resolved;
  try {
    sessionStorage.setItem(
      GREETING_KEY,
      JSON.stringify({
        userId: user?.id ?? null,
        kind: resolved,
        until: Date.now() + GREETING_STORAGE_TTL[resolved],
      }),
    );
  } catch {
    /* sessionStorage unavailable — the in-memory greeting still works */
  }
}

function restoreGreetingKind() {
  state.greetingKind = null;
  if (!state.user) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(GREETING_KEY) || 'null');
    if (
      saved &&
      saved.userId === state.user.id &&
      ['new', 'login', 'returning'].includes(saved.kind) &&
      Number(saved.until) > Date.now()
    ) {
      state.greetingKind = saved.kind;
      return;
    }
  } catch {
    /* fall through to the account's login history */
  }
  state.greetingKind = Number(state.user.loginCount) > 1 ? 'returning' : 'new';
}

function forgetGreetingKind() {
  state.greetingKind = null;
  try {
    sessionStorage.removeItem(GREETING_KEY);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Auth flows                                                          */
/* ------------------------------------------------------------------ */

function openAuth({ mode = 'login', message = '', pendingAction = null } = {}) {
  openAuthModal(state, ctxBase, { mode, message, pendingAction });
}

async function onAuthComplete(user, pendingAction, mode) {
  const kind = mode === 'register' ? 'new' : 'login';
  rememberGreetingKind(user, kind);
  toast(greetingFor(user, { kind }).toast, 'success');
  if (typeof pendingAction === 'function') {
    await pendingAction();
    return;
  }
  await renderRoute({ scroll: false, quiet: true });
}

async function handleLogout() {
  try {
    await api.post('/api/auth/logout');
  } catch {
    /* clear local state below even if the request fails */
  }
  try {
    await syncSession();
  } catch {
    state.user = null;
    state.favorites = new Set();
    state.cart = [];
    updateHeader();
  }
  forgetGreetingKind();
  toast('You have been signed out.');
  const name = state.route?.name || 'home';
  const onHome = !location.hash || ['#', '#/', '#/home'].includes(location.hash);
  const needsAuth = ['wishlist', 'cart', 'checkout', 'account'].includes(name) || name === 'admin' || name.startsWith('admin-');
  if (needsAuth) {
    if (onHome) renderRoute({ scroll: false, quiet: true });
    else location.hash = '#/home';
  } else {
    renderRoute({ scroll: false, quiet: true });
  }
}

/* ------------------------------------------------------------------ */
/* Favorites + cart actions                                            */
/* ------------------------------------------------------------------ */

function refreshFavoriteButtons(carId) {
  const saved = state.favorites.has(carId);
  document.querySelectorAll(`[data-action="toggle-fav"][data-id="${carId}"]`).forEach((btn) => {
    if (btn.classList.contains('fav-heart')) {
      btn.classList.toggle('saved', saved);
      btn.textContent = saved ? '♥' : '♡';
      btn.setAttribute('aria-pressed', String(saved));
      btn.title = saved ? 'Remove from saved cars' : 'Save this car';
    } else if (btn.hasAttribute('data-fav-btn')) {
      const ico = btn.querySelector('[data-fav-icon]');
      const text = btn.querySelector('[data-fav-text]');
      btn.classList.toggle('saved', saved);
      btn.setAttribute('aria-pressed', String(saved));
      if (ico) ico.textContent = saved ? '♥' : '♡';
      if (text) text.textContent = saved ? 'Saved' : 'Save';
    }
  });
}

async function toggleFavorite(carId) {
  if (!Number.isInteger(carId) || carId <= 0) return;
  if (!state.user) {
    openAuth({
      mode: 'login',
      message: 'Sign in to save cars to your wishlist and see them on any device.',
      pendingAction: () => toggleFavorite(carId),
    });
    return;
  }
  const saved = state.favorites.has(carId);
  try {
    const data = saved ? await api.del(`/api/favorites/${carId}`) : await api.post('/api/favorites', { carId });
    state.favorites = new Set(data.favorites || []);
  } catch (err) {
    toast(err.message || 'Could not update your saved cars. Please try again.', 'error');
    return;
  }
  updateHeader();
  toast(saved ? 'Removed from your saved cars.' : 'Saved to your wishlist ♥', saved ? 'info' : 'success');
  const routeName = state.route?.name;
  const hiddenByFilter = routeName === 'home' && state.filters.cat === '__fav' && !state.favorites.has(carId);
  if (routeName === 'wishlist' || routeName === 'account' || hiddenByFilter) {
    renderRoute({ scroll: false, quiet: true });
    return;
  }
  refreshFavoriteButtons(carId);
}

function updateCartButtonsInPlace() {
  const ids = new Set(state.cart.map((item) => item.car.id));
  document.querySelectorAll('[data-action="add-to-cart"][data-id]').forEach((btn) => {
    if (ids.has(Number(btn.dataset.id))) {
      btn.dataset.action = 'go-cart';
      btn.textContent = 'In Cart ✓';
    }
  });
}

async function addToCart(carId) {
  if (!Number.isInteger(carId) || carId <= 0) return false;
  if (!state.user) {
    openAuth({
      mode: 'login',
      message: 'Sign in to add cars to your cart and send a reservation request.',
      pendingAction: () => addToCart(carId),
    });
    return false;
  }
  try {
    const data = await api.post('/api/cart', { carId });
    state.cart = data.cart || [];
    updateHeader();
    updateCartButtonsInPlace();
    toast(
      data.added ? 'Added to your cart.' : 'This car is already in your cart.',
      data.added ? 'success' : 'info',
    );
    return true;
  } catch (err) {
    toast(err.message || 'Could not add this car to your cart.', 'error');
    return false;
  }
}

async function buyNow(carId) {
  if (!Number.isInteger(carId) || carId <= 0) return;
  if (!state.user) {
    openAuth({
      mode: 'login',
      message: 'Sign in to reserve this car — you can confirm your details at checkout.',
      pendingAction: () => buyNow(carId),
    });
    return;
  }
  if (state.cart.some((item) => item.car.id === carId)) {
    if (location.hash === '#/checkout') renderRoute({ scroll: false, quiet: true });
    else location.hash = '#/checkout';
    return;
  }
  const ok = await addToCart(carId);
  if (ok) location.hash = '#/checkout';
}

/* ------------------------------------------------------------------ */
/* Render pipeline                                                     */
/* ------------------------------------------------------------------ */

const ctxBase = {
  openAuth: (opts = {}) => openAuth(opts),
  syncSession,
  updateHeader,
  refresh: (opts = {}) => renderRoute({ scroll: false, quiet: true, ...opts }),
  onAuthComplete,
};

function makeCtx(isActive, quiet) {
  return { ...ctxBase, isActive, quiet: Boolean(quiet) };
}

async function renderRoute({ scroll = true, quiet = false } = {}) {
  const seq = ++renderSeq;
  const route = parseRoute();
  state.route = route;
  const root = document.getElementById('app');
  const isAdminRoute = route.name === 'admin' || route.name.startsWith('admin-');
  document.body.classList.toggle('admin-mode', isAdminRoute);
  updateNav(route);
  closeMobileNav();
  const ctx = makeCtx(() => seq === renderSeq, quiet);

  try {
    switch (route.name) {
      case 'home':
      case 'cars':
      case 'finance':
      case 'import':
      case 'sell':
      case 'contact':
      case 'why':
      case 'reviews':
        renderHome(root, state, ctx);
        break;
      case 'updates':
        await renderUpdates(root, state, ctx);
        break;
      case 'car':
        await renderCarDetail(root, state, ctx, route.id);
        break;
      case 'wishlist':
        wishlistPage(root, state, ctx);
        break;
      case 'cart':
        cartPage(root, state, ctx);
        break;
      case 'checkout':
        checkoutPage(root, state, ctx);
        break;
      case 'account':
        await accountPage(root, state, ctx);
        break;
      case 'admin':
        await adminDashboard(root, state, ctx);
        break;
      case 'admin-cars':
        await adminCarsPage(root, state, ctx);
        break;
      case 'admin-car-new':
        await adminCarFormPage(root, state, ctx, null);
        break;
      case 'admin-car-edit':
        await adminCarFormPage(root, state, ctx, route.id);
        break;
      case 'admin-updates':
        await adminUpdatesPage(root, state, ctx);
        break;
      case 'admin-inquiries':
        await adminInquiriesPage(root, state, ctx);
        break;
      case 'admin-orders':
        await adminOrdersPage(root, state, ctx);
        break;
      default:
        renderNotFound(root);
    }
  } catch (err) {
    console.error(err);
    if (seq === renderSeq) root.innerHTML = errorBlock(err.message || 'Something went wrong. Please try again.');
    return;
  }
  if (seq !== renderSeq) return;

  if (scroll) {
    if (HOME_SECTION_ROUTES[route.name]) {
      const target = document.getElementById(HOME_SECTION_ROUTES[route.name]);
      if (target) {
        requestAnimationFrame(() => {
          if (seq !== renderSeq) return;
          target.scrollIntoView({ behavior: 'auto', block: 'start' });
        });
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }
}

async function startApp({ scroll = true } = {}) {
  const root = document.getElementById('app');
  root.innerHTML = loadingBlock('Loading Ssetti Motors…');
  try {
    await syncSession();
    restoreGreetingKind();
    booted = true;
  } catch (err) {
    root.innerHTML = errorBlock(
      err.message || 'Could not reach the server. Make sure the server is running and refresh the page.',
    );
    return;
  }
  await renderRoute({ scroll });
}

/* ------------------------------------------------------------------ */
/* Theme + static UI                                                   */
/* ------------------------------------------------------------------ */

function getThemePref() {
  try {
    const pref = localStorage.getItem(THEME_KEY);
    if (['light', 'dark', 'system'].includes(pref)) return pref;
  } catch {
    /* storage unavailable (private mode etc.) */
  }
  return 'system';
}

function applyTheme(pref) {
  const choice = ['light', 'dark', 'system'].includes(pref) ? pref : 'system';
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* ignore */
  }
  const dark =
    choice === 'dark' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.themePref = choice;
  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    const on = btn.dataset.themeChoice === choice;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#080e19' : '#0b1220');
}

function closeMobileNav() {
  const nav = document.getElementById('nav');
  const burger = document.getElementById('burger');
  if (nav?.classList.contains('open')) nav.classList.remove('open');
  if (burger) burger.setAttribute('aria-expanded', 'false');
}

function setupUI() {
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  if (!location.hash || ['#', '#/', '#/home'].includes(location.hash)) {
    // no-op: keep the URL tidy without adding history entries
    try {
      history.replaceState(null, '', '#/home');
    } catch {
      /* ignore */
    }
  }
  applyTheme(getThemePref());

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onMediaChange = () => {
    if (getThemePref() === 'system') applyTheme('system');
  };
  if (typeof media.addEventListener === 'function') media.addEventListener('change', onMediaChange);
  else if (typeof media.addListener === 'function') media.addListener(onMediaChange);

  document.addEventListener('click', (event) => {
    const themeBtn = event.target.closest('[data-theme-choice]');
    if (themeBtn) {
      applyTheme(themeBtn.dataset.themeChoice);
      return;
    }
    const burger = event.target.closest('#burger');
    if (burger) {
      const nav = document.getElementById('nav');
      const open = !nav.classList.contains('open');
      nav.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
      return;
    }
    if (event.target.closest('#nav a')) closeMobileNav();
    const nav = document.getElementById('nav');
    if (nav?.classList.contains('open') && !event.target.closest('#nav') && !event.target.closest('#burger')) {
      closeMobileNav();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMobileNav();
  });

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', () => {
    if (!booted) return;
    renderRoute();
  });
}

/* ------------------------------------------------------------------ */
/* Global delegated actions                                            */
/* ------------------------------------------------------------------ */

document.addEventListener('click', async (event) => {
  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.dataset.action;
    if (action === 'open-auth') {
      event.preventDefault();
      openAuth({
        mode: actionEl.dataset.mode === 'register' ? 'register' : 'login',
        message: actionEl.dataset.authMessage || '',
      });
      return;
    }
    if (action === 'logout') {
      event.preventDefault();
      await handleLogout();
      return;
    }
    if (action === 'toggle-fav') {
      event.preventDefault();
      await toggleFavorite(Number(actionEl.dataset.id));
      return;
    }
    if (action === 'add-to-cart') {
      event.preventDefault();
      if (actionEl.disabled) return;
      await addToCart(Number(actionEl.dataset.id));
      return;
    }
    if (action === 'buy-now') {
      event.preventDefault();
      if (actionEl.disabled) return;
      await buyNow(Number(actionEl.dataset.id));
      return;
    }
    if (action === 'go-cart') {
      event.preventDefault();
      if (location.hash === '#/cart') renderRoute({ scroll: false, quiet: true });
      else location.hash = '#/cart';
      return;
    }
    if (action === 'reset-inventory') {
      event.preventDefault();
      state.filters = { ...DEFAULT_FILTERS };
      renderRoute({ scroll: false, quiet: true });
      return;
    }
    if (action === 'retry-page') {
      event.preventDefault();
      await startApp({ scroll: false });
      return;
    }
    if (action === 'admin-refresh') {
      event.preventDefault();
      await renderRoute({ scroll: false, quiet: true });
      return;
    }
  }

  const quick = event.target.closest('[data-quick]');
  if (quick) {
    event.preventDefault();
    state.filters = { ...DEFAULT_FILTERS, q: quick.dataset.quick || '' };
    if (location.hash === '#/cars') renderRoute({ scroll: false, quiet: true });
    else location.hash = '#/cars';
  }
});

setupUI();
startApp();
