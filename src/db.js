import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './security.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  login_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS cars (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  make TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'suv',
  year INTEGER NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  old_price INTEGER,
  mileage_km INTEGER NOT NULL DEFAULT 0,
  engine TEXT,
  transmission TEXT,
  fuel TEXT,
  drive TEXT,
  seats INTEGER NOT NULL DEFAULT 5,
  color TEXT,
  badge TEXT,
  description TEXT,
  features TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold')),
  featured INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS car_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  alt TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_car_images_car ON car_images(car_id, sort_order);

CREATE TABLE IF NOT EXISTS car_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_id INTEGER REFERENCES cars(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_car_updates_car ON car_updates(car_id, created_at);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, car_id)
);

CREATE TABLE IF NOT EXISTS cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 5),
  created_at TEXT NOT NULL,
  UNIQUE (user_id, car_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reference TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  city TEXT,
  address TEXT,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer',
  note TEXT,
  subtotal INTEGER NOT NULL,
  savings INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'delivered', 'cancelled')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  car_id INTEGER REFERENCES cars(id) ON DELETE SET NULL,
  car_name TEXT NOT NULL,
  price INTEGER NOT NULL,
  old_price INTEGER,
  image_url TEXT
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'contact',
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  car_id INTEGER REFERENCES cars(id) ON DELETE SET NULL,
  subject TEXT,
  message TEXT,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inquiries_user ON inquiries(user_id);
`;

/** Add new user columns to databases created before they existed. */
function ensureUserColumns(db) {
  const columns = new Set(db.prepare('PRAGMA table_info(users)').all().map((col) => col.name));
  if (!columns.has('last_login_at')) db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT');
  if (!columns.has('login_count')) db.exec('ALTER TABLE users ADD COLUMN login_count INTEGER NOT NULL DEFAULT 0');
}

export function openDatabase(file) {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  ensureUserColumns(db);
  return db;
}

/** Create or update the admin account from environment settings. */
export function ensureAdmin(db, { name, email, password }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) return;
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();
  if (existing) {
    db.prepare("UPDATE users SET name = ?, password_hash = ?, role = 'admin' WHERE id = ?").run(
      name || 'Administrator',
      passwordHash,
      existing.id,
    );
  } else {
    db.prepare(
      "INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, '', ?, 'admin', ?)",
    ).run(name || 'Administrator', normalizedEmail, passwordHash, now);
  }
}

const SEED_CARS = [
  {
    name: 'Toyota Harrier 2.0 Premium',
    make: 'Toyota', category: 'suv', year: 2019, price: 68500000, old_price: 72000000,
    mileage_km: 48200, engine: '2.0L Petrol', transmission: 'Automatic CVT', fuel: 'Petrol',
    drive: '2WD', seats: 5, color: 'Pearl White', badge: 'Featured', featured: 1,
    description: "Elegant, quiet and fuel-friendly — Uganda's favourite premium SUV. One private owner in Japan, auction grade 4.5, full service history.",
    features: ['Leather seats', 'Push-start & smart key', 'Reverse camera', 'Cruise control', 'Dual-zone climate', 'Alloy wheels'],
    images: ['/images/cars/1-harrier.jpg'],
  },
  {
    name: 'Toyota Premio 1.8 F-EX',
    make: 'Toyota', category: 'sedan', year: 2018, price: 42900000, old_price: null,
    mileage_km: 61200, engine: '1.8L Petrol', transmission: 'Automatic CVT', fuel: 'Petrol',
    drive: '2WD', seats: 5, color: 'Silver Metallic', badge: null, featured: 0,
    description: 'Comfortable family sedan with excellent fuel economy. Perfect for town and upcountry trips. Fully inspected and serviced.',
    features: ['Push-start', 'Reverse camera', 'Steering controls', 'Fabric seats', 'Climate control', 'Spare wheel + tools'],
    images: ['/images/cars/2-premio.jpg', '/images/cars/2-premio-2.jpg'],
  },
  {
    name: 'Toyota RAV4 Hybrid G',
    make: 'Toyota', category: 'suv', year: 2020, price: 78900000, old_price: 82000000,
    mileage_km: 39500, engine: '2.5L Hybrid', transmission: 'Automatic e-CVT', fuel: 'Hybrid',
    drive: 'AWD', seats: 5, color: 'Glacier White', badge: 'Hybrid • Low Fuel', featured: 1,
    description: 'Hybrid efficiency with SUV space. ~22 km/litre. Ideal for Kampala traffic and weekend getaways.',
    features: ['Hybrid battery health certified', 'Pre-collision safety', 'Lane assist', 'Power tailgate', 'Apple CarPlay / Android Auto', 'Heated seats'],
    images: ['/images/cars/3-rav4.jpg'],
  },
  {
    name: 'Toyota Mark X 250G',
    make: 'Toyota', category: 'sedan', year: 2017, price: 38500000, old_price: 41000000,
    mileage_km: 72400, engine: '2.5L V6 Petrol', transmission: 'Automatic', fuel: 'Petrol',
    drive: '2WD', seats: 5, color: 'Dazzling Blue', badge: 'Great Value', featured: 0,
    description: 'Smooth V6 power with executive comfort. A lot of car for the money — inspected, serviced and ready to drive.',
    features: ['V6 engine', 'Leather trim', 'Push-start', 'Reverse camera', 'Cruise control', 'Alloy wheels'],
    images: ['/images/cars/4-markx.jpg'],
  },
  {
    name: 'Subaru Forester X-Break',
    make: 'Subaru', category: 'suv', year: 2019, price: 56500000, old_price: null,
    mileage_km: 53800, engine: '2.0L Petrol', transmission: 'Automatic CVT', fuel: 'Petrol',
    drive: 'AWD Symmetrical', seats: 5, color: 'Crimson Red', badge: null, featured: 0,
    description: 'Legendary Subaru AWD for muddy roads and steep hills. High ground clearance, spacious boot, very safe.',
    features: ['Symmetrical AWD', 'EyeSight safety', 'Roof rails', 'Push-start', 'Reverse camera', 'Cruise control'],
    images: ['/images/cars/5-forester.jpg'],
  },
  {
    name: 'Toyota Noah S-Z 7-Seater',
    make: 'Toyota', category: 'van', year: 2018, price: 59500000, old_price: null,
    mileage_km: 68900, engine: '2.0L Petrol', transmission: 'Automatic CVT', fuel: 'Petrol',
    drive: '2WD', seats: 7, color: 'Sparkling Black', badge: 'Family Favorite', featured: 0,
    description: 'Seven seats, sliding doors and a smooth ride — perfect for family, school runs and tour business.',
    features: ['7 seats (2-2-3)', 'Power sliding doors — both sides', 'Rear camera', 'Climate control front & rear', 'Ample luggage space', 'Push-start'],
    images: ['/images/cars/6-noah.jpg'],
  },
  {
    name: 'Honda Fit Hybrid F',
    make: 'Honda', category: 'hatchback', year: 2018, price: 31800000, old_price: 34000000,
    mileage_km: 55100, engine: '1.5L Hybrid', transmission: 'Automatic DCT', fuel: 'Hybrid',
    drive: '2WD', seats: 5, color: 'Brilliant Blue', badge: 'Best Fuel Economy', featured: 0,
    description: 'The smart town car: tiny fuel bills, easy parking, surprisingly roomy inside. A favourite for first-time buyers.',
    features: ['Hybrid system', 'Push-start', 'Reverse camera', 'Magic seats (fold flat)', 'Climate control', 'Eco mode'],
    images: ['/images/cars/7-fit.jpg'],
  },
  {
    name: 'Lexus RX 200t F-Sport',
    make: 'Lexus', category: 'luxury', year: 2018, price: 118000000, old_price: 125000000,
    mileage_km: 44700, engine: '2.0L Turbo Petrol', transmission: 'Automatic 8-spd', fuel: 'Petrol',
    drive: 'AWD', seats: 5, color: 'Obsidian Black', badge: 'Luxury', featured: 0,
    description: 'Executive luxury with Lexus refinement. Quiet, powerful and packed with comfort and safety technology.',
    features: ['F-Sport package', 'Leather + heated/cooled seats', 'Sunroof', 'Blind-spot monitor', 'Mark Levinson audio', 'Power tailgate'],
    images: ['/images/cars/8-lexus.jpg'],
  },
  {
    name: 'Toyota Land Cruiser Prado TX',
    make: 'Toyota', category: 'suv', year: 2017, price: 145000000, old_price: null,
    mileage_km: 80100, engine: '2.8L Diesel Turbo', transmission: 'Automatic 6-spd', fuel: 'Diesel',
    drive: '4WD Full-time', seats: 7, color: 'Attitude Black', badge: '7-Seater • Diesel', featured: 1,
    description: 'The king of Ugandan roads. Diesel torque, 7 seats and go-anywhere capability — upcountry, town or tour duty.',
    features: ['7 seats', 'Full-time 4WD + crawl control', 'Diesel engine', 'Roof rails', 'Reverse camera', 'Tow bar fitted'],
    images: ['/images/cars/9-prado.jpg'],
  },
  {
    name: 'Mercedes-Benz C200 Avantgarde',
    make: 'Mercedes-Benz', category: 'luxury', year: 2018, price: 92500000, old_price: 98000000,
    mileage_km: 51200, engine: '2.0L Turbo Petrol', transmission: 'Automatic 9-spd', fuel: 'Petrol',
    drive: '2WD', seats: 5, color: 'Iridium Silver', badge: 'Luxury', featured: 0,
    description: 'Refined German saloon with a premium interior and effortless motorway cruising.',
    features: ['Ambient lighting', 'Leather seats', 'Parking sensors + camera', 'Cruise control', 'Push-start', 'Dual climate'],
    images: ['/images/cars/10-c200.jpg', '/images/cars/interior-mercedes.jpg'],
  },
  {
    name: 'BMW X3 xDrive20d M-Sport',
    make: 'BMW', category: 'luxury', year: 2019, price: 108000000, old_price: null,
    mileage_km: 49800, engine: '2.0L Diesel Turbo', transmission: 'Automatic 8-spd', fuel: 'Diesel',
    drive: 'AWD xDrive', seats: 5, color: 'Phytonic Blue', badge: null, featured: 1,
    description: 'Sporty M-Sport styling, diesel economy and BMW handling. Full service history available.',
    features: ['M-Sport package', 'Panoramic roof', 'Sat-nav', 'Parking assistant', 'Heated seats', 'Power tailgate'],
    images: ['/images/cars/11-x3.jpg'],
  },
  {
    name: 'Isuzu D-Max Double Cab 4x4',
    make: 'Isuzu', category: 'pickup', year: 2019, price: 89500000, old_price: 94000000,
    mileage_km: 66300, engine: '2.5L Diesel Turbo', transmission: 'Manual 6-spd', fuel: 'Diesel',
    drive: '4WD', seats: 5, color: 'Splash Red', badge: 'Workhorse', featured: 0,
    description: 'Built for business: farm, construction or fleet duty. Strong diesel, double cab comfort, ready for work.',
    features: ['Double cab', '4WD high/low', 'Canopy available', 'Tow bar', 'Air conditioning', 'Heavy-duty suspension'],
    images: ['/images/cars/12-dmax.jpg'],
  },
];

const SEED_UPDATES = [
  {
    carIndex: 0,
    title: 'Price drop: Harrier now UGX 68.5M',
    body: 'Special offer on this 2019 Toyota Harrier 2.0 Premium — reduced from UGX 72M. Price includes number plates and transfer assistance.',
    image_url: '/images/cars/1-harrier.jpg',
    created_at: '2026-12-14T09:00:00.000Z',
  },
  {
    carIndex: 8,
    title: 'Fresh arrival: Prado TX now in stock',
    body: 'Just landed at our Kampala showroom. This 2017 diesel 7-seater has full-time 4WD, roof rails and a tow bar. Book a viewing today.',
    image_url: '/images/cars/9-prado.jpg',
    created_at: '2026-12-12T11:30:00.000Z',
  },
  {
    carIndex: null,
    title: 'New stock arriving every week',
    body: 'Our showroom has just been restocked with Toyota, Subaru, Lexus, Mercedes-Benz and BMW favourites. WhatsApp us for the full stock list and latest arrivals.',
    image_url: '/images/updates/lot.jpg',
    created_at: '2026-12-10T08:00:00.000Z',
  },
  {
    carIndex: 2,
    title: 'Hybrid RAV4 reduced by UGX 3.1M',
    body: 'Now UGX 78.9M (was UGX 82M). Hybrid battery health certified, low fuel consumption and ready for both town and upcountry driving.',
    image_url: '/images/cars/3-rav4.jpg',
    created_at: '2026-12-08T10:00:00.000Z',
  },
  {
    carIndex: null,
    title: 'Import-on-order slots open for January',
    body: "Can't find the exact car you want? Tell us the model, year and budget and we'll source it from Japan, the UK or South Africa — door to door in 6–8 weeks.",
    image_url: '/images/updates/road.jpg',
    created_at: '2026-12-05T13:00:00.000Z',
  },
  {
    carIndex: 10,
    title: 'New photos added: BMW X3 xDrive20d',
    body: 'Fresh showroom photos of our 2019 BMW X3 M-Sport are now on the listing. Diesel economy, xDrive AWD and full service history — available for viewing and test drive.',
    image_url: '/images/cars/11-x3.jpg',
    created_at: '2026-12-02T09:15:00.000Z',
  },
];

/** Seed the demo showroom data the first time the database is empty. */
export function seedDatabase(db) {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM cars').get().count;
  if (Number(existing) > 0) return;

  const insertCar = db.prepare(`
    INSERT INTO cars (name, make, category, year, price, old_price, mileage_km, engine, transmission, fuel, drive, seats, color, badge, description, features, status, featured, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?, ?)
  `);
  const insertImage = db.prepare(
    'INSERT INTO car_images (car_id, url, alt, sort_order, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const insertUpdate = db.prepare(
    'INSERT INTO car_updates (car_id, title, body, image_url, created_at) VALUES (?, ?, ?, ?, ?)',
  );

  db.exec('BEGIN');
  try {
    const carIds = [];
    SEED_CARS.forEach((car, index) => {
      const created = `2026-11-${String(30 - index).padStart(2, '0')}T09:00:00.000Z`;
      const info = insertCar.run(
        car.name, car.make, car.category, car.year, car.price, car.old_price, car.mileage_km,
        car.engine, car.transmission, car.fuel, car.drive, car.seats, car.color, car.badge,
        car.description, JSON.stringify(car.features), car.featured, created, created,
      );
      const carId = Number(info.lastInsertRowid);
      carIds.push(carId);
      car.images.forEach((url, i) => {
        insertImage.run(carId, url, `${car.year} ${car.name}`, i, created);
      });
    });
    for (const update of SEED_UPDATES) {
      insertUpdate.run(
        update.carIndex === null ? null : carIds[update.carIndex],
        update.title, update.body, update.image_url, update.created_at,
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Remove expired sessions. */
export function purgeExpiredSessions(db) {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}
