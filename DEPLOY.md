# Hosting Ssetti Motors online

Ssetti Motors is a Node.js app with a SQLite database and uploaded files on disk.
To keep customer accounts, orders, cars, uploaded photos and settings safe, the
host **must provide a persistent disk / volume** where the app can store:

```
<DATA_DIR>/ssetti.db      SQLite database
<DATA_DIR>/uploads/       uploaded car and update photos
```

On server start the app reads `DATA_DIR` (one folder for both), listens on
`PORT`, and on the first run seeds the 12 demo cars + 6 updates and creates the
admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

Production environment variables:

| Variable | Value | Why |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables `Secure` session cookies (HTTPS). |
| `DATA_DIR` | e.g. `/var/data` or `/app/var` | Where the database + uploads live (mount the persistent volume here). |
| `ADMIN_NAME` | `Ssetti Admin` (or your name) | Shown as the admin's display name. |
| `ADMIN_EMAIL` | your admin email | Admin sign-in email. |
| `ADMIN_PASSWORD` | **your strong password** | Admin password — do not ship the default one. |
| `SITE_WHATSAPP`, `SITE_PHONE`, `SITE_EMAIL` | optional | Override the contact details on the site. |

---

## Option A — Railway (recommended, quickest)

Railway builds the included `Dockerfile` and gives you a free `*.up.railway.app` address, plus you can attach your own domain.

1. Create a free account at [railway.com](https://railway.com) (sign in with GitHub).
2. **New Project → Deploy from GitHub repo → `wedgar256/setti-motors`** (branch `main`).
   Railway detects the `Dockerfile` and `railway.json` automatically.
3. Open the service → **Variables** and add:
   - `NODE_ENV` = `production`
   - `DATA_DIR` = `/app/var`
   - `ADMIN_NAME` = `Ssetti Admin`
   - `ADMIN_EMAIL` = your admin email
   - `ADMIN_PASSWORD` = a strong password of your choice
4. Open **Volumes → Add Volume**, mount it at **`/app/var`** (this is the persistent disk).
5. **Settings → Networking → Generate Domain**. Open the URL — done.
6. **Settings → Custom Domain** if you want `www.yourdomain.com`; Railway shows the DNS record(s) to add at your domain registrar.

First deploy starts empty, so the shop is seeded automatically with the demo stock and your admin account. Sign in at `https://<your-domain>/#/admin`.

## Option B — Render (Blueprint included)

Render needs a paid instance type to attach a persistent disk (Starter plan + 1 GB disk, roughly US$7–8/month).

1. Create an account at [render.com](https://render.com) (sign in with GitHub) and connect the `wedgar256/setti-motors` repo.
2. Choose **New → Blueprint**. Render reads `render.yaml` and asks for the secret **`ADMIN_PASSWORD`** — enter a strong password (also adjust `ADMIN_EMAIL` if you like).
3. Click **Apply**. Render builds with `npm ci`, starts with `npm start`, mounts a 1 GB disk at `/var/data` and sets `DATA_DIR=/var/data`, `NODE_ENV=production`, `NODE_VERSION=24`.
4. When the deploy finishes, open the `https://ssetti-motors.onrender.com` address (or add your custom domain under **Settings → Custom Domains**).

## Option C — Any Docker host / VPS

Works on any server with Docker (Hostinger, DigitalOcean, Contabo, Hetzner, etc.):

```bash
docker build -t ssetti-motors .
docker run -d --name ssetti-motors --restart unless-stopped \
  -p 3000:3000 \
  -v ssetti_data:/app/var \
  -e NODE_ENV=production \
  -e ADMIN_NAME="Ssetti Admin" \
  -e ADMIN_EMAIL="you@example.com" \
  -e ADMIN_PASSWORD="use-a-strong-password" \
  ssetti-motors
```

Put Nginx or Caddy in front for HTTPS + your domain (Caddy handles certificates automatically):

```
your-domain.com {
    reverse_proxy 127.0.0.1:3000
}
```

Without Docker on a VPS: install Node.js 24, copy the project, set the env vars above (or a `.env` file), run `npm ci --omit=dev` and keep `npm start` alive with `pm2` (`pm2 start server.js --name ssetti-motors`) behind Nginx/Caddy.

---

## After going live

1. Sign in at `https://<your-domain>/#/admin` using `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set above.
2. Change prices, add photos, post updates, and replace the demo stock with your real cars.
3. **Backups:** the two things worth backing up are `<DATA_DIR>/ssetti.db` (plus `-wal`/`-shm` while running) and `<DATA_DIR>/uploads/`. On Railway/Render use their volume snapshots or download these periodically.
4. **Redeploys keep data** because everything lives on the mounted volume, not inside the container image. Never point `DATA_DIR` at a folder outside the mounted disk on hosts with ephemeral filesystems.

## Why not a free ephemeral host?

Free plans on Render (and similar) wipe the filesystem on every restart/deploy, so SQLite accounts, orders and uploaded car photos would disappear. Those are fine only for a temporary demo. The persistent volume is what makes the site safe to use for real customers.

## Temporary public preview (no hosting account)

For showing the site online right now while your PC is on, you can run a tunnel from this computer:

```powershell
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:3000
```

Cloudflare prints a temporary `https://<random>.trycloudflare.com` link that works while your computer and the server are running. Use one of the options above for a permanent address.
