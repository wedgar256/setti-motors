/* Ssetti Motors — reusable HTML snippets / components */

import {
  CAT_LABELS,
  FALLBACK_IMAGE,
  WHATSAPP_FALLBACK,
  categoryLabel,
  escapeHtml as esc,
  fmtDate,
  fmtShort,
  fmtUGX,
  icon,
  monthlyPayment,
  statusPill,
  truncate,
} from './utils.js';

export function waLink(state, message) {
  const number = state.config?.whatsapp || WHATSAPP_FALLBACK;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function carCard(car, state) {
  const saved = state.favorites.has(car.id);
  const inCart = state.cart.some((item) => item.car.id === car.id);
  const cover = car.primaryImage || FALLBACK_IMAGE;
  const name = `${car.year} ${car.name}`;
  const sold = car.status === 'sold';
  const unavailable = car.status !== 'available';
  const monthly = monthlyPayment(car.price, 30, 48);
  const wa = waLink(
    state,
    `Hello Ssetti Motors, I'm interested in the ${name} listed at ${fmtUGX(car.price)}. Is it still available?`,
  );

  let cartAction;
  if (sold) {
    cartAction = '<button class="btn btn-outline btn-sm" type="button" disabled>Sold</button>';
  } else if (car.status === 'reserved') {
    cartAction = '<button class="btn btn-outline btn-sm" type="button" disabled>Reserved</button>';
  } else if (inCart) {
    cartAction = '<button class="btn btn-outline btn-sm" type="button" data-action="go-cart">In Cart ✓</button>';
  } else {
    cartAction = `<button class="btn btn-outline btn-sm" type="button" data-action="add-to-cart" data-id="${car.id}">Add to Cart</button>`;
  }

  const topBadges = [];
  if (car.badge) topBadges.push(`<span class="badge">${esc(car.badge)}</span>`);
  if (unavailable) topBadges.push(statusPill(car.status));

  return `
    <article class="car-card ${sold ? 'is-sold' : ''}" data-car-card="${car.id}">
      <div class="car-media">
        <a href="#/car/${car.id}" aria-label="View details for ${esc(name)}">
          <img src="${esc(cover)}" alt="${esc(name)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
        </a>
        ${topBadges.length ? `<div class="media-badges">${topBadges.join('')}</div>` : ''}
        ${car.discountPercent ? `<span class="badge discount">−${car.discountPercent}%</span>` : ''}
        <button class="fav-heart ${saved ? 'saved' : ''}" type="button" data-action="toggle-fav" data-id="${car.id}"
          aria-label="${saved ? 'Remove' : 'Save'} ${esc(name)} ${saved ? 'from' : 'to'} your wishlist" aria-pressed="${saved}"
          title="${saved ? 'Remove from saved cars' : 'Save this car'}">${saved ? '♥' : '♡'}</button>
      </div>
      <div class="car-body">
        <div>
          <h3><a href="#/car/${car.id}">${esc(car.name)}</a></h3>
          <p class="car-sub">${car.year} • ${esc(categoryLabel(car.category))} • ${esc(car.color || '—')} • Kampala</p>
        </div>
        <div class="spec-row">
          <span>${esc(CAT_LABELS[car.category] || car.category)}</span>
          <span>${esc(car.transmission || '—')}</span>
          <span>${esc(car.mileage)}</span>
          <span>${esc(car.fuel || '—')}</span>
        </div>
        <div class="car-price-row">
          <span class="car-price">${fmtUGX(car.price)}</span>
          ${car.oldPrice ? `<span class="car-old">${fmtUGX(car.oldPrice)}</span>` : ''}
        </div>
        <span class="car-monthly">or ${fmtShort(monthly)}/mo • 30% deposit, 48 mo</span>
        <div class="car-actions">
          <a class="btn btn-gold btn-sm" href="#/car/${car.id}">View Details</a>
          ${cartAction}
          <a class="icon-btn wa" href="${wa}" target="_blank" rel="noopener" title="Ask on WhatsApp" aria-label="Ask about the ${esc(name)} on WhatsApp">${icon('whatsapp')}</a>
        </div>
      </div>
    </article>`;
}

export function updateCard(update) {
  const link = update.carId ? `#/car/${update.carId}` : '#/contact';
  const cta = update.carId ? 'View this car →' : 'Ask us about it →';
  const carLabel = update.carName
    ? `${update.carYear ? update.carYear + ' ' : ''}${update.carName}`
    : 'Ssetti Motors update';
  const image = update.imageUrl || FALLBACK_IMAGE;
  return `
    <article class="update-card">
      <a class="update-media" href="${link}" aria-label="${esc(update.title)}">
        <img src="${esc(image)}" alt="${esc(update.title)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
      </a>
      <div class="update-body">
        <div class="update-meta">
          <span class="update-car">${esc(carLabel)}</span>
          <span>${fmtDate(update.createdAt)}</span>
        </div>
        <h3><a href="${link}">${esc(update.title)}</a></h3>
        <p>${esc(truncate(update.body, 150))}</p>
        <a class="update-link" href="${link}">${cta}</a>
      </div>
    </article>`;
}

export function emptyState({ iconName = 'search', title = '', text = '', actions = '' }) {
  return `
    <div class="empty-state">
      <div class="empty-icon">${icon(iconName)}</div>
      <strong>${esc(title)}</strong>
      <p>${esc(text)}</p>
      <div>${actions}</div>
    </div>`;
}

export function pageHero({ crumbs = [], eyebrow = '', title = '', subtitle = '', extra = '' }) {
  const crumbHtml = crumbs
    .map((crumb, index) => {
      const sep = index < crumbs.length - 1 ? '<span aria-hidden="true">/</span>' : '';
      const item = crumb.href
        ? `<a href="${crumb.href}">${esc(crumb.label)}</a>`
        : `<span aria-current="page">${esc(crumb.label)}</span>`;
      return `${item}${sep}`;
    })
    .join('');
  return `
    <section class="page-hero">
      <div class="container">
        ${crumbHtml ? `<nav class="breadcrumb" aria-label="Breadcrumb">${crumbHtml}</nav>` : ''}
        <div class="hero-row">
          <div>
            ${eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : ''}
            <h1>${esc(title)}</h1>
            ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
          </div>
          ${extra}
        </div>
      </div>
    </section>`;
}

export function signinPanel({
  title = 'Sign in to continue',
  message = 'Create a free account or sign in to save cars, manage your cart and track your requests.',
  buttonLabel = 'Sign in / Register',
} = {}) {
  return `
    <div class="card signin-panel">
      <div class="big-icon">${icon('user')}</div>
      <h2>${esc(title)}</h2>
      <p>${esc(message)}</p>
      <button class="btn btn-gold" type="button" data-action="open-auth">${esc(buttonLabel)}</button>
      <p class="muted" style="margin-top:.9rem">
        <a class="link-btn" href="#/home">← Back to the showroom</a>
      </p>
    </div>`;
}

export function loadingBlock(text = 'Loading…') {
  return `<div class="page-loading"><span class="spinner"></span><p>${esc(text)}</p></div>`;
}

export function errorBlock(message) {
  return `
    <div class="container" style="padding:2rem 0">
      <div class="card signin-panel">
        <div class="big-icon">!</div>
        <h2>Something went wrong</h2>
        <p>${esc(message || 'Please try again.')}</p>
        <button class="btn btn-gold" type="button" data-action="retry-page">Try again</button>
        <a class="btn btn-outline" href="#/home">Back to home</a>
      </div>
    </div>`;
}
