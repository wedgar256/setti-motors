/* Ssetti Motors — admin control room (dashboard, cars & photos, updates, inquiries, orders) */

import { api } from './api.js';
import { loadingBlock, waLink } from './components.js';
import {
  CATEGORIES,
  CAT_LABELS,
  FALLBACK_IMAGE,
  confirmDialog,
  esc,
  fmtDate,
  fmtShort,
  fmtUGX,
  icon,
  monthlyPayment,
  paymentLabel,
  requestTypeLabel,
  statusLabel,
  statusPill,
  toast,
  truncate,
} from './utils.js';

const CAR_STATUSES = ['available', 'reserved', 'sold'];
const ORDER_STATUSES = ['pending', 'confirmed', 'delivered', 'cancelled'];
const INQUIRY_STATUSES = ['new', 'contacted', 'closed'];

/* ------------------------------------------------------------------ */
/* Shared admin UI helpers                                             */
/* ------------------------------------------------------------------ */

function gateHtml(state) {
  if (!state.user) {
    return `
      <div class="container admin-container">
        <div class="card admin-gate">
          <div class="big-icon">${icon('shield')}</div>
          <h2>Administrator sign-in required</h2>
          <p>Sign in with an administrator account to manage cars, photos, prices, updates, customer inquiries and orders.</p>
          <button class="btn btn-gold" type="button" data-action="open-auth" data-auth-message="Sign in with your administrator account to open the control room.">Sign in as admin</button>
          <a class="btn btn-outline" href="#/home">Back to website</a>
        </div>
      </div>`;
  }
  return `
    <div class="container admin-container">
      <div class="card admin-gate">
        <div class="big-icon">${icon('shield')}</div>
        <h2>Administrator access only</h2>
        <p>You're signed in as <strong>${esc(state.user.name)}</strong> (${esc(state.user.email)}), which is a customer account. Sign out and sign in with an administrator account to open the control room.</p>
        <button class="btn btn-gold" type="button" data-action="logout">Sign out</button>
        <a class="btn btn-outline" href="#/account">Go to my account</a>
      </div>
    </div>`;
}

function hasAdminAccess(state, root) {
  if (state.user && state.user.role === 'admin') return true;
  root.innerHTML = gateHtml(state);
  return false;
}

function adminShell({ active, title, subtitle = '', actions = '', content = '' }) {
  const navItems = [
    { key: 'dashboard', href: '#/admin', label: 'Dashboard', icon: 'dashboard' },
    { key: 'cars', href: '#/admin/cars', label: 'Cars & photos', icon: 'car' },
    { key: 'updates', href: '#/admin/updates', label: 'Updates', icon: 'megaphone' },
    { key: 'inquiries', href: '#/admin/inquiries', label: 'Inquiries', icon: 'inbox' },
    { key: 'orders', href: '#/admin/orders', label: 'Orders', icon: 'receipt' },
  ];
  return `
    <div class="container admin-container">
      <div class="admin-shell">
        <aside class="card admin-sidebar">
          <div class="admin-sidebar-head">
            <span class="logo-mark">S</span>
            <div><strong>SSETTI MOTORS</strong><span>Admin control room</span></div>
          </div>
          <nav class="admin-nav" aria-label="Admin sections">
            ${navItems
              .map(
                (item) => `<a href="${item.href}" class="${item.key === active ? 'active' : ''}"${item.key === active ? ' aria-current="page"' : ''}>${icon(item.icon)}<span>${item.label}</span></a>`,
              )
              .join('')}
          </nav>
          <div class="admin-sidebar-foot">
            <a href="#/home">${icon('external')}<span>View website</span></a>
            <button type="button" data-action="logout">${icon('logout')}<span>Sign out</span></button>
          </div>
        </aside>
        <div class="admin-main">
          <div class="admin-top">
            <div>
              <span class="eyebrow dark">${icon('shield')} Admin</span>
              <h1>${esc(title)}</h1>
              ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
            </div>
            ${actions ? `<div class="admin-top-actions">${actions}</div>` : ''}
          </div>
          ${content}
        </div>
      </div>
    </div>`;
}

function statusOptions(list, selected) {
  return list
    .map((status) => `<option value="${status}"${status === selected ? ' selected' : ''}>${esc(statusLabel(status))}</option>`)
    .join('');
}

function adminErrorCard(message, title = 'Something went wrong') {
  return `
    <div class="card admin-card">
      <h3>${esc(title)}</h3>
      <p class="muted" style="margin-bottom:.9rem">${esc(message || 'Please try again in a moment.')}</p>
      <button class="btn btn-gold btn-sm" type="button" data-admin-refresh>Try again</button>
    </div>`;
}

function chipsHtml(details) {
  if (!details || typeof details !== 'object') return '';
  const entries = Object.entries(details).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '');
  if (!entries.length) return '';
  return `<div class="detail-chips">${entries
    .map(([key, value]) => {
      const label = String(key).replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase());
      return `<span class="detail-chip"><b>${esc(label)}:</b> ${esc(truncate(String(value), 140))}</span>`;
    })
    .join('')}</div>`;
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export async function adminDashboard(root, state, ctx) {
  if (!hasAdminAccess(state, root)) return;
  const active = 'dashboard';
  const title = 'Dashboard';
  const subtitle = 'A live overview of stock, customers and showroom activity.';
  const topActions = `
    <button class="btn btn-outline btn-sm" type="button" data-admin-refresh>${icon('up')} Refresh</button>
    <a class="btn btn-gold btn-sm" href="#/admin/cars/new">${icon('plus')} Add a car</a>`;

  if (!ctx.quiet) setAdminShell(root, { active, title, subtitle, actions: topActions, content: loadingBlock('Loading dashboard…') });

  let stats;
  try {
    stats = await api.get('/api/admin/stats');
  } catch (err) {
    if (!ctx.isActive()) return;
    setAdminShell(root, { active, title, subtitle, actions: topActions, content: adminErrorCard(err.message, 'Could not load dashboard') });
    return;
  }
  if (!ctx.isActive()) return;

  const kpis = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">Cars in stock</span>
        <strong>${stats.cars.total}</strong>
        <small>${stats.cars.available} available • ${stats.cars.reserved} reserved • ${stats.cars.sold} sold</small>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Customers</span>
        <strong>${stats.users.customers}</strong>
        <small>${stats.favorites} saved cars • ${stats.cartItems} carts in progress</small>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Reservation orders — ${fmtShort(stats.orders.pipelineValue)} pipeline</span>
        <strong>${stats.orders.total}</strong>
        <small>${stats.orders.pending} pending confirmation</small>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">New inquiries</span>
        <strong>${stats.inquiries.new}</strong>
        <small>${stats.inquiries.total} total • ${stats.updates.total} updates posted</small>
      </div>
    </div>`;

  const recentInquiries = stats.recentInquiries?.length
    ? stats.recentInquiries
        .map(
          (inquiry) => `
          <div class="request-card" style="padding:.75rem .85rem;margin-bottom:.55rem;border:1px solid var(--line);border-radius:12px">
            <div class="request-head" style="margin-bottom:.15rem">
              <strong>${esc(inquiry.name)} <span class="muted" style="font-weight:500">• ${esc(requestTypeLabel(inquiry.type))}</span></strong>
              ${statusPill(inquiry.status)}
            </div>
            <div class="muted" style="font-size:.8rem">${esc(inquiry.subject || requestTypeLabel(inquiry.type))}${inquiry.carName ? ` • ${esc(inquiry.carName)}` : ''} • ${esc(fmtDate(inquiry.createdAt, { withTime: true }))}</div>
          </div>`,
        )
        .join('')
    : '<p class="muted">No customer inquiries yet.</p>';

  const recentOrders = stats.recentOrders?.length
    ? stats.recentOrders
        .map(
          (order) => `
          <div class="request-card" style="padding:.75rem .85rem;margin-bottom:.55rem;border:1px solid var(--line);border-radius:12px">
            <div class="request-head" style="margin-bottom:.15rem">
              <strong>${esc(order.reference)}</strong>
              ${statusPill(order.status)}
            </div>
            <div class="muted" style="font-size:.8rem">${esc(order.fullName)} • ${fmtUGX(order.total)} • ${order.items.length} ${order.items.length === 1 ? 'car' : 'cars'} • ${esc(fmtDate(order.createdAt, { withTime: true }))}</div>
          </div>`,
        )
        .join('')
    : '<p class="muted">No reservation orders yet.</p>';

  const recentUpdates = stats.recentUpdates?.length
    ? stats.recentUpdates
        .map(
          (update) => `
          <div class="request-card" style="padding:.75rem .85rem;margin-bottom:.55rem;border:1px solid var(--line);border-radius:12px;display:flex;gap:.75rem;align-items:center">
            <img src="${esc(update.imageUrl || FALLBACK_IMAGE)}" alt="" style="width:74px;height:52px;object-fit:cover;border-radius:9px;flex:none" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
            <div style="min-width:0">
              <strong style="display:block;color:var(--heading);font-size:.9rem">${esc(update.title)}</strong>
              <span class="muted" style="font-size:.78rem">${esc(update.carName ? `${update.carYear ? update.carYear + ' ' : ''}${update.carName}` : 'General update')} • ${esc(fmtDate(update.createdAt))}</span>
            </div>
          </div>`,
        )
        .join('')
    : '<p class="muted">No updates posted yet.</p>';

  const content = `
    ${kpis}
    <div class="admin-grid-2">
      <div class="admin-card">
        <h3>Recent inquiries <a href="#/admin/inquiries">View all →</a></h3>
        ${recentInquiries}
      </div>
      <div class="admin-card">
        <h3>Recent orders <a href="#/admin/orders">View all →</a></h3>
        ${recentOrders}
      </div>
    </div>
    <div class="admin-card">
      <h3>Recent updates <a href="#/admin/updates">Manage updates →</a></h3>
      ${recentUpdates}
    </div>
    <div class="admin-card">
      <h3>Quick actions</h3>
      <div class="inline-actions">
        <a class="btn btn-gold btn-sm" href="#/admin/cars/new">${icon('plus')} Add a car</a>
        <a class="btn btn-outline btn-sm" href="#/admin/cars">${icon('car')} Manage stock &amp; prices</a>
        <a class="btn btn-outline btn-sm" href="#/admin/updates">${icon('megaphone')} Post an update</a>
        <a class="btn btn-outline btn-sm" href="#/admin/inquiries">${icon('inbox')} Reply to inquiries</a>
        <a class="btn btn-outline btn-sm" href="#/admin/orders">${icon('receipt')} Process orders</a>
      </div>
    </div>`;

  setAdminShell(root, { active, title, subtitle, actions: topActions, content });
}

function setAdminShell(root, options) {
  root.innerHTML = adminShell(options);
}

/* ------------------------------------------------------------------ */
/* Cars & photos                                                       */
/* ------------------------------------------------------------------ */

export async function adminCarsPage(root, state, ctx) {
  if (!hasAdminAccess(state, root)) return;
  const active = 'cars';
  const title = 'Cars & photos';
  const subtitle = 'Update prices, add discounts, upload photos and manage stock status.';
  const actions = `<a class="btn btn-gold btn-sm" href="#/admin/cars/new">${icon('plus')} Add new car</a>`;

  if (!ctx.quiet) setAdminShell(root, { active, title, subtitle, actions, content: loadingBlock('Loading stock…') });

  let cars;
  try {
    const data = await api.get('/api/admin/cars');
    cars = data.cars || [];
  } catch (err) {
    if (!ctx.isActive()) return;
    setAdminShell(root, { active, title, subtitle, actions, content: adminErrorCard(err.message, 'Could not load stock') });
    return;
  }
  if (!ctx.isActive()) return;

  const rowsHtml = cars
    .map((car) => {
      const name = `${car.year} ${car.name}`;
      const search = `${car.name} ${car.make} ${car.year} ${car.category} ${categoryName(car.category)} ${car.color || ''} ${car.badge || ''}`.toLowerCase();
      return `
        <tr data-car-row="${car.id}" data-search="${esc(search)}">
          <td>
            <div class="table-car">
              <img src="${esc(car.primaryImage || FALLBACK_IMAGE)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
              <div>
                <strong>${esc(name)}</strong>
                <small>${esc(categoryName(car.category))} • ${esc(car.color || 'No colour')} • ${esc(car.mileage)}${car.featured ? ' • ★ Featured' : ''}</small>
              </div>
            </div>
          </td>
          <td>
            <strong style="color:var(--heading)">${fmtUGX(car.price)}</strong><br>
            ${car.oldPrice
              ? `<span class="car-old">${fmtUGX(car.oldPrice)}</span> <span class="save-pill">−${car.discountPercent}%</span>`
              : '<span class="muted">No discount</span>'}
          </td>
          <td>${esc(car.transmission || '—')}<br><span class="muted">${esc(car.fuel || '—')}</span></td>
          <td>${statusPill(car.status)}</td>
          <td>${car.imagesCount} ${car.imagesCount === 1 ? 'photo' : 'photos'}<br><span class="muted">${car.updatesCount} ${car.updatesCount === 1 ? 'update' : 'updates'}</span></td>
          <td>
            <div class="table-actions">
              <a class="btn btn-outline btn-sm" href="#/car/${car.id}" title="View public page">${icon('eye')} View</a>
              <a class="btn btn-outline btn-sm" href="#/admin/cars/${car.id}/edit">${icon('edit')} Edit</a>
              <button class="btn btn-danger btn-sm" type="button" data-delete-car="${car.id}">${icon('trash')} Delete</button>
            </div>
          </td>
        </tr>`;
    })
    .join('');

  const content = `
    <div class="admin-toolbar">
      <div class="search-box">
        ${icon('search')}
        <input type="search" id="adminCarSearch" placeholder="Search stock by name, make, year, colour…" aria-label="Search stock">
      </div>
      <span class="muted" id="adminCarCount">${cars.length} ${cars.length === 1 ? 'car' : 'cars'} in stock</span>
    </div>
    ${cars.length
      ? `<div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Car</th><th>Price &amp; discount</th><th>Specs</th><th>Status</th><th>Media</th><th>Actions</th></tr>
            </thead>
            <tbody id="adminCarsBody">
              ${rowsHtml}
              <tr id="adminCarNoMatch" hidden><td colspan="6" class="table-empty">No cars match your search.</td></tr>
            </tbody>
          </table>
        </div>`
      : `<div class="empty-state">
          <div class="empty-icon">${icon('car')}</div>
          <strong>No cars in stock</strong>
          <p>Add your first car to start building the showroom.</p>
          <a class="btn btn-gold" href="#/admin/cars/new">${icon('plus')} Add a car</a>
        </div>`}`;

  setAdminShell(root, { active, title, subtitle, actions, content });

  const searchInput = root.querySelector('#adminCarSearch');
  const noMatchRow = root.querySelector('#adminCarNoMatch');
  const countEl = root.querySelector('#adminCarCount');
  const tbody = root.querySelector('#adminCarsBody');

  searchInput?.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    let visible = 0;
    tbody?.querySelectorAll('[data-car-row]').forEach((row) => {
      const match = !q || (row.dataset.search || '').includes(q);
      row.hidden = !match;
      if (match) visible += 1;
    });
    if (noMatchRow) noMatchRow.hidden = visible > 0;
    if (countEl) countEl.textContent = q ? `${visible} of ${cars.length} cars shown` : `${cars.length} ${cars.length === 1 ? 'car' : 'cars'} in stock`;
  });

  tbody?.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-delete-car]');
    if (!btn) return;
    const id = Number(btn.dataset.deleteCar);
    const car = cars.find((entry) => entry.id === id);
    const label = car ? `${car.year} ${car.name}` : 'this car';
    const ok = await confirmDialog({
      title: 'Delete this car?',
      message: `${label} will be removed from the website along with its photos and updates. This cannot be undone.`,
      confirmText: 'Delete car',
    });
    if (!ok) return;
    btn.disabled = true;
    try {
      await api.del(`/api/admin/cars/${id}`);
      await ctx.syncSession().catch(() => {});
      toast(`${label} deleted from stock.`, 'success');
      ctx.refresh();
    } catch (err) {
      btn.disabled = false;
      toast(err.message || 'Could not delete the car.', 'error');
    }
  });
}

function categoryName(category) {
  return CAT_LABELS[category] || category || 'Car';
}

/** Keep the public car list in memory in sync right after an admin photo change. */
function syncCarInState(state, car) {
  if (!state || !Array.isArray(state.cars) || !car) return;
  const index = state.cars.findIndex((entry) => entry.id === car.id);
  if (index !== -1) state.cars[index] = { ...state.cars[index], ...car };
}

/* ------------------------------------------------------------------ */
/* Car add / edit form                                                 */
/* ------------------------------------------------------------------ */

export async function adminCarFormPage(root, state, ctx, carId = null) {
  if (!hasAdminAccess(state, root)) return;
  const editing = carId !== null;
  const active = 'cars';
  const actions = '<a class="btn btn-outline btn-sm" href="#/admin/cars">← Back to cars</a>';

  let car = null;
  if (editing) {
    if (!ctx.quiet) setAdminShell(root, { active, title: 'Edit car', subtitle: 'Update pricing, discounts, details and photos.', actions, content: loadingBlock('Loading car…') });
    try {
      const data = await api.get(`/api/cars/${carId}`);
      car = data.car;
    } catch (err) {
      if (!ctx.isActive()) return;
      setAdminShell(root, {
        active,
        title: 'Edit car',
        subtitle: 'Update pricing, discounts, details and photos.',
        actions,
        content: `
          <div class="card admin-card">
            <h3>Could not load this car</h3>
            <p class="muted" style="margin-bottom:.9rem">${esc(err.message || 'The car may have been deleted.')}</p>
            <a class="btn btn-outline btn-sm" href="#/admin/cars">Back to cars</a>
          </div>`,
      });
      return;
    }
    if (!ctx.isActive()) return;
  }

  const model = car || {
    name: '', make: '', category: 'suv', year: new Date().getFullYear(), price: '', oldPrice: null,
    mileageKm: '', engine: '', transmission: '', fuel: '', drive: '', seats: 5, color: '', badge: '',
    description: '', features: [], status: 'available', featured: false, images: [],
  };
  const currentYear = new Date().getFullYear();
  const title = editing ? `Edit: ${car.year} ${car.name}` : 'Add a new car';
  const subtitle = editing
    ? 'Change prices, add a discount, upload photos or update the stock status.'
    : 'Add a car to the showroom with photos, pricing and specifications.';

  const content = `
    <form class="car-form" id="carForm" novalidate>
      <div class="form-error" id="carFormError" role="alert" hidden></div>

      <section class="card form-section">
        <h3>Car basics</h3>
        <div class="form-grid">
          <label class="field full">Car name / trim
            <input type="text" name="name" value="${esc(model.name)}" placeholder="e.g. Toyota Harrier 2.0 Premium" required maxlength="120">
          </label>
          <label class="field">Make
            <input type="text" name="make" value="${esc(model.make)}" list="makeList" placeholder="e.g. Toyota" required maxlength="60">
            <datalist id="makeList">
              ${['Toyota', 'Lexus', 'Subaru', 'Mercedes-Benz', 'BMW', 'Nissan', 'Honda', 'Isuzu', 'Mitsubishi', 'Mazda', 'Volkswagen', 'Audi', 'Land Rover', 'Suzuki']
                .map((m) => `<option value="${m}"></option>`)
                .join('')}
            </datalist>
          </label>
          <label class="field">Body type / category
            <select name="category">
              ${CATEGORIES.map((c) => `<option value="${c}"${c === model.category ? ' selected' : ''}>${esc(CAT_LABELS[c] || c)}</option>`).join('')}
            </select>
          </label>
          <label class="field">Year
            <input type="number" name="year" value="${esc(model.year)}" min="1990" max="${currentYear + 1}" step="1" required>
          </label>
          <label class="field">Seats
            <input type="number" name="seats" value="${esc(model.seats)}" min="1" max="30" step="1">
          </label>
          <label class="field">Colour
            <input type="text" name="color" value="${esc(model.color)}" placeholder="e.g. Pearl White" maxlength="60">
          </label>
          <label class="field">Badge <span class="muted">(optional)</span>
            <input type="text" name="badge" value="${esc(model.badge || '')}" placeholder="e.g. Featured, Great Value, Low Mileage" maxlength="60">
          </label>
          <label class="field">Stock status
            <select name="status">${statusOptions(CAR_STATUSES, model.status)}</select>
            <small>Reserved or sold cars cannot be added to the cart by customers.</small>
          </label>
          <label class="checkbox-row" style="margin-top:.4rem">
            <input type="checkbox" name="featured" ${model.featured ? 'checked' : ''}>
            Show in featured spots on the website
          </label>
        </div>
      </section>

      <section class="card form-section">
        <h3>Pricing &amp; discount</h3>
        <div class="form-grid">
          <label class="field">Selling price (UGX)
            <input type="number" name="price" id="carPrice" value="${esc(model.price)}" min="100000" step="50000" placeholder="e.g. 68500000" required inputmode="numeric">
          </label>
          <label class="field">Original price before discount (UGX) <span class="muted">(optional)</span>
            <input type="number" name="oldPrice" id="carOldPrice" value="${model.oldPrice ? esc(model.oldPrice) : ''}" min="100000" step="50000" placeholder="Leave blank for no discount" inputmode="numeric">
            <small>Must be higher than the selling price. Customers see the saving and a discount badge.</small>
          </label>
        </div>
        <div class="discount-tools">
          <label class="field">Quick discount %
            <input type="number" id="discountPct" min="1" max="90" step="1" placeholder="e.g. 10">
          </label>
          <button class="btn btn-outline btn-sm" type="button" id="applyDiscountBtn">Apply % discount</button>
          <button class="btn btn-ghost btn-sm" type="button" id="clearDiscountBtn">Clear discount</button>
        </div>
        <div class="price-preview" id="pricePreview" aria-live="polite"></div>
      </section>

      <section class="card form-section">
        <h3>Specifications &amp; features</h3>
        <div class="form-grid">
          <label class="field">Mileage (km)
            <input type="number" name="mileageKm" value="${esc(model.mileageKm)}" min="0" step="50" placeholder="e.g. 48200">
          </label>
          <label class="field">Engine
            <input type="text" name="engine" value="${esc(model.engine)}" placeholder="e.g. 2.0L Petrol" maxlength="80">
          </label>
          <label class="field">Transmission
            <input type="text" name="transmission" value="${esc(model.transmission)}" placeholder="e.g. Automatic CVT" maxlength="80">
          </label>
          <label class="field">Fuel type
            <input type="text" name="fuel" value="${esc(model.fuel)}" list="fuelList" placeholder="e.g. Petrol" maxlength="40">
            <datalist id="fuelList"><option value="Petrol"></option><option value="Diesel"></option><option value="Hybrid"></option><option value="Electric"></option></datalist>
          </label>
          <label class="field">Drive
            <input type="text" name="drive" value="${esc(model.drive)}" placeholder="e.g. 2WD, AWD, 4WD" maxlength="60">
          </label>
          <label class="field full">Description
            <textarea name="description" rows="4" placeholder="Short sales description shown on the car page…" maxlength="4000">${esc(model.description || '')}</textarea>
          </label>
          <label class="field full">Key features <span class="muted">(one per line, or comma separated)</span>
            <textarea name="features" rows="6" placeholder="Leather seats&#10;Reverse camera&#10;Push-start">${esc((model.features || []).join('\n'))}</textarea>
          </label>
        </div>
      </section>

      <section class="card form-section">
        <h3>Photos</h3>
        <div id="existingPhotosWrap"></div>
        <label class="field" style="margin-top:1rem">Upload photos (up to 8 at a time)
          <input type="file" name="photos" id="carPhotos" accept="image/jpeg,image/png,image/webp,image/gif" multiple>
          <small>JPG, PNG, WebP or GIF • max 6 MB each • up to 12 photos per car. ${editing ? 'New uploads are added to the gallery; use “Make cover” to choose the main photo.' : 'The first uploaded photo becomes the cover photo.'}</small>
        </label>
        <div class="file-preview" id="filePreview"></div>
      </section>

      <div class="form-sticky-actions">
        ${editing ? `<button class="btn btn-danger btn-sm" type="button" id="deleteCarBtn">${icon('trash')} Delete car</button><span class="spacer"></span>` : ''}
        <a class="btn btn-outline" href="#/admin/cars">Cancel</a>
        <button class="btn btn-gold" type="submit" id="saveCarBtn">${editing ? 'Save changes' : 'Add car to stock'}</button>
      </div>
    </form>`;

  setAdminShell(root, { active, title, subtitle, actions, content });

  const form = root.querySelector('#carForm');
  if (!form) return;
  const errorEl = form.querySelector('#carFormError');
  const saveBtn = form.querySelector('#saveCarBtn');
  const photoInput = form.querySelector('#carPhotos');
  const filePreview = form.querySelector('#filePreview');
  const photosWrap = form.querySelector('#existingPhotosWrap');
  const priceInput = form.querySelector('#carPrice');
  const oldPriceInput = form.querySelector('#carOldPrice');
  const previewEl = form.querySelector('#pricePreview');
  let currentCar = car;
  let previewUrls = [];

  const showError = (message, focusEl = null) => {
    errorEl.textContent = message;
    errorEl.hidden = false;
    errorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (focusEl) focusEl.focus({ preventScroll: true });
  };
  const hideError = () => {
    errorEl.hidden = true;
    errorEl.textContent = '';
  };

  const updatePreview = () => {
    const price = Number(priceInput.value);
    const oldPrice = oldPriceInput.value.trim() === '' ? null : Number(oldPriceInput.value);
    const hasPrice = Number.isFinite(price) && price > 0;
    const hasOld = oldPrice !== null && Number.isFinite(oldPrice) && oldPrice > 0;
    const validDiscount = hasPrice && hasOld && oldPrice > price;
    const saving = validDiscount ? oldPrice - price : 0;
    const pct = validDiscount ? Math.round((saving / oldPrice) * 100) : 0;
    let savingsText = 'No discount';
    if (validDiscount) savingsText = `${fmtUGX(saving)} (${pct}%)`;
    else if (hasOld) savingsText = 'Original price must be higher than selling price';
    previewEl.innerHTML = `
      <div><span>Selling price</span><strong>${hasPrice ? fmtUGX(price) : '—'}</strong></div>
      <div><span>Original price</span><strong>${hasOld ? fmtUGX(oldPrice) : '—'}</strong></div>
      <div><span>Customer saves</span><strong class="${validDiscount ? 'preview-saving' : ''}">${esc(savingsText)}</strong></div>
      <div><span>Est. monthly (30% / 48 mo)</span><strong>${hasPrice ? fmtShort(monthlyPayment(price, 30, 48)) : '—'}</strong></div>`;
  };

  priceInput?.addEventListener('input', updatePreview);
  oldPriceInput?.addEventListener('input', updatePreview);
  updatePreview();

  form.querySelector('#applyDiscountBtn')?.addEventListener('click', () => {
    const price = Number(priceInput.value);
    const pct = Number(form.querySelector('#discountPct').value);
    if (!Number.isFinite(price) || price <= 0) {
      toast('Enter a selling price first.', 'error');
      priceInput.focus();
      return;
    }
    if (!Number.isFinite(pct) || pct < 1 || pct > 90) {
      toast('Enter a discount between 1% and 90%.', 'error');
      return;
    }
    const computed = Math.max(price + 1, Math.round(price / (1 - pct / 100)));
    oldPriceInput.value = String(computed);
    updatePreview();
    toast(`Original price set to ${fmtUGX(computed)} — customers save ${fmtUGX(computed - price)}.`);
  });

  form.querySelector('#clearDiscountBtn')?.addEventListener('click', () => {
    oldPriceInput.value = '';
    const pctInput = form.querySelector('#discountPct');
    if (pctInput) pctInput.value = '';
    updatePreview();
  });

  const photosHtml = () => {
    const images = currentCar?.images || [];
    if (!images.length) {
      return '<p class="form-note" style="margin-top:0">No photos yet — the placeholder image will show until you upload photos.</p>';
    }
    return `
      <div class="photo-grid">
        ${images
          .map(
            (img, index) => `
            <div class="photo-tile" data-image-id="${img.id}">
              <img src="${esc(img.url)}" alt="${esc(img.alt || currentCar.name)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
              ${index === 0 ? '<span class="photo-tag">Cover photo</span>' : ''}
              <div class="photo-actions">
                ${index === 0 ? '' : `<button type="button" data-make-cover="${img.id}">Make cover</button>`}
                <button type="button" class="danger" data-remove-photo="${img.id}">Remove</button>
              </div>
            </div>`,
          )
          .join('')}
      </div>
      <p class="form-note">${images.length} of 12 photos used. The cover photo appears on car cards and search results.</p>`;
  };
  const paintPhotos = () => {
    if (photosWrap) photosWrap.innerHTML = photosHtml();
  };
  paintPhotos();

  const clearPreviewUrls = () => {
    previewUrls.forEach((url) => URL.revokeObjectURL(url));
    previewUrls = [];
  };
  const paintFilePreview = () => {
    clearPreviewUrls();
    if (!filePreview) return;
    const files = [...(photoInput?.files || [])];
    if (!files.length) {
      filePreview.innerHTML = '';
      return;
    }
    filePreview.innerHTML = files
      .map((file) => {
        const url = URL.createObjectURL(file);
        previewUrls.push(url);
        return `<div class="file-preview-item"><img src="${url}" alt=""><span title="${esc(file.name)}">${esc(file.name)}</span></div>`;
      })
      .join('');
  };

  photoInput?.addEventListener('change', () => {
    const files = [...photoInput.files];
    const tooBig = files.find((file) => file.size > 6 * 1024 * 1024);
    if (tooBig) {
      toast(`${tooBig.name} is larger than 6 MB. Please choose a smaller photo.`, 'error');
      photoInput.value = '';
    } else if (files.length > 8) {
      toast('You can upload up to 8 photos at a time.', 'error');
      photoInput.value = '';
    } else if (editing && currentCar && (currentCar.images?.length || 0) + files.length > 12) {
      toast(`A car can have at most 12 photos. You currently have ${currentCar.images?.length || 0}.`, 'error');
      photoInput.value = '';
    }
    paintFilePreview();
  });

  photosWrap?.addEventListener('click', async (event) => {
    if (!currentCar) return;
    const coverBtn = event.target.closest('[data-make-cover]');
    const removeBtn = event.target.closest('[data-remove-photo]');

    if (coverBtn) {
      coverBtn.disabled = true;
      try {
        const data = await api.patch(`/api/admin/images/${coverBtn.dataset.makeCover}/primary`, {});
        currentCar = data.car;
        syncCarInState(state, currentCar);
        paintPhotos();
        await ctx.syncSession().catch(() => {});
        toast('Cover photo updated.', 'success');
      } catch (err) {
        coverBtn.disabled = false;
        toast(err.message || 'Could not update the cover photo.', 'error');
      }
      return;
    }

    if (removeBtn) {
      const imageId = Number(removeBtn.dataset.removePhoto);
      const ok = await confirmDialog({
        title: 'Remove this photo?',
        message: 'The photo will be deleted from this car listing and removed from the server.',
        confirmText: 'Remove photo',
      });
      if (!ok) return;
      removeBtn.disabled = true;
      try {
        const data = await api.del(`/api/admin/images/${imageId}`);
        currentCar = data.car;
        syncCarInState(state, currentCar);
        paintPhotos();
        await ctx.syncSession().catch(() => {});
        toast('Photo removed.', 'success');
      } catch (err) {
        removeBtn.disabled = false;
        toast(err.message || 'Could not remove the photo.', 'error');
      }
    }
  });

  form.querySelector('#deleteCarBtn')?.addEventListener('click', async () => {
    if (!editing || !currentCar) return;
    const ok = await confirmDialog({
      title: 'Delete this car?',
      message: `${currentCar.year} ${currentCar.name} will be removed from the website along with its uploaded photos and updates. This cannot be undone.`,
      confirmText: 'Delete car',
    });
    if (!ok) return;
    const btn = form.querySelector('#deleteCarBtn');
    btn.disabled = true;
    try {
      await api.del(`/api/admin/cars/${currentCar.id}`);
      await ctx.syncSession().catch(() => {});
      toast('Car deleted from stock.', 'success');
      location.hash = '#/admin/cars';
    } catch (err) {
      btn.disabled = false;
      toast(err.message || 'Could not delete the car.', 'error');
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideError();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const make = String(fd.get('make') || '').trim();
    const category = String(fd.get('category') || '');
    const year = Number(fd.get('year'));
    const price = Number(fd.get('price'));
    const oldRaw = String(fd.get('oldPrice') || '').trim();
    const oldPrice = oldRaw === '' ? null : Number(oldRaw);
    const seatsRaw = String(fd.get('seats') || '').trim();
    const seats = seatsRaw === '' ? 5 : Number(seatsRaw);
    const mileageRaw = String(fd.get('mileageKm') || '').trim();
    const mileageKm = mileageRaw === '' ? 0 : Number(mileageRaw);
    const maxYear = new Date().getFullYear() + 1;

    if (name.length < 2) return showError('Please enter the car name.', form.elements.name);
    if (make.length < 2) return showError('Please enter the make (e.g. Toyota).', form.elements.make);
    if (!CATEGORIES.includes(category)) return showError('Please choose a body type.', form.elements.category);
    if (!Number.isInteger(year) || year < 1990 || year > maxYear) {
      return showError(`Please enter a valid year between 1990 and ${maxYear}.`, form.elements.year);
    }
    if (!Number.isInteger(price) || price < 100000) {
      return showError('Please enter a valid selling price of at least UGX 100,000.', priceInput);
    }
    if (oldPrice !== null && (!Number.isInteger(oldPrice) || oldPrice <= price)) {
      return showError('Original price must be a whole number higher than the selling price. Leave it blank if there is no discount.', oldPriceInput);
    }
    if (!Number.isInteger(seats) || seats < 1 || seats > 30) {
      return showError('Seats must be a whole number between 1 and 30.', form.elements.seats);
    }
    if (!Number.isInteger(mileageKm) || mileageKm < 0) {
      return showError('Mileage must be a whole number of kilometres (or left blank).', form.elements.mileageKm);
    }

    const files = [...(photoInput?.files || [])];
    if (editing && currentCar && (currentCar.images?.length || 0) + files.length > 12) {
      return showError(`A car can have at most 12 photos. You currently have ${currentCar.images?.length || 0}.`, photoInput);
    }

    const payload = new FormData();
    payload.append('name', name);
    payload.append('make', make);
    payload.append('category', category);
    payload.append('year', String(year));
    payload.append('seats', String(seats));
    payload.append('color', String(fd.get('color') || '').trim());
    payload.append('badge', String(fd.get('badge') || '').trim());
    payload.append('status', String(fd.get('status') || 'available'));
    payload.append('featured', fd.get('featured') ? '1' : '0');
    payload.append('price', String(price));
    payload.append('oldPrice', oldPrice === null ? '' : String(oldPrice));
    payload.append('mileageKm', String(mileageKm));
    payload.append('engine', String(fd.get('engine') || '').trim());
    payload.append('transmission', String(fd.get('transmission') || '').trim());
    payload.append('fuel', String(fd.get('fuel') || '').trim());
    payload.append('drive', String(fd.get('drive') || '').trim());
    payload.append('description', String(fd.get('description') || '').trim());
    payload.append('features', String(fd.get('features') || '').trim());
    files.forEach((file) => payload.append('photos', file, file.name));

    saveBtn.disabled = true;
    const original = saveBtn.textContent;
    saveBtn.textContent = editing ? 'Saving…' : 'Adding car…';
    try {
      const data = await api.request(editing ? `/api/admin/cars/${currentCar.id}` : '/api/admin/cars', {
        method: editing ? 'PUT' : 'POST',
        body: payload,
      });
      await ctx.syncSession().catch(() => {});
      toast(editing ? 'Car changes saved.' : `${data.car.year} ${data.car.name} added to stock.`, 'success');
      if (location.hash === '#/admin/cars') ctx.refresh();
      else location.hash = '#/admin/cars';
    } catch (err) {
      saveBtn.disabled = false;
      saveBtn.textContent = original;
      showError(err.message || 'Could not save the car. Please try again.');
      toast(err.message || 'Could not save the car.', 'error');
    }
  });
}

/* ------------------------------------------------------------------ */
/* Updates                                                             */
/* ------------------------------------------------------------------ */

function adminUpdateCardHtml(update) {
  const carLabel = update.carName
    ? `${update.carYear ? `${update.carYear} ` : ''}${update.carName}`
    : 'General update';
  return `
    <article class="admin-update-card" data-update-id="${update.id}">
      <img src="${esc(update.imageUrl || FALLBACK_IMAGE)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
      <div>
        <div class="update-card-meta">
          <span class="update-car">${esc(carLabel)}</span>
          <span>${esc(fmtDate(update.createdAt))}</span>
        </div>
        <h4>${esc(update.title)}</h4>
        <p>${esc(truncate(update.body, 280))}</p>
      </div>
      <div class="update-card-side">
        <button class="btn btn-outline btn-sm" type="button" data-edit-update="${update.id}">Edit</button>
        <button class="btn btn-danger btn-sm" type="button" data-delete-update="${update.id}">Delete</button>
      </div>
    </article>`;
}

export async function adminUpdatesPage(root, state, ctx) {
  if (!hasAdminAccess(state, root)) return;
  const active = 'updates';
  const title = 'Showroom updates';
  const subtitle = 'Share new arrivals, price drops, fresh photos and news with customers.';
  const actions = '<a class="btn btn-outline btn-sm" href="#/updates">View public updates</a>';

  if (!ctx.quiet) setAdminShell(root, { active, title, subtitle, actions, content: loadingBlock('Loading updates…') });

  let updates;
  let cars;
  try {
    const [updatesRes, carsRes] = await Promise.all([api.get('/api/admin/updates'), api.get('/api/cars')]);
    updates = updatesRes.updates || [];
    cars = carsRes.cars || [];
  } catch (err) {
    if (!ctx.isActive()) return;
    setAdminShell(root, { active, title, subtitle, actions, content: adminErrorCard(err.message, 'Could not load updates') });
    return;
  }
  if (!ctx.isActive()) return;

  const today = new Date().toISOString().slice(0, 10);
  const content = `
    <div class="card admin-card" id="updateFormCard">
      <h3 id="updateFormTitle">Post a new update</h3>
      <form id="updateForm" novalidate>
        <div class="form-error" id="updateError" role="alert" hidden></div>
        <div class="form-grid">
          <label class="field full">Title
            <input type="text" name="title" id="updateTitle" maxlength="140" placeholder="e.g. Price drop: Harrier now UGX 68.5M" required>
          </label>
          <label class="field full">Details
            <textarea name="body" id="updateBody" rows="4" maxlength="4000" placeholder="What should customers know? New arrival, price change, fresh photos…" required></textarea>
          </label>
          <label class="field">Link to a car <span class="muted">(optional)</span>
            <select name="carId" id="updateCarId">
              <option value="">General update (not linked to a car)</option>
              ${cars.map((c) => `<option value="${c.id}">${esc(`${c.year} ${c.name}`)} — ${fmtUGX(c.price)}</option>`).join('')}
            </select>
          </label>
          <label class="field">Display date
            <input type="date" name="createdAt" id="updateDate" value="${today}">
          </label>
          <label class="field full">Photo <span class="muted">(optional)</span>
            <input type="file" name="image" id="updateImage" accept="image/jpeg,image/png,image/webp,image/gif">
            <small>JPG, PNG, WebP or GIF, max 6 MB. If no photo is uploaded, the linked car's cover photo (or a placeholder) is shown.</small>
          </label>
          <div class="full" id="updateImageWrap"></div>
        </div>
        <div class="form-actions">
          <button class="btn btn-gold" type="submit" id="updateSubmit">Post update</button>
          <button class="btn btn-outline" type="button" id="updateCancel" hidden>Cancel edit</button>
        </div>
      </form>
    </div>
    <div class="card admin-card">
      <h3>All updates <span class="muted" style="font-weight:500;font-size:.82rem">${updates.length} total</span></h3>
      <div class="admin-list" id="updateList">
        ${updates.length ? updates.map(adminUpdateCardHtml).join('') : '<div class="table-empty">No updates posted yet. Use the form above to post the first one.</div>'}
      </div>
    </div>`;

  setAdminShell(root, { active, title, subtitle, actions, content });

  const form = root.querySelector('#updateForm');
  const errorEl = root.querySelector('#updateError');
  const titleEl = root.querySelector('#updateFormTitle');
  const submitBtn = root.querySelector('#updateSubmit');
  const cancelBtn = root.querySelector('#updateCancel');
  const imageInput = root.querySelector('#updateImage');
  const imageWrap = root.querySelector('#updateImageWrap');
  const listEl = root.querySelector('#updateList');
  const dateEl = root.querySelector('#updateDate');
  const localUpdates = [...updates];
  let editing = null;

  const showError = (message) => {
    errorEl.textContent = message;
    errorEl.hidden = false;
    errorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const paintImageWrap = () => {
    if (editing && editing.image_url) {
      imageWrap.innerHTML = `
        <div style="padding:.8rem;border:1px solid var(--line);border-radius:12px;background:var(--surface);display:flex;gap:.8rem;align-items:center;flex-wrap:wrap">
          <img src="${esc(editing.image_url)}" alt="" style="width:120px;aspect-ratio:16/10;object-fit:cover;border-radius:9px" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
          <div>
            <strong style="display:block;font-size:.86rem;color:var(--heading)">Current image</strong>
            <span class="muted" style="font-size:.8rem">Choose a new file above to replace it, or tick below to remove it.</span>
            <label class="checkbox-row" style="margin-top:.35rem"><input type="checkbox" id="removeUpdateImage"> Remove current image</label>
          </div>
        </div>`;
    } else if (editing) {
      imageWrap.innerHTML = '<p class="form-note" style="margin:0">This update has no image yet.</p>';
    } else {
      imageWrap.innerHTML = '';
    }
  };

  const exitEdit = () => {
    editing = null;
    form.reset();
    if (dateEl) dateEl.value = today;
    titleEl.textContent = 'Post a new update';
    submitBtn.textContent = 'Post update';
    cancelBtn.hidden = true;
    errorEl.hidden = true;
    imageWrap.innerHTML = '';
    if (imageInput) imageInput.value = '';
  };

  cancelBtn?.addEventListener('click', exitEdit);

  listEl?.addEventListener('click', async (event) => {
    const editBtn = event.target.closest('[data-edit-update]');
    const deleteBtn = event.target.closest('[data-delete-update]');

    if (editBtn) {
      const id = Number(editBtn.dataset.editUpdate);
      const update = localUpdates.find((entry) => entry.id === id);
      if (!update) return;
      editing = update;
      form.elements.title.value = update.title || '';
      form.elements.body.value = update.body || '';
      form.elements.carId.value = update.carId ? String(update.carId) : '';
      if (dateEl) dateEl.value = update.createdAt ? String(update.createdAt).slice(0, 10) : today;
      if (imageInput) imageInput.value = '';
      errorEl.hidden = true;
      titleEl.textContent = 'Edit update';
      submitBtn.textContent = 'Save changes';
      cancelBtn.hidden = false;
      paintImageWrap();
      root.querySelector('#updateFormCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      form.elements.title.focus({ preventScroll: true });
      return;
    }

    if (deleteBtn) {
      const id = Number(deleteBtn.dataset.deleteUpdate);
      const update = localUpdates.find((entry) => entry.id === id);
      const ok = await confirmDialog({
        title: 'Delete this update?',
        message: `“${update?.title || 'This update'}” will be removed from the website immediately.`,
        confirmText: 'Delete update',
      });
      if (!ok) return;
      deleteBtn.disabled = true;
      try {
        await api.del(`/api/admin/updates/${id}`);
        await ctx.syncSession().catch(() => {});
        toast('Update deleted.', 'success');
        ctx.refresh();
      } catch (err) {
        deleteBtn.disabled = false;
        toast(err.message || 'Could not delete the update.', 'error');
      }
    }
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    const titleValue = String(form.elements.title.value || '').trim();
    const bodyValue = String(form.elements.body.value || '').trim();
    if (titleValue.length < 2) {
      showError('Please enter a title for the update.');
      form.elements.title.focus();
      return;
    }
    if (bodyValue.length < 2) {
      showError('Please enter the update details.');
      form.elements.body.focus();
      return;
    }

    const fd = new FormData();
    fd.append('title', titleValue);
    fd.append('body', bodyValue);
    fd.append('carId', String(form.elements.carId.value || ''));
    fd.append('createdAt', String(dateEl?.value || today));
    const file = imageInput?.files?.[0];
    if (file) {
      if (file.size > 6 * 1024 * 1024) {
        showError('The photo must be 6 MB or smaller.');
        return;
      }
      fd.append('image', file, file.name);
    }
    if (editing && root.querySelector('#removeUpdateImage')?.checked) fd.append('removeImage', '1');

    submitBtn.disabled = true;
    const original = submitBtn.textContent;
    submitBtn.textContent = 'Saving…';
    try {
      await api.request(editing ? `/api/admin/updates/${editing.id}` : '/api/admin/updates', {
        method: editing ? 'PUT' : 'POST',
        body: fd,
      });
      await ctx.syncSession().catch(() => {});
      toast(editing ? 'Update saved.' : 'Update posted — it is now live on the website.', 'success');
      if (location.hash === '#/admin/updates') ctx.refresh();
      else location.hash = '#/admin/updates';
    } catch (err) {
      submitBtn.disabled = false;
      submitBtn.textContent = original;
      showError(err.message || 'Could not save the update. Please try again.');
      toast(err.message || 'Could not save the update.', 'error');
    }
  });
}

/* ------------------------------------------------------------------ */
/* Inquiries                                                           */
/* ------------------------------------------------------------------ */

function inquiryAdminCardHtml(inquiry, state) {
  const phoneDigits = String(inquiry.phone || '').replace(/[^+\d]/g, '');
  const waMsg = `Hello ${inquiry.name}, this is Ssetti Motors following up on your ${(requestTypeLabel(inquiry.type) || 'request').toLowerCase()}${inquiry.carName ? ` for the ${inquiry.carName}` : ''}.`;
  return `
    <article class="admin-item-card" data-inquiry-id="${inquiry.id}" data-status="${esc(inquiry.status)}">
      <div class="admin-item-head">
        <div>
          <h4>${esc(inquiry.subject || requestTypeLabel(inquiry.type))}</h4>
          <div class="item-sub">${esc(requestTypeLabel(inquiry.type))} • ${esc(fmtDate(inquiry.createdAt, { withTime: true }))}</div>
        </div>
        <span class="status-pill status-${esc(inquiry.status)}" data-inquiry-pill>${esc(statusLabel(inquiry.status))}</span>
      </div>
      <div class="admin-item-body">
        <p><strong>${esc(inquiry.name)}</strong> • ${esc(inquiry.phone)}${inquiry.email ? ` • ${esc(inquiry.email)}` : ''}${inquiry.carName ? ` • Car: ${esc(inquiry.carName)}` : ''}</p>
        ${inquiry.message ? `<p style="margin-top:.3rem">${esc(inquiry.message)}</p>` : ''}
        ${chipsHtml(inquiry.details)}
      </div>
      <div class="admin-item-foot">
        <div class="inline-actions">
          <label class="sr-only" for="inq-status-${inquiry.id}">Inquiry status</label>
          <select class="status-select" id="inq-status-${inquiry.id}" data-inquiry-status aria-label="Inquiry status">${statusOptions(INQUIRY_STATUSES, inquiry.status)}</select>
          ${phoneDigits ? `<a class="btn btn-outline btn-sm" href="tel:${esc(phoneDigits)}">Call</a>` : ''}
          <a class="btn btn-outline btn-sm" href="${esc(waLink(state, waMsg))}" target="_blank" rel="noopener">WhatsApp</a>
          ${inquiry.email ? `<a class="btn btn-outline btn-sm" href="mailto:${esc(inquiry.email)}">Email</a>` : ''}
        </div>
        <button class="btn btn-danger btn-sm" type="button" data-delete-inquiry="${inquiry.id}">Delete</button>
      </div>
    </article>`;
}

export async function adminInquiriesPage(root, state, ctx) {
  if (!hasAdminAccess(state, root)) return;
  const active = 'inquiries';
  const title = 'Customer inquiries';
  const subtitle = 'Test drive bookings, import quotes, valuations and contact messages from the website.';
  const actions = `<button class="btn btn-outline btn-sm" type="button" data-admin-refresh>${icon('up')} Refresh</button>`;

  if (!ctx.quiet) setAdminShell(root, { active, title, subtitle, actions, content: loadingBlock('Loading inquiries…') });

  let inquiries;
  try {
    const data = await api.get('/api/admin/inquiries');
    inquiries = data.inquiries || [];
  } catch (err) {
    if (!ctx.isActive()) return;
    setAdminShell(root, { active, title, subtitle, actions, content: adminErrorCard(err.message, 'Could not load inquiries') });
    return;
  }
  if (!ctx.isActive()) return;

  const items = [...inquiries];
  let filter = 'all';
  const filterKeys = ['all', ...INQUIRY_STATUSES];
  const countFor = (key) => (key === 'all' ? items.length : items.filter((item) => item.status === key).length);

  const content = `
    <div class="pill-filters" id="inquiryFilters" role="group" aria-label="Filter inquiries by status">
      ${filterKeys
        .map(
          (key) => `<button class="pill${key === 'all' ? ' active' : ''}" type="button" data-filter="${key}" aria-pressed="${key === 'all'}">${key === 'all' ? 'All' : esc(statusLabel(key))} (<span data-count="${key}">${countFor(key)}</span>)</button>`,
        )
        .join('')}
    </div>
    <div class="admin-list" id="inquiryList">
      ${items.map((item) => inquiryAdminCardHtml(item, state)).join('')}
    </div>
    <div class="empty-state" id="inquiryEmpty" hidden>
      <div class="empty-icon">${icon('inbox')}</div>
      <strong>No inquiries yet</strong>
      <p>New test drive bookings, import quotes, valuations and messages from the website will appear here.</p>
    </div>`;

  setAdminShell(root, { active, title, subtitle, actions, content });

  const listEl = root.querySelector('#inquiryList');
  const filtersEl = root.querySelector('#inquiryFilters');
  const emptyEl = root.querySelector('#inquiryEmpty');

  const paintCounts = () => {
    filtersEl?.querySelectorAll('[data-count]').forEach((el) => {
      el.textContent = String(countFor(el.dataset.count));
    });
  };

  const applyFilter = () => {
    let visible = 0;
    listEl?.querySelectorAll('[data-inquiry-id]').forEach((card) => {
      const show = filter === 'all' || card.dataset.status === filter;
      card.hidden = !show;
      if (show) visible += 1;
    });
    if (!emptyEl) return;
    emptyEl.hidden = visible > 0;
    if (visible > 0) return;
    const strong = emptyEl.querySelector('strong');
    const p = emptyEl.querySelector('p');
    if (!items.length) {
      if (strong) strong.textContent = 'No inquiries yet';
      if (p) p.textContent = 'When customers book test drives, request valuations, ask for import quotes or send a message, they appear here.';
    } else {
      if (strong) strong.textContent = `No ${filter === 'all' ? '' : `${statusLabel(filter).toLowerCase()} `}inquiries`;
      if (p) p.textContent = 'Try another filter to see more customer requests.';
    }
  };
  applyFilter();

  filtersEl?.addEventListener('click', (event) => {
    const pill = event.target.closest('[data-filter]');
    if (!pill) return;
    filter = pill.dataset.filter;
    filtersEl.querySelectorAll('[data-filter]').forEach((p) => {
      const on = p.dataset.filter === filter;
      p.classList.toggle('active', on);
      p.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    applyFilter();
  });

  listEl?.addEventListener('change', async (event) => {
    const select = event.target.closest('[data-inquiry-status]');
    if (!select) return;
    const card = select.closest('[data-inquiry-id]');
    const id = Number(card?.dataset.inquiryId);
    const item = items.find((entry) => entry.id === id);
    if (!card || !item) return;
    const status = select.value;
    select.disabled = true;
    try {
      await api.patch(`/api/admin/inquiries/${id}`, { status });
      item.status = status;
      card.dataset.status = status;
      const pill = card.querySelector('[data-inquiry-pill]');
      if (pill) {
        pill.className = `status-pill status-${status}`;
        pill.textContent = statusLabel(status);
      }
      select.disabled = false;
      toast(`Marked ${item.name}'s inquiry as ${statusLabel(status).toLowerCase()}.`, 'success');
      paintCounts();
      applyFilter();
    } catch (err) {
      select.value = item.status;
      select.disabled = false;
      toast(err.message || 'Could not update the inquiry status.', 'error');
    }
  });

  listEl?.addEventListener('click', async (event) => {
    const del = event.target.closest('[data-delete-inquiry]');
    if (!del) return;
    const id = Number(del.dataset.deleteInquiry);
    const item = items.find((entry) => entry.id === id);
    const ok = await confirmDialog({
      title: 'Delete this inquiry?',
      message: item ? `The request from ${item.name} will be permanently removed.` : 'This inquiry will be permanently removed.',
      confirmText: 'Delete inquiry',
    });
    if (!ok) return;
    del.disabled = true;
    try {
      await api.del(`/api/admin/inquiries/${id}`);
      const index = items.findIndex((entry) => entry.id === id);
      if (index !== -1) items.splice(index, 1);
      del.closest('[data-inquiry-id]')?.remove();
      paintCounts();
      applyFilter();
      toast('Inquiry deleted.', 'success');
    } catch (err) {
      del.disabled = false;
      toast(err.message || 'Could not delete the inquiry.', 'error');
    }
  });
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

function orderAdminCardHtml(order, state) {
  const phoneDigits = String(order.phone || '').replace(/[^+\d]/g, '');
  const waMsg = `Hello ${order.fullName}, this is Ssetti Motors about your reservation request ${order.reference} (total ${fmtUGX(order.total)}).`;
  return `
    <article class="admin-item-card" data-order-id="${order.id}" data-status="${esc(order.status)}">
      <div class="admin-item-head">
        <div>
          <h4>${esc(order.reference)} <span class="order-date">${esc(fmtDate(order.createdAt, { withTime: true }))}</span></h4>
          <div class="item-sub">${esc(order.fullName)} • ${esc(order.phone)}${order.email ? ` • ${esc(order.email)}` : ''}</div>
        </div>
        <span class="status-pill status-${esc(order.status)}" data-order-pill>${esc(statusLabel(order.status))}</span>
      </div>
      <div class="admin-item-body">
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
        <div class="detail-chips">
          <span class="detail-chip"><b>Payment:</b> ${esc(paymentLabel(order.paymentMethod))}</span>
          <span class="detail-chip"><b>Subtotal:</b> ${fmtUGX(order.subtotal)}</span>
          ${order.savings ? `<span class="detail-chip"><b>Savings:</b> ${fmtUGX(order.savings)}</span>` : ''}
          <span class="detail-chip"><b>Total:</b> ${fmtUGX(order.total)}</span>
          <span class="detail-chip"><b>Account:</b> Customer #${order.userId}</span>
        </div>
        ${order.city || order.address ? `<p style="margin-top:.45rem">Delivery: ${esc([order.address, order.city].filter(Boolean).join(', '))}</p>` : ''}
        ${order.note ? `<p style="margin-top:.25rem">Note: ${esc(order.note)}</p>` : ''}
      </div>
      <div class="admin-item-foot">
        <div class="inline-actions">
          <label class="sr-only" for="ord-status-${order.id}">Order status</label>
          <select class="status-select" id="ord-status-${order.id}" data-order-status aria-label="Order status">${statusOptions(ORDER_STATUSES, order.status)}</select>
          ${phoneDigits ? `<a class="btn btn-outline btn-sm" href="tel:${esc(phoneDigits)}">Call</a>` : ''}
          <a class="btn btn-outline btn-sm" href="${esc(waLink(state, waMsg))}" target="_blank" rel="noopener">WhatsApp</a>
        </div>
        <button class="btn btn-danger btn-sm" type="button" data-delete-order="${order.id}">Delete</button>
      </div>
    </article>`;
}

export async function adminOrdersPage(root, state, ctx) {
  if (!hasAdminAccess(state, root)) return;
  const active = 'orders';
  const title = 'Reservation orders';
  const subtitle = 'Confirm customer reservations, update delivery status and keep contact details handy.';
  const actions = `<button class="btn btn-outline btn-sm" type="button" data-admin-refresh>${icon('up')} Refresh</button>`;

  if (!ctx.quiet) setAdminShell(root, { active, title, subtitle, actions, content: loadingBlock('Loading orders…') });

  let orders;
  try {
    const data = await api.get('/api/admin/orders');
    orders = data.orders || [];
  } catch (err) {
    if (!ctx.isActive()) return;
    setAdminShell(root, { active, title, subtitle, actions, content: adminErrorCard(err.message, 'Could not load orders') });
    return;
  }
  if (!ctx.isActive()) return;

  const items = [...orders];
  let filter = 'all';
  const filterKeys = ['all', ...ORDER_STATUSES];
  const countFor = (key) => (key === 'all' ? items.length : items.filter((item) => item.status === key).length);

  const content = `
    <div class="pill-filters" id="orderFilters" role="group" aria-label="Filter orders by status">
      ${filterKeys
        .map(
          (key) => `<button class="pill${key === 'all' ? ' active' : ''}" type="button" data-filter="${key}" aria-pressed="${key === 'all'}">${key === 'all' ? 'All' : esc(statusLabel(key))} (<span data-count="${key}">${countFor(key)}</span>)</button>`,
        )
        .join('')}
    </div>
    <div class="admin-list" id="orderList">
      ${items.map((item) => orderAdminCardHtml(item, state)).join('')}
    </div>
    <div class="empty-state" id="orderEmpty" hidden>
      <div class="empty-icon">${icon('receipt')}</div>
      <strong>No reservation orders yet</strong>
      <p>When customers check out from their cart, their reservation requests appear here with contact and payment details.</p>
    </div>`;

  setAdminShell(root, { active, title, subtitle, actions, content });

  const listEl = root.querySelector('#orderList');
  const filtersEl = root.querySelector('#orderFilters');
  const emptyEl = root.querySelector('#orderEmpty');

  const paintCounts = () => {
    filtersEl?.querySelectorAll('[data-count]').forEach((el) => {
      el.textContent = String(countFor(el.dataset.count));
    });
  };

  const applyFilter = () => {
    let visible = 0;
    listEl?.querySelectorAll('[data-order-id]').forEach((card) => {
      const show = filter === 'all' || card.dataset.status === filter;
      card.hidden = !show;
      if (show) visible += 1;
    });
    if (!emptyEl) return;
    emptyEl.hidden = visible > 0;
    if (visible > 0) return;
    const strong = emptyEl.querySelector('strong');
    const p = emptyEl.querySelector('p');
    if (!items.length) {
      if (strong) strong.textContent = 'No reservation orders yet';
      if (p) p.textContent = 'When customers check out from their cart, their reservation requests appear here with contact and payment details.';
    } else {
      if (strong) strong.textContent = `No ${filter === 'all' ? '' : `${statusLabel(filter).toLowerCase()} `}orders`;
      if (p) p.textContent = 'Try another filter to see more orders.';
    }
  };
  applyFilter();

  filtersEl?.addEventListener('click', (event) => {
    const pill = event.target.closest('[data-filter]');
    if (!pill) return;
    filter = pill.dataset.filter;
    filtersEl.querySelectorAll('[data-filter]').forEach((p) => {
      const on = p.dataset.filter === filter;
      p.classList.toggle('active', on);
      p.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    applyFilter();
  });

  listEl?.addEventListener('change', async (event) => {
    const select = event.target.closest('[data-order-status]');
    if (!select) return;
    const card = select.closest('[data-order-id]');
    const id = Number(card?.dataset.orderId);
    const item = items.find((entry) => entry.id === id);
    if (!card || !item) return;
    const status = select.value;
    select.disabled = true;
    try {
      await api.patch(`/api/admin/orders/${id}`, { status });
      item.status = status;
      card.dataset.status = status;
      const pill = card.querySelector('[data-order-pill]');
      if (pill) {
        pill.className = `status-pill status-${status}`;
        pill.textContent = statusLabel(status);
      }
      select.disabled = false;
      toast(`${item.reference} marked as ${statusLabel(status).toLowerCase()}.`, 'success');
      paintCounts();
      applyFilter();
    } catch (err) {
      select.value = item.status;
      select.disabled = false;
      toast(err.message || 'Could not update the order status.', 'error');
    }
  });

  listEl?.addEventListener('click', async (event) => {
    const del = event.target.closest('[data-delete-order]');
    if (!del) return;
    const id = Number(del.dataset.deleteOrder);
    const item = items.find((entry) => entry.id === id);
    const ok = await confirmDialog({
      title: 'Delete this order?',
      message: item ? `Reservation ${item.reference} from ${item.fullName} will be permanently removed.` : 'This order will be permanently removed.',
      confirmText: 'Delete order',
    });
    if (!ok) return;
    del.disabled = true;
    try {
      await api.del(`/api/admin/orders/${id}`);
      const index = items.findIndex((entry) => entry.id === id);
      if (index !== -1) items.splice(index, 1);
      del.closest('[data-order-id]')?.remove();
      paintCounts();
      applyFilter();
      toast('Order deleted.', 'success');
    } catch (err) {
      del.disabled = false;
      toast(err.message || 'Could not delete the order.', 'error');
    }
  });
}
