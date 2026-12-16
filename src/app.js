import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  parseCookies,
  publicUser,
  randomToken,
  tokenDigest,
  verifyPassword,
  hashPassword,
} from './security.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const CATEGORIES = ['suv', 'sedan', 'hatchback', 'van', 'pickup', 'luxury'];
const CAR_STATUSES = ['available', 'reserved', 'sold'];
const ORDER_STATUSES = ['pending', 'confirmed', 'delivered', 'cancelled'];
const INQUIRY_TYPES = ['contact', 'test_drive', 'trade_in', 'import', 'finance', 'valuation'];
const INQUIRY_STATUSES = ['new', 'contacted', 'closed'];
const PAYMENT_METHODS = ['bank_transfer', 'mobile_money', 'cash_on_showroom', 'financing'];
const MAX_CAR_IMAGES = 12;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const SESSION_DAYS = 30;

const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const DEFAULT_SITE = {
  name: 'Ssetti Motors',
  tagline: 'Drive your dream • Uganda',
  whatsapp: '256701234567',
  phoneDisplay: '+256 701 234 567',
  phone2Display: '+256 772 123 456',
  email: 'sales@ssettimotors.co.ug',
  address: 'Plot 12, Industrial Area, Kampala, Uganda',
  hours: 'Mon–Sat: 8:00am – 7:00pm • Sun: 11:00am – 5:00pm',
};

/* ------------------------------------------------------------------ */
/* Small validation helpers                                            */
/* ------------------------------------------------------------------ */

function requireText(value, label, { min = 1, max = 2000 } = {}) {
  const text = String(value ?? '').trim();
  if (text.length < min) throw new HttpError(400, `${label} is required.`);
  if (text.length > max) throw new HttpError(400, `${label} must be at most ${max} characters.`);
  return text;
}

function optionalText(value, max = 2000) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (text.length > max) throw new HttpError(400, `One of the fields is too long (maximum ${max} characters).`);
  return text;
}

function parseInteger(value, label, { min = 0, max = 1e15 } = {}) {
  if (value === null || value === undefined || String(value).trim() === '') {
    throw new HttpError(400, `${label} is required.`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    throw new HttpError(400, `${label} must be a whole number.`);
  }
  if (num < min || num > max) throw new HttpError(400, `${label} must be between ${min.toLocaleString('en-US')} and ${max.toLocaleString('en-US')}.`);
  return num;
}

function optionalInteger(value, label, opts) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  return parseInteger(value, label, opts);
}

function parseEmail(value, { required = false } = {}) {
  const email = String(value ?? '').trim().toLowerCase();
  if (!email) {
    if (required) throw new HttpError(400, 'Email address is required.');
    return '';
  }
  if (email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Please enter a valid email address.');
  }
  return email;
}

function parsePhone(value, { required = true } = {}) {
  const phone = String(value ?? '').trim();
  if (!phone) {
    if (required) throw new HttpError(400, 'Phone number is required.');
    return '';
  }
  if (!/^[+0-9][0-9\s\-()]{6,24}$/.test(phone)) {
    throw new HttpError(400, 'Please enter a valid phone number (e.g. 0700 000 000 or +256 700 000 000).');
  }
  return phone;
}

function parseId(value, label = 'ID') {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) throw new HttpError(400, `Invalid ${label}.`);
  return num;
}

function parseFeatures(input) {
  let arr = [];
  if (Array.isArray(input)) {
    arr = input;
  } else if (typeof input === 'string' && input.trim()) {
    const trimmed = input.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) arr = parsed;
      } catch {
        arr = [];
      }
    }
    if (!arr.length) arr = trimmed.split(/\r?\n|,/);
  }
  const cleaned = arr.map((item) => String(item).trim()).filter(Boolean);
  return [...new Set(cleaned)].slice(0, 30);
}

function parseBoolean(value) {
  return ['1', 'true', 'on', 'yes'].includes(String(value ?? '').trim().toLowerCase());
}

function parseJsonArray(text) {
  try {
    const val = JSON.parse(text || '[]');
    return Array.isArray(val) ? val : [];
  } catch {
    return [];
  }
}

function parseDateInput(value) {
  if (!value) return new Date().toISOString();
  const raw = String(value).trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T12:00:00.000Z`) : new Date(raw);
  if (Number.isNaN(date.getTime())) throw new HttpError(400, 'Please enter a valid date.');
  return date.toISOString();
}

/* ------------------------------------------------------------------ */
/* App factory                                                         */
/* ------------------------------------------------------------------ */

export function createApp({
  db,
  uploadDir,
  publicDir,
  site = {},
  cookieSecure = false,
}) {
  const config = { ...DEFAULT_SITE, ...site };
  fs.mkdirSync(uploadDir, { recursive: true });
  const resolvedUploadDir = path.resolve(uploadDir);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, resolvedUploadDir),
    filename: (_req, file, cb) => {
      const ext = MIME_EXT[file.mimetype] || '.jpg';
      cb(null, `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  });
  const upload = multer({
    storage,
    limits: { fileSize: MAX_IMAGE_BYTES, files: 8 },
    fileFilter: (_req, file, cb) => {
      if (!MIME_EXT[file.mimetype]) {
        cb(new HttpError(400, 'Only JPG, PNG, WebP or GIF images are allowed.'));
        return;
      }
      cb(null, true);
    },
  });

  const uploadedList = (req) => {
    if (Array.isArray(req.files)) return req.files;
    if (req.file) return [req.file];
    return [];
  };
  const cleanupFiles = (files) => {
    for (const file of files || []) {
      try {
        if (file?.path) fs.rmSync(file.path, { force: true });
      } catch {
        /* ignore */
      }
    }
  };
  const removeUploadByUrl = (url) => {
    if (typeof url !== 'string' || !url.startsWith('/uploads/')) return;
    const filePath = path.resolve(resolvedUploadDir, path.basename(url));
    if (!filePath.startsWith(resolvedUploadDir + path.sep)) return;
    try {
      fs.rmSync(filePath, { force: true });
    } catch {
      /* ignore */
    }
  };

  /* ---------------- Static files ---------------- */
  app.use(express.static(publicDir, { index: 'index.html' }));
  app.use('/uploads', express.static(resolvedUploadDir, { maxAge: '7d', fallthrough: true }));

  /* ---------------- Session middleware ---------------- */
  function getSessionRow(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies.ssetti_session;
    if (!token) return null;
    const id = tokenDigest(token);
    const row = db
      .prepare(
        `SELECT s.id AS session_id, s.expires_at, u.*
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.id = ?`,
      )
      .get(id);
    if (!row) return null;
    if (Number(row.expires_at) < Date.now()) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
      return null;
    }
    return row;
  }

  app.use((req, _res, next) => {
    const row = getSessionRow(req);
    req.authRow = row;
    req.sessionId = row?.session_id || null;
    req.user = row ? publicUser(row) : null;
    next();
  });

  function createSession(res, userId) {
    const token = randomToken(32);
    const id = tokenDigest(token);
    const maxAge = SESSION_DAYS * 24 * 60 * 60;
    const expiresAt = Date.now() + maxAge * 1000;
    db.prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
      id, userId, expiresAt, new Date().toISOString(),
    );
    const secure = cookieSecure ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `ssetti_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`,
    );
  }

  function clearSession(req, res) {
    if (req.sessionId) db.prepare('DELETE FROM sessions WHERE id = ?').run(req.sessionId);
    const secure = cookieSecure ? '; Secure' : '';
    res.setHeader('Set-Cookie', `ssetti_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  }

  function requireAuth(req, _res, next) {
    if (!req.user) return next(new HttpError(401, 'Please sign in to continue.'));
    next();
  }
  function requireAdmin(req, _res, next) {
    if (!req.user) return next(new HttpError(401, 'Please sign in as an administrator.'));
    if (req.user.role !== 'admin') return next(new HttpError(403, 'Administrator access is required.'));
    next();
  }

  /* ---------------- Lightweight auth rate limit ---------------- */
  const authBuckets = new Map();
  function authLimiter(req, _res, next) {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const windowMs = 10 * 60 * 1000;
    let bucket = authBuckets.get(key);
    if (!bucket || bucket.reset < now) {
      bucket = { count: 0, reset: now + windowMs };
      authBuckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > 80) return next(new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.'));
    if (authBuckets.size > 2000) {
      for (const [k, b] of authBuckets) if (b.reset < now) authBuckets.delete(k);
    }
    next();
  }

  /* ------------------------------------------------------------------ */
  /* Data access / serializers                                           */
  /* ------------------------------------------------------------------ */

  function getImagesMap() {
    const map = new Map();
    const rows = db.prepare('SELECT * FROM car_images ORDER BY car_id ASC, sort_order ASC, id ASC').all();
    for (const row of rows) {
      if (!map.has(row.car_id)) map.set(row.car_id, []);
      map.get(row.car_id).push(row);
    }
    return map;
  }

  function serializeCar(row, images = []) {
    const price = Number(row.price);
    const oldPrice = row.old_price === null || row.old_price === undefined ? null : Number(row.old_price);
    const mileageKm = Number(row.mileage_km || 0);
    return {
      id: row.id,
      name: row.name,
      make: row.make,
      category: row.category,
      year: row.year,
      price,
      oldPrice,
      discountPercent: oldPrice && oldPrice > price ? Math.round((1 - price / oldPrice) * 100) : 0,
      mileageKm,
      mileage: `${mileageKm.toLocaleString('en-US')} km`,
      engine: row.engine || '',
      transmission: row.transmission || '',
      fuel: row.fuel || '',
      drive: row.drive || '',
      seats: row.seats,
      color: row.color || '',
      badge: row.badge || null,
      description: row.description || '',
      features: parseJsonArray(row.features),
      status: row.status,
      featured: Boolean(row.featured),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      images: images.map((img) => ({
        id: img.id,
        url: img.url,
        alt: img.alt || `${row.year} ${row.name}`,
      })),
      primaryImage: images[0]?.url || '/images/car-placeholder.svg',
      imagesCount: images.length,
      updatesCount: Number(row.updates_count || 0),
    };
  }

  function getAllCars() {
    const rows = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM car_updates u WHERE u.car_id = c.id) AS updates_count
         FROM cars c
         ORDER BY c.featured DESC, c.created_at DESC, c.id DESC`,
      )
      .all();
    const images = getImagesMap();
    return rows.map((row) => serializeCar(row, images.get(row.id) || []));
  }

  function getCarById(id) {
    const row = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM car_updates u WHERE u.car_id = c.id) AS updates_count
         FROM cars c WHERE c.id = ?`,
      )
      .get(id);
    if (!row) return null;
    const images = db
      .prepare('SELECT * FROM car_images WHERE car_id = ? ORDER BY sort_order ASC, id ASC')
      .all(id);
    const updates = getUpdateRows('WHERE u.car_id = ?', [id]);
    return { ...serializeCar(row, images), updates };
  }

  function getUpdateRows(where = '', params = [], limit = null) {
    let sql = `
      SELECT u.*, c.name AS car_name, c.year AS car_year,
        (SELECT url FROM car_images i WHERE i.car_id = u.car_id ORDER BY i.sort_order ASC, i.id ASC LIMIT 1) AS car_image
      FROM car_updates u
      LEFT JOIN cars c ON c.id = u.car_id
      ${where}
      ORDER BY u.created_at DESC, u.id DESC`;
    if (limit) sql += ` LIMIT ${Number(limit)}`;
    return db.prepare(sql).all(...params).map(serializeUpdate);
  }

  function serializeUpdate(row) {
    return {
      id: row.id,
      carId: row.car_id ?? null,
      carName: row.car_name || null,
      carYear: row.car_year ?? null,
      title: row.title,
      body: row.body,
      imageUrl: row.image_url || row.car_image || '/images/car-placeholder.svg',
      image_url: row.image_url || '',
      createdAt: row.created_at,
    };
  }

  function getUpdateById(id) {
    const rows = getUpdateRows('WHERE u.id = ?', [id]);
    return rows[0] || null;
  }

  function getFavoriteIds(userId) {
    return db
      .prepare(
        `SELECT f.car_id FROM favorites f JOIN cars c ON c.id = f.car_id
         WHERE f.user_id = ? ORDER BY f.created_at DESC`,
      )
      .all(userId)
      .map((row) => row.car_id);
  }

  function getCartForUser(userId) {
    const rows = db
      .prepare(
        `SELECT ci.id AS cart_id, ci.quantity, ci.created_at AS added_at, c.*,
           (SELECT COUNT(*) FROM car_updates u WHERE u.car_id = c.id) AS updates_count
         FROM cart_items ci JOIN cars c ON c.id = ci.car_id
         WHERE ci.user_id = ?
         ORDER BY ci.created_at DESC, ci.id DESC`,
      )
      .all(userId);
    const images = getImagesMap();
    return rows.map((row) => ({
      id: row.cart_id,
      quantity: row.quantity,
      addedAt: row.added_at,
      car: serializeCar(row, images.get(row.id) || []),
    }));
  }

  function getOrders({ userId = null } = {}) {
    const rows = userId
      ? db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC').all(userId)
      : db.prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC').all();
    if (!rows.length) return [];
    const allItems = db.prepare('SELECT * FROM order_items ORDER BY id ASC').all();
    const byOrder = new Map();
    for (const item of allItems) {
      if (!byOrder.has(item.order_id)) byOrder.set(item.order_id, []);
      byOrder.get(item.order_id).push({
        id: item.id,
        carId: item.car_id,
        carName: item.car_name,
        price: Number(item.price),
        oldPrice: item.old_price === null ? null : Number(item.old_price),
        imageUrl: item.image_url || '/images/car-placeholder.svg',
      });
    }
    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      reference: row.reference,
      fullName: row.full_name,
      phone: row.phone,
      email: row.email || '',
      city: row.city || '',
      address: row.address || '',
      paymentMethod: row.payment_method,
      note: row.note || '',
      subtotal: Number(row.subtotal),
      savings: Number(row.savings),
      total: Number(row.total),
      status: row.status,
      createdAt: row.created_at,
      items: byOrder.get(row.id) || [],
    }));
  }

  function serializeInquiry(row) {
    let details = null;
    if (row.details) {
      try {
        details = JSON.parse(row.details);
      } catch {
        details = null;
      }
    }
    return {
      id: row.id,
      userId: row.user_id,
      type: row.type,
      name: row.name,
      phone: row.phone,
      email: row.email || '',
      carId: row.car_id ?? null,
      carName: row.car_name || null,
      subject: row.subject || '',
      message: row.message || '',
      details,
      status: row.status,
      createdAt: row.created_at,
    };
  }

  function getInquiries({ userId = null } = {}) {
    const base = `SELECT i.*, c.name AS car_name FROM inquiries i LEFT JOIN cars c ON c.id = i.car_id`;
    const rows = userId
      ? db.prepare(`${base} WHERE i.user_id = ? ORDER BY i.created_at DESC, i.id DESC`).all(userId)
      : db.prepare(`${base} ORDER BY i.created_at DESC, i.id DESC`).all();
    return rows.map(serializeInquiry);
  }

  function getInquiryById(id) {
    const row = db
      .prepare('SELECT i.*, c.name AS car_name FROM inquiries i LEFT JOIN cars c ON c.id = i.car_id WHERE i.id = ?')
      .get(id);
    return row ? serializeInquiry(row) : null;
  }

  function countOf(sql, ...params) {
    const row = db.prepare(sql).get(...params);
    return Number(row ? Object.values(row)[0] : 0);
  }

  /* ------------------------------------------------------------------ */
  /* Health + bootstrap                                                  */
  /* ------------------------------------------------------------------ */

  app.get('/api/health', (_req, res) => res.json({ ok: true, name: config.name }));

  app.get('/api/bootstrap', (req, res) => {
    const favoriteIds = req.user ? getFavoriteIds(req.user.id) : [];
    const cart = req.user ? getCartForUser(req.user.id) : [];
    res.json({
      user: req.user,
      favorites: favoriteIds,
      cart,
      recentUpdates: getUpdateRows('', [], 6),
      config,
      stockCount: countOf('SELECT COUNT(*) FROM cars'),
    });
  });

  /* ------------------------------------------------------------------ */
  /* Auth                                                               */
  /* ------------------------------------------------------------------ */

  app.post('/api/auth/register', authLimiter, (req, res) => {
    const body = req.body || {};
    const name = requireText(body.name, 'Full name', { min: 2, max: 80 });
    const email = parseEmail(body.email, { required: true });
    const phone = parsePhone(body.phone, { required: false });
    const password = String(body.password ?? '');
    if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters long.');
    if (password.length > 200) throw new HttpError(400, 'Password is too long.');
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) throw new HttpError(409, 'An account with this email already exists. Try signing in instead.');
    const now = new Date().toISOString();
    const info = db
      .prepare("INSERT INTO users (name, email, phone, password_hash, role, created_at, last_login_at, login_count) VALUES (?, ?, ?, ?, 'customer', ?, ?, 1)")
      .run(name, email, phone, hashPassword(password), now, now);
    const user = publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid)));
    createSession(res, user.id);
    res.status(201).json({ user, returning: false });
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const body = req.body || {};
    const email = parseEmail(body.email, { required: true });
    const password = String(body.password ?? '');
    if (!password) throw new HttpError(400, 'Password is required.');
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new HttpError(401, 'Invalid email or password.');
    }
    const priorLogins = Number(row.login_count) || 0;
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET last_login_at = ?, login_count = login_count + 1 WHERE id = ?').run(now, row.id);
    createSession(res, row.id);
    res.json({
      user: publicUser({ ...row, last_login_at: now, login_count: priorLogins + 1 }),
      returning: priorLogins > 0,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSession(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => res.json({ user: req.user }));

  /* ------------------------------------------------------------------ */
  /* Public cars + updates                                               */
  /* ------------------------------------------------------------------ */

  app.get('/api/cars', (_req, res) => res.json({ cars: getAllCars() }));

  app.get('/api/cars/:id', (req, res) => {
    const id = parseId(req.params.id, 'car ID');
    const car = getCarById(id);
    if (!car) throw new HttpError(404, 'Car not found. It may have been removed from stock.');
    res.json({ car });
  });

  app.get('/api/updates', (req, res) => {
    let limit = Number(req.query.limit || 6);
    if (!Number.isFinite(limit)) limit = 6;
    limit = Math.min(Math.max(Math.trunc(limit), 1), 50);
    res.json({ updates: getUpdateRows('', [], limit) });
  });

  /* ------------------------------------------------------------------ */
  /* Customer account data: favorites, cart, orders, inquiries           */
  /* ------------------------------------------------------------------ */

  app.post('/api/favorites', requireAuth, (req, res) => {
    const carId = parseId(req.body?.carId, 'car ID');
    const car = db.prepare('SELECT id FROM cars WHERE id = ?').get(carId);
    if (!car) throw new HttpError(404, 'Car not found.');
    db.prepare('INSERT OR IGNORE INTO favorites (user_id, car_id, created_at) VALUES (?, ?, ?)').run(
      req.user.id, carId, new Date().toISOString(),
    );
    res.json({ saved: true, favorites: getFavoriteIds(req.user.id) });
  });

  app.delete('/api/favorites/:carId', requireAuth, (req, res) => {
    const carId = parseId(req.params.carId, 'car ID');
    db.prepare('DELETE FROM favorites WHERE user_id = ? AND car_id = ?').run(req.user.id, carId);
    res.json({ saved: false, favorites: getFavoriteIds(req.user.id) });
  });

  app.post('/api/cart', requireAuth, (req, res) => {
    const carId = parseId(req.body?.carId, 'car ID');
    const car = db.prepare('SELECT id, name, status FROM cars WHERE id = ?').get(carId);
    if (!car) throw new HttpError(404, 'Car not found.');
    if (car.status !== 'available') {
      throw new HttpError(409, `This car is currently ${car.status} and cannot be added to the cart.`);
    }
    const info = db
      .prepare('INSERT OR IGNORE INTO cart_items (user_id, car_id, quantity, created_at) VALUES (?, ?, 1, ?)')
      .run(req.user.id, carId, new Date().toISOString());
    res.status(Number(info.changes) > 0 ? 201 : 200).json({
      added: Number(info.changes) > 0,
      cart: getCartForUser(req.user.id),
    });
  });

  app.patch('/api/cart/:carId', requireAuth, (req, res) => {
    const carId = parseId(req.params.carId, 'car ID');
    const quantity = parseInteger(req.body?.quantity, 'Quantity', { min: 1, max: 5 });
    const info = db
      .prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND car_id = ?')
      .run(quantity, req.user.id, carId);
    if (Number(info.changes) === 0) throw new HttpError(404, 'That car is not in your cart.');
    res.json({ cart: getCartForUser(req.user.id) });
  });

  app.delete('/api/cart/:carId', requireAuth, (req, res) => {
    const carId = parseId(req.params.carId, 'car ID');
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND car_id = ?').run(req.user.id, carId);
    res.json({ cart: getCartForUser(req.user.id) });
  });

  app.get('/api/account', requireAuth, (req, res) => {
    const favIds = getFavoriteIds(req.user.id);
    const allCars = getAllCars();
    const favCars = favIds.map((id) => allCars.find((car) => car.id === id)).filter(Boolean);
    res.json({
      user: req.user,
      favorites: favCars,
      favoriteIds: favIds,
      cart: getCartForUser(req.user.id),
      orders: getOrders({ userId: req.user.id }),
      inquiries: getInquiries({ userId: req.user.id }),
    });
  });

  app.post('/api/orders', requireAuth, (req, res) => {
    const body = req.body || {};
    const fullName = requireText(body.fullName, 'Full name', { min: 2, max: 80 });
    const phone = parsePhone(body.phone);
    const email = parseEmail(body.email);
    const city = optionalText(body.city, 80);
    const address = optionalText(body.address, 240);
    const note = optionalText(body.note, 1000);
    const paymentMethod = String(body.paymentMethod || 'bank_transfer').trim();
    if (!PAYMENT_METHODS.includes(paymentMethod)) throw new HttpError(400, 'Please choose a valid payment method.');

    const cart = getCartForUser(req.user.id);
    if (!cart.length) throw new HttpError(400, 'Your cart is empty. Add a car before checking out.');
    const soldItem = cart.find((item) => item.car.status === 'sold');
    if (soldItem) {
      throw new HttpError(409, `${soldItem.car.name} has been sold. Please remove it from your cart to continue.`);
    }

    const subtotal = cart.reduce((sum, item) => sum + item.car.price * item.quantity, 0);
    const savings = cart.reduce((sum, item) => {
      const diff = item.car.oldPrice && item.car.oldPrice > item.car.price ? item.car.oldPrice - item.car.price : 0;
      return sum + diff * item.quantity;
    }, 0);
    const total = subtotal;
    const now = new Date();
    const stamp = now.toISOString().slice(0, 10).replaceAll('-', '');

    let orderId = null;
    let reference = '';
    db.exec('BEGIN');
    try {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        reference = `SSM-${stamp}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const exists = db.prepare('SELECT id FROM orders WHERE reference = ?').get(reference);
        if (!exists) break;
        reference = '';
      }
      if (!reference) throw new HttpError(500, 'Could not generate an order reference. Please try again.');

      const info = db
        .prepare(
          `INSERT INTO orders (user_id, reference, full_name, phone, email, city, address, payment_method, note, subtotal, savings, total, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        )
        .run(req.user.id, reference, fullName, phone, email, city, address, paymentMethod, note, subtotal, savings, total, now.toISOString());
      orderId = Number(info.lastInsertRowid);
      const insertItem = db.prepare(
        'INSERT INTO order_items (order_id, car_id, car_name, price, old_price, image_url) VALUES (?, ?, ?, ?, ?, ?)',
      );
      for (const item of cart) {
        insertItem.run(orderId, item.car.id, `${item.car.year} ${item.car.name}`, item.car.price, item.car.oldPrice, item.car.primaryImage);
      }
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const order = getOrders({ userId: req.user.id }).find((o) => o.id === orderId);
    res.status(201).json({ order });
  });

  app.post('/api/inquiries', (req, res) => {
    const body = req.body || {};
    const type = String(body.type || 'contact').trim();
    if (!INQUIRY_TYPES.includes(type)) throw new HttpError(400, 'Please choose a valid request type.');
    const name = requireText(body.name, 'Your name', { min: 2, max: 80 });
    const phone = parsePhone(body.phone);
    const email = parseEmail(body.email);
    let carId = null;
    if (body.carId !== undefined && body.carId !== null && String(body.carId).trim() !== '') {
      carId = parseId(body.carId, 'car ID');
      const car = db.prepare('SELECT id FROM cars WHERE id = ?').get(carId);
      if (!car) throw new HttpError(400, 'The selected car was not found.');
    }
    const subject = optionalText(body.subject, 160);
    const message = optionalText(body.message, 4000);
    let details = null;
    if (body.details && typeof body.details === 'object' && !Array.isArray(body.details)) {
      const clean = {};
      for (const [key, value] of Object.entries(body.details)) {
        if (value === undefined || value === null || value === '') continue;
        clean[String(key).slice(0, 40)] = String(value).slice(0, 600);
      }
      if (Object.keys(clean).length) {
        const json = JSON.stringify(clean);
        if (json.length <= 12000) details = json;
      }
    }
    const info = db
      .prepare(
        `INSERT INTO inquiries (user_id, type, name, phone, email, car_id, subject, message, details, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
      )
      .run(req.user?.id || null, type, name, phone, email, carId, subject, message, details, new Date().toISOString());
    res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
  });

  /* ------------------------------------------------------------------ */
  /* Admin: stats                                                        */
  /* ------------------------------------------------------------------ */

  app.get('/api/admin/stats', requireAdmin, (_req, res) => {
    res.json({
      cars: {
        total: countOf('SELECT COUNT(*) FROM cars'),
        available: countOf("SELECT COUNT(*) FROM cars WHERE status = 'available'"),
        reserved: countOf("SELECT COUNT(*) FROM cars WHERE status = 'reserved'"),
        sold: countOf("SELECT COUNT(*) FROM cars WHERE status = 'sold'"),
      },
      users: {
        total: countOf('SELECT COUNT(*) FROM users'),
        customers: countOf("SELECT COUNT(*) FROM users WHERE role = 'customer'"),
      },
      favorites: countOf('SELECT COUNT(*) FROM favorites'),
      cartItems: countOf('SELECT COUNT(*) FROM cart_items'),
      orders: {
        total: countOf('SELECT COUNT(*) FROM orders'),
        pending: countOf("SELECT COUNT(*) FROM orders WHERE status = 'pending'"),
        pipelineValue: countOf("SELECT COALESCE(SUM(total), 0) FROM orders WHERE status IN ('pending', 'confirmed', 'delivered')"),
      },
      inquiries: {
        total: countOf('SELECT COUNT(*) FROM inquiries'),
        new: countOf("SELECT COUNT(*) FROM inquiries WHERE status = 'new'"),
      },
      updates: { total: countOf('SELECT COUNT(*) FROM car_updates') },
      recentInquiries: getInquiries().slice(0, 5),
      recentOrders: getOrders().slice(0, 5),
      recentUpdates: getUpdateRows('', [], 5),
    });
  });

  /* ------------------------------------------------------------------ */
  /* Admin: cars + photos                                                */
  /* ------------------------------------------------------------------ */

  function validateCarPayload(body) {
    const currentYear = new Date().getFullYear();
    const name = requireText(body.name, 'Car name', { min: 2, max: 120 });
    const make = requireText(body.make, 'Make', { min: 2, max: 60 });
    const category = String(body.category || '').trim().toLowerCase();
    if (!CATEGORIES.includes(category)) throw new HttpError(400, 'Please choose a valid body type / category.');
    const year = parseInteger(body.year, 'Year', { min: 1990, max: currentYear + 1 });
    const price = parseInteger(body.price, 'Selling price', { min: 100000, max: 100000000000 });
    const oldPrice = optionalInteger(body.oldPrice ?? body.old_price, 'Original price', {
      min: 100000, max: 100000000000,
    });
    if (oldPrice !== null && oldPrice <= price) {
      throw new HttpError(400, 'Original price must be greater than the selling price. Leave it blank when there is no discount.');
    }
    const mileageKm = body.mileageKm === undefined || body.mileageKm === ''
      ? parseInteger(body.mileage_km ?? 0, 'Mileage', { min: 0, max: 2000000 })
      : parseInteger(body.mileageKm, 'Mileage', { min: 0, max: 2000000 });
    const seats = optionalInteger(body.seats, 'Seats', { min: 1, max: 30 }) ?? 5;
    const status = String(body.status || 'available').trim().toLowerCase();
    if (!CAR_STATUSES.includes(status)) throw new HttpError(400, 'Please choose a valid stock status.');
    return {
      name,
      make,
      category,
      year,
      price,
      oldPrice,
      mileageKm,
      engine: optionalText(body.engine, 80),
      transmission: optionalText(body.transmission, 80),
      fuel: optionalText(body.fuel, 40),
      drive: optionalText(body.drive, 60),
      seats,
      color: optionalText(body.color, 60),
      badge: optionalText(body.badge, 60) || null,
      description: optionalText(body.description, 4000),
      features: parseFeatures(body.features),
      status,
      featured: parseBoolean(body.featured) ? 1 : 0,
    };
  }

  app.get('/api/admin/cars', requireAdmin, (_req, res) => res.json({ cars: getAllCars() }));

  app.post('/api/admin/cars', requireAdmin, upload.array('photos', 8), (req, res) => {
    const data = validateCarPayload(req.body || {});
    const files = uploadedList(req);
    const now = new Date().toISOString();
    let carId = null;
    db.exec('BEGIN');
    try {
      const info = db
        .prepare(
          `INSERT INTO cars (name, make, category, year, price, old_price, mileage_km, engine, transmission, fuel, drive, seats, color, badge, description, features, status, featured, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          data.name, data.make, data.category, data.year, data.price, data.oldPrice, data.mileageKm,
          data.engine, data.transmission, data.fuel, data.drive, data.seats, data.color, data.badge,
          data.description, JSON.stringify(data.features), data.status, data.featured, now, now,
        );
      carId = Number(info.lastInsertRowid);
      const insertImage = db.prepare(
        'INSERT INTO car_images (car_id, url, alt, sort_order, created_at) VALUES (?, ?, ?, ?, ?)',
      );
      files.forEach((file, index) => {
        insertImage.run(carId, `/uploads/${file.filename}`, `${data.year} ${data.name}`, index, now);
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    res.status(201).json({ car: getCarById(carId) });
  });

  app.put('/api/admin/cars/:id', requireAdmin, upload.array('photos', 8), (req, res) => {
    const id = parseId(req.params.id, 'car ID');
    const existing = db.prepare('SELECT * FROM cars WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, 'Car not found.');
    const data = validateCarPayload(req.body || {});
    const files = uploadedList(req);
    const existingCount = countOf('SELECT COUNT(*) FROM car_images WHERE car_id = ?', id);
    if (existingCount + files.length > MAX_CAR_IMAGES) {
      throw new HttpError(400, `A car can have at most ${MAX_CAR_IMAGES} photos. Remove some photos first or upload fewer.`);
    }
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE cars SET name = ?, make = ?, category = ?, year = ?, price = ?, old_price = ?,
           mileage_km = ?, engine = ?, transmission = ?, fuel = ?, drive = ?, seats = ?, color = ?,
           badge = ?, description = ?, features = ?, status = ?, featured = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        data.name, data.make, data.category, data.year, data.price, data.oldPrice, data.mileageKm,
        data.engine, data.transmission, data.fuel, data.drive, data.seats, data.color, data.badge,
        data.description, JSON.stringify(data.features), data.status, data.featured, now, id,
      );
      if (files.length) {
        const maxRow = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_sort FROM car_images WHERE car_id = ?').get(id);
        let nextOrder = Number(maxRow.max_sort) + 1;
        const insertImage = db.prepare(
          'INSERT INTO car_images (car_id, url, alt, sort_order, created_at) VALUES (?, ?, ?, ?, ?)',
        );
        files.forEach((file) => {
          insertImage.run(id, `/uploads/${file.filename}`, `${data.year} ${data.name}`, nextOrder, now);
          nextOrder += 1;
        });
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    res.json({ car: getCarById(id) });
  });

  app.delete('/api/admin/cars/:id', requireAdmin, (req, res) => {
    const id = parseId(req.params.id, 'car ID');
    const car = db.prepare('SELECT id FROM cars WHERE id = ?').get(id);
    if (!car) throw new HttpError(404, 'Car not found.');
    const imageUrls = db.prepare('SELECT url FROM car_images WHERE car_id = ?').all(id).map((r) => r.url);
    const updateUrls = db.prepare('SELECT image_url FROM car_updates WHERE car_id = ? AND image_url IS NOT NULL').all(id).map((r) => r.image_url);
    db.prepare('DELETE FROM cars WHERE id = ?').run(id);
    [...imageUrls, ...updateUrls].forEach(removeUploadByUrl);
    res.json({ ok: true });
  });

  app.post('/api/admin/cars/:id/images', requireAdmin, upload.array('photos', 8), (req, res) => {
    const id = parseId(req.params.id, 'car ID');
    const car = db.prepare('SELECT id, name, year FROM cars WHERE id = ?').get(id);
    if (!car) throw new HttpError(404, 'Car not found.');
    const files = uploadedList(req);
    if (!files.length) throw new HttpError(400, 'Please choose at least one photo to upload.');
    const existingCount = countOf('SELECT COUNT(*) FROM car_images WHERE car_id = ?', id);
    if (existingCount + files.length > MAX_CAR_IMAGES) {
      throw new HttpError(400, `A car can have at most ${MAX_CAR_IMAGES} photos. Remove some photos first or upload fewer.`);
    }
    const now = new Date().toISOString();
    const maxRow = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_sort FROM car_images WHERE car_id = ?').get(id);
    let nextOrder = Number(maxRow.max_sort) + 1;
    const insertImage = db.prepare(
      'INSERT INTO car_images (car_id, url, alt, sort_order, created_at) VALUES (?, ?, ?, ?, ?)',
    );
    db.exec('BEGIN');
    try {
      files.forEach((file) => {
        insertImage.run(id, `/uploads/${file.filename}`, `${car.year} ${car.name}`, nextOrder, now);
        nextOrder += 1;
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    res.status(201).json({ car: getCarById(id) });
  });

  app.patch('/api/admin/images/:id/primary', requireAdmin, (req, res) => {
    const imageId = parseId(req.params.id, 'photo ID');
    const image = db.prepare('SELECT * FROM car_images WHERE id = ?').get(imageId);
    if (!image) throw new HttpError(404, 'Photo not found.');
    const minRow = db.prepare('SELECT MIN(sort_order) AS min_sort FROM car_images WHERE car_id = ?').get(image.car_id);
    db.prepare('UPDATE car_images SET sort_order = ? WHERE id = ?').run(Number(minRow.min_sort) - 1, imageId);
    res.json({ car: getCarById(image.car_id) });
  });

  app.delete('/api/admin/images/:id', requireAdmin, (req, res) => {
    const imageId = parseId(req.params.id, 'photo ID');
    const image = db.prepare('SELECT * FROM car_images WHERE id = ?').get(imageId);
    if (!image) throw new HttpError(404, 'Photo not found.');
    db.prepare('DELETE FROM car_images WHERE id = ?').run(imageId);
    removeUploadByUrl(image.url);
    res.json({ ok: true, car: getCarById(image.car_id) });
  });

  /* ------------------------------------------------------------------ */
  /* Admin: car updates                                                  */
  /* ------------------------------------------------------------------ */

  function validateUpdatePayload(body) {
    const title = requireText(body.title, 'Update title', { min: 2, max: 140 });
    const bodyText = requireText(body.body, 'Update details', { min: 2, max: 4000 });
    let carId = null;
    if (body.carId !== undefined && body.carId !== null && String(body.carId).trim() !== '') {
      carId = parseId(body.carId, 'car ID');
      const car = db.prepare('SELECT id FROM cars WHERE id = ?').get(carId);
      if (!car) throw new HttpError(400, 'The selected car was not found.');
    }
    const createdAt = body.createdAt ? parseDateInput(body.createdAt) : new Date().toISOString();
    return { title, body: bodyText, carId, createdAt };
  }

  app.get('/api/admin/updates', requireAdmin, (_req, res) => res.json({ updates: getUpdateRows() }));

  app.post('/api/admin/updates', requireAdmin, upload.single('image'), (req, res) => {
    const data = validateUpdatePayload(req.body || {});
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const info = db
      .prepare('INSERT INTO car_updates (car_id, title, body, image_url, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(data.carId, data.title, data.body, imageUrl, data.createdAt);
    res.status(201).json({ update: getUpdateById(Number(info.lastInsertRowid)) });
  });

  app.put('/api/admin/updates/:id', requireAdmin, upload.single('image'), (req, res) => {
    const id = parseId(req.params.id, 'update ID');
    const existing = db.prepare('SELECT * FROM car_updates WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, 'Update not found.');
    const data = validateUpdatePayload(req.body || {});
    let imageUrl = existing.image_url || null;
    if (req.file) imageUrl = `/uploads/${req.file.filename}`;
    else if (parseBoolean(req.body?.removeImage)) imageUrl = null;
    db.prepare('UPDATE car_updates SET car_id = ?, title = ?, body = ?, image_url = ?, created_at = ? WHERE id = ?').run(
      data.carId, data.title, data.body, imageUrl, data.createdAt, id,
    );
    if (existing.image_url && existing.image_url !== imageUrl) removeUploadByUrl(existing.image_url);
    res.json({ update: getUpdateById(id) });
  });

  app.delete('/api/admin/updates/:id', requireAdmin, (req, res) => {
    const id = parseId(req.params.id, 'update ID');
    const existing = db.prepare('SELECT * FROM car_updates WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, 'Update not found.');
    db.prepare('DELETE FROM car_updates WHERE id = ?').run(id);
    if (existing.image_url) removeUploadByUrl(existing.image_url);
    res.json({ ok: true });
  });

  /* ------------------------------------------------------------------ */
  /* Admin: inquiries + orders                                           */
  /* ------------------------------------------------------------------ */

  app.get('/api/admin/inquiries', requireAdmin, (_req, res) => res.json({ inquiries: getInquiries() }));

  app.patch('/api/admin/inquiries/:id', requireAdmin, (req, res) => {
    const id = parseId(req.params.id, 'inquiry ID');
    const status = String(req.body?.status || '').trim();
    if (!INQUIRY_STATUSES.includes(status)) throw new HttpError(400, 'Invalid inquiry status.');
    const info = db.prepare('UPDATE inquiries SET status = ? WHERE id = ?').run(status, id);
    if (Number(info.changes) === 0) throw new HttpError(404, 'Inquiry not found.');
    res.json({ inquiry: getInquiryById(id) });
  });

  app.delete('/api/admin/inquiries/:id', requireAdmin, (req, res) => {
    const id = parseId(req.params.id, 'inquiry ID');
    const info = db.prepare('DELETE FROM inquiries WHERE id = ?').run(id);
    if (Number(info.changes) === 0) throw new HttpError(404, 'Inquiry not found.');
    res.json({ ok: true });
  });

  app.get('/api/admin/orders', requireAdmin, (_req, res) => res.json({ orders: getOrders() }));

  app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const id = parseId(req.params.id, 'order ID');
    const status = String(req.body?.status || '').trim();
    if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, 'Invalid order status.');
    const info = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
    if (Number(info.changes) === 0) throw new HttpError(404, 'Order not found.');
    const order = getOrders().find((o) => o.id === id);
    res.json({ order });
  });

  app.delete('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const id = parseId(req.params.id, 'order ID');
    const info = db.prepare('DELETE FROM orders WHERE id = ?').run(id);
    if (Number(info.changes) === 0) throw new HttpError(404, 'Order not found.');
    res.json({ ok: true });
  });

  /* ------------------------------------------------------------------ */
  /* 404s + SPA fallback + error handler                                  */
  /* ------------------------------------------------------------------ */

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));

  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/uploads') && path.extname(req.path) === '') {
      return res.sendFile(path.join(publicDir, 'index.html'));
    }
    next();
  });

  app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    cleanupFiles(uploadedList(req));
    if (res.headersSent) return;
    if (err instanceof multer.MulterError) {
      let message = 'Photo upload failed. Please try again.';
      if (err.code === 'LIMIT_FILE_SIZE') message = 'Each photo must be 6 MB or smaller.';
      else if (err.code === 'LIMIT_FILE_COUNT') message = 'You can upload up to 8 photos at a time.';
      else if (err.code === 'LIMIT_UNEXPECTED_FILE') message = 'Unexpected photo field. Please refresh the page and try again.';
      res.status(400).json({ error: message });
      return;
    }
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request is too large.' });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }
    console.error('[server error]', err);
    res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  });

  return app;
}
