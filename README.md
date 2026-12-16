# Ssetti Motors — Car Dealership Website

A complete rebuild of the Ssetti Motors website (Cars for Sale in Uganda — Kampala): a public showroom with a **light / dark / system theme**, customer accounts with **wishlist, cart & reservation requests**, and a full **admin control room** for managing cars, photos, prices & discounts, showroom updates, customer inquiries and orders.

Everything is stored in a local **SQLite database** (built into Node.js — no native modules) and uploaded photos are saved on disk. No build step, no external database, no frontend framework.

---

## Quick start

Requirements: **Node.js 22.5 or newer** (tested on Node 24) — `node:sqlite` is used for the database.

```powershell
cd setti-motors
npm install
npm start
```

Then open **http://localhost:3000**.

| Where | URL |
| --- | --- |
| Website | http://localhost:3000/ |
| Admin control room | http://localhost:3000/#/admin |

### Admin login (default, local development)

| | |
| --- | --- |
| Email | `admin@ssettimotors.co.ug` |
| Password | `SsettiAdmin2026!` |

The admin account is created automatically on first start and kept in sync with `.env` every time the server starts. **Change `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` before putting the site online.**

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the website + API on port `3000` (from `.env`). |
| `npm run dev` | Same, with `node --watch` so the server restarts when backend files change (static frontend files are served fresh on refresh). |
| `npm test` | Run the API + greeting test suites (`node --test tests/api.test.js tests/greeting.test.js`) against a temporary in-memory database and temp uploads folder. |

---

## What's included

### Public website

* **Home page** — hero with quick search, full inventory grid with search, make / body type / budget / sort filters and category pills (including **Saved only** for signed-in users), showroom updates, "Why buy from us", financing calculator, import-on-order form, sell / trade-in form, testimonials, contact & test-drive form, WhatsApp floating button.
* **Cars for sale** (`#/cars`) — same inventory section, deep-linked and scrolled into view. Footer "Popular cars" links pre-fill the search.
* **Car detail page** (`#/car/:id`) — photo gallery with thumbnails and keyboard arrows, price + original price / discount badge, monthly-payment estimate, specs, features, update timeline, related cars, WhatsApp enquiry, **Save**, **Add to Cart** and **Buy Now / Reserve**.
* **Dedicated pages** — Updates (`#/updates`), Saved cars (`#/wishlist`), Cart (`#/cart`), Checkout (`#/checkout`), My account (`#/account`), plus section shortcuts (`#/finance`, `#/import`, `#/sell`, `#/contact`).
* **Theme switch** — light, dark or system (follows the OS and reacts to OS changes live). The choice is saved in `localStorage` and applied before first paint so there is no flash of the wrong colours.
* **WhatsApp** — `wa.me/256701234567` links with pre-filled messages everywhere (configurable on the server via `.env`).

### Customer accounts

* Register / sign in from the header or any "sign in" prompt. Passwords are hashed with scrypt; sessions use a random token stored hashed in the database, sent as an `HttpOnly`, `SameSite=Lax` cookie (30-day expiry).
* **Personalised greetings** - every signed-in customer is greeted by first name in the home hero and on the My account page. New accounts get a warm welcome ("Good afternoon, Setti! Good to see you - welcome to Ssetti Motors."), fresh logins get a welcome-back message ("Great to have you back, Setti!", "Good afternoon, Setti - good to see you again!"), and already signed-in returning customers get time-of-day greetings ("Good morning, Setti - great to have you back!"). Wording rotates through many variants by day and time of day (morning / afternoon / evening / night), with quick links to saved cars and cart when they have items. The database tracks each account's `login_count` and `last_login_at` to tell new and returning customers apart.
* **Wishlist / saved cars** — tap the heart on any car. Removing a favorite from the wishlist or from the "Saved only" view updates the page immediately.
* **Cart** — add available cars as a reservation shortlist. Cars marked *reserved* or *sold* cannot be added. The cart is stored in the database so it follows the customer between devices.
* **Checkout** — a reservation request (no online payment is taken). Generates a reference like `SSM-20261216-AB12`, stores the order + items, and clears the cart. The confirmation screen offers a WhatsApp follow-up.
* **My account** — saved cars, cart, reservation orders with live statuses, and all inquiries (test drives, import quotes, trade-ins, contact messages).

### Admin control room (`#/admin`)

Only users with the `admin` role get in. Signed-out visitors see an administrator sign-in prompt; signed-in customers see an "Administrator access only" notice (no credentials or admin data are exposed).

* **Dashboard** — live KPIs (cars in stock by status, customers, favorites & cart activity, order pipeline value, new inquiries, updates posted), recent inquiries / orders / updates, quick actions.
* **Cars & photos** (`#/admin/cars`) — searchable stock table with prices, discounts, specs, status and media counts.
  * **Add / edit a car** with name, make, body type, year, seats, colour, badge, stock status, featured flag, description, features, specs and **pricing**.
  * **Prices & discounts** — set a selling price and an optional original price; the live preview shows the customer saving, discount % and estimated monthly payment. A **quick discount %** helper fills in the original price for you.
  * **Photos** — upload up to 8 photos at a time (JPG, PNG, WebP, GIF, max 6 MB each, max 12 per car), preview files before saving, see existing photos, **Make cover** (primary photo), and **Remove** photos. Uploaded files are deleted from disk when removed, when a car is deleted, or when a request fails validation.
  * **Delete car** — removes the car, its photos and linked update images.
* **Updates** (`#/admin/updates`) — post showroom news linked to a car or general, with an optional photo and display date; edit or delete existing updates inline. New posts appear immediately on the home page and Updates page.
* **Inquiries** (`#/admin/inquiries`) — all test-drive / import / trade-in / finance / valuation / contact requests with filter pills, status changes (`New → Contacted → Closed`), call / WhatsApp / email shortcuts and delete.
* **Orders** (`#/admin/orders`) — reservation requests with items, totals, savings, payment method and delivery details; filter pills, status (`Pending → Confirmed → Delivered / Cancelled`), call / WhatsApp shortcuts and delete.

---

## Configuration (`.env`)

Copy `.env.example` to `.env` and adjust as needed. `.env` is git-ignored.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port the website listens on. |
| `ADMIN_NAME` | `Ssetti Admin` | Display name of the admin account. |
| `ADMIN_EMAIL` | `admin@ssettimotors.co.ug` | Admin sign-in email (create-or-update on every start). |
| `ADMIN_PASSWORD` | `SsettiAdmin2026!` | Admin password (re-hashed and updated on every start). |
| `DB_FILE` | `./data/ssetti.db` | Optional SQLite database path (relative to the project folder). |
| `DATA_DIR` | — | Optional single persistent folder for hosting: database becomes `<DATA_DIR>/ssetti.db` and uploads `<DATA_DIR>/uploads`. Takes priority over `DB_FILE`. |
| `NODE_ENV` | `development` | Set to `production` when serving over HTTPS to enable `Secure` cookies. |
| `SITE_WHATSAPP`, `SITE_PHONE`, `SITE_EMAIL` | demo details | Optional overrides for the contact details returned by `/api/bootstrap`. |

---

## Data & persistence

```
data/ssetti.db          SQLite database (git-ignored)
public/uploads/         Uploaded car and update photos (served at /uploads/…)
```

* On first start the database is created and **seeded** with 12 demo cars (with specs, features and photos) and 6 updates. Seeding only happens when the database is empty.
* **Reset everything:** stop the server, delete the `data/` folder (and optionally everything in `public/uploads/` except `.gitkeep`), then run `npm start` again. The demo stock and updates are re-seeded and the `.env` admin is recreated.
* **Delete only local server data, keep your code:** deleting `data/ssetti.db*` does the job. Uploaded photos live in `public/uploads/`.

### Database tables

| Table | Stores |
| --- | --- |
| `users` | Accounts (customers + admins), hashed passwords, role, signup date, last login and login count. |
| `sessions` | Active sign-ins (hashed token, expiry). |
| `cars` | Stock with price, original price, specs, features, status. |
| `car_images` | Car photos; the lowest `sort_order` is the cover photo. |
| `car_updates` | Showroom updates (optionally linked to a car, optionally with an image). |
| `favorites` | Customer wishlists. |
| `cart_items` | Saved carts (shortlist) per customer. |
| `orders`, `order_items` | Reservation requests, their items, totals and statuses. |
| `inquiries` | Test drives, import quotes, trade-ins, finance, valuations and contact messages, with status. |

Deleting a car cascades to its photos, updates, favorites and cart entries. Deleting a customer cascades to their sessions, favorites, cart, orders and inquiries.

---

## Project structure

```
ssetti-motors/
├─ server.js               Entry point: loads .env, opens DB, seeds, starts Express
├─ src/
│  ├─ app.js               Express app: static files, all /api routes, uploads, errors
│  ├─ db.js                SQLite schema, seeding, admin sync, session cleanup
│  └─ security.js          scrypt password hashing + token helpers
├─ public/
│  ├─ index.html           App shell (header, footer, theme init, modal + toast roots)
│  ├─ css/styles.css       Light/dark themeable styles for the site + admin
│  ├─ js/
│  │  ├─ app.js            State, hash router, global actions, theme, header
│  │  ├─ api.js            fetch wrapper (JSON + FormData)
│  │  ├─ utils.js          Formatters, icons, modal/confirm/toast, labels
│  │  ├─ greeting.js       Time-aware, name-personalised greetings for signed-in users
│  │  ├─ components.js     Car cards, update cards, empty/loading/error blocks
│  │  ├─ auth.js           Sign in / register modal
│  │  ├─ home.js           Home page (hero, inventory, finance, forms)
│  │  ├─ car.js            Car detail page + Updates page
│  │  ├─ account.js        Wishlist, cart, checkout, account
│  │  └─ admin.js          Admin dashboard, cars, car form, updates, inquiries, orders
│  ├─ images/              Local demo photos + placeholder
│  └─ uploads/             Admin-uploaded photos (git-ignored, .gitkeep kept)
├─ tests/
│  ├─ api.test.js         API test suite (node:test)
│  └─ greeting.test.js    Greeting wording/time-of-day tests
├─ .env.example            Configuration template
└─ package.json
```

---

## API overview

All endpoints return JSON; errors use `{ "error": "message" }` with an appropriate status code. Auth is cookie-based (`ssetti_session`).

| Area | Endpoints |
| --- | --- |
| Public | `GET /api/health`, `GET /api/bootstrap`, `GET /api/cars`, `GET /api/cars/:id`, `GET /api/updates` |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Customer | `POST /api/favorites`, `DELETE /api/favorites/:carId`, `POST /api/cart`, `PATCH /api/cart/:carId`, `DELETE /api/cart/:carId`, `POST /api/orders`, `POST /api/inquiries`, `GET /api/account` |
| Admin | `GET /api/admin/stats`, `GET/POST /api/admin/cars`, `PUT/DELETE /api/admin/cars/:id`, `POST /api/admin/cars/:id/images`, `PATCH /api/admin/images/:id/primary`, `DELETE /api/admin/images/:id`, `GET/POST /api/admin/updates`, `PUT/DELETE /api/admin/updates/:id`, `GET /api/admin/inquiries`, `PATCH/DELETE /api/admin/inquiries/:id`, `GET /api/admin/orders`, `PATCH/DELETE /api/admin/orders/:id` |

Car create/update and update create/edit accept `multipart/form-data` so photos can be uploaded in the same request.

---

## Tests

```powershell
npm test
```

The suite runs against an in-memory SQLite database and a temporary uploads folder (it never touches `data/ssetti.db` or `public/uploads/`). It covers the public API, registration/login/logout (including login counts and new vs. returning flags), favorites, cart, checkout orders, inquiries, admin access control, dashboard stats, car CRUD with multipart photos, discount validation, cover switching, photo deletion + file cleanup, update CRUD with images, inquiry/order status changes, cascade deletes and the SPA fallback. `tests/greeting.test.js` checks the personalised greeting wording for new accounts, fresh logins and returning customers across times of day.

---

## Going live — checklist

**Full step-by-step hosting guide: [DEPLOY.md](DEPLOY.md)** (Railway, Render Blueprint, Docker/VPS, environment variables, persistent volume and custom domains).

Quick checklist:

1. Change `ADMIN_EMAIL` and `ADMIN_PASSWORD` (and `ADMIN_NAME`) in `.env` / your host's environment variables.
2. Set `NODE_ENV=production` and serve the site over HTTPS (Secure cookies are enabled in production).
3. Mount a persistent disk/volume and set `DATA_DIR` to it (e.g. `/var/data` on Render, `/app/var` on Railway) so the database and uploaded photos survive restarts and redeploys. A `Dockerfile`, `render.yaml` and `railway.json` are included.
4. Replace the demo stock and photos from **Admin → Cars & photos** and **Admin → Updates** with your real cars, prices and photos.

---

## Credits

* Design and copy rebuilt from the Ssetti Motors reference page (Cars for Sale in Uganda — Kampala).
* Demo car, update and hero photos are placeholders sourced from [Pexels](https://www.pexels.com/) and stored locally in `public/images/`. Replace them with photos of your own stock via the admin area.
* Fonts: Inter & Sora via Google Fonts (with system font fallbacks).
