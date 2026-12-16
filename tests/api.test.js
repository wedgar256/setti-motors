import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, seedDatabase, ensureAdmin } from '../src/db.js';
import { createApp } from '../src/app.js';

const ADMIN_EMAIL = 'admin@ssettimotors.co.ug';
const ADMIN_PASSWORD = 'SsettiAdmin2026!';
const PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

let db;
let server;
let baseUrl;
let tmpRoot;
let uploadDir;

function makeClient() {
  let cookie = '';
  async function request(method, urlPath, { body, form } = {}) {
    const headers = { Accept: 'application/json' };
    if (cookie) headers.Cookie = cookie;
    let payload;
    if (form) {
      payload = form;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(baseUrl + urlPath, { method, headers, body: payload });
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(';');
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (name === 'ssetti_session') cookie = value ? `ssetti_session=${value}` : '';
    }
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: res.status, data, headers: res.headers };
  }
  return {
    request,
    get: (p) => request('GET', p),
    post: (p, body) => request('POST', p, { body }),
    put: (p, body) => request('PUT', p, { body }),
    patch: (p, body) => request('PATCH', p, { body }),
    del: (p) => request('DELETE', p),
    upload: (method, p, form) => request(method, p, { form }),
    get cookie() {
      return cookie;
    },
  };
}

function buildCarForm(fields, files = []) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.append(key, String(value));
  for (const file of files) {
    fd.append('photos', new Blob([file.bytes], { type: file.type }), file.name);
  }
  return fd;
}

function buildUpdateForm(fields, file = null) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.append(key, String(value));
  if (file) fd.append('image', new Blob([file.bytes], { type: file.type }), file.name);
  return fd;
}

before(async () => {
  db = openDatabase(':memory:');
  seedDatabase(db);
  ensureAdmin(db, { name: 'Ssetti Admin', email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ssetti-test-'));
  uploadDir = path.join(tmpRoot, 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const app = createApp({
    db,
    uploadDir,
    publicDir: path.join(projectRoot, 'public'),
  });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test('public API: health, bootstrap, cars and updates', async () => {
  const anon = makeClient();

  let res = await anon.get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.name, 'Ssetti Motors');

  res = await anon.get('/api/bootstrap');
  assert.equal(res.status, 200);
  assert.equal(res.data.user, null);
  assert.deepEqual(res.data.favorites, []);
  assert.deepEqual(res.data.cart, []);
  assert.equal(res.data.stockCount, 12);
  assert.ok(res.data.recentUpdates.length > 0);
  assert.equal(res.data.config.whatsapp, '256701234567');

  res = await anon.get('/api/cars');
  assert.equal(res.status, 200);
  assert.equal(res.data.cars.length, 12);
  const harrier = res.data.cars.find((car) => car.name.includes('Harrier'));
  assert.ok(harrier);
  assert.equal(harrier.price, 68500000);
  assert.equal(harrier.oldPrice, 72000000);
  assert.equal(harrier.discountPercent, 5);
  assert.ok(harrier.primaryImage.startsWith('/images/'));
  assert.ok(Array.isArray(harrier.features) && harrier.features.length > 0);

  res = await anon.get(`/api/cars/${harrier.id}`);
  assert.equal(res.status, 200);
  assert.ok(res.data.car.updates.length >= 1);
  assert.equal(res.data.car.images.length, 1);

  res = await anon.get('/api/cars/99999');
  assert.equal(res.status, 404);
  assert.ok(res.data.error);

  res = await anon.get('/api/updates?limit=3');
  assert.equal(res.status, 200);
  assert.equal(res.data.updates.length, 3);

  res = await anon.get('/api/auth/me');
  assert.equal(res.status, 200);
  assert.equal(res.data.user, null);

  res = await anon.get('/api/does-not-exist');
  assert.equal(res.status, 404);
});

test('auth: register, validation, duplicate email, login, logout', async () => {
  const client = makeClient();

  let res = await client.post('/api/favorites', { carId: 1 });
  assert.equal(res.status, 401);

  res = await client.post('/api/auth/register', { name: 'A', email: 'not-an-email', password: 'short' });
  assert.equal(res.status, 400);

  res = await client.post('/api/auth/register', {
    name: 'Grace Buyer',
    email: 'grace@example.com',
    password: 'short',
  });
  assert.equal(res.status, 400);
  assert.match(res.data.error, /at least 8/);

  res = await client.post('/api/auth/register', {
    name: 'Grace Buyer',
    email: 'Grace@Example.com',
    phone: '0700123456',
    password: 'Password123!',
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.user.name, 'Grace Buyer');
  assert.equal(res.data.user.email, 'grace@example.com');
  assert.equal(res.data.user.role, 'customer');
  assert.equal(res.data.user.password_hash, undefined);
  assert.equal(res.data.returning, false);
  assert.equal(res.data.user.loginCount, 1);
  assert.ok(res.data.user.lastLoginAt);
  assert.ok(client.cookie.startsWith('ssetti_session='));

  res = await client.get('/api/auth/me');
  assert.equal(res.data.user.name, 'Grace Buyer');

  const dup = makeClient();
  res = await dup.post('/api/auth/register', {
    name: 'Other Person',
    email: 'GRACE@example.com',
    password: 'Password123!',
  });
  assert.equal(res.status, 409);

  const temp = makeClient();
  res = await temp.post('/api/auth/login', { email: 'grace@example.com', password: 'wrong-password' });
  assert.equal(res.status, 401);

  res = await client.post('/api/auth/logout');
  assert.equal(res.status, 200);
  assert.equal(client.cookie, '');
  res = await client.get('/api/auth/me');
  assert.equal(res.data.user, null);

  res = await client.post('/api/auth/login', { email: 'grace@example.com', password: 'Password123!' });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.email, 'grace@example.com');
  assert.equal(res.data.returning, true);
  assert.equal(res.data.user.loginCount, 2);
  assert.ok(client.cookie.length > 0);
});

test('favorites, cart, orders and customer account data', async () => {
  const client = makeClient();
  await client.post('/api/auth/register', {
    name: 'Grace Buyer',
    email: 'grace.orders@example.com',
    phone: '0700123456',
    password: 'Password123!',
  });

  const carsRes = await client.get('/api/cars');
  const cars = carsRes.data.cars;
  const firstCar = cars.find((car) => car.name.includes('Harrier'));
  const secondCar = cars.find((car) => car.id !== firstCar.id && car.status === 'available');

  // ----- favorites -----
  let res = await client.post('/api/favorites', { carId: firstCar.id });
  assert.equal(res.status, 200);
  assert.deepEqual(res.data.favorites, [firstCar.id]);
  res = await client.post('/api/favorites', { carId: firstCar.id });
  assert.equal(res.status, 200);
  assert.equal(res.data.favorites.length, 1);
  res = await client.get('/api/bootstrap');
  assert.deepEqual(res.data.favorites, [firstCar.id]);
  res = await client.del(`/api/favorites/${firstCar.id}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.data.favorites, []);
  res = await client.post('/api/favorites', { carId: 99999 });
  assert.equal(res.status, 404);

  // ----- cart -----
  res = await client.post('/api/cart', { carId: firstCar.id });
  assert.equal(res.status, 201);
  assert.equal(res.data.added, true);
  assert.equal(res.data.cart.length, 1);

  res = await client.post('/api/cart', { carId: firstCar.id });
  assert.equal(res.status, 200);
  assert.equal(res.data.added, false);
  assert.equal(res.data.cart.length, 1);

  res = await client.post('/api/cart', { carId: secondCar.id });
  assert.equal(res.status, 201);
  assert.equal(res.data.cart.length, 2);

  res = await client.patch(`/api/cart/${secondCar.id}`, { quantity: 2 });
  assert.equal(res.status, 200);
  assert.equal(res.data.cart.find((item) => item.car.id === secondCar.id).quantity, 2);

  res = await client.patch(`/api/cart/${secondCar.id}`, { quantity: 9 });
  assert.equal(res.status, 400);

  // ----- orders -----
  res = await client.post('/api/orders', { fullName: 'Grace Buyer' });
  assert.equal(res.status, 400);

  res = await client.post('/api/orders', {
    fullName: 'Grace Buyer',
    phone: '0700123456',
    email: 'grace.orders@example.com',
    city: 'Kampala',
    address: 'Kira Road',
    paymentMethod: 'mobile_money',
    note: 'Call before delivery',
  });
  assert.equal(res.status, 201);
  const order = res.data.order;
  assert.match(order.reference, /^SSM-\d{8}-[0-9A-F]{4}$/);
  assert.equal(order.status, 'pending');
  assert.equal(order.items.length, 2);
  assert.equal(order.paymentMethod, 'mobile_money');
  assert.equal(order.note, 'Call before delivery');
  const expectedSubtotal = firstCar.price + secondCar.price * 2;
  assert.equal(order.subtotal, expectedSubtotal);
  assert.equal(order.total, expectedSubtotal);
  const expectedSavings =
    ((firstCar.oldPrice && firstCar.oldPrice > firstCar.price ? firstCar.oldPrice - firstCar.price : 0) +
      (secondCar.oldPrice && secondCar.oldPrice > secondCar.price ? secondCar.oldPrice - secondCar.price : 0) * 2);
  assert.equal(order.savings, expectedSavings);

  res = await client.get('/api/bootstrap');
  assert.deepEqual(res.data.cart, []);

  res = await client.post('/api/orders', {
    fullName: 'Grace Buyer',
    phone: '0700123456',
    email: 'grace.orders@example.com',
  });
  assert.equal(res.status, 400);
  assert.match(res.data.error, /cart is empty/);

  res = await client.get('/api/account');
  assert.equal(res.status, 200);
  assert.equal(res.data.orders.length, 1);
  assert.equal(res.data.orders[0].reference, order.reference);
  assert.equal(res.data.orders[0].items.length, 2);
  assert.deepEqual(res.data.cart, []);
});

test('inquiries from customers and visitors', async () => {
  const client = makeClient();
  await client.post('/api/auth/login', { email: 'grace.orders@example.com', password: 'Password123!' });
  const cars = (await client.get('/api/cars')).data.cars;
  const car = cars[0];

  let res = await client.post('/api/inquiries', {
    type: 'test_drive',
    name: 'Grace Buyer',
    phone: '0700123456',
    email: 'grace.orders@example.com',
    carId: car.id,
    subject: 'Test drive booking',
    message: 'Saturday morning please',
    details: { date: '2026-12-19', time: 'Morning' },
  });
  assert.equal(res.status, 201);

  res = await client.post('/api/inquiries', { type: 'contact', name: 'X' });
  assert.equal(res.status, 400);

  res = await client.post('/api/inquiries', { type: 'nonsense', name: 'Valid Name', phone: '0700111222' });
  assert.equal(res.status, 400);

  res = await client.get('/api/account');
  assert.equal(res.data.inquiries.length, 1);
  assert.equal(res.data.inquiries[0].type, 'test_drive');
  assert.equal(res.data.inquiries[0].details.time, 'Morning');
  assert.equal(res.data.inquiries[0].carName, car.name);
  assert.equal(res.data.inquiries[0].status, 'new');

  const visitor = makeClient();
  res = await visitor.post('/api/inquiries', {
    type: 'import',
    name: 'John Visitor',
    phone: '+256700111222',
    subject: 'Import quote',
    message: 'Looking for a 2020 Toyota Harrier',
  });
  assert.equal(res.status, 201);
});

test('admin dashboard stats and access control', async () => {
  const customer = makeClient();
  await customer.post('/api/auth/login', { email: 'grace.orders@example.com', password: 'Password123!' });

  let res = await customer.get('/api/admin/stats');
  assert.equal(res.status, 403);

  const visitor = makeClient();
  res = await visitor.get('/api/admin/stats');
  assert.equal(res.status, 401);

  const admin = makeClient();
  res = await admin.post('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.role, 'admin');

  res = await admin.get('/api/admin/stats');
  assert.equal(res.status, 200);
  assert.equal(res.data.cars.total, 12);
  assert.equal(res.data.cars.available, 12);
  assert.equal(res.data.users.customers, 2);
  assert.equal(res.data.orders.total, 1);
  assert.equal(res.data.orders.pending, 1);
  assert.ok(res.data.orders.pipelineValue > 0);
  assert.equal(res.data.inquiries.total, 2);
  assert.equal(res.data.inquiries.new, 2);
  assert.equal(res.data.updates.total, 6);
  assert.ok(Array.isArray(res.data.recentInquiries));
  assert.ok(Array.isArray(res.data.recentOrders));
  assert.ok(Array.isArray(res.data.recentUpdates));
});

test('admin cars: create/update with photos, discounts and cleanup', async () => {
  const admin = makeClient();
  await admin.post('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  const customer = makeClient();
  await customer.post('/api/auth/login', { email: 'grace.orders@example.com', password: 'Password123!' });

  const fields = {
    name: 'Mazda CX-5 AWD',
    make: 'Mazda',
    category: 'suv',
    year: '2021',
    price: '75000000',
    oldPrice: '',
    mileageKm: '32000',
    engine: '2.2L Diesel',
    transmission: 'Automatic',
    fuel: 'Diesel',
    drive: 'AWD',
    seats: '5',
    color: 'Machine Grey',
    badge: 'New arrival',
    description: 'Clean test car',
    features: 'Sunroof\n360 camera\nHeated seats',
    status: 'available',
    featured: '0',
  };

  // customer cannot mutate stock
  let res = await customer.upload('POST', '/api/admin/cars', buildCarForm(fields));
  assert.equal(res.status, 403);

  // create with two photos
  res = await admin.upload(
    'POST',
    '/api/admin/cars',
    buildCarForm(fields, [
      { name: 'front.png', type: 'image/png', bytes: PNG_BYTES },
      { name: 'side.png', type: 'image/png', bytes: PNG_BYTES },
    ]),
  );
  assert.equal(res.status, 201);
  const created = res.data.car;
  assert.equal(created.name, 'Mazda CX-5 AWD');
  assert.equal(created.price, 75000000);
  assert.equal(created.oldPrice, null);
  assert.equal(created.discountPercent, 0);
  assert.equal(created.images.length, 2);
  assert.ok(created.primaryImage.startsWith('/uploads/'));
  assert.notEqual(created.images[0].url, created.images[1].url);
  assert.deepEqual(created.features, ['Sunroof', '360 camera', 'Heated seats']);
  assert.match(created.mileage, /32,000 km/);

  // uploaded file is on disk and publicly served
  const firstFile = path.join(uploadDir, path.basename(created.primaryImage));
  assert.ok(fs.existsSync(firstFile));
  const fileRes = await fetch(baseUrl + created.primaryImage);
  assert.equal(fileRes.status, 200);
  assert.equal(fileRes.headers.get('content-type'), 'image/png');

  // invalid original price (not greater than price) is rejected
  res = await admin.upload(
    'POST',
    '/api/admin/cars',
    buildCarForm({ ...fields, oldPrice: '70000000' }, [{ name: 'x.png', type: 'image/png', bytes: PNG_BYTES }]),
  );
  assert.equal(res.status, 400);
  assert.match(res.data.error, /Original price/);

  // rejected upload leaves no orphaned files behind
  const remainingAfterBadCreate = fs.readdirSync(uploadDir);
  assert.equal(remainingAfterBadCreate.length, 2);

  // unsupported upload type is rejected
  res = await admin.upload(
    'POST',
    '/api/admin/cars',
    buildCarForm(fields, [{ name: 'notes.txt', type: 'text/plain', bytes: PNG_BYTES }]),
  );
  assert.equal(res.status, 400);
  assert.match(res.data.error, /Only JPG, PNG, WebP or GIF/);

  res = await admin.get('/api/admin/cars');
  assert.equal(res.data.cars.length, 13);

  // update: set discount, change price to reserved status and add a photo
  const createdId = created.id;
  res = await admin.upload(
    'PUT',
    `/api/admin/cars/${createdId}`,
    buildCarForm(
      { ...fields, price: '70000000', oldPrice: '75000000', status: 'reserved' },
      [{ name: 'rear.jpg', type: 'image/jpeg', bytes: PNG_BYTES }],
    ),
  );
  assert.equal(res.status, 200);
  assert.equal(res.data.car.price, 70000000);
  assert.equal(res.data.car.oldPrice, 75000000);
  assert.equal(res.data.car.discountPercent, 7);
  assert.equal(res.data.car.status, 'reserved');
  assert.equal(res.data.car.images.length, 3);

  // invalid discount on update is rejected
  res = await admin.upload(
    'PUT',
    `/api/admin/cars/${createdId}`,
    buildCarForm({ ...fields, price: '70000000', oldPrice: '65000000' }),
  );
  assert.equal(res.status, 400);

  // reserved cars cannot be added to the cart
  res = await customer.post('/api/cart', { carId: createdId });
  assert.equal(res.status, 409);

  // upload extra photos to existing car
  res = await admin.upload(
    'POST',
    `/api/admin/cars/${createdId}/images`,
    buildCarForm({}, [{ name: 'interior.webp', type: 'image/webp', bytes: PNG_BYTES }]),
  );
  assert.equal(res.status, 201);
  assert.equal(res.data.car.images.length, 4);

  // empty upload is rejected
  res = await admin.upload('POST', `/api/admin/cars/${createdId}/images`, buildCarForm({}));
  assert.equal(res.status, 400);

  // make a photo the primary/cover photo
  const imagesBefore = res.status === 400 ? (await admin.get(`/api/cars/${createdId}`)).data.car.images : res.data.car.images;
  const targetCover = imagesBefore[2];
  res = await admin.patch(`/api/admin/images/${targetCover.id}/primary`, {});
  assert.equal(res.status, 200);
  assert.equal(res.data.car.primaryImage, targetCover.url);

  // delete a photo and verify its file is removed from disk
  const imagesNow = res.data.car.images;
  const removed = imagesNow[1];
  res = await admin.del(`/api/admin/images/${removed.id}`);
  assert.equal(res.status, 200);
  assert.equal(res.data.car.images.length, 3);
  assert.equal(fs.existsSync(path.join(uploadDir, path.basename(removed.url))), false);

  // updating price only keeps the existing photos intact
  res = await admin.upload(
    'PUT',
    `/api/admin/cars/${createdId}`,
    buildCarForm({ ...fields, price: '69500000', oldPrice: '75000000', status: 'available' }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.data.car.price, 69500000);
  assert.equal(res.data.car.images.length, 3);
  assert.equal(res.data.car.primaryImage, targetCover.url);

  // public listing reflects the change
  res = await customer.get(`/api/cars/${createdId}`);
  assert.equal(res.status, 200);
  assert.equal(res.data.car.price, 69500000);
  assert.equal(res.data.car.oldPrice, 75000000);
  assert.equal(res.data.car.discountPercent, 7);
});

test('admin updates: create, edit, replace/remove image and delete', async () => {
  const admin = makeClient();
  await admin.post('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  const cars = (await admin.get('/api/admin/cars')).data.cars;
  const targetCar = cars.find((car) => car.name === 'Mazda CX-5 AWD');
  assert.ok(targetCar);

  const fields = {
    title: 'Price drop on Mazda CX-5',
    body: 'Now UGX 69.5M — fresh photos added.',
    carId: String(targetCar.id),
    createdAt: '2026-12-15',
  };

  // failing validation after an upload must clean the uploaded file
  const filesBeforeFailure = fs.readdirSync(uploadDir).sort();
  let res = await admin.upload(
    'POST',
    '/api/admin/updates',
    buildUpdateForm({ title: '', body: 'x' }, { name: 'ignored.png', type: 'image/png', bytes: PNG_BYTES }),
  );
  assert.equal(res.status, 400);
  assert.match(res.data.error, /title/i);
  assert.deepEqual(fs.readdirSync(uploadDir).sort(), filesBeforeFailure);

  // create with image
  res = await admin.upload(
    'POST',
    '/api/admin/updates',
    buildUpdateForm(fields, { name: 'update-main.png', type: 'image/png', bytes: PNG_BYTES }),
  );
  assert.equal(res.status, 201);
  const created = res.data.update;
  assert.equal(created.title, fields.title);
  assert.equal(created.carId, targetCar.id);
  assert.equal(created.carName, 'Mazda CX-5 AWD');
  assert.ok(created.image_url.startsWith('/uploads/'));
  assert.ok(created.createdAt.startsWith('2026-12-15'));

  // create general update without image
  res = await admin.upload(
    'POST',
    '/api/admin/updates',
    buildUpdateForm({ title: 'Sunday opening hours', body: 'We are open 11am – 5pm every Sunday.', carId: '', createdAt: '2026-12-16' }),
  );
  assert.equal(res.status, 201);
  const general = res.data.update;
  assert.equal(general.carId, null);
  assert.equal(general.carName, null);
  assert.equal(general.image_url, '');
  assert.ok(general.imageUrl.startsWith('/images/'));

  // public endpoints include them
  res = await admin.get('/api/updates?limit=3');
  assert.equal(res.data.updates.length, 3);
  res = await admin.get(`/api/cars/${targetCar.id}`);
  assert.ok(res.data.car.updates.some((update) => update.id === created.id));

  // edit: rename and remove image
  res = await admin.upload(
    'PUT',
    `/api/admin/updates/${created.id}`,
    buildUpdateForm({ ...fields, title: 'Price drop: Mazda CX-5 now UGX 69.5M', removeImage: '1' }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.data.update.title, 'Price drop: Mazda CX-5 now UGX 69.5M');
  assert.equal(res.data.update.image_url, '');
  assert.equal(fs.existsSync(path.join(uploadDir, path.basename(created.image_url))), false);

  // edit: attach a new image
  res = await admin.upload(
    'PUT',
    `/api/admin/updates/${created.id}`,
    buildUpdateForm(
      { ...fields, title: 'Price drop: Mazda CX-5 now UGX 69.5M' },
      { name: 'update-new.png', type: 'image/png', bytes: PNG_BYTES },
    ),
  );
  assert.equal(res.status, 200);
  const replacementImage = res.data.update.image_url;
  assert.ok(replacementImage.startsWith('/uploads/'));
  assert.ok(fs.existsSync(path.join(uploadDir, path.basename(replacementImage))));

  // update linked to a missing car is rejected
  res = await admin.upload(
    'POST',
    '/api/admin/updates',
    buildUpdateForm({ title: 'Bad link', body: 'Missing car link', carId: '99999' }),
  );
  assert.equal(res.status, 400);

  // delete general update
  res = await admin.del(`/api/admin/updates/${general.id}`);
  assert.equal(res.status, 200);
  res = await admin.upload(
    'PUT',
    `/api/admin/updates/${general.id}`,
    buildUpdateForm({ title: 'Gone', body: 'No longer here' }),
  );
  assert.equal(res.status, 404);
});

test('admin inquiries and orders: status updates, delete and cascade', async () => {
  const admin = makeClient();
  await admin.post('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  const customer = makeClient();
  await customer.post('/api/auth/login', { email: 'grace.orders@example.com', password: 'Password123!' });

  // ----- inquiries -----
  let res = await admin.get('/api/admin/inquiries');
  assert.equal(res.status, 200);
  assert.equal(res.data.inquiries.length, 2);
  const testDrive = res.data.inquiries.find((inquiry) => inquiry.type === 'test_drive');
  const importRequest = res.data.inquiries.find((inquiry) => inquiry.type === 'import');
  assert.ok(testDrive && importRequest);
  assert.equal(testDrive.details.time, 'Morning');

  res = await admin.patch(`/api/admin/inquiries/${testDrive.id}`, { status: 'contacted' });
  assert.equal(res.status, 200);
  assert.equal(res.data.inquiry.status, 'contacted');

  res = await admin.patch(`/api/admin/inquiries/${testDrive.id}`, { status: 'bogus' });
  assert.equal(res.status, 400);

  res = await admin.del(`/api/admin/inquiries/${importRequest.id}`);
  assert.equal(res.status, 200);
  res = await admin.get('/api/admin/inquiries');
  assert.equal(res.data.inquiries.length, 1);

  // customer sees updated status
  res = await customer.get('/api/account');
  assert.equal(res.data.inquiries.length, 1);
  assert.equal(res.data.inquiries[0].status, 'contacted');

  // ----- orders -----
  res = await admin.get('/api/admin/orders');
  assert.equal(res.status, 200);
  assert.equal(res.data.orders.length, 1);
  const order = res.data.orders[0];
  assert.equal(order.items.length, 2);
  assert.ok(order.total > 0);

  res = await admin.patch(`/api/admin/orders/${order.id}`, { status: 'confirmed' });
  assert.equal(res.status, 200);
  assert.equal(res.data.order.status, 'confirmed');
  assert.equal(res.data.order.reference, order.reference);

  res = await admin.patch(`/api/admin/orders/${order.id}`, { status: 'shipped' });
  assert.equal(res.status, 400);

  res = await customer.get('/api/account');
  assert.equal(res.data.orders[0].status, 'confirmed');

  res = await admin.del(`/api/admin/orders/${order.id}`);
  assert.equal(res.status, 200);
  res = await customer.get('/api/account');
  assert.equal(res.data.orders.length, 0);
});

test('admin car deletion removes car, photos and linked updates from disk', async () => {
  const admin = makeClient();
  await admin.post('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

  const cars = (await admin.get('/api/admin/cars')).data.cars;
  const target = cars.find((car) => car.name === 'Mazda CX-5 AWD');
  assert.ok(target);

  const detail = (await admin.get(`/api/cars/${target.id}`)).data.car;
  const photoUrls = detail.images.map((image) => image.url);
  const updateImageUrls = detail.updates.filter((update) => update.image_url).map((update) => update.image_url);
  assert.ok(photoUrls.length >= 3);
  assert.ok(updateImageUrls.length >= 1);

  let res = await admin.del(`/api/admin/cars/${target.id}`);
  assert.equal(res.status, 200);

  for (const url of [...photoUrls, ...updateImageUrls]) {
    assert.equal(
      fs.existsSync(path.join(uploadDir, path.basename(url))),
      false,
      `expected uploaded file ${url} to be removed`,
    );
  }

  res = await admin.get(`/api/cars/${target.id}`);
  assert.equal(res.status, 404);

  res = await admin.get('/api/admin/stats');
  assert.equal(res.data.cars.total, 12);

  // deleting a missing car returns 404
  res = await admin.del(`/api/admin/cars/${target.id}`);
  assert.equal(res.status, 404);
});

test('SPA fallback and static assets are served', async () => {
  let res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Ssetti Motors/);
  assert.match(html, /id="app"/);

  res = await fetch(`${baseUrl}/some/deep/client/route`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Ssetti Motors/);

  res = await fetch(`${baseUrl}/js/app.js`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /javascript/);
});
