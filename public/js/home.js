/* Ssetti Motors — home page (hero, inventory, updates, finance, forms) */

import { api } from './api.js';
import {
  carCard,
  updateCard,
  waLink,
} from './components.js';
import {
  CATEGORIES,
  CAT_LABELS,
  esc,
  fmtShort,
  fmtUGX,
  icon,
  monthlyPayment,
  toast,
} from './utils.js';
import { greetingFor } from './greeting.js';

export const DEFAULT_FILTERS = { q: '', make: '', budget: '', sort: 'featured', cat: '' };

const CATEGORY_PILLS = [
  { value: '', label: 'All Cars' },
  { value: 'suv', label: 'SUVs' },
  { value: 'sedan', label: 'Sedans' },
  { value: 'hatchback', label: 'Hatchbacks' },
  { value: 'van', label: 'Vans' },
  { value: 'pickup', label: 'Pickups' },
  { value: 'luxury', label: 'Luxury' },
];

const BUDGETS = [
  { value: '', label: 'Any budget' },
  { value: 'under40', label: 'Under UGX 40M' },
  { value: '40-60', label: 'UGX 40M – 60M' },
  { value: '60-90', label: 'UGX 60M – 90M' },
  { value: '90plus', label: 'UGX 90M+' },
];

const TESTIMONIALS = [
  { q: '“I bought my Harrier from Ssetti Motors. Clean car, correct mileage, plates done in two days. The price on the windshield was the price I paid.”', n: 'Brian K.', m: 'Harrier owner, Namugongo' },
  { q: '“They imported my Premio from Japan exactly as I wanted. I got the auction sheet, shipping updates, everything. Zero stress.”', n: 'Grace N.', m: 'Premio owner, Najjera' },
  { q: '“Traded in my old Axio and topped up for a Forester. Fair valuation, financed the balance in 48 hours. Very professional team.”', n: 'David M.', m: 'Forester owner, Kira' },
  { q: '“Bought a Noah for our tour business. Sliding doors, 7 seats, serviced before handover. Our clients love it.”', n: 'Sarah & Tom', m: 'Tour operators, Entebbe' },
];

let testimonialTimer = null;

function uniqueMakes(cars) {
  const preferred = ['Toyota', 'Lexus', 'Subaru', 'Mercedes-Benz', 'BMW', 'Nissan', 'Honda', 'Isuzu', 'Mitsubishi'];
  const present = [...new Set(cars.map((car) => car.make).filter(Boolean))];
  present.sort((a, b) => {
    const ai = preferred.indexOf(a);
    const bi = preferred.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    return a.localeCompare(b);
  });
  return present;
}

function optionsHtml(items, selected) {
  return items
    .map((item) => `<option value="${esc(item.value)}"${item.value === selected ? ' selected' : ''}>${esc(item.label)}</option>`)
    .join('');
}

function filterCars(cars, filters, favorites) {
  const q = filters.q.trim().toLowerCase();
  const list = cars.filter((car) => {
    if (filters.cat === '__fav' && !favorites.has(car.id)) return false;
    if (filters.cat && filters.cat !== '__fav' && car.category !== filters.cat) return false;
    if (filters.make && car.make !== filters.make) return false;
    if (filters.budget) {
      const p = car.price;
      if (filters.budget === 'under40' && p >= 40000000) return false;
      if (filters.budget === '40-60' && (p < 40000000 || p >= 60000000)) return false;
      if (filters.budget === '60-90' && (p < 60000000 || p >= 90000000)) return false;
      if (filters.budget === '90plus' && p < 90000000) return false;
    }
    if (q) {
      const haystack = [
        car.name, car.make, car.year, CAT_LABELS[car.category] || car.category, car.color, car.fuel,
        car.badge || '', car.transmission || '', car.status,
      ].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...list];
  switch (filters.sort) {
    case 'price-asc':
      sorted.sort((a, b) => a.price - b.price || a.id - b.id);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.price - a.price || a.id - b.id);
      break;
    case 'year-desc':
      sorted.sort((a, b) => b.year - a.year || b.id - a.id);
      break;
    case 'mileage-asc':
      sorted.sort((a, b) => a.mileageKm - b.mileageKm || a.id - b.id);
      break;
    case 'newest':
      sorted.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id - a.id);
      break;
    default:
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured) || String(b.createdAt).localeCompare(String(a.createdAt)) || b.id - a.id);
  }
  return sorted;
}

function emptyStateHtml(state) {
  if (state.filters.cat === '__fav' && state.user) {
    return `
      <div class="empty-icon">${icon('heart')}</div>
      <strong>No saved cars yet</strong>
      <p>Tap the heart on any car to add it to your wishlist. Your saved cars stay in your account on every device.</p>
      <div>
        <button class="btn btn-gold btn-sm" type="button" data-action="reset-inventory">Browse all cars</button>
        <a class="btn btn-outline btn-sm" href="#/wishlist">Open wishlist</a>
      </div>`;
  }
  return `
    <div class="empty-icon">${icon('search')}</div>
    <strong>No cars match your search</strong>
    <p>Try a different make, body type or budget — or tell us what you want and we'll import it for you.</p>
    <div>
      <button class="btn btn-outline btn-sm" type="button" data-action="reset-inventory">Clear filters</button>
      <a class="btn btn-gold btn-sm" href="#/import">Import my car</a>
    </div>`;
}

function updateInventory(root, state) {
  const grid = root.querySelector('#carGrid');
  if (!grid) return;
  const list = filterCars(state.cars, state.filters, state.favorites);
  grid.innerHTML = list.map((car) => carCard(car, state)).join('');
  const countEl = root.querySelector('#resultCount');
  if (countEl) countEl.textContent = String(list.length);
  const empty = root.querySelector('#emptyState');
  if (empty) {
    empty.hidden = list.length > 0;
    empty.innerHTML = list.length ? '' : emptyStateHtml(state);
  }
  // keep filter controls in sync when changed by hero search / reset
  const map = {
    searchInput: state.filters.q,
    makeFilter: state.filters.make,
    budgetFilter: state.filters.budget,
    sortSelect: state.filters.sort,
  };
  for (const [id, value] of Object.entries(map)) {
    const el = root.querySelector(`#${id}`);
    if (el && el.value !== value) el.value = value;
  }
  root.querySelectorAll('#categoryPills [data-cat]').forEach((pill) => {
    const active = pill.dataset.cat === state.filters.cat;
    pill.classList.toggle('active', active);
    pill.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function heroGreetingHtml(state) {
  if (!state.user) return '';
  const cartCount = state.cart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  const greeting = greetingFor(state.user, {
    kind: state.greetingKind,
    favoritesCount: state.favorites.size,
    cartCount,
  });
  const links = [
    greeting.favoritesCount > 0
      ? `<a href="#/wishlist">${icon('heart')} ${greeting.favoritesCount} saved car${greeting.favoritesCount === 1 ? '' : 's'}</a>`
      : '',
    greeting.cartCount > 0
      ? `<a href="#/cart">${icon('cart')} ${greeting.cartCount} in your cart</a>`
      : '',
  ].join('');
  return `
    <div class="hero-greeting" data-greeting data-greeting-kind="${esc(greeting.kind)}" data-greeting-tod="${esc(greeting.timeOfDay)}" role="status">
      <span class="hero-greeting-icon">${icon(greeting.icon)}</span>
      <div class="hero-greeting-copy">
        <p class="hero-greeting-title">${esc(greeting.headline)}</p>
        <p class="hero-greeting-sub">${esc(greeting.subline)}</p>
        ${links ? `<div class="hero-greeting-links">${links}</div>` : ''}
      </div>
    </div>`;
}

export function renderHome(root, state, ctx) {
  if (testimonialTimer) {
    clearInterval(testimonialTimer);
    testimonialTimer = null;
  }

  const makes = uniqueMakes(state.cars);
  const filters = state.filters;
  const makeOptions = optionsHtml(
    [{ value: '', label: 'All makes' }, ...makes.map((m) => ({ value: m, label: m }))],
    filters.make,
  );
  const typeOptions = optionsHtml(
    [{ value: '', label: 'All types' }, ...CATEGORIES.map((c) => ({ value: c, label: CAT_LABELS[c] }))],
    filters.cat === '__fav' ? '' : filters.cat,
  );
  const budgetOptions = optionsHtml(BUDGETS, filters.budget);
  const sortOptions = optionsHtml(
    [
      { value: 'featured', label: 'Sort: Featured first' },
      { value: 'newest', label: 'Sort: Newest arrivals' },
      { value: 'price-asc', label: 'Price: Low → High' },
      { value: 'price-desc', label: 'Price: High → Low' },
      { value: 'year-desc', label: 'Year: Newest first' },
      { value: 'mileage-asc', label: 'Mileage: Lowest first' },
    ],
    filters.sort,
  );
  const pillsHtml = [
    ...CATEGORY_PILLS.map((p) => `<button class="pill${filters.cat === p.value ? ' active' : ''}" type="button" data-cat="${p.value}" aria-pressed="${filters.cat === p.value}">${p.label}</button>`),
    `<button class="pill pill-fav${filters.cat === '__fav' ? ' active' : ''}" type="button" data-cat="__fav" aria-pressed="${filters.cat === '__fav'}">♥ Saved only</button>`,
  ].join('');

  const stockCount = state.stockCount ?? state.cars.length;
  const updates = state.recentUpdates || [];
  const whatsappStock = waLink(state, 'Hello Ssetti Motors, please send me your full stock list.');
  const testDriveCars = state.cars.filter((car) => car.status !== 'sold');
  const prefillName = state.user?.name || '';
  const prefillPhone = state.user?.phone || '';

  root.innerHTML = `
    <!-- ===== HERO ===== -->
    <section class="hero" id="home">
      <div class="hero-bg"></div>
      <div class="container hero-content">
        ${heroGreetingHtml(state)}
        <span class="eyebrow">★ Uganda's trusted car dealer — Kampala</span>
        <h1>Find a car you'll <span class="gold">love to drive.</span></h1>
        <p class="hero-sub">Quality-inspected Toyota, Lexus, Subaru, Mercedes-Benz, BMW &amp; more — at fair, transparent prices in Uganda Shillings. Financing, trade-ins and import-on-order available.</p>

        <form class="hero-search" id="heroSearch" aria-label="Quick car search">
          <div class="hs-field">
            <label for="hsMake">Make</label>
            <select id="hsMake">${makeOptions}</select>
          </div>
          <div class="hs-field">
            <label for="hsType">Body type</label>
            <select id="hsType">${typeOptions}</select>
          </div>
          <div class="hs-field">
            <label for="hsBudget">Budget</label>
            <select id="hsBudget">${budgetOptions}</select>
          </div>
          <button class="btn btn-gold hs-btn" type="submit">
            ${icon('search')} Search Cars
          </button>
        </form>

        <div class="hero-stats">
          <div><strong>850+</strong><span>Cars sold</span></div>
          <div><strong>${esc(String(stockCount))}</strong><span>Cars in stock</span></div>
          <div><strong>98%</strong><span>Happy customers</span></div>
          <div><strong>UGX</strong><span>Transparent pricing</span></div>
        </div>
      </div>
    </section>

    <!-- ===== BRANDS ===== -->
    <div class="brands">
      <div class="container brands-inner" aria-label="Brands we stock">
        <span>TOYOTA</span><span>LEXUS</span><span>SUBARU</span><span>MERCEDES-BENZ</span>
        <span>BMW</span><span>NISSAN</span><span>HONDA</span><span>ISUZU</span><span>MITSUBISHI</span>
      </div>
    </div>

    <!-- ===== INVENTORY ===== -->
    <section class="section" id="cars">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow dark">Our showroom &amp; stockyard</span>
            <h2>Cars for sale in Uganda</h2>
            <p>Every car is inspected, mileage-checked and road-ready. Prices include number plates &amp; transfer handled for you.</p>
          </div>
          <a class="btn btn-outline" href="${whatsappStock}" target="_blank" rel="noopener">Get full stock list on WhatsApp →</a>
        </div>

        <div class="filters card">
          <div class="filter-row">
            <div class="search-box">
              ${icon('search')}
              <input type="search" id="searchInput" value="${esc(filters.q)}" placeholder="Search by model — e.g. Harrier, Premio, Forester…" aria-label="Search cars">
            </div>
            <select id="makeFilter" aria-label="Filter by make">${makeOptions}</select>
            <select id="budgetFilter" aria-label="Filter by budget">${budgetOptions}</select>
            <select id="sortSelect" aria-label="Sort cars">${sortOptions}</select>
          </div>
          <div class="pills" id="categoryPills" role="group" aria-label="Car category">${pillsHtml}</div>
        </div>

        <p class="results-line"><span id="resultCount">0</span> cars available <span class="dot">•</span> <button class="link-btn" id="resetFilters" type="button">Reset filters</button></p>

        <div class="car-grid" id="carGrid"></div>
        <div class="empty-state" id="emptyState" hidden></div>
      </div>
    </section>

    <!-- ===== UPDATES ===== -->
    <section class="section section-alt" id="updates">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow dark">Latest from the showroom</span>
            <h2>Car updates, new arrivals &amp; price drops</h2>
            <p>Fresh photos, price changes and arrival notes posted by the Ssetti Motors team.</p>
          </div>
          <a class="btn btn-outline" href="#/updates">View all updates →</a>
        </div>
        ${
          updates.length
            ? `<div class="updates-grid">${updates.map(updateCard).join('')}</div>`
            : `<div class="empty-state"><div class="empty-icon">${icon('megaphone')}</div><strong>No updates yet</strong><p>New arrivals, price drops and showroom news will appear here.</p></div>`
        }
      </div>
    </section>

    <!-- ===== WHY ===== -->
    <section class="section" id="why">
      <div class="container">
        <div class="section-head center">
          <div>
            <span class="eyebrow dark">Why Ssetti Motors</span>
            <h2>Buy with confidence</h2>
            <p>No stories. No hidden costs. Just good cars and honest service.</p>
          </div>
        </div>
        <div class="why-grid">
          <article class="why-card"><span class="why-icon">✓</span><h3>Inspected &amp; Certified</h3><p>150-point mechanical &amp; body inspection on every car. Auction sheets from Japan shown on request.</p></article>
          <article class="why-card"><span class="why-icon">UGX</span><h3>Fair UGX Pricing</h3><p>Clear prices in Uganda Shillings — no surprises. Number plates &amp; transfer assistance included.</p></article>
          <article class="why-card"><span class="why-icon">%</span><h3>Financing Available</h3><p>Bank &amp; SACCO financing with deposits from 30%. Approvals in as little as 48 hours.</p></article>
          <article class="why-card"><span class="why-icon">⇄</span><h3>Trade-Ins Welcome</h3><p>Trade your current car for credit towards your next one. Free valuation at our showroom.</p></article>
          <article class="why-card"><span class="why-icon">◷</span><h3>Warranty &amp; Service</h3><p>3-month engine &amp; gearbox warranty on most cars, plus our Kampala service partner network.</p></article>
          <article class="why-card"><span class="why-icon">✈</span><h3>Import on Order</h3><p>Can't find it in stock? We import from Japan, UK &amp; South Africa — door-to-door in 6–8 weeks.</p></article>
        </div>
      </div>
    </section>

    <!-- ===== FINANCE ===== -->
    <section class="section finance" id="finance">
      <div class="container finance-grid">
        <div class="finance-copy">
          <span class="eyebrow">Car financing</span>
          <h2>Own it now, pay in easy monthly instalments.</h2>
          <p>Use the calculator to estimate your monthly payment. Bring a payslip / bank statements and ID — we handle the bank paperwork with you.</p>
          <ol class="steps">
            <li><strong>1.</strong> Choose your car &amp; deposit (from 30%)</li>
            <li><strong>2.</strong> We submit to our partner banks</li>
            <li><strong>3.</strong> Approval in ~48 hours</li>
            <li><strong>4.</strong> Drive away — plates sorted</li>
          </ol>
        </div>
        <div class="calc card">
          <h3>Finance calculator</h3>
          <label>Car price (UGX)
            <input type="number" id="finPrice" value="${Number(state.financePrice) || 68500000}" min="5000000" step="500000" inputmode="numeric">
          </label>
          <label>Your deposit: <output id="depOut" for="finDepositPct">UGX 20,550,000 (30%)</output>
            <input type="range" id="finDepositPct" min="20" max="80" value="30" step="5">
          </label>
          <label>Repayment period
            <select id="finTerm">
              <option value="24">24 months (2 years)</option>
              <option value="36">36 months (3 years)</option>
              <option value="48" selected>48 months (4 years)</option>
              <option value="60">60 months (5 years)</option>
            </select>
          </label>
          <div class="calc-result">
            <span>Estimated monthly payment</span>
            <strong id="finMonthly">UGX 1,433,711</strong>
            <small id="finDetail">Loan UGX 48M over 48 months at ~19% p.a. Final terms by lender.</small>
          </div>
          <button class="btn btn-gold btn-block" type="button" id="finApply">Apply via WhatsApp →</button>
          <p class="form-note center">Estimate only — final rate and term depend on lender approval.</p>
        </div>
      </div>
    </section>

    <!-- ===== IMPORT ON ORDER ===== -->
    <section class="section" id="import">
      <div class="container import-grid">
        <div class="import-copy">
          <span class="eyebrow dark">Can't find it here?</span>
          <h2>We import your dream car for you.</h2>
          <p>From verified dealers &amp; auctions in <strong>Japan, the UK and South Africa</strong>. You get the auction sheet, shipping updates at every step, and clearing handled at Mombasa &amp; Kampala.</p>
          <ul class="check-list">
            <li>Transparent cost breakdown — no hidden charges</li>
            <li>Pay deposit to start, balance on arrival</li>
            <li>Popular: Harrier, Premio, Mark X, Noah, Prado, Lexus RX</li>
          </ul>
          <form class="inline-form" id="importForm">
            <div class="full">
              <input type="text" id="importCar" name="car" placeholder="Which car do you want? e.g. Toyota Harrier 2019" required aria-label="Car you want imported">
            </div>
            <div>
              <input type="text" id="importName" name="name" value="${esc(prefillName)}" placeholder="Your name" required aria-label="Your name">
            </div>
            <div>
              <input type="tel" id="importPhone" name="phone" value="${esc(prefillPhone)}" placeholder="Phone / WhatsApp" required aria-label="Phone or WhatsApp number">
            </div>
            <button class="btn btn-dark full" type="submit">Get a quote</button>
          </form>
          <small class="muted">Typical timeline: 6–8 weeks door-to-door.</small>
        </div>
        <div class="import-steps card">
          <h3>How import-on-order works</h3>
          <div class="istep"><strong>01</strong><div><h4>Tell us the car</h4><p>Model, year, budget &amp; must-have features.</p></div></div>
          <div class="istep"><strong>02</strong><div><h4>We source &amp; you approve</h4><p>We send real listings / auction sheets for your OK.</p></div></div>
          <div class="istep"><strong>03</strong><div><h4>Ship &amp; clear</h4><p>Marine insurance, shipping to Mombasa, duty &amp; clearing.</p></div></div>
          <div class="istep"><strong>04</strong><div><h4>Deliver in Kampala</h4><p>Inspection, plates &amp; handover at our showroom.</p></div></div>
        </div>
      </div>
    </section>

    <!-- ===== SELL / TRADE-IN ===== -->
    <section class="section section-dark" id="sell">
      <div class="container sell-grid">
        <div>
          <span class="eyebrow">Sell or trade in</span>
          <h2>Get a fair price for your car — today.</h2>
          <p class="light-p">Free valuation in 30 minutes at our Kampala showroom. Cash buyers available, or trade in against any car in stock.</p>
          <ul class="check-list light">
            <li>Paid same day for clean cars (EFT)</li>
            <li>We handle transfer &amp; paperwork</li>
            <li>No obligation — get your valuation first</li>
          </ul>
        </div>
        <form class="card sell-form" id="sellForm">
          <h3>Free valuation</h3>
          <div class="form-2">
            <label>Your name<input required name="name" value="${esc(prefillName)}" placeholder="e.g. Namono Grace"></label>
            <label>Phone (WhatsApp)<input required name="phone" type="tel" value="${esc(prefillPhone)}" placeholder="0700 000 000"></label>
          </div>
          <div class="form-2">
            <label>Car make &amp; model<input required name="car" placeholder="Toyota Premio 2017"></label>
            <label>Year<input name="year" type="number" min="1990" max="${new Date().getFullYear() + 1}" placeholder="2017"></label>
          </div>
          <label>Mileage (km)<input name="mileage" type="number" min="0" placeholder="85,000"></label>
          <label>Notes<textarea name="notes" rows="3" placeholder="Condition, service history, any issues…"></textarea></label>
          <button class="btn btn-gold btn-block" type="submit">Request my valuation →</button>
          <small class="muted center" style="display:block;margin-top:.6rem">We'll WhatsApp you back within 1 business hour.</small>
        </form>
      </div>
    </section>

    <!-- ===== TESTIMONIALS ===== -->
    <section class="section" id="reviews">
      <div class="container">
        <div class="section-head center">
          <div>
            <span class="eyebrow dark">Customer reviews</span>
            <h2>Ugandans trust Ssetti Motors</h2>
          </div>
        </div>
        <div class="testimonial" id="testimonialBox">
          <div class="stars" aria-label="5 out of 5 stars">★★★★★</div>
          <blockquote id="tQuote"></blockquote>
          <p><strong id="tName"></strong> <span id="tMeta"></span></p>
          <div class="t-dots" id="tDots"></div>
        </div>
      </div>
    </section>

    <!-- ===== CONTACT ===== -->
    <section class="section section-alt" id="contact">
      <div class="container contact-grid">
        <div>
          <span class="eyebrow dark">Visit us</span>
          <h2>Come see the cars in person.</h2>
          <div class="contact-cards">
            <div class="c-card"><h4>Showroom</h4><p>Plot 12, Industrial Area<br>Kampala, Uganda<br><small>Near the railway line — ample parking</small></p></div>
            <div class="c-card"><h4>Call / WhatsApp</h4><p><a href="tel:+256701234567">+256 701 234 567</a><br><a href="tel:+256772123456">+256 772 123 456</a><br><a href="mailto:sales@ssettimotors.co.ug">sales@ssettimotors.co.ug</a></p></div>
            <div class="c-card"><h4>Opening hours</h4><p>Mon–Sat: 8:00am – 7:00pm<br>Sunday: 11:00am – 5:00pm<br><small>Test drives daily — bring your licence</small></p></div>
          </div>
          <div class="map-wrap">
            <iframe title="Map — Ssetti Motors, Kampala" src="https://www.google.com/maps?q=Industrial+Area,+Kampala,+Uganda&amp;z=14&amp;output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
          </div>
        </div>
        <form class="card contact-form" id="testDriveForm">
          <h3>Book a test drive / viewing</h3>
          <label>Full name<input required name="name" value="${esc(prefillName)}" placeholder="Your name"></label>
          <label>Phone (WhatsApp)<input required name="phone" type="tel" value="${esc(prefillPhone)}" placeholder="0700 000 000"></label>
          <label>Car you're interested in
            <select name="carId" id="tdCarSelect">
              <option value="">Any / not sure yet</option>
              ${testDriveCars.map((car) => `<option value="${car.id}">${esc(car.year)} ${esc(car.name)} — ${fmtUGX(car.price)}${car.status !== 'available' ? ` (${esc(car.status)})` : ''}</option>`).join('')}
            </select>
          </label>
          <div class="form-2">
            <label>Preferred date<input name="date" type="date"></label>
            <label>Preferred time
              <select name="time"><option>Morning</option><option>Midday</option><option>Afternoon</option><option>Evening</option></select>
            </label>
          </div>
          <label>Message<textarea name="message" rows="3" placeholder="Anything we should prepare?"></textarea></label>
          <button class="btn btn-gold btn-block" type="submit">Book via WhatsApp →</button>
          <small class="muted center" style="display:block;margin-top:.6rem">Or just walk in — we're open 7 days.</small>
        </form>
      </div>
    </section>
  `;

  bindHome(root, state, ctx);
  updateInventory(root, state);
}

function selectOptionLabel(select) {
  if (!select || select.selectedIndex < 0) return '';
  return select.options[select.selectedIndex]?.textContent || '';
}

async function saveInquiry(payload) {
  try {
    await api.post('/api/inquiries', payload);
    return true;
  } catch (err) {
    toast(err.message || 'We could not save the request. Please try WhatsApp instead.', 'error');
    return false;
  }
}

function bindHome(root, state, ctx) {
  const $ = (sel) => root.querySelector(sel);

  // ----- Inventory filters (live, without losing input focus) -----
  const searchInput = $('#searchInput');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      state.filters.q = searchInput.value;
      updateInventory(root, state);
    });
  }
  $('#makeFilter')?.addEventListener('change', (e) => {
    state.filters.make = e.target.value;
    updateInventory(root, state);
  });
  $('#budgetFilter')?.addEventListener('change', (e) => {
    state.filters.budget = e.target.value;
    updateInventory(root, state);
  });
  $('#sortSelect')?.addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    updateInventory(root, state);
  });
  $('#categoryPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill[data-cat]');
    if (!btn) return;
    const cat = btn.dataset.cat;
    if (cat === '__fav' && !state.user) {
      ctx.openAuth({
        mode: 'login',
        message: 'Sign in to see the cars you have saved.',
        pendingAction: () => {
          state.filters.cat = '__fav';
          ctx.refresh();
        },
      });
      return;
    }
    state.filters.cat = cat;
    updateInventory(root, state);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('#cars')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  });
  $('#resetFilters')?.addEventListener('click', () => {
    state.filters = { ...DEFAULT_FILTERS };
    updateInventory(root, state);
    updateHeroControls(root, state);
  });

  // ----- Hero quick search -----
  $('#heroSearch')?.addEventListener('submit', (e) => {
    e.preventDefault();
    state.filters.make = $('#hsMake')?.value || '';
    state.filters.cat = $('#hsType')?.value || '';
    state.filters.budget = $('#hsBudget')?.value || '';
    updateInventory(root, state);
    updateHeroControls(root, state);
    $('#cars')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ----- Finance calculator -----
  const finPrice = $('#finPrice');
  const finPct = $('#finDepositPct');
  const finTerm = $('#finTerm');
  const updateFinance = () => {
    const price = Math.max(0, Number(finPrice?.value) || 0);
    const pct = Number(finPct?.value) || 30;
    const term = Number(finTerm?.value) || 48;
    state.financePrice = price;
    const depOut = $('#depOut');
    const monthlyOut = $('#finMonthly');
    const detailOut = $('#finDetail');
    if (depOut) depOut.textContent = `${fmtUGX(price * pct / 100)} (${pct}%)`;
    if (monthlyOut) monthlyOut.textContent = price ? fmtUGX(monthlyPayment(price, pct, term)) : 'UGX —';
    if (detailOut) {
      detailOut.textContent = price
        ? `Loan ${fmtShort(price * (1 - pct / 100))} over ${term} months at ~19% p.a. Final terms by lender.`
        : 'Enter a car price to see your estimate.';
    }
  };
  ['input', 'change'].forEach((evt) => {
    finPrice?.addEventListener(evt, updateFinance);
    finPct?.addEventListener(evt, updateFinance);
    finTerm?.addEventListener(evt, updateFinance);
  });
  updateFinance();
  $('#finApply')?.addEventListener('click', () => {
    const price = Number(finPrice?.value) || 0;
    const pct = Number(finPct?.value) || 30;
    const term = Number(finTerm?.value) || 48;
    const msg = `Hello Ssetti Motors, I'd like to apply for car financing.\nCar price: ${fmtUGX(price)}\nDeposit: ${pct}% (${fmtUGX(price * pct / 100)})\nTerm: ${term} months\nEstimated monthly: ${fmtUGX(monthlyPayment(price, pct, term))}`;
    window.open(waLink(state, msg), '_blank', 'noopener');
    toast('Opening WhatsApp with your finance details…');
  });

  // ----- Import form (saved to database + WhatsApp) -----
  $('#importForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const car = String($('#importCar')?.value || '').trim();
    const name = String($('#importName')?.value || '').trim();
    const phone = String($('#importPhone')?.value || '').trim();
    if (!car || name.length < 2 || !phone) {
      toast('Please enter the car, your name and phone number.', 'error');
      return;
    }
    window.open(waLink(state, `Hello Ssetti Motors, please quote me for importing a ${car}. My name is ${name}, phone ${phone}.`), '_blank', 'noopener');
    toast('Import request ready in WhatsApp…');
    const ok = await saveInquiry({
      type: 'import',
      name,
      phone,
      subject: 'Import-on-order quote',
      message: `Wants to import: ${car}`,
      details: { car },
    });
    if (ok) {
      toast('Import request saved — we will get back to you shortly.', 'success');
      e.target.reset();
      const nameInput = $('#importName');
      const phoneInput = $('#importPhone');
      if (nameInput) nameInput.value = state.user?.name || '';
      if (phoneInput) phoneInput.value = state.user?.phone || '';
    }
  });

  // ----- Sell / trade-in form -----
  $('#sellForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v).trim()]));
    const lines = [
      `Name: ${data.name}`, `Phone: ${data.phone}`, `Car: ${data.car}`,
      data.year ? `Year: ${data.year}` : '', data.mileage ? `Mileage: ${data.mileage} km` : '',
      data.notes ? `Notes: ${data.notes}` : '',
    ].filter(Boolean).join('\n');
    window.open(waLink(state, `Hello Ssetti Motors, I'd like a free valuation for my car:\n${lines}`), '_blank', 'noopener');
    toast('Valuation details ready in WhatsApp…');
    const ok = await saveInquiry({
      type: 'trade_in',
      name: data.name,
      phone: data.phone,
      subject: 'Free car valuation / trade-in',
      message: data.notes || `Car: ${data.car}`,
      details: { car: data.car, year: data.year, mileage: data.mileage, notes: data.notes },
    });
    if (ok) {
      toast('Valuation request saved! We will WhatsApp you back shortly.', 'success');
      e.target.reset();
      const nameInput = e.target.querySelector('[name="name"]');
      const phoneInput = e.target.querySelector('[name="phone"]');
      if (nameInput) nameInput.value = state.user?.name || '';
      if (phoneInput) phoneInput.value = state.user?.phone || '';
    }
  });

  // ----- Test drive / contact form -----
  $('#testDriveForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v).trim()]));
    const carSelect = $('#tdCarSelect');
    const carLabel = data.carId ? selectOptionLabel(carSelect) : 'Any / not sure yet';
    const lines = [
      `Name: ${data.name}`, `Phone: ${data.phone}`, `Car: ${carLabel}`,
      data.date ? `Preferred date: ${data.date}` : '', data.time ? `Preferred time: ${data.time}` : '',
      data.message ? `Message: ${data.message}` : '',
    ].filter(Boolean).join('\n');
    window.open(waLink(state, `Hello Ssetti Motors, I'd like to book a test drive / viewing:\n${lines}`), '_blank', 'noopener');
    toast('Test drive request ready in WhatsApp. See you soon!');
    const ok = await saveInquiry({
      type: 'test_drive',
      name: data.name,
      phone: data.phone,
      carId: data.carId || null,
      subject: 'Test drive / viewing booking',
      message: data.message || `Interested in: ${carLabel}`,
      details: { car: carLabel, date: data.date, time: data.time },
    });
    if (ok) {
      toast('Test drive request saved! We will confirm on WhatsApp.', 'success');
      e.target.reset();
      const nameInput = e.target.querySelector('[name="name"]');
      const phoneInput = e.target.querySelector('[name="phone"]');
      if (nameInput) nameInput.value = state.user?.name || '';
      if (phoneInput) phoneInput.value = state.user?.phone || '';
    }
  });

  // ----- Testimonials rotator -----
  const tQuote = $('#tQuote');
  const tName = $('#tName');
  const tMeta = $('#tMeta');
  const tDots = $('#tDots');
  if (tQuote && tDots) {
    let idx = 0;
    tDots.innerHTML = TESTIMONIALS.map((_, i) => `<button type="button" aria-label="Review ${i + 1}" data-t="${i}"></button>`).join('');
    const showT = (i) => {
      idx = (i + TESTIMONIALS.length) % TESTIMONIALS.length;
      const item = TESTIMONIALS[idx];
      tQuote.textContent = item.q;
      tName.textContent = item.n;
      tMeta.textContent = '— ' + item.m;
      tDots.querySelectorAll('button').forEach((dot, j) => dot.classList.toggle('active', j === idx));
    };
    const restart = () => {
      if (testimonialTimer) clearInterval(testimonialTimer);
      testimonialTimer = setInterval(() => showT(idx + 1), 5500);
    };
    tDots.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-t]');
      if (!dot) return;
      showT(Number(dot.dataset.t));
      restart();
    });
    showT(0);
    restart();
  }
}

function updateHeroControls(root, state) {
  const hsMake = root.querySelector('#hsMake');
  const hsType = root.querySelector('#hsType');
  const hsBudget = root.querySelector('#hsBudget');
  if (hsMake) hsMake.value = state.filters.make;
  if (hsType) hsType.value = state.filters.cat === '__fav' ? '' : state.filters.cat;
  if (hsBudget) hsBudget.value = state.filters.budget;
  root.querySelectorAll('#categoryPills [data-cat]').forEach((pill) => {
    const active = pill.dataset.cat === state.filters.cat;
    pill.classList.toggle('active', active);
    pill.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}
