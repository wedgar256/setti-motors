/* Ssetti Motors — shared browser helpers */

export const CATEGORIES = ['suv', 'sedan', 'hatchback', 'van', 'pickup', 'luxury'];
export const CAT_LABELS = {
  suv: 'SUV',
  sedan: 'Sedan',
  hatchback: 'Hatchback',
  van: 'Van / 7-Seater',
  pickup: 'Pickup',
  luxury: 'Luxury',
};

export const FALLBACK_IMAGE = '/images/car-placeholder.svg';
export const WHATSAPP_FALLBACK = '256701234567';

export function fmtUGX(n) {
  return 'UGX ' + Math.round(Number(n) || 0).toLocaleString('en-US');
}

export function fmtShort(n) {
  const num = Number(n) || 0;
  if (num >= 1e6) {
    const m = num / 1e6;
    return 'UGX ' + (Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, '')) + 'M';
  }
  return fmtUGX(num);
}

/** Finance maths: 19% p.a. estimate (same formula as the original site). */
export function monthlyPayment(price, depositPct = 30, months = 48, annualRate = 0.19) {
  const principal = Number(price) * (1 - depositPct / 100);
  const r = annualRate / 12;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export const esc = escapeHtml;
export const attr = escapeHtml;

export function truncate(text, max = 150) {
  const str = String(text ?? '').trim();
  return str.length > max ? str.slice(0, max - 1).trimEnd() + '…' : str;
}

export function fmtDate(iso, { withTime = false } = {}) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const opts = { day: 'numeric', month: 'short', year: 'numeric' };
  if (withTime) { opts.hour = '2-digit'; opts.minute = '2-digit'; }
  return d.toLocaleDateString('en-GB', opts);
}

export function initials(name) {
  return String(name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export function categoryLabel(cat) {
  return CAT_LABELS[cat] || cat || 'Car';
}

export function statusLabel(status) {
  const labels = {
    available: 'Available',
    reserved: 'Reserved',
    sold: 'Sold',
    pending: 'Pending',
    confirmed: 'Confirmed',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    new: 'New',
    contacted: 'Contacted',
    closed: 'Closed',
  };
  return labels[status] || status || '';
}

export const PAYMENT_LABELS = {
  bank_transfer: 'Bank transfer',
  mobile_money: 'Mobile money (MTN / Airtel)',
  cash_on_showroom: 'Cash at showroom',
  financing: 'Financing (subject to approval)',
};

export function paymentLabel(method) {
  return PAYMENT_LABELS[method] || method || 'Bank transfer';
}

export const REQUEST_TYPE_LABELS = {
  contact: 'Contact enquiry',
  test_drive: 'Test drive / viewing',
  trade_in: 'Valuation / trade-in',
  import: 'Import on order',
  finance: 'Financing',
  valuation: 'Valuation',
};

export function requestTypeLabel(type) {
  return REQUEST_TYPE_LABELS[type] || type || 'Request';
}

export function statusPill(status) {
  const key = ['available', 'reserved', 'sold', 'pending', 'confirmed', 'delivered', 'cancelled', 'new', 'contacted', 'closed'].includes(status)
    ? status
    : 'neutral';
  return `<span class="status-pill status-${key}">${escapeHtml(statusLabel(status))}</span>`;
}

export function formatPhoneForWa(phone) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (digits.startsWith('0')) return '256' + digits.slice(1);
  return digits;
}

/* ------------------------------------------------------------------ */
/* Toast                                                               */
/* ------------------------------------------------------------------ */
let toastTimer = null;
export function toast(message, type = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.className = `toast show ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
  }, 3800);
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */
let activeModal = null;

export function mountModal(contentHtml, { size = '', onClose = null } = {}) {
  const root = document.getElementById('modalRoot');
  root.innerHTML = `
    <div class="modal-overlay" data-modal-backdrop>
      <div class="modal ${size}" role="dialog" aria-modal="true">
        <button class="modal-close" type="button" data-modal-close aria-label="Close dialog">✕</button>
        <div class="modal-content">${contentHtml}</div>
      </div>
    </div>`;
  document.body.classList.add('modal-open');
  const overlay = root.firstElementChild;
  const close = () => {
    if (activeModal && activeModal.overlay === overlay) activeModal = null;
    if (root.contains(overlay)) root.innerHTML = '';
    if (!root.firstElementChild) document.body.classList.remove('modal-open');
    if (onClose) onClose();
  };
  activeModal = { overlay, close };
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay || event.target.closest('[data-modal-close]')) close();
  });
  return { root, overlay, close };
}

export function closeModal() {
  if (activeModal) activeModal.close();
}

export function isModalOpen() {
  return Boolean(activeModal);
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && activeModal) activeModal.close();
});

export function confirmDialog({
  title = 'Are you sure?',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = true,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const modal = mountModal(
      `
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <div class="form-actions" style="justify-content:flex-end">
        <button class="btn btn-outline btn-sm" type="button" data-confirm-no>${escapeHtml(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-gold'} btn-sm" type="button" data-confirm-yes>${escapeHtml(confirmText)}</button>
      </div>`,
      { size: 'modal-sm', onClose: () => done(false) },
    );
    modal.root.querySelector('[data-confirm-yes]').addEventListener('click', () => {
      done(true);
      modal.close();
    });
    modal.root.querySelector('[data-confirm-no]').addEventListener('click', () => modal.close());
  });
}

/* ------------------------------------------------------------------ */
/* Auth prompt registration (wired by app.js)                          */
/* ------------------------------------------------------------------ */
let authPromptHandler = null;
export function setAuthPromptHandler(fn) {
  authPromptHandler = fn;
}
export function promptAuth(pendingAction = null, message = '') {
  if (authPromptHandler) authPromptHandler(pendingAction, message);
}

/* ------------------------------------------------------------------ */
/* Tiny SVG icon set                                                   */
/* ------------------------------------------------------------------ */
const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  car: '<path d="M5 17h14M3 17v-4l2-5h14l2 5v4h-2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M5 11h14"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3Z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1Z"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3.4 1-4.5 2.5C10.9 4 9.3 3 7.5 3A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  whatsapp: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.2-5.6A8.4 8.4 0 1 1 21 11.5Z"/><path d="M8.5 8.5c.5 3 2.5 5 5.5 5.7"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  tag: '<path d="M20.6 13.4 12 22l-9-9V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 22V12h6v10"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  sunrise: '<path d="M12 9V3M8.5 6.5 12 3l3.5 3.5"/><path d="M3 18h18M5 18a7 7 0 0 1 14 0"/><path d="M5 21h14"/>',
  sunset: '<path d="M12 3v6M8.5 6 12 9.5 15.5 6"/><path d="M3 18h18M5 18a7 7 0 0 1 14 0"/><path d="M5 21h14"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
};

export function icon(name, extraClass = '') {
  const paths = ICON_PATHS[name] || ICON_PATHS.check;
  return `<svg${extraClass ? ` class="${extraClass}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}
