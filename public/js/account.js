/* Ssetti Motors — wishlist, cart, checkout and customer account pages */

import { api } from './api.js';
import { greetingFor } from './greeting.js';
import {
  carCard,
  emptyState,
  loadingBlock,
  pageHero,
  signinPanel,
  waLink,
} from './components.js';
import {
  FALLBACK_IMAGE,
  categoryLabel,
  esc,
  fmtDate,
  fmtShort,
  fmtUGX,
  icon,
  initials,
  monthlyPayment,
  paymentLabel,
  requestTypeLabel,
  statusLabel,
  statusPill,
  toast,
  truncate,
} from './utils.js';

const PAYMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'mobile_money', label: 'Mobile money (MTN / Airtel)' },
  { value: 'cash_on_showroom', label: 'Cash at showroom' },
  { value: 'financing', label: 'Financing (subject to approval)' },
];

function cartTotals(cart) {
  const subtotal = cart.reduce((sum, item) => sum + item.car.price * item.quantity, 0);
  const original = cart.reduce((sum, item) => {
    const base = item.car.oldPrice && item.car.oldPrice > item.car.price ? item.car.oldPrice : item.car.price;
    return sum + base * item.quantity;
  }, 0);
  return { subtotal, savings: Math.max(0, original - subtotal), total: subtotal, count: cart.length };
}

function summaryRows(totals) {
  return `
    <div class="summary-row"><span>Subtotal (${totals.count} ${totals.count === 1 ? 'car' : 'cars'})</span><strong>${fmtUGX(totals.subtotal)}</strong></div>
    ${totals.savings ? `<div class="summary-row savings"><span>You save</span><strong>−${fmtUGX(totals.savings)}</strong></div>` : ''}
    <div class="summary-row"><span>Plates, transfer &amp; inspection</span><strong>Included</strong></div>
    <div class="summary-row total"><span>Total</span><strong>${fmtUGX(totals.total)}</strong></div>`;
}

/* ------------------------------------------------------------------ */
/* Wishlist                                                            */
/* ------------------------------------------------------------------ */

export function wishlistPage(root, state) {
  const hero = pageHero({
    crumbs: [{ label: 'Home', href: '#/home' }, { label: 'Saved cars' }],
    eyebrow: 'Your wishlist',
    title: 'Saved cars',
    subtitle: 'Cars you have saved to compare, reserve or ask about later.',
  });

  if (!state.user) {
    root.innerHTML = `${hero}<section class="subpage-section"><div class="container">${signinPanel({
      title: 'Sign in to see your saved cars',
      message: 'Tap the heart on any car to save it to your wishlist. Your saved cars stay in your account on every device.',
    })}</div></section>`;
    return;
  }

  const cars = state.cars.filter((car) => state.favorites.has(car.id));
  const body = cars.length
    ? `<p class="results-line">${cars.length} saved ${cars.length === 1 ? 'car' : 'cars'} • <span class="muted">Tap a heart to remove a car from your wishlist.</span></p>
       <div class="car-grid">${cars.map((car) => carCard(car, state)).join('')}</div>`
    : emptyState({
        iconName: 'heart',
        title: 'No saved cars yet',
        text: 'Browse the showroom and tap the heart on any car to keep it here while you decide.',
        actions: '<a class="btn btn-gold" href="#/cars">Browse cars for sale</a>',
      });

  root.innerHTML = `${hero}
    <section class="subpage-section">
      <div class="container">
        ${body}
        <p style="margin-top:1.4rem"><a class="btn btn-outline" href="#/cart">${icon('cart')} Open my cart</a></p>
      </div>
    </section>`;
}

/* ------------------------------------------------------------------ */
/* Cart                                                                */
/* ------------------------------------------------------------------ */

function cartItemHtml(item, state) {
  const car = item.car;
  const name = `${car.year} ${car.name}`;
  const unavailable = car.status !== 'available';
  const wa = waLink(
    state,
    `Hello Ssetti Motors, I have the ${name} (${fmtUGX(car.price)}) in my cart and I'd like more details.`,
  );
  return `
    <article class="cart-item" data-cart-item="${car.id}">
      <a class="cart-item-img" href="#/car/${car.id}" aria-label="View ${esc(name)}">
        <img src="${esc(car.primaryImage || FALLBACK_IMAGE)}" alt="${esc(name)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
      </a>
      <div class="cart-item-info">
        <h3><a href="#/car/${car.id}">${esc(name)}</a></h3>
        <p class="car-sub">${car.year} • ${esc(categoryLabel(car.category))} • ${esc(car.color || '—')} • ${esc(car.mileage)}</p>
        <div class="spec-row">
          <span>${esc(car.transmission || '—')}</span>
          <span>${esc(car.fuel || '—')}</span>
          ${unavailable ? `<span>${esc(statusLabel(car.status))}</span>` : '<span>Available</span>'}
        </div>
        ${unavailable ? `<p class="form-error" style="margin:.55rem 0 0;padding:.45rem .65rem">This car is now ${esc(car.status)}. Please remove it from your cart to continue.</p>` : ''}
        <div class="inline-actions" style="margin-top:.55rem">
          <a class="btn btn-outline btn-sm" href="#/car/${car.id}">${icon('eye')} View car</a>
          <a class="btn btn-outline btn-sm" href="${wa}" target="_blank" rel="noopener">${icon('whatsapp')} Ask on WhatsApp</a>
        </div>
      </div>
      <div class="cart-item-price">
        <div>
          <strong>${fmtUGX(car.price)}</strong>
          ${car.oldPrice ? `<div class="car-old">${fmtUGX(car.oldPrice)}</div>` : ''}
          <div class="car-monthly">or ${fmtShort(monthlyPayment(car.price, 30, 48))}/mo</div>
        </div>
        <button class="btn btn-ghost btn-sm" type="button" data-cart-remove="${car.id}">${icon('trash')} Remove</button>
      </div>
    </article>`;
}

export function cartPage(root, state, ctx) {
  const hero = pageHero({
    crumbs: [{ label: 'Home', href: '#/home' }, { label: 'Cart' }],
    eyebrow: 'Your shortlist',
    title: 'Shopping cart',
    subtitle: 'Review the cars you have added, then send a reservation request at checkout.',
  });

  if (!state.user) {
    root.innerHTML = `${hero}<section class="subpage-section"><div class="container">${signinPanel({
      title: 'Sign in to view your cart',
      message: 'Add cars to your cart and send a reservation request — our team confirms availability, payment and delivery with you.',
    })}</div></section>`;
    return;
  }

  const cart = state.cart || [];
  if (!cart.length) {
    root.innerHTML = `${hero}
      <section class="subpage-section">
        <div class="container">
          ${emptyState({
            iconName: 'cart',
            title: 'Your cart is empty',
            text: 'Browse the showroom and add a car to your cart to reserve it or request a quote.',
            actions: '<a class="btn btn-gold" href="#/cars">Browse cars for sale</a><a class="btn btn-outline" href="#/wishlist">View saved cars</a>',
          })}
        </div>
      </section>`;
    return;
  }

  const totals = cartTotals(cart);
  const waText = [
    'Hello Ssetti Motors, I would like to ask about the cars in my cart:',
    ...cart.map((item) => `• ${item.car.year} ${item.car.name} — ${fmtUGX(item.car.price)}`),
    `Total: ${fmtUGX(totals.total)}`,
  ].join('\n');

  root.innerHTML = `${hero}
    <section class="subpage-section">
      <div class="container" id="cartPage">
        <div class="cart-layout">
          <div class="cart-list">${cart.map((item) => cartItemHtml(item, state)).join('')}</div>
          <aside class="card summary-card">
            <h3>Order summary</h3>
            ${summaryRows(totals)}
            <a class="btn btn-gold btn-block" href="#/checkout">Proceed to checkout ${icon('arrowRight')}</a>
            <a class="btn btn-outline btn-block" href="${waLink(state, waText)}" target="_blank" rel="noopener">${icon('whatsapp')} Send cart on WhatsApp</a>
            <p class="summary-note">No online payment is taken. Checkout sends a reservation request and our team confirms availability, payment details and delivery within 1 business hour.</p>
            <p style="margin-top:.6rem"><a class="link-btn" href="#/cars">← Continue shopping</a></p>
          </aside>
        </div>
      </div>
    </section>`;

  const page = root.querySelector('#cartPage');
  page?.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-cart-remove]');
    if (!btn) return;
    const carId = Number(btn.dataset.cartRemove);
    const item = state.cart.find((entry) => entry.car.id === carId);
    const label = item ? `${item.car.year} ${item.car.name}` : 'this car';
    btn.disabled = true;
    try {
      const data = await api.del(`/api/cart/${carId}`);
      state.cart = data.cart || [];
      ctx.updateHeader();
      toast(`Removed ${label} from your cart.`);
      ctx.refresh();
    } catch (err) {
      btn.disabled = false;
      toast(err.message || 'Could not remove that car from your cart.', 'error');
    }
  });
}

/* ------------------------------------------------------------------ */
/* Checkout                                                            */
/* ------------------------------------------------------------------ */

function orderConfirmationHtml(order, state) {
  const waText = `Hello Ssetti Motors, I have just sent reservation request ${order.reference} for ${order.items
    .map((item) => item.carName)
    .join(', ')} (total ${fmtUGX(order.total)}). My name is ${order.fullName}.`;
  return `
    <section class="subpage-section">
      <div class="container narrow">
        <div class="card signin-panel" style="text-align:left">
          <div class="big-icon" style="margin-left:0;background:var(--success-bg);color:var(--success)">${icon('check')}</div>
          <h2>Reservation request received</h2>
          <p>Thank you, ${esc(order.fullName.split(' ')[0])}. Your reference is <strong>${esc(order.reference)}</strong> — our team will call or WhatsApp you within 1 business hour to confirm availability and the next steps.</p>

          <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin:0 0 1rem">
            ${statusPill(order.status)}
            <span class="muted">${esc(fmtDate(order.createdAt, { withTime: true }))}</span>
            <span class="muted">• ${esc(paymentLabel(order.paymentMethod))}</span>
          </div>

          <div class="checkout-items" style="margin-bottom:1rem">
            ${order.items
              .map(
                (item) => `<div class="checkout-item">
                  <img src="${esc(item.imageUrl || FALLBACK_IMAGE)}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
                  <div><strong>${esc(item.carName)}</strong><span>${fmtUGX(item.price)}</span></div>
                  <b>${fmtUGX(item.price)}</b>
                </div>`,
              )
              .join('')}
          </div>

          <div class="summary-row total" style="margin-top:0"><span>Total</span><strong>${fmtUGX(order.total)}</strong></div>
          ${order.savings ? `<div class="summary-row savings"><span>You save</span><strong>−${fmtUGX(order.savings)}</strong></div>` : ''}

          <ul class="trust-list" style="margin-top:1rem">
            <li>We confirm the car is still available and send payment instructions (no online payment is taken).</li>
            <li>Bank transfer, mobile money, cash at the showroom or financing — your choice, confirmed before handover.</li>
            <li>Number plates, ownership transfer and inspection are handled by our team.</li>
          </ul>

          <div class="form-actions">
            <a class="btn btn-gold" href="${waLink(state, waText)}" target="_blank" rel="noopener">${icon('whatsapp')} Confirm on WhatsApp</a>
            <a class="btn btn-outline" href="#/account">View my orders</a>
            <a class="btn btn-outline" href="#/cars">Continue shopping</a>
          </div>
        </div>
      </div>
    </section>`;
}

export function checkoutPage(root, state, ctx) {
  const hero = pageHero({
    crumbs: [{ label: 'Home', href: '#/home' }, { label: 'Cart', href: '#/cart' }, { label: 'Checkout' }],
    eyebrow: 'Almost there',
    title: 'Reservation checkout',
    subtitle: 'Tell us how to reach you and how you would like to pay. We confirm every reservation personally.',
  });

  if (!state.user) {
    root.innerHTML = `${hero}<section class="subpage-section"><div class="container">${signinPanel({
      title: 'Sign in to check out',
      message: 'Sign in or create a free account to send a reservation request for the cars in your cart.',
    })}</div></section>`;
    return;
  }

  const cart = state.cart || [];
  if (!cart.length) {
    root.innerHTML = `${hero}
      <section class="subpage-section">
        <div class="container">
          ${emptyState({
            iconName: 'cart',
            title: 'Your cart is empty',
            text: 'Add a car to your cart first, then come back here to send a reservation request.',
            actions: '<a class="btn btn-gold" href="#/cars">Browse cars for sale</a>',
          })}
        </div>
      </section>`;
    return;
  }

  const totals = cartTotals(cart);
  const user = state.user;

  root.innerHTML = `${hero}
    <section class="subpage-section">
      <div class="container" id="checkoutPage">
        <div class="checkout-grid">
          <form class="card form-card" id="checkoutForm" novalidate>
            <h3>Contact &amp; delivery details</h3>
            <div class="form-error" id="checkoutError" role="alert" hidden></div>
            <div class="form-grid">
              <label class="field full">Full name
                <input type="text" name="fullName" value="${esc(user.name || '')}" autocomplete="name" placeholder="e.g. Namono Grace" required>
              </label>
              <label class="field">Phone / WhatsApp
                <input type="tel" name="phone" value="${esc(user.phone || '')}" autocomplete="tel" placeholder="0700 000 000" required>
              </label>
              <label class="field">Email address
                <input type="email" name="email" value="${esc(user.email || '')}" autocomplete="email" placeholder="you@example.com" required>
              </label>
              <label class="field">City / Town
                <input type="text" name="city" autocomplete="address-level2" placeholder="e.g. Kampala">
              </label>
              <label class="field">Delivery address / area <span class="muted">(optional)</span>
                <input type="text" name="address" autocomplete="street-address" placeholder="e.g. Kira, Namugongo Road">
              </label>
              <label class="field full">Preferred payment method
                <select name="paymentMethod">
                  ${PAYMENT_METHODS.map((m) => `<option value="${m.value}">${m.label}</option>`).join('')}
                </select>
                <small>No online payment is taken on this website. We confirm all payment details with you directly.</small>
              </label>
              <label class="field full">Message / delivery notes <span class="muted">(optional)</span>
                <textarea name="note" rows="3" placeholder="Anything we should know — preferred viewing time, delivery town, trade-in details, financing questions…"></textarea>
              </label>
            </div>
            <div class="form-actions">
              <button class="btn btn-gold" type="submit" id="placeOrderBtn">${icon('check')} Send reservation request</button>
              <a class="btn btn-outline" href="#/cart">← Back to cart</a>
            </div>
            <p class="form-note">By sending this request you agree to be contacted by Ssetti Motors about this reservation. It does not create a binding sale until both sides confirm.</p>
          </form>

          <aside class="card summary-card">
            <h3>Your order</h3>
            <div class="checkout-items">
              ${cart
                .map(
                  (item) => `<div class="checkout-item">
                    <img src="${esc(item.car.primaryImage || FALLBACK_IMAGE)}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
                    <div><strong>${esc(`${item.car.year} ${item.car.name}`)}</strong><span>${esc(categoryLabel(item.car.category))} • ${esc(item.car.mileage)}</span></div>
                    <b>${fmtUGX(item.car.price * item.quantity)}</b>
                  </div>`,
                )
                .join('')}
            </div>
            ${summaryRows(totals)}
            <p class="summary-note">A reservation reference is generated instantly and saved to your account. Our team confirms availability, payment and delivery within 1 business hour.</p>
          </aside>
        </div>
      </div>
    </section>`;

  const page = root.querySelector('#checkoutPage');
  const form = page?.querySelector('#checkoutForm');
  const errorEl = page?.querySelector('#checkoutError');
  const submitBtn = page?.querySelector('#placeOrderBtn');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    const fd = new FormData(form);
    const payload = {
      fullName: String(fd.get('fullName') || '').trim(),
      phone: String(fd.get('phone') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      city: String(fd.get('city') || '').trim(),
      address: String(fd.get('address') || '').trim(),
      paymentMethod: String(fd.get('paymentMethod') || 'bank_transfer'),
      note: String(fd.get('note') || '').trim(),
    };
    const showError = (message) => {
      errorEl.textContent = message;
      errorEl.hidden = false;
      errorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    if (payload.fullName.length < 2) return showError('Please enter your full name.');
    if (!payload.phone) return showError('Please enter your phone or WhatsApp number.');
    if (!payload.email) return showError('Please enter your email address.');

    submitBtn.disabled = true;
    const original = submitBtn.innerHTML;
    submitBtn.textContent = 'Sending request…';
    try {
      const data = await api.post('/api/orders', payload);
      state.cart = [];
      ctx.updateHeader();
      toast('Reservation request received! We will contact you shortly.', 'success');
      root.innerHTML = orderConfirmationHtml(data.order, state);
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = original;
      showError(err.message || 'Could not send your reservation request. Please try again.');
      toast(err.message || 'Could not send your reservation request.', 'error');
    }
  });
}

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */

function detailChipsHtml(details) {
  if (!details || typeof details !== 'object') return '';
  const entries = Object.entries(details).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '');
  if (!entries.length) return '';
  return `<div class="request-details">${entries
    .map(([key, value]) => {
      const label = String(key).replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase());
      return `<span><b>${esc(label)}:</b> ${esc(truncate(String(value), 160))}</span>`;
    })
    .join('')}</div>`;
}

function inquiryCardHtml(inquiry) {
  const title = inquiry.subject || requestTypeLabel(inquiry.type);
  const carLine = inquiry.carName ? ` • Car: ${inquiry.carName}` : '';
  return `
    <article class="card request-card">
      <div class="request-head">
        <div>
          <strong>${esc(title)}</strong>
          <div class="muted" style="font-size:.8rem">${esc(requestTypeLabel(inquiry.type))}${esc(carLine)} • ${esc(fmtDate(inquiry.createdAt, { withTime: true }))}</div>
        </div>
        ${statusPill(inquiry.status)}
      </div>
      ${inquiry.message ? `<p>${esc(inquiry.message)}</p>` : ''}
      ${detailChipsHtml(inquiry.details)}
    </article>`;
}

function orderCardHtml(order) {
  return `
    <article class="card order-card">
      <div class="order-head">
        <div><strong>${esc(order.reference)}</strong><span class="order-date">${esc(fmtDate(order.createdAt, { withTime: true }))}</span></div>
        ${statusPill(order.status)}
      </div>
      <div class="order-items">
        ${order.items
          .map(
            (item) => `<div class="checkout-item">
              <img src="${esc(item.imageUrl || FALLBACK_IMAGE)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
              <div><strong>${esc(item.carName)}</strong><span>${fmtUGX(item.price)}</span></div>
              <b>${fmtUGX(item.price)}</b>
            </div>`,
          )
          .join('')}
      </div>
      <div class="order-total-row">
        <span class="muted" style="font-size:.82rem">${esc(paymentLabel(order.paymentMethod))}${order.savings ? ` • You saved ${fmtUGX(order.savings)}` : ''}</span>
        <strong>Total: ${fmtUGX(order.total)}</strong>
      </div>
      ${order.city || order.address || order.note
        ? `<p class="order-meta-line">${esc([order.address, order.city].filter(Boolean).join(', '))}${order.note ? `${order.address || order.city ? ' • ' : ''}${esc(order.note)}` : ''}</p>`
        : ''}
    </article>`;
}

export async function accountPage(root, state, ctx) {
  if (!state.user) {
    root.innerHTML = `${pageHero({
      crumbs: [{ label: 'Home', href: '#/home' }, { label: 'My account' }],
      eyebrow: 'Your account',
      title: 'My account',
      subtitle: 'Manage your saved cars, cart, reservations and requests.',
    })}<section class="subpage-section"><div class="container">${signinPanel({
      title: 'Sign in to your account',
      message: 'Create a free account or sign in to see your saved cars, cart, reservation requests and enquiries.',
    })}</div></section>`;
    return;
  }

  root.innerHTML = loadingBlock('Loading your account…');
  let data;
  try {
    data = await api.get('/api/account');
  } catch (err) {
    if (!ctx.isActive()) return;
    if (err.status === 401) {
      state.user = null;
      ctx.updateHeader();
      ctx.refresh();
      return;
    }
    root.innerHTML = `${pageHero({
      crumbs: [{ label: 'Home', href: '#/home' }, { label: 'My account' }],
      eyebrow: 'Your account',
      title: 'My account',
    })}<section class="subpage-section"><div class="container">${emptyState({
      iconName: 'user',
      title: 'Could not load your account',
      text: err.message || 'Please try again in a moment.',
      actions: '<button class="btn btn-gold" type="button" data-action="retry-page">Try again</button>',
    })}</div></section>`;
    return;
  }
  if (!ctx.isActive()) return;

  state.user = data.user || state.user;
  state.favorites = new Set(data.favoriteIds || []);
  state.cart = data.cart || [];
  ctx.updateHeader();

  const user = state.user;
  const favorites = data.favorites || [];
  const orders = data.orders || [];
  const inquiries = data.inquiries || [];
  const pendingOrders = orders.filter((o) => o.status === 'pending').length;
  const greeting = greetingFor(user, {
    kind: state.greetingKind,
    favoritesCount: state.favorites.size,
    cartCount: state.cart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0),
  });

  const favGrid = favorites.length
    ? `<div class="car-grid">${favorites.slice(0, 3).map((car) => carCard(car, state)).join('')}</div>
       ${favorites.length > 3 ? `<p style="margin-top:1rem"><a class="btn btn-outline btn-sm" href="#/wishlist">View all ${favorites.length} saved cars →</a></p>` : ''}`
    : `<div class="card request-card"><p style="margin:0">No saved cars yet. Tap the heart on any car in the showroom to keep it here. <a class="link-btn" href="#/cars">Browse cars</a></p></div>`;

  const ordersHtml = orders.length
    ? orders.map(orderCardHtml).join('')
    : `<div class="card request-card"><p style="margin:0">You have not sent any reservation requests yet. <a class="link-btn" href="#/cars">Find your next car</a></p></div>`;

  const inquiriesHtml = inquiries.length
    ? inquiries.map(inquiryCardHtml).join('')
    : `<div class="card request-card"><p style="margin:0 0 .6rem">No enquiries yet. Book a test drive, request an import quote or ask us anything from the showroom page.</p><a class="btn btn-outline btn-sm" href="#/contact">Book a test drive</a></div>`;

  root.innerHTML = `
    ${pageHero({
      crumbs: [{ label: 'Home', href: '#/home' }, { label: 'My account' }],
      eyebrow: 'Your Ssetti Motors account',
      title: greeting.headline,
      subtitle: greeting.subline,
    })}
    <section class="subpage-section">
      <div class="container">
        <div class="card account-head">
          <span class="account-avatar">${esc(initials(user.name))}</span>
          <div class="account-head-info">
            <h2>${esc(user.name)}</h2>
            <p>${esc(user.email)}${user.phone ? ` • ${esc(user.phone)}` : ''}${user.role === 'admin' ? ' • Administrator' : ''}</p>
          </div>
          <div class="inline-actions">
            <a class="btn btn-gold btn-sm" href="#/cars">Browse cars</a>
            ${user.role === 'admin' ? '<a class="btn btn-dark btn-sm" href="#/admin">Admin dashboard</a>' : ''}
            <button class="btn btn-outline btn-sm" type="button" data-action="logout">${icon('logout')} Sign out</button>
          </div>
        </div>

        <div class="stat-grid">
          <div class="stat-card"><span>Saved cars</span><strong>${favorites.length}</strong><small>In your wishlist</small></div>
          <div class="stat-card"><span>In cart</span><strong>${state.cart.length}</strong><small><a class="link-btn" href="#/cart">Open cart →</a></small></div>
          <div class="stat-card"><span>Reservations</span><strong>${orders.length}</strong><small>${pendingOrders} pending confirmation</small></div>
          <div class="stat-card"><span>Requests</span><strong>${inquiries.length}</strong><small>Test drives, valuations &amp; more</small></div>
        </div>

        <div class="account-section">
          <div class="section-head" style="margin-bottom:1rem">
            <h3>Saved cars</h3>
            ${favorites.length ? '<a class="link-btn" href="#/wishlist">Open wishlist →</a>' : ''}
          </div>
          ${favGrid}
        </div>

        <div class="account-section">
          <div class="section-head" style="margin-bottom:1rem">
            <h3>Orders &amp; reservations</h3>
            <a class="link-btn" href="#/cart">Open cart →</a>
          </div>
          ${ordersHtml}
        </div>

        <div class="account-section">
          <div class="section-head" style="margin-bottom:1rem">
            <h3>Your requests</h3>
            <a class="link-btn" href="#/contact">Make a new request →</a>
          </div>
          ${inquiriesHtml}
        </div>
      </div>
    </section>`;
}
