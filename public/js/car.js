/* Ssetti Motors — car detail page + public updates page */

import { api } from './api.js';
import { carCard, emptyState, loadingBlock, updateCard, waLink } from './components.js';
import {
  FALLBACK_IMAGE,
  categoryLabel,
  esc,
  fmtDate,
  fmtShort,
  fmtUGX,
  icon,
  monthlyPayment,
  statusPill,
} from './utils.js';

function galleryHtml(car) {
  const images = car.images?.length
    ? car.images
    : [{ url: car.primaryImage || FALLBACK_IMAGE, alt: `${car.year} ${car.name}` }];
  const cover = images[0];
  return `
    <div class="gallery card" id="carGallery">
      <div class="gallery-main">
        <img id="galleryMainImg" src="${esc(cover.url)}" alt="${esc(cover.alt || `${car.year} ${car.name}`)}"
          onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
        <button class="gallery-nav prev" type="button" data-gallery-nav="prev" aria-label="Previous photo" ${images.length <= 1 ? 'hidden' : ''}>‹</button>
        <button class="gallery-nav next" type="button" data-gallery-nav="next" aria-label="Next photo" ${images.length <= 1 ? 'hidden' : ''}>›</button>
        <span class="gallery-count" id="galleryCount">1 / ${images.length}</span>
      </div>
      ${images.length > 1
        ? `<div class="gallery-thumbs" role="group" aria-label="Car photos">
            ${images
              .map(
                (img, index) => `<button class="gallery-thumb${index === 0 ? ' active' : ''}" type="button" data-gallery-index="${index}" aria-label="Show photo ${index + 1}">
                  <img src="${esc(img.url)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
                </button>`,
              )
              .join('')}
          </div>`
        : ''}
    </div>`;
}

function bindGallery(root, car) {
  const images = car.images?.length
    ? car.images
    : [{ url: car.primaryImage || FALLBACK_IMAGE, alt: `${car.year} ${car.name}` }];
  let index = 0;
  const main = root.querySelector('#galleryMainImg');
  const counter = root.querySelector('#galleryCount');
  const thumbs = [...root.querySelectorAll('[data-gallery-index]')];
  const prev = root.querySelector('[data-gallery-nav="prev"]');
  const next = root.querySelector('[data-gallery-nav="next"]');

  const paint = () => {
    const img = images[index];
    if (main) {
      main.src = img.url;
      main.alt = img.alt || `${car.year} ${car.name}`;
    }
    if (counter) counter.textContent = `${index + 1} / ${images.length}`;
    thumbs.forEach((thumb, i) => thumb.classList.toggle('active', i === index));
  };
  const go = (delta) => {
    index = (index + delta + images.length) % images.length;
    paint();
  };
  prev?.addEventListener('click', () => go(-1));
  next?.addEventListener('click', () => go(1));
  thumbs.forEach((thumb) =>
    thumb.addEventListener('click', () => {
      index = Number(thumb.dataset.galleryIndex) || 0;
      paint();
    }),
  );
  paint();
}

function timelineHtml(updates) {
  if (!updates?.length) {
    return `<p class="muted">No updates have been posted for this car yet. Message us on WhatsApp for the latest photos, service details and price.</p>`;
  }
  return `<div class="timeline">${updates
    .map(
      (u) => `
      <div class="timeline-item">
        <div class="timeline-date">${esc(fmtDate(u.createdAt))}</div>
        <h4>${esc(u.title)}</h4>
        <p>${esc(u.body)}</p>
        ${u.image_url
          ? `<div class="timeline-img"><img src="${esc(u.image_url)}" alt="${esc(u.title)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'"></div>`
          : ''}
      </div>`,
    )
    .join('')}</div>`;
}

function relatedCars(car, state) {
  return state.cars
    .filter((c) => c.id !== car.id)
    .map((c) => ({
      car: c,
      score: (c.category === car.category ? 2 : 0) + (c.make === car.make ? 1 : 0) + (c.featured ? 0.5 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.car.id - b.car.id)
    .slice(0, 3)
    .map((item) => item.car);
}

export async function renderCarDetail(root, state, ctx, carId) {
  root.innerHTML = loadingBlock('Loading car details…');
  let car;
  try {
    const data = await api.get(`/api/cars/${carId}`);
    car = data.car;
  } catch (err) {
    if (!ctx.isActive()) return;
    root.innerHTML = `
      <section class="subpage-section">
        <div class="container narrow">
          <div class="card signin-panel">
            <div class="big-icon">${icon('car')}</div>
            <h2>${err.status === 404 ? 'Car not found' : 'Could not load this car'}</h2>
            <p>${esc(err.message || 'Please try again in a moment.')}</p>
            <a class="btn btn-gold" href="#/cars">Browse cars for sale</a>
            <a class="btn btn-outline" href="#/home">Back to home</a>
          </div>
        </div>
      </section>`;
    return;
  }
  if (!ctx.isActive()) return;

  // Keep the public stock list fresh for related cars / header counts.
  const idx = state.cars.findIndex((c) => c.id === car.id);
  if (idx !== -1) state.cars[idx] = { ...state.cars[idx], ...car };
  ctx.updateHeader?.();

  const name = `${car.year} ${car.name}`;
  const saved = state.favorites.has(car.id);
  const inCart = state.cart.some((item) => item.car.id === car.id);
  const available = car.status === 'available';
  const monthly = monthlyPayment(car.price, 30, 48);
  const savings = car.oldPrice && car.oldPrice > car.price ? car.oldPrice - car.price : 0;
  const wa = waLink(
    state,
    `Hello Ssetti Motors, I'm interested in the ${name} listed at ${fmtUGX(car.price)}. Is it still available?`,
  );
  const related = relatedCars(car, state);

  let cartBtn;
  if (car.status === 'sold') {
    cartBtn = '<button class="btn btn-gold" type="button" disabled>Sold</button>';
  } else if (car.status === 'reserved') {
    cartBtn = '<button class="btn btn-gold" type="button" disabled>Reserved</button>';
  } else if (inCart) {
    cartBtn = `<button class="btn btn-gold" type="button" data-action="go-cart" data-id="${car.id}">${icon('check')} In Cart — Go to Cart</button>`;
  } else {
    cartBtn = `<button class="btn btn-gold" type="button" data-action="add-to-cart" data-id="${car.id}">${icon('cart')} Add to Cart</button>`;
  }

  const statusNotice =
    car.status === 'sold'
      ? `<div class="form-error" style="margin-bottom:0">This car has been sold. Message us on WhatsApp and we'll find you a similar car arriving soon.</div>`
      : car.status === 'reserved'
        ? `<div class="form-error" style="margin-bottom:0;background:var(--warn-bg);color:var(--warn)">This car is currently reserved by another customer. Message us to be notified if it becomes available.</div>`
        : '';

  const specs = [
    ['Year', car.year],
    ['Mileage', car.mileage],
    ['Body type', categoryLabel(car.category)],
    ['Engine', car.engine || '—'],
    ['Transmission', car.transmission || '—'],
    ['Fuel', car.fuel || '—'],
    ['Drive', car.drive || '—'],
    ['Seats', `${car.seats} seats`],
    ['Colour', car.color || '—'],
    ['Stock no.', `#SSM-${String(car.id).padStart(3, '0')}`],
  ];

  root.innerHTML = `
    <section class="page-hero">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="#/home">Home</a><span aria-hidden="true">/</span>
          <a href="#/cars">Cars for sale</a><span aria-hidden="true">/</span>
          <span aria-current="page">${esc(name)}</span>
        </nav>
        <div class="hero-row">
          <div>
            <div class="detail-top-badges">
              ${statusPill(car.status)}
              ${car.badge ? `<span class="badge" style="position:static">${esc(car.badge)}</span>` : ''}
              ${car.discountPercent ? `<span class="badge discount" style="position:static">−${car.discountPercent}%</span>` : ''}
            </div>
            <h1>${esc(name)}</h1>
            <p>${esc(categoryLabel(car.category))} • ${esc(car.mileage)} • ${esc(car.transmission || '—')} • ${esc(car.fuel || '—')} • ${esc(car.color || '—')} • Kampala</p>
          </div>
          <a class="btn btn-outline" style="background:rgba(255,255,255,.08);color:#fff;border-color:rgba(255,255,255,.35)" href="${wa}" target="_blank" rel="noopener">${icon('whatsapp')} Ask on WhatsApp</a>
        </div>
      </div>
    </section>

    <section class="subpage-section">
      <div class="container" id="carDetailPage">
        <div class="detail-grid">
          ${galleryHtml(car)}

          <div class="detail-info">
            <div class="detail-price-row">
              <span class="detail-price">${fmtUGX(car.price)}</span>
              ${car.oldPrice ? `<span class="detail-old">${fmtUGX(car.oldPrice)}</span>` : ''}
              ${savings ? `<span class="save-pill">Save ${fmtUGX(savings)}</span>` : ''}
            </div>
            <p class="detail-monthly">From ${fmtShort(monthly)}/month • 30% deposit, 48 months at ~19% p.a. (estimate)</p>
            ${statusNotice}
            <p class="detail-desc">${esc(car.description || 'Contact us for full details about this car.')}</p>

            <div class="spec-grid">
              ${specs
                .map(([label, value]) => `<div><span>${esc(label)}</span><strong>${esc(String(value))}</strong></div>`)
                .join('')}
            </div>

            <div class="detail-actions">
              ${cartBtn}
              <button class="btn btn-outline${saved ? ' saved' : ''}" type="button" data-action="toggle-fav" data-id="${car.id}" data-fav-btn aria-pressed="${saved}">
                <span data-fav-icon>${saved ? '♥' : '♡'}</span> <span data-fav-text>${saved ? 'Saved' : 'Save'}</span>
              </button>
              ${available
                ? `<button class="btn btn-dark full" type="button" data-action="buy-now" data-id="${car.id}">Buy Now / Reserve</button>`
                : ''}
              <a class="btn btn-outline full" style="color:#1a9e55;border-color:rgba(26,158,85,.45)" href="${wa}" target="_blank" rel="noopener">${icon('whatsapp')} Ask about this car on WhatsApp</a>
            </div>

            <ul class="trust-list">
              <li>150-point mechanical &amp; body inspection completed — report available at the showroom</li>
              <li>Number plates &amp; ownership transfer assistance included</li>
              <li>Financing and trade-in welcome — instant part-exchange quote</li>
              <li>3-month engine &amp; gearbox warranty on most cars</li>
            </ul>
          </div>
        </div>

        <div class="detail-lower">
          <div class="detail-panel">
            <h3>Key features</h3>
            ${car.features?.length
              ? `<ul class="feature-list">${car.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`
              : `<p class="muted">Feature list coming soon — ask us on WhatsApp for the full specification.</p>`}
          </div>
          <div class="detail-panel">
            <h3>Updates &amp; history</h3>
            ${timelineHtml(car.updates)}
          </div>
        </div>

        ${related.length
          ? `<div class="related">
              <div class="section-head">
                <div>
                  <span class="eyebrow dark">You may also like</span>
                  <h2>Similar cars in stock</h2>
                </div>
                <a class="btn btn-outline" href="#/cars">View all cars →</a>
              </div>
              <div class="car-grid">${related.map((c) => carCard(c, state)).join('')}</div>
            </div>`
          : ''}
      </div>
    </section>`;

  // Keep the gallery on the current car even if the user clicks another car later.
  const pageRoot = root.querySelector('#carDetailPage');
  if (pageRoot) bindGallery(pageRoot, car);
}

export async function renderUpdates(root, state, ctx) {
  const wa = waLink(state, 'Hello Ssetti Motors, please send me the latest stock list and updates.');
  root.innerHTML = `
    <section class="page-hero">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="#/home">Home</a><span aria-hidden="true">/</span><span aria-current="page">Updates</span>
        </nav>
        <div class="hero-row">
          <div>
            <span class="eyebrow">Showroom news</span>
            <h1>Latest updates &amp; new arrivals</h1>
            <p>Price drops, fresh photos, new stock arrivals and import slots — posted by the Ssetti Motors team.</p>
          </div>
          <a class="btn btn-outline" style="background:rgba(255,255,255,.08);color:#fff;border-color:rgba(255,255,255,.35)" href="${wa}" target="_blank" rel="noopener">${icon('whatsapp')} Get stock list on WhatsApp</a>
        </div>
      </div>
    </section>
    <section class="subpage-section">
      <div class="container" id="updatesPageBody">${loadingBlock('Loading updates…')}</div>
    </section>`;

  let data;
  try {
    data = await api.get('/api/updates?limit=50');
  } catch (err) {
    if (!ctx.isActive()) return;
    const body = root.querySelector('#updatesPageBody');
    if (body) {
      body.innerHTML = emptyState({
        iconName: 'megaphone',
        title: 'Could not load updates',
        text: err.message || 'Please try again in a moment.',
        actions: '<button class="btn btn-gold btn-sm" type="button" data-action="retry-page">Try again</button>',
      });
    }
    return;
  }
  if (!ctx.isActive()) return;
  const body = root.querySelector('#updatesPageBody');
  if (!body) return;
  const updates = data.updates || [];
  state.recentUpdates = updates.slice(0, 6);
  body.innerHTML = updates.length
    ? `<div class="updates-grid">${updates.map(updateCard).join('')}</div>`
    : emptyState({
        iconName: 'megaphone',
        title: 'No updates yet',
        text: 'New arrivals, price drops and showroom news will appear here. Message us on WhatsApp for the current stock list.',
        actions: `<a class="btn btn-gold btn-sm" href="${wa}" target="_blank" rel="noopener">Ask on WhatsApp</a>`,
      });
}
